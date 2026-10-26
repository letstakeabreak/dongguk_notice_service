use std::{collections::HashSet, sync::OnceLock, time::Duration};

use axum::{
    Json, Router,
    extract::{RawQuery, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::get,
};
use futures_util::{StreamExt, stream};
use regex::Regex;
use reqwest::{Client, Url, redirect::Policy};
use scraper::{ElementRef, Html, Selector, node::Node};
use serde::{Deserialize, Serialize};

pub const MAX_NOTICES: usize = 120;
pub const MAX_PAGE_BYTES: usize = 2 * 1024 * 1024;
const MAX_PAGES: usize = 20;
const CONCURRENCY: usize = 3;
const TIMEOUT: Duration = Duration::from_secs(10);
const ORIGIN: &str = "https://www.dongguk.edu";
const USER_AGENT: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

#[derive(Debug, Serialize)]
pub struct NoticeCategory {
    pub key: &'static str,
    pub board: &'static str,
    pub origin: &'static str,
}

// Kept in parity with src/lib/notice-categories.ts by the catalog regression test.
pub const NOTICE_CATEGORIES: [NoticeCategory; 10] = [
    NoticeCategory {
        key: "general",
        board: "GENERALNOTICES",
        origin: ORIGIN,
    },
    NoticeCategory {
        key: "academic",
        board: "HAKSANOTICE",
        origin: ORIGIN,
    },
    NoticeCategory {
        key: "admissions",
        board: "IPSINOTICE",
        origin: ORIGIN,
    },
    NoticeCategory {
        key: "scholarship",
        board: "JANGHAKNOTICE",
        origin: ORIGIN,
    },
    NoticeCategory {
        key: "bid",
        board: "bid",
        origin: "https://gm.dongguk.edu",
    },
    NoticeCategory {
        key: "international",
        board: "INTEXNOTICE",
        origin: ORIGIN,
    },
    NoticeCategory {
        key: "international-students",
        board: "INTSTUNOTICE",
        origin: ORIGIN,
    },
    NoticeCategory {
        key: "academic-events",
        board: "HAKSULNOTICE",
        origin: ORIGIN,
    },
    NoticeCategory {
        key: "safety",
        board: "SAFENOTICE",
        origin: ORIGIN,
    },
    NoticeCategory {
        key: "events",
        board: "BUDDHISTEVENT",
        origin: ORIGIN,
    },
];

fn notice_category(key: Option<&str>) -> Result<&'static NoticeCategory, String> {
    NOTICE_CATEGORIES
        .iter()
        .find(|category| category.key == key.unwrap_or("general"))
        .ok_or_else(|| "Invalid notice category".into())
}

