use std::{collections::HashSet, sync::OnceLock, time::Duration};

use axum::{
    Json, Router,
    extract::State,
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
const LIST_PATH: &str = "/article/GENERALNOTICES/list";
const USER_AGENT: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct Notice {
    pub id: String,
    pub title: String,
    pub date: String,
    pub link: String,
    pub category: String,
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

    async fn fetch_page(&self, page: usize) -> Result<Vec<Notice>, String> {
        let html = tokio::time::timeout(TIMEOUT, self.fetch_html(page))
            .await
            .map_err(|_| format!("Notice page {page} timed out"))??;
        parse_page(&html)
    }

    async fn fetch_html(&self, page: usize) -> Result<String, String> {
        let mut url = page_url(page)?;
        for redirects in 0..=3 {
            validate_page_url(&url, page)?;
            let response = self
                .client
                .get(url.clone())
                .header(header::REFERER, ORIGIN)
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
                url = checked_redirect(&url, location, page)?;
                continue;
            }
            return read_html(response).await;
        }
        Err("Notice page unavailable".into())
    }

    pub async fn fetch_notices(&self) -> Result<Vec<Notice>, String> {
        fetch_notices_from(|page| self.fetch_page(page)).await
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

fn page_url(page: usize) -> Result<Url, String> {
    if !(1..=MAX_PAGES).contains(&page) {
        return Err("Invalid notice page".into());
    }
    Url::parse(&format!("{ORIGIN}{LIST_PATH}?pageIndex={page}")).map_err(|error| error.to_string())
}

fn validate_page_url(url: &Url, page: usize) -> Result<(), String> {
    let query: Vec<_> = url.query_pairs().collect();
    if url.scheme() != "https"
        || url.host_str() != Some("www.dongguk.edu")
        || url.port_or_known_default() != Some(443)
        || !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
        || url.path() != LIST_PATH
        || query.len() != 1
        || query[0].0 != "pageIndex"
        || query[0].1 != page.to_string()
    {
        return Err("Invalid university notice URL".into());
    }
    Ok(())
}

fn checked_redirect(current: &Url, location: &str, page: usize) -> Result<Url, String> {
    let target = current.join(location).map_err(|error| error.to_string())?;
    validate_page_url(&target, page)?;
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
    let document = Html::parse_document(html);
    let selector = |value| Selector::parse(value).expect("Static notice selector");
    if document
        .select(&selector("title"))
        .any(|title| title.text().collect::<String>().contains("에러 페이지"))
        || document.select(&selector(".board_list")).next().is_none()
    {
        return Err("University notice board markup missing".into());
    }
    static ID: OnceLock<Regex> = OnceLock::new();
    let id_pattern =
        ID.get_or_init(|| Regex::new(r"goDetail\('?([0-9]{1,20})'?\)").expect("Static ID pattern"));
    let (title_selector, date_selector, anchor_selector) =
        (selector("p.tit"), selector(".info span"), selector("a"));
    let mut notices = Vec::new();
    for row in document.select(&selector(".board_list ul li")) {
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
        let onclick = row
            .select(&anchor_selector)
            .next()
            .and_then(|anchor| anchor.value().attr("onclick"))
            .unwrap_or("");
        let Some(id) = id_pattern
            .captures(onclick)
            .and_then(|capture| capture.get(1))
        else {
            continue;
        };
        if title_text.is_empty() {
            continue;
        }
        let id = id.as_str().to_owned();
        let date = row
            .select(&date_selector)
            .next()
            .map(|value| value.text().collect::<String>().trim().to_owned())
            .unwrap_or_default();
        notices.push(Notice {
            link: format!("{ORIGIN}/article/GENERALNOTICES/detail/{id}"),
            id,
            title: title_text,
            date,
            category: "GENERALNOTICES".into(),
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

async fn notices(State(client): State<NoticeClient>) -> Response {
    let result = tokio::time::timeout(Duration::from_secs(40), client.fetch_notices())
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
