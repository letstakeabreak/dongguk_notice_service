use dongguk_notice_api::{NoticeClient, NoticeResponse};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let data = NoticeClient::new()?.fetch_notices().await?;
    println!("{}", serde_json::to_string(&NoticeResponse::from(data))?);
    Ok(())
}