fn query_category(query: Option<&str>) -> Result<&'static NoticeCategory, String> {
    let mut url = Url::parse(ORIGIN).expect("Static origin");
    url.set_query(query);
    let values: Vec<_> = url
        .query_pairs()
        .filter(|(key, _)| key == "category")
        .map(|(_, value)| value.into_owned())
        .collect();
    if values.len() > 1 {
        return Err("Invalid notice category".into());
    }
    notice_category(values.first().map(String::as_str))
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct Notice {
    pub id: String,
    pub title: String,
    pub date: String,
    pub link: String,
    pub category: String,
    /// A positive official list marker; missing means unknown, not no attachments.
    #[serde(
        rename = "hasAttachment",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub has_attachment: Option<bool>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoticeResponse {
    pub success: bool,
    pub count: usize,
    pub latest_notice: Option<Notice>,
    pub data: Vec<Notice>,
}

impl From<Vec<Notice>> for NoticeResponse {
    fn from(data: Vec<Notice>) -> Self {
        Self {
            success: true,
            count: data.len(),
            latest_notice: None,
            data,
        }
    }
}

#[derive(Clone)]
pub struct NoticeClient {
    client: Client,
}

impl NoticeClient {
    pub fn new() -> Result<Self, reqwest::Error> {
        Ok(Self {
            client: Client::builder()
                .timeout(TIMEOUT)
                .redirect(Policy::none())
                .user_agent(USER_AGENT)
                .build()?,
        })
    }

    async fn fetch_page(
        &self,
        category: &NoticeCategory,
        page: usize,
    ) -> Result<Vec<Notice>, String> {
        let html = tokio::time::timeout(TIMEOUT, self.fetch_html(category, page))
            .await
            .map_err(|_| format!("Notice page {page} timed out"))??;
        parse_category_page(&html, category)
    }

    async fn fetch_html(&self, category: &NoticeCategory, page: usize) -> Result<String, String> {
        let mut url = page_url(category, page)?;
        for redirects in 0..=3 {
            validate_page_url(&url, category, page)?;
            let response = self
                .client
                .get(url.clone())
                .header(header::REFERER, category.origin)
                .send()
                .await
                .map_err(|error| error.to_string())?;
            if response.status().is_redirection() {
                if redirects == 3 {
                    return Err("Too many university redirects".into());
                }
                let location = response
                    .headers()
                    .get(header::LOCATION)
                    .and_then(|value| value.to_str().ok())
                    .ok_or("Missing redirect location")?;
                url = checked_redirect(&url, location, category, page)?;
                continue;
            }
            return read_html(response).await;
        }
        Err("Notice page unavailable".into())
    }

    pub async fn fetch_notices(&self) -> Result<Vec<Notice>, String> {
        self.fetch_category_notices(&NOTICE_CATEGORIES[0]).await
    }

    pub async fn fetch_category_notices(
        &self,
        category: &'static NoticeCategory,
    ) -> Result<Vec<Notice>, String> {
        fetch_notices_from(|page| self.fetch_page(category, page)).await
    }
}

async fn fetch_notices_from<F, Fut>(fetch_page: F) -> Result<Vec<Notice>, String>
where
    F: Fn(usize) -> Fut,
    Fut: std::future::Future<Output = Result<Vec<Notice>, String>>,
{
    let mut notices = Vec::new();
    let mut seen = HashSet::new();
    let mut page = 1;
    let mut last_page_size = MAX_NOTICES;
    while notices.len() < MAX_NOTICES && page <= MAX_PAGES {
        let batch = CONCURRENCY
            .min((MAX_NOTICES - notices.len()).div_ceil(last_page_size))
            .min(MAX_PAGES + 1 - page);
        let pages = stream::iter(page..page + batch)
            .map(&fetch_page)
            .buffered(CONCURRENCY)
            .collect::<Vec<_>>()
            .await;
        for result in pages {
            let before = notices.len();
            append_page(&mut notices, &mut seen, result?);
            if notices.len() == before || notices.len() >= MAX_NOTICES {
                return Ok(notices);
            }
            last_page_size = notices.len() - before;
            page += 1;
        }
    }
    Ok(notices)
}

fn page_url(category: &NoticeCategory, page: usize) -> Result<Url, String> {
    if !(1..=MAX_PAGES).contains(&page) {
        return Err("Invalid notice page".into());
    }
    Url::parse(&format!(
        "{}/article/{}/list?pageIndex={page}",
        category.origin, category.board
    ))
    .map_err(|error| error.to_string())
}

fn validate_page_url(url: &Url, category: &NoticeCategory, page: usize) -> Result<(), String> {
    let query: Vec<_> = url.query_pairs().collect();
    if url.scheme() != "https"
        || url.origin().ascii_serialization() != category.origin
        || url.port_or_known_default() != Some(443)
        || !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
        || url.path() != format!("/article/{}/list", category.board)
        || query.len() != 1
        || query[0].0 != "pageIndex"
        || query[0].1 != page.to_string()
    {
        return Err("Invalid university notice URL".into());
    }
    Ok(())
}

fn checked_redirect(
    current: &Url,
    location: &str,
    category: &NoticeCategory,
    page: usize,
) -> Result<Url, String> {
    let target = current.join(location).map_err(|error| error.to_string())?;
    validate_page_url(&target, category, page)?;
    Ok(target)
}

async fn read_html(mut response: reqwest::Response) -> Result<String, String> {
    if !response.status().is_success() {
        return Err(format!("University HTTP {}", response.status()));
    }
    if response
        .content_length()
        .is_some_and(|length| length > MAX_PAGE_BYTES as u64)
        || response
            .headers()
            .get(header::CONTENT_LENGTH)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.parse::<u64>().ok())
            .is_some_and(|length| length > MAX_PAGE_BYTES as u64)
    {
        return Err("Notice page too large".into());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|error| error.to_string())? {
        if bytes.len() + chunk.len() > MAX_PAGE_BYTES {
            return Err("Notice page too large".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    String::from_utf8(bytes).map_err(|_| "Notice page is not UTF-8".into())
}

pub fn parse_page(html: &str) -> Result<Vec<Notice>, String> {
    parse_category_page(html, &NOTICE_CATEGORIES[0])
}

pub fn parse_category_page(html: &str, category: &NoticeCategory) -> Result<Vec<Notice>, String> {
    let document = Html::parse_document(html);
    let selector = |value| Selector::parse(value).expect("Static notice selector");
    let bid = category.key == "bid";
    if document
        .select(&selector("title"))
        .any(|title| title.text().collect::<String>().contains("에러 페이지"))
        || document
            .select(&selector(if bid { "table.board" } else { ".board_list" }))
            .next()
            .is_none()
    {
        return Err("University notice board markup missing".into());
    }
    static ID: OnceLock<Regex> = OnceLock::new();
    let id_pattern =
        ID.get_or_init(|| Regex::new(r"goDetail\('?([0-9]{1,20})'?\)").expect("Static ID pattern"));
    let (title_selector, date_selector, anchor_selector) = (
        selector(if bid { "td.td_tit a" } else { "p.tit" }),
        selector(if bid { "td" } else { ".info span" }),
        selector(if bid { "td.td_tit a" } else { "a" }),
    );
    let attachment_selector = selector(if bid {
        "td.td_file > .has_file[title=\"첨부파일 있음\"]"
    } else {
        ".etc > .file[title=\"첨부파일 있음\"]"
    });
    let mut notices = Vec::new();
    for row in document.select(&selector(if bid {
        "table.board > tbody > tr"
    } else {
        ".board_list ul li"
    })) {
        let Some(title) = row.select(&title_selector).next() else {
            continue;
        };
        let title_text = title
            .descendants()
            .filter_map(|node| {
                let hidden = node
                    .ancestors()
                    .take_while(|ancestor| ancestor.id() != title.id())
                    .filter_map(ElementRef::wrap)
                    .any(|element| {
                        element.value().name() == "span"
                            && element.value().classes().any(|class| class == "mobile")
                    });
                match node.value() {
                    Node::Text(text) if !hidden => Some(text.to_string()),
                    _ => None,
                }
            })
            .collect::<String>()
            .trim()
            .to_owned();
        let anchor = row.select(&anchor_selector).next();
        let onclick = anchor
            .and_then(|anchor| anchor.value().attr("onclick"))
            .unwrap_or("");
        let id = id_pattern
            .captures(onclick)
            .and_then(|capture| capture.get(1))
            .map(|id| id.as_str().to_owned())
            .or_else(|| {
                let href = anchor?.value().attr("href")?;
                let url = Url::parse(category.origin).ok()?.join(href).ok()?;
                if url.origin().ascii_serialization() != category.origin {
                    return None;
                }
                let prefix = format!("/article/{}/detail/", category.board);
                let id = url.path().strip_prefix(&prefix)?;
                (!id.is_empty() && id.len() <= 20 && id.bytes().all(|byte| byte.is_ascii_digit()))
                    .then(|| id.to_owned())
            });
        let Some(id) = id else {
            continue;
        };
        if title_text.is_empty() {
            continue;
        }
        let mut dates = row
            .select(&date_selector)
            .map(|value| value.text().collect::<String>().trim().to_owned());
        let date = if bid {
            dates
                .find(|text| {
                    text.len() == 10 && text.as_bytes()[4] == b'-' && text.as_bytes()[7] == b'-'
                })
                .map(|text| format!("{}.", text.replace('-', ".")))
                .unwrap_or_default()
        } else {
            dates.next().unwrap_or_default()
        };
        notices.push(Notice {
            link: format!("{}/article/{}/detail/{id}", category.origin, category.board),
            id,
            title: title_text,
            date,
            category: category.board.into(),
            has_attachment: row.select(&attachment_selector).next().map(|_| true),
        });
    }
    Ok(notices)
}

fn append_page(notices: &mut Vec<Notice>, seen: &mut HashSet<String>, page: Vec<Notice>) {
    for notice in page {
        if notices.len() >= MAX_NOTICES {
            break;
        }
        if seen.insert(notice.id.clone()) {
            notices.push(notice);
        }
    }
}

pub fn router(client: NoticeClient) -> Router {
    Router::new()
        .route("/api/notices", get(notices))
        .with_state(client)
}

async fn notices(State(client): State<NoticeClient>, RawQuery(query): RawQuery) -> Response {
    let category = match query_category(query.as_deref()) {
        Ok(category) => category,
        Err(error) => {
            return (
                StatusCode::BAD_REQUEST,
                [
                    (header::CACHE_CONTROL, "no-store"),
                    (
                        axum::http::HeaderName::from_static("x-notice-backend"),
                        "rust",
                    ),
                ],
                Json(serde_json::json!({"success": false, "error": error})),
            )
                .into_response();
        }
    };
    let result = tokio::time::timeout(
        Duration::from_secs(40),
        client.fetch_category_notices(category),
    )
    .await
    .unwrap_or_else(|_| Err("Notice collection timed out".into()));
    notice_response(result)
}

fn notice_response(result: Result<Vec<Notice>, String>) -> Response {
    let mut headers = HeaderMap::new();
    headers.insert("x-notice-backend", "rust".parse().expect("Static header"));
    match result {
        Ok(data) => {
            headers.insert(
                header::CACHE_CONTROL,
                "public, max-age=0, s-maxage=60, stale-while-revalidate=300"
                    .parse()
                    .expect("Static header"),
            );
            (StatusCode::OK, headers, Json(NoticeResponse::from(data))).into_response()
        }
        Err(error) => {
            eprintln!("Notice scrape failed: {error}");
            headers.insert(
                header::CACHE_CONTROL,
                "no-store".parse().expect("Static header"),
            );
            (
                StatusCode::BAD_GATEWAY,
                headers,
                Json(serde_json::json!({"success": false, "error": "Failed to fetch notices"})),
            )
                .into_response()
        }
    }
}

#[cfg(test)]
mod tests;
