# 2026-10-25 리뉴얼 배포 기록

대상: **Miro's projects / dongguk-notice-service** (`prj_rckTDgOGtnCHXxnDm1g5OOl2Kb3o`).
운영 주소: https://dongguk-notice-service.vercel.app

## 2026-10-27 날짜별 식단 텍스트·저장·갱신

`dpl_6feGV3zWEEFzoVUBoh5dvFQzrLPD` / 소스 `bcfb5f7005462845eb8395f8d7e0f874fd0d3e0f`를 준비 검증한 뒤 운영으로 승격했다. 기본 브랜치에도 검증 소스를 반영했고 식단 갱신 workflow의 등록과 실제 수동 실행을 확인했다. D-flex는 PDF 글자를 날짜별로 표시하며 남산학사는 OCR 인증 보류로 원본 표를 유지한다. [전체 검증·경계](MEAL_TEXT_PIPELINE_20261027_KO.md).

## 남산학사·D-flex 식단 후속 배포

현재 UI·API는 `dpl_Bw6WbHChSyDQHQDaKgYR1DFYVUB4`(소스 `d2ca94f`)다. 두 식당의 공식 주간표를 사이트 안에서 확대해 보고 PDF를 내려받도록 연결했다. 단위 88개·API 통합 9개, 준비/운영 HTTP 각 14개와 실제 브라우저 확인을 마쳤다. [파이프라인과 검증 기록](MEAL_PROVIDERS_20261026_KO.md). 아래 ID는 이전 배포 단계다.

## 2026-10-26 커스텀 컨트롤·첨부 표시 후속 배포

현재 UI 배포는 `dpl_FBVG4GZHcoHcmgfWMDWs6Ry3pkMw`(소스 `31f50bc`)이고 Rust는 `dpl_A44Jo8PNNeqWJiKGCYfr3ypkFRNr`(소스 `e85dd84`)다. Figma에서 만든 아이콘 18종, 공통 선택창, 첨부 배지·개수·이동을 적용했다. 준비/운영 HTTP 각 25개, Node 68개·Rust 13개·통합 8개 검사와 320px 운영 화면을 확인했다. [후속 변경과 증거](CUSTOM_CONTROLS_20261026_KO.md). 아래 ID는 이전 배포 단계의 기록이다.

## 2026-10-26 테마·상단 동작 UI 운영 승격

- 최종 배포 `dpl_FSKo8koFTcWktbqttPnUYQXkP7XG`, 커밋 `c0e308f998e05980e1a1575f311babf07d20ee46`, production·READY·`icn1`. 준비 배포를 검사한 뒤 MCP로 같은 ID를 승격했고 공개 주소의 배포 조회와 별칭 연결을 확인했다. [배포 메타데이터](evidence/theme-actions-20261025/deployment.json)
- 시스템/라이트/다크 선택과 저장, 5언어의 44px 제어, 150ms opacity 전환을 적용했다. 날짜와 일정·원문 동작을 본문 앞에 묶고, 캘린더 메뉴 및 Google/.ics 설명에 게시일 기준을 명시했다. 실제 행사일을 추출하거나 바꾸는 기능은 아니다. Figma를 먼저 갱신하고 구현했다. [사양](THEME_ACTIONS_SPEC_20261025_KO.md), [실제 화면 감사](GESTALT_APPEARANCE_AUDIT_20261025_KO.md)
- `npm test` 67개, 변경 파일 ESLint, TypeScript를 포함한 로컬 프로덕션 빌드와 Vercel 원격 빌드가 통과했다. [테스트](evidence/theme-actions-20261025/tests.log), [빌드](evidence/theme-actions-20261025/build.log)
- 준비 배포에서 HTTP 13개, 10개 분류의 목록·상세, 잘못된 분류 3종, 실제 입찰 PDF를 확인했다. 공개 운영 주소에서도 HTTP 13개가 통과했고 XLSX 40,282바이트·SHA-256은 이전과 같았다. [준비 HTTP](evidence/theme-actions-20261025/staged-http.json), [분류](evidence/theme-actions-20261025/staged-categories.json), [운영 HTTP](evidence/theme-actions-20261025/production-http.json)
- 운영 Chrome 390px에서 라이트/다크, 상단 동작과 게시일 안내, 메뉴 잘림 없음, 가로 넘침 없음, 콘솔 오류·경고 0건을 확인했다. 검사 후 원래 시스템 설정과 뷰포트를 복원했다. [운영 브라우저](evidence/theme-actions-20261025/production-browser.json), [운영 화면](evidence/theme-actions-20261025/production-mobile-calendar-dark.png)

