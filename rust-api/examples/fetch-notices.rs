use dongguk_notice_api::{NOTICE_CATEGORIES, NoticeClient, NoticeResponse};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let key = std::env::args().nth(1).unwrap_or_else(|| "general".into());
    let category = NOTICE_CATEGORIES
        .iter()
        .find(|category| category.key == key)
        .ok_or("Invalid notice category")?;
    let data = NoticeClient::new()?
        .fetch_category_notices(category)
        .await?;
    println!("{}", serde_json::to_string(&NoticeResponse::from(data))?);
    Ok(())
}
