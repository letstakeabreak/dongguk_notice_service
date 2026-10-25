use dongguk_notice_api::{NoticeClient, router};
use tower::ServiceBuilder;
use vercel_runtime::{Error, axum::VercelLayer};

#[tokio::main]
async fn main() -> Result<(), Error> {
    let app = ServiceBuilder::new()
        .layer(VercelLayer::new())
        .service(router(NoticeClient::new()?));
    vercel_runtime::run(app).await
}
