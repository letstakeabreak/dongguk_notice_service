# Rust 배포 독립 검증

확인일: 2026-10-25. 배포·승격·도메인 연결·보호 설정은 부모가 수행했고, 이 검증은 조회만 수행했다. 요청 헤더·인증 토큰·보호 우회 비밀값은 기록하지 않았다.

## 확인 결과

- Vercel CLI 65.2.0 `inspect`: 배포 `dpl_3DMmCaS6ig3wEVmMuniR9C7q4acs`, 프로젝트 `dongguk-notice-api`, production / Ready, `api/notices` 함수와 서울 `icn1` 리전 확인. [메타데이터](deployment-inspect.json)
- 지정 배포의 `/api/notices`를 기존 CLI 인증으로 두 번 조회했다. 모두 HTTP 200, `success:true`, `count:120`, `latestNotice:null`, 고유 ID 120개였다.
- Node에서 만든 fixture와 ID·제목·게시일·링크·분류 5개 필드 전체가 일치했다. 이전 운영 Node 응답의 120개 ID 순서도 같았다. [응답 1](response-1.json), [응답 2](response-2.json)

| 요청 | CDN | Age | TTFB | 전체 HTTP 시간 | 크기 |
|---|---|---:|---:|---:|---:|
| 1 | MISS | 0 | 2.750809초 | 2.754194초 | 28,490 bytes |
| 2 | HIT | 2 | 0.376899초 | 0.377271초 | 28,490 bytes |

시간은 curl의 HTTP 계측값이다. CLI 인증 준비 시간을 포함한 전체 프로세스 시간과 구분했다. [원시 검증 기록](read-only-validation.json)

이 결과를 Rust 언어만의 속도 개선으로 해석하면 안 된다. 기존 Node 운영 응답은 미동부 실행·순차 목록·상세 20개 사전 조회·캐시 미적용이었고, 현재 Rust는 서울 실행·제한 병렬·목록 전용·CDN 캐시를 함께 사용한다.

## 공개 주소와 연결

기존 팀 기본 별칭은 무인증 요청에서 302를 반환해 공개 JSON 대상이라고 확인할 수 없었다. 이후 부모가 연결한 [공개 Rust API](https://dongguk-notice-rust-api.vercel.app/api/notices)는 무인증·리다이렉트 미추적 요청에서 HTTP 200과 120개 공지를 반환했다. 후속 응답의 `x-notice-backend:rust`, `x-vercel-cache:STALE`, `age:120`도 확인했다. 보호 설정은 이 검증에서 바꾸지 않았다. [공개 주소 검사](public-alias-access.json), [후속 헤더](public-alias-followup.json)

부모 승인 후 `next.config.ts`에 production 빌드의 정확한 `/api/scrape`만 공개 Rust `/api/notices`로 연결하는 `beforeFiles` rewrite를 추가했다. 로컬 `next dev`는 기존 Node 경로를 사용한다. 상세 `/api/scrape/:id`, 식단, 첨부, 구독, 푸시는 rewrite 대상에 포함하지 않았다. 루트 `vercel.json`에는 `regions:["icn1"]`만 추가했다. 타입 검사와 해당 설정 파일 ESLint는 통과했으며, 통합 빌드·Next 경유의 실제 응답과 배포는 부모가 검증한다.

Next 공식 문서상 일반 배열 rewrite는 기존 파일 경로보다 늦게 평가될 수 있어, 기존 목록 route를 남기는 이번 구성에는 `beforeFiles`가 필요하다. 개발/운영 분기 외의 새 환경변수나 전환 설정은 추가하지 않았다. 외부 rewrite 캐시는 upstream 헤더와 프로젝트 정책의 영향을 받으며, Rust 서비스 자체의 CDN 적중과 프런트의 CDN 적중을 구분해서 확인해야 한다.

근거: [Next rewrites 순서·외부 URL](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites), [Vercel 외부 rewrite와 캐시](https://vercel.com/docs/routing/rewrites), [함수 리전](https://vercel.com/docs/functions/configuring-functions/region).