이번 UI 배포 검증에서는 알림 버튼·권한 요청·인증한 크론·실제 전송을 실행하지 않았다. 아래 단일 알림 수신 기록은 별도의 사용자 승인과 사용자 보고에 근거한다. 실제 reduced-motion 실행과 OS 모드 변경 중의 추종은 미검증이며, 0ms 분기와 변경 리스너는 소스로 확인했다. 현재 OS의 Dark 추종·선택 저장/reload는 브라우저에서 확인했다. 개발 모드의 기존 소수점 로고 높이 경고와 달리, 준비/운영 프로덕션 브라우저 검사에서는 오류·경고가 없었다.

## 변경

- Figma에서 정리한 반응형 화면과 5개 언어 UI를 배포했다.
- 파일명에 쉼표·괄호가 들어간 대학 첨부 링크를 정확히 파싱한다.
- 대학이 HTTP 200으로 보내는 HTML 오류 페이지를 파일로 저장시키지 않고 502로 거부한다.
- 실제 파일은 초기 512바이트 검사 후 스트리밍한다. 최대 25MiB·업스트림 10초 제한을 유지한다.
- 대학 수집 장애를 정상 빈 목록·본문으로 위장하지 않고 오류로 전달한다.
- 알림 클릭 시 해당 공지를 선택한다. 현재 120개 목록에 없는 ID는 안전하게 목록으로 돌아간다.
- 기존 브라우저 구독도 서버에 다시 등록해 성공한 경우에만 켜짐으로 표시한다.
- 잘못된 푸시 JSON, 외부 사이트 클릭 URL, 공지끼리 같은 알림 태그로 덮이는 문제를 보완한다.
- 일시 발송 실패를 집계하고 503으로 응답한다. 404/410만 만료 구독으로 제거한다.
- 일반·학사·입시·장학·입찰·국제교류·유학생·학술·안전·행사 10개 분류를 지원한다. 분류별 최근 최대 120개를 읽으며, 검증 시 안전은 45개였다. 전체 과거 공지를 수집한 결과는 아니다.
- 운영 목록은 별도 Rust 수집 API로 연결한다. 상세·첨부·식단·구독·푸시는 Next.js/Node.js에 남아 있다.
- 구독·관찰 기준·대기열·구독별 완료 기록을 Redis에 저장하고 크론 잠금과 실패 공지의 대기열 회전을 적용했다.

## 실행한 검사

- 분류·알림 배포 직전 단위 테스트: 63개 통과. 최초 배포 당시 기록은 28개다.
- 빌드한 Next.js API 통합 테스트: 8개 통과(상위 1개 + 하위 7개).
- Next.js 프로덕션 빌드 및 TypeScript 검사 통과.
- 변경한 프런트·API·수집기·보안·푸시·서비스워커 파일 ESLint 통과.
- `git diff --check` 통과.

초기 증거는 [첫 배포 검증](evidence/deployment-20261025), 분류·알림 후속 검증은 [후속 배포 검증](evidence/notification-stage-20261025)에 구분해 저장한다.
단위 테스트의 푸시 요청은 mock이며, 합성 구독 등록·삭제와 구독 0개의 크론 실행은 실제 기기 전달 증거가 아니다. 이후의 단일 실제 테스트는 아래 사용자 보고로 별도 기록한다.

## 실제 첨부 재현

공지 `26763359`의 `2026년 봄 단과대학(원) 개별 학위수여식, 학위복 대여 일정 및 장소(20260209).xlsx`.

수정 전 파싱 URL은 HTTP 200이지만 318바이트 HTML 오류였다. 수정 URL은 40,282바이트 XLSX이며
SHA-256은 `7ca6b529f3e7cdcb9cd14b608aa3c40612b2595c04889a6e208beb45a9df98fa`다.
라이브 요청 증거는 [원본 검증](evidence/attachments-upstream-observations.json)과 배포 환경 HTTP 검증을 구분한다.
25MiB에 가까운 실제 첨부파일은 내려받지 않았으므로 최대 크기 실환경 검증으로 해석하지 않는다.

## 알림 운영 연결과 남은 검증

Marketplace 약관 동의 후 Upstash를 생성하고 production에 연결했다. 성공한 생성 명령에는
`--plan free --metadata primaryRegion=hnd1 --metadata autoUpgrade=false --metadata eviction=false --metadata prodPack=false`를 지정했다.
이는 생성 요청의 설정 기록이다. 별도 대시보드 청구 프로필이나 비용 0원을 검증한 결과는 아니다.
연결된 DB의 실제 저장·재조회·잠금·대기열·완료 기록 8개 검사를 격리 영역에서 통과했고 검증 키를 삭제했다. [실제 Redis 검증](evidence/notification-persistence-20261025/redis-integration.json)

Vercel production에 VAPID 공개키·비밀키·서비스 HTTPS subject·크론 비밀값을 설정했다.
배포 API로 합성 구독을 등록하고 다른 저장소 인스턴스에서 확인했으며, 재등록 시 중복 0개,
DELETE 후 삭제 유지, 최종 구독 0개를 확인했다. [런타임 연결 검증](evidence/notification-stage-20261025/notification-runtime.json)
이는 실제 브라우저 구독이나 기기 수신 검증과 다르다.

