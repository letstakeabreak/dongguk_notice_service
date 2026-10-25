use super::*;
use std::{
    fs,
    path::PathBuf,
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
};

fn fixture(name: &str) -> String {
    fs::read_to_string(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("tests/fixtures")
            .join(name),
    )
    .unwrap()
}

fn expected() -> Vec<Notice> {
    serde_json::from_str(&fixture("expected-notices.json")).unwrap()
}

#[test]
fn all_120_real_notices_match_node_fields_and_order() {
    let mut actual = Vec::new();
    let mut seen = HashSet::new();
    for page in 1..=12 {
        append_page(
            &mut actual,
            &mut seen,
            parse_page(&fixture(&format!("page-{page}.html"))).unwrap(),
        );
    }
    assert_eq!(actual.len(), MAX_NOTICES);
    assert_eq!(actual, expected());
}

#[test]
fn titles_exclude_only_mobile_markers_and_entities_are_decoded() {
    let html = r#"<div class="board_list"><ul><li><a onclick="goDetail('123');"><p class="tit"><span class="mobile">공지</span>  장학금 &amp; 신청 안내 </p></a><div class="info"><span>2026.10.23.</span><span>ignored</span></div></li></ul></div>"#;
    let notices = parse_page(html).unwrap();
    assert_eq!(notices[0].id, "123");
    assert_eq!(notices[0].title, "장학금 & 신청 안내");
    assert_eq!(notices[0].date, "2026.10.23.");
}

#[test]
fn invalid_pages_fail_but_real_empty_boards_remain_empty() {
    assert!(parse_page("<title>에러 페이지</title><div class=board_list></div>").is_err());
    assert!(parse_page("<h1>Service unavailable</h1>").is_err());
    assert!(
        parse_page("<div class=board_list><ul></ul></div>")
            .unwrap()
            .is_empty()
    );
}

#[test]
fn pinned_duplicates_keep_their_first_position_and_results_are_capped() {
    let page = parse_page(&fixture("page-1.html")).unwrap();
    let mut actual = Vec::new();
    let mut seen = HashSet::new();
    append_page(&mut actual, &mut seen, page.clone());
    let first = actual.clone();
    append_page(&mut actual, &mut seen, page);
    assert_eq!(actual, first);
    for index in 0..200 {
        let mut notice = first[0].clone();
        notice.id = format!("fixture-{index}");
        append_page(&mut actual, &mut seen, vec![notice]);
    }
    assert_eq!(actual.len(), MAX_NOTICES);
}

#[test]
fn redirects_cannot_change_origin_path_or_requested_page() {
    let initial = page_url(2).unwrap();
    assert!(checked_redirect(&initial, "?pageIndex=2", 2).is_ok());
    for target in [
        "https://www.dongguk.edu.attacker.test/article/GENERALNOTICES/list?pageIndex=2",
        "https://www.dongguk.edu@127.0.0.1/article/GENERALNOTICES/list?pageIndex=2",
        "http://www.dongguk.edu/article/GENERALNOTICES/list?pageIndex=2",
        "https://www.dongguk.edu:444/article/GENERALNOTICES/list?pageIndex=2",
        "/article/GENERALNOTICES/detail/123",
        "?pageIndex=3",
        "?pageIndex=2#other",
    ] {
        assert!(checked_redirect(&initial, target, 2).is_err(), "{target}");
    }
}

#[tokio::test]
async fn required_page_errors_fail_and_unused_prefetch_errors_do_not() {
    assert!(
        fetch_notices_from(|_| async { Err("Fixture HTTP 503".into()) })
            .await
            .is_err()
    );
    let page = parse_page(&fixture("page-1.html")).unwrap();
    let empty_then_error = fetch_notices_from(|index| {
        let page = page.clone();
        async move {
            if index == 1 {
                Ok(page)
            } else if index == 2 {
                Ok(vec![])
            } else {
                Err("unused".into())
            }
        }
    })
    .await
    .unwrap();
    let mut unique = Vec::new();
    append_page(&mut unique, &mut HashSet::new(), page);
    assert_eq!(empty_then_error, unique);
}

#[tokio::test]
async fn requests_are_bounded_to_three_and_consumed_in_board_order() {
    let active = Arc::new(AtomicUsize::new(0));
    let maximum = Arc::new(AtomicUsize::new(0));
    let actual = fetch_notices_from(|index| {
        let active = active.clone();
        let maximum = maximum.clone();
        async move {
            maximum.fetch_max(active.fetch_add(1, Ordering::SeqCst) + 1, Ordering::SeqCst);
            tokio::time::sleep(Duration::from_millis((4 - index % 3) as u64)).await;
            active.fetch_sub(1, Ordering::SeqCst);
            parse_page(&fixture(&format!("page-{index}.html")))
        }
    })
    .await
    .unwrap();
    assert_eq!(maximum.load(Ordering::SeqCst), CONCURRENCY);
    assert_eq!(actual, expected());
}

#[tokio::test]
async fn http_errors_and_declared_or_chunked_oversize_bodies_fail() {
    let response = axum::http::Response::builder()
        .status(503)
        .body("Unavailable")
        .unwrap();
    assert!(read_html(response.into()).await.is_err());
    let declared = axum::http::Response::builder()
        .header("content-length", MAX_PAGE_BYTES + 1)
        .body("small")
        .unwrap();
    assert!(read_html(declared.into()).await.is_err());
    let chunks = stream::iter([
        Ok::<_, std::io::Error>(vec![b'a'; 512]),
        Ok(vec![b'a'; MAX_PAGE_BYTES]),
    ]);
    let streamed = axum::http::Response::new(reqwest::Body::wrap_stream(chunks));
    assert!(read_html(streamed.into()).await.is_err());
}

#[tokio::test]
async fn response_contract_exposes_rust_and_keeps_errors_uncached() {
    let success = notice_response(Ok(expected()));
    assert_eq!(success.status(), StatusCode::OK);
    assert_eq!(success.headers()["x-notice-backend"], "rust");
    let bytes = axum::body::to_bytes(success.into_body(), 1024 * 1024)
        .await
        .unwrap();
    let payload: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(payload["count"], 120);
    assert!(payload["latestNotice"].is_null());
    let failure = notice_response(Err("Fixture failure".into()));
    assert_eq!(failure.status(), StatusCode::BAD_GATEWAY);
    assert_eq!(failure.headers()[header::CACHE_CONTROL], "no-store");
}
