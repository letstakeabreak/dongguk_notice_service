# Rust 전환 검토와 적용 상태

확인일: 2026-10-25. 읽기 전용 공지 목록을 Rust로 구현·배포해 운영에 연결했다. 상세·첨부·식단·구독·푸시는 기존 Node.js 경로를 유지한다. 2026-10-26 Node.js의 단일 테스트 알림은 Mac Chrome 한 환경의 수신·공지 열림을 사용자 보고로 확인했다.

## 현재 적용한 범위

Next.js 16 / React 19 화면과 다섯 언어 UI·Service Worker를 유지하고, 운영 `/api/scrape` 목록만 별도 Rust 프로젝트의 `/api/notices`로 연결했다. 로컬 `next dev`는 Node.js 목록 경로를 사용한다. 추가 다크 모드·모션·동작 UI의 배포는 별도 기록 대상이다.

일반·학사·입시·장학·입찰·국제교류·유학생·학술·안전·행사 10개 분류를 지원한다. 운영 프런트 준비 배포를 통해 각 목록의 `x-notice-backend:rust`와 상세 응답을 확인한 같은 배포를 승격했다. 분류별 최근 최대 120개이며 안전은 45개였다. 잘못되거나 중복된 분류는 400으로 거부한다. [10개 분류 검사](evidence/notification-stage-20261025/categories-http.json), [승격](evidence/notification-stage-20261025/production-promotion.json)

2026-10-26 `dpl_A44Jo8PNNeqWJiKGCYfr3ypkFRNr`(소스 `e85dd84`)에 공식 목록의 첨부 양성 표식을 `hasAttachment: true`로 전달하는 필드를 추가했다. 미확인 행은 필드를 생략한다. 공지별 상세 요청 없이 파싱하며, Node와 같은 fixture 및 Rust 13개 검사와 실제 운영 응답을 확인했다. [첨부 표시 계약과 검증](CUSTOM_CONTROLS_20261026_KO.md).

| 운영 경로 | 현재 런타임 |
|---|---|
| `/api/scrape` 목록, 10개 분류 | 독립 Vercel Rust API, `vercel_runtime` v2 / Axum |
| `/api/scrape/:id` 상세·HTML 정제 | Next.js / Node.js |
| `/api/attachment`, `/api/meals` | Next.js / Node.js |
| `/api/subscribe`, `/api/notify`, `PushService` | Next.js / Node.js + Upstash Redis. 푸시는 일반공지 전용이며 알림 확인의 원본 수집도 Node.js |

아래 표는 아직 옮기지 않은 경로의 기술 후보를 포함한다. 이 표 전체가 구현됐다는 뜻은 아니다.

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

실제 운영은 Next.js 프로젝트 `dongguk-notice-service`와 Rust 프로젝트 `dongguk-notice-api`를 분리했다. production의 정확한 `/api/scrape`만 `beforeFiles` rewrite로 공개 Rust API에 연결하며 query의 분류를 전달한다. 두 런타임 모두 서울 `icn1` 함수 배포를 확인했다. 같은 프로젝트에서 Next.js와 Rust를 자동 감지하거나 컨테이너로 구성하는 방식은 이번에 사용·검증하지 않았다. [초기 Rust 독립 검증](evidence/rust-deployment-20261025/README_KO.md)

첨부 프록시는 현재 최대 25MiB를 허용한다. Vercel의 일반 함수 응답 제한은 4.5MB이며 스트리밍 응답에는 해당 제한의 예외가 있으므로, Rust에서도 전체 파일을 메모리에 모으지 않고 스트리밍하는 경로를 배포 후 검증해야 한다.

## 단계와 보류 사항

1. 완료: 읽기 전용 목록의 기존 JSON·120개 일반공지 ID 동등성과 실제 10개 분류 응답을 확인했다.
2. 유지: 상세 HTML 정제·첨부 스트리밍·식단은 Node.js다. 실제 XLSX/PDF와 오류 첨부 502는 운영 경로에서 확인했지만 Rust로 옮겼다는 뜻은 아니다.
3. 별도 구현: 구독·대기열·구독별 완료 기록은 Node.js에서 Upstash로 영속화했다. VAPID와 GitHub Actions 30분 크론 연결 후 구독 0개·발송 0개의 수동 실행이 성공했다. 이어 단일 테스트 알림의 수신·공지 열림은 Mac Chrome 사용자가 확인했다. Rust 푸시 이전, 자동 기기 시험·다른 브라우저·모바일·실제 새 공지의 연속 발송은 검증하지 않았다. [운영 크론](evidence/notification-stage-20261025/github-cron.json), [사용자 확인](evidence/notification-stage-20261025/single-device-test.json)

**영속 저장의 약관 대기는 해소됐으며 실제 Upstash 연결과 상태 유지 검증을 완료했다.** 여러 신규 공지 감지·실패 공지 회전·완료 대상 제외를 적용했지만, 최근 120개 밖의 공지 복구나 발송 수락 직후 기록 전 종료에 따른 중복까지 해결했다고 주장하지 않는다. 언어 변경만으로 상태 유지가 해결되는 것이 아니므로 이 경로는 Node.js에 그대로 둔다.

대학 서버의 응답 대기가 수집 시간에 영향을 주므로 Rust 전환만으로 속도 향상을 보장할 수 없다. 런타임 Beta 운영, Rust 빌드와 배포 구성, 기존 동작의 동등성 검증 비용을 함께 고려해야 한다.

## 확인한 1차 출처

- [Vercel Rust 런타임](https://vercel.com/docs/functions/runtimes/rust): 지원 상태와 구성.
- [Vercel 네이티브 Rust 지원 발표](https://vercel.com/changelog/rust-runtime-now-in-public-beta-for-vercel-functions): HTTP 응답 스트리밍과 관측 기능.
- [Vercel Axum 템플릿](https://vercel.com/templates/template/rust-axum), [Services](https://vercel.com/docs/services), [컨테이너 런타임](https://vercel.com/docs/functions/runtimes/container): 배포 후보.
- [Vercel 응답 크기와 스트리밍 예외](https://vercel.com/kb/guide/how-to-bypass-vercel-body-size-limit-serverless-functions).
- 라이브러리 공식 API 문서: [Axum](https://docs.rs/axum/latest/axum/), [reqwest](https://docs.rs/reqwest/latest/reqwest/), [scraper](https://docs.rs/scraper/latest/scraper/), [ammonia](https://docs.rs/ammonia/latest/ammonia/), [web-push](https://docs.rs/web-push/latest/web_push/).