동일한 크론 비밀값을 GitHub Actions에 표준입력으로 등록했다.
[수동 실행 40204136523](https://github.com/letstakeabreak/dongguk_notice_service/actions/runs/40204136523)은
`main`의 검토한 워크플로로 성공했다. API 응답은 `GENERALNOTICES`, 구독 0·대기 0·발송 0이었다.
스케줄은 **GitHub Actions 30분 간격**이며, 화면의 10개 분류와 별개로 **푸시는 일반공지 전용**이다. [크론 증거](evidence/notification-stage-20261025/github-cron.json)

최초 실행은 현재 일반공지 120개를 기준으로 저장하고 과거 공지를 보내지 않는다. 이후 발견한 공지를
원자적으로 대기열에 저장하며 성공한 구독을 기록한다. 30초 작업 예산 이후 다음 배치를 미루고
90초 잠금 임대·함수 `maxDuration:60`을 적용한다. web-push의 10초는 소켓 타임아웃이므로
이를 독립적인 절대 실행 시간 상한으로 설명하지 않는다.
발송 수락 직후 Redis 기록 전 종료에 따른 중복 가능성과 최근 120개 조회 범위는 남는다.
2026-10-26 새 운영 구독이 정확히 1개인 것을 확인하고 해당 구독에 **동국공지 테스트 알림**을 한 번만 보냈다.
발송 서비스가 수락한 뒤 사용자는 Mac Chrome에서 **“수신했고 공지도 열림”**이라고 확인했다.
이는 한 환경의 사용자 보고이며 자동 기기 시험, 다른 브라우저·모바일 또는 실제 신규 공지의 연속 크론 발송 검증은 아니다. [단일 구독 확인](evidence/notification-stage-20261025/single-device-test.json)

Rust의 현재 경계는 [전환 기록](RUST_MIGRATION_KO.md)에 정리했다.

## 분류·영속 알림의 운영 승격

- 배포 ID: `dpl_2iqNiWE4xQWsRSSntYapSnFiRYsZ`. 검증한 production 준비 배포를 재빌드 없이 운영 주소에 승격했다.
- 준비 배포에서 10개 분류의 목록·상세, 잘못된 분류 3종의 400, 실제 입찰 PDF를 확인했다. [분류 검사](evidence/notification-stage-20261025/categories-http.json)
- 공개 운영 주소에서 HTTP 검사 13개를 통과했다. 실제 XLSX 40,282바이트와 SHA-256은 초기 원본과 같았다. [운영 HTTP](evidence/notification-stage-20261025/production-http.json)
- 운영 별칭과 비밀값 동기화의 안전한 메타데이터를 보존했다. 검증 기록에는 비밀값·푸시 endpoint·원시 크론 로그를 저장하지 않았다. [승격 기록](evidence/notification-stage-20261025/production-promotion.json)
- 추가 다크 모드·모션·동작 UI는 이 배포에 포함하지 않았다. 위의 2026-10-26 후속 UI 승격 기록으로 구분한다.

## 초기 배포 및 공개 URL 검증 기록

- 배포 ID: `dpl_8zTM7Tx4TJ9NRLZAQvs2M6F1UkU4`, 상태 READY, production.
- 배포 커밋: `2dde5f833dd6599e432f7462edcace6f3d70f0e0`.
- 소스 브랜치: `codex/renewal-baseline` (원격 푸시 완료). `main`에는 병합하지 않았다.
- Vercel 원격 빌드 성공 후, 보호된 준비 배포에서 HTTP 검사 8개를 통과한 같은 빌드를 운영 도메인에 승격했다.
- 공개 운영 URL에서 인증 없는 HTTP 검사 8개 재통과: 홈·120개 목록·상세·실제 XLSX·잘못된 첨부 502·무인증 notify 401·잘못된 구독 400·신규 SW.
- XLSX는 위 SHA-256과 일치하며 ZIP CRC 오류 없음, `xl/workbook.xml` 존재(17개 항목)를 확인했다.
- 운영 브라우저: 데스크톱 1280px, 모바일 390px 공지 딥링크와 제목 포커스, 목록 복귀와 포커스, 320px 베트남어 UI 가로 넘침 없음.
- 브라우저 콘솔 오류·경고 0개. 배포 ID에 한정한 최근 30분 Vercel error/warning 조회는 결과 0개였다. 이는 해당 조회 시점의 기록이며 장기 모니터링 증거가 아니다.
- 준비 배포 인증은 설치된 CLI 59.16.0에서 SSO 리다이렉트가 발생해 `npx vercel@65.2.0 curl`로 검증했다. Deployment Protection 설정을 변경하지 않았다. 공개 URL 검증은 일반 curl을 사용했다.

[HTTP 검증](evidence/deployment-20261025/production-http.json), [브라우저 관찰](evidence/deployment-20261025/production-browser.json), [운영 화면](evidence/deployment-20261025/production-desktop.png).
