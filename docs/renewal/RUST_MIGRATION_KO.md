# Rust 전환 검토

확인일: 2026-10-25. 현재 소스와 공식 문서에 대한 가능성 검토이며, Rust 코드 작성·배포·실제 푸시 전송은 수행하지 않았다.

## 권장 범위

현재 Next.js 16 / React 19 화면을 유지하고 서버 API부터 Rust로 옮길 수 있다. 승인된 반응형 디자인, 다섯 언어 UI, 폰트, 브라우저 Service Worker를 다시 작성할 필요는 없다. 화면까지 Rust로 재작성하는 범위는 이번 가능성 검토의 권장안에 포함하지 않는다.

| 현재 구현 | Rust 전환 후보 |
|---|---|
| `/api/scrape`, `/api/scrape/[id]`, `NoticeScraper.ts` | `reqwest`로 HTTP 요청, `scraper`로 HTML 선택, `serde`로 기존 JSON 응답 유지 |
| `NoticeHtml.ts` | `ammonia`의 사용자 지정 HTML 허용 목록 |
| `/api/attachment`, `RequestSecurity.ts` | HTTP 스트리밍과 기존 URL·리다이렉트·용량·인증 검증 유지 |
| `/api/subscribe`, `/api/notify`, `PushService.ts` | Rust `web-push`와 동일한 구독·VAPID 계약 |
| Next.js API 라우팅 | Axum / Tokio와 Vercel `vercel_runtime` |

후보의 기능은 각 프로젝트 문서에서 확인했다. 이 표는 현재 보안 정책이나 브라우저 호환성이 자동으로 같아진다는 뜻은 아니다. 특히 HTML 정제 허용 목록, HTTP 리다이렉트 정책, 원본 오류 응답을 명시적으로 옮겨 검증해야 한다.

## Vercel 배포

Vercel은 현재 **공식 네이티브 Rust 런타임을 모든 플랜에서 Beta로 제공**한다. 공식 구성은 `Cargo.toml`, `vercel_runtime` v2, `api/*.rs` 핸들러이며 Axum 템플릿도 있다. Rust 때문에 반드시 호스팅을 변경할 필요는 없다.

기존 Next.js와 Rust를 한 프로젝트에 추가했을 때의 자동 감지·라우팅은 실제 배포로 확인하지 않았다. 작은 검증 단계로 별도 Rust API Preview를 만들고 프런트의 `/api` 경로를 연결하거나, Vercel Services로 프런트와 Rust 컨테이너를 구성할 수 있다. 배포 방식과 라우팅은 Preview에서 먼저 확인해야 한다.

첨부 프록시는 현재 최대 25MiB를 허용한다. Vercel의 일반 함수 응답 제한은 4.5MB이며 스트리밍 응답에는 해당 제한의 예외가 있으므로, Rust에서도 전체 파일을 메모리에 모으지 않고 스트리밍하는 경로를 배포 후 검증해야 한다.

## 단계와 보류 사항

1. 읽기 전용 목록·상세 수집부터 이전하고 기존 API 응답, 한국어 원문, HTML 정제와 잘못된 입력의 거부를 비교한다.
2. 오류 응답·첨부 스트리밍을 Preview에서 확인하고 실제 대학 서버 요청 시간과 비용을 측정한다.
3. 사용자 동의 후 구독·알림을 이전하고 통제된 테스트 구독으로 실제 전달을 별도 검증한다.

**영속 저장과 여러 신규 공지를 빠짐없이 처리하는 큐는 사용자가 동의를 미뤄 현재 보류된 작업이다.** 기존 구독 배열과 마지막 공지 ID는 프로세스 메모리에 있다. Rust 전역 변수로 바꾸는 것만으로 재시작·여러 인스턴스 사이의 상태 유지나 재시도가 해결되지는 않는다. 이 문서는 해당 문제를 해결했다거나 지금 DB를 도입하기로 결정했다는 기록이 아니다.

대학 서버의 응답 대기가 수집 시간에 영향을 주므로 Rust 전환만으로 속도 향상을 보장할 수 없다. 런타임 Beta 운영, Rust 빌드와 배포 구성, 기존 동작의 동등성 검증 비용을 함께 고려해야 한다.

## 확인한 1차 출처

- [Vercel Rust 런타임](https://vercel.com/docs/functions/runtimes/rust): 지원 상태와 구성.
- [Vercel 네이티브 Rust 지원 발표](https://vercel.com/changelog/rust-runtime-now-in-public-beta-for-vercel-functions): HTTP 응답 스트리밍과 관측 기능.
- [Vercel Axum 템플릿](https://vercel.com/templates/template/rust-axum), [Services](https://vercel.com/docs/services), [컨테이너 런타임](https://vercel.com/docs/functions/runtimes/container): 배포 후보.
- [Vercel 응답 크기와 스트리밍 예외](https://vercel.com/kb/guide/how-to-bypass-vercel-body-size-limit-serverless-functions).
- 라이브러리 공식 API 문서: [Axum](https://docs.rs/axum/latest/axum/), [reqwest](https://docs.rs/reqwest/latest/reqwest/), [scraper](https://docs.rs/scraper/latest/scraper/), [ammonia](https://docs.rs/ammonia/latest/ammonia/), [web-push](https://docs.rs/web-push/latest/web_push/).
