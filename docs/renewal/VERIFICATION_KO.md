# 리뉴얼 적용과 검증

2026-10-27 후속: D-flex 날짜별 텍스트와 식단 전용 Redis·정기 갱신을 `dpl_6feGV3zWEEFzoVUBoh5dvFQzrLPD`(소스 `bcfb5f7`)로 반영했다. 단위 125개·API 통합 10개·준비/운영 HTTP 각 13개 및 갱신 작업 실행은 [텍스트 수집 검증](MEAL_TEXT_PIPELINE_20261027_KO.md)에 있다. 남산학사 OCR 인증은 사용자 선택에 따라 보류 중이다.

2026-10-25. Figma 시안을 먼저 적용한 초기 화면 검증과 후속 운영 검증을 구분해 기록한다.
분류·영속 알림과 후속 다크 모드·모션·상단 동작 UI의 운영 승격을 완료했다. Mac Chrome 한 환경의 테스트 알림 수신·공지 열림은 별도의 사용자 보고로 확인했다.

남산학사·D-flex 식단은 `dpl_Bw6WbHChSyDQHQDaKgYR1DFYVUB4`(소스 `d2ca94f`)로 후속 운영 반영했다. 최신 단위 88개·API 통합 9개, 준비/운영 HTTP 각 14개, 두 원본 이미지·PDF와 확대 동작 검증은 [식단 파이프라인 기록](MEAL_PROVIDERS_20261026_KO.md)에 있다.

2026-10-26 후속 커스텀 컨트롤·첨부 표시는 `dpl_FBVG4GZHcoHcmgfWMDWs6Ry3pkMw`로 운영 반영했다. 최신 Node 68개·Rust 13개·API 통합 8개, 준비/운영 HTTP 각 25개와 실제 브라우저 결과는 [후속 검증 기록](CUSTOM_CONTROLS_20261026_KO.md)에 있다. 아래는 직전 테마·상단 동작 UI의 검증 시점이다.

## 2026-10-26 테마·상단 동작 UI 최종 검증

최종 운영 배포는 `dpl_FSKo8koFTcWktbqttPnUYQXkP7XG`, 커밋은 `c0e308f998e05980e1a1575f311babf07d20ee46`이다. 준비 배포에서 검사한 production 빌드를 재빌드 없이 승격하고 공개 주소가 같은 ID를 가리키는 것을 확인했다. [배포 기록](evidence/theme-actions-20261025/deployment.json)

- 명령: 단위 테스트 67개, 변경 파일 ESLint, `git diff --check`, TypeScript를 포함한 로컬 빌드와 Vercel 원격 빌드 통과. [테스트](evidence/theme-actions-20261025/tests.log), [빌드](evidence/theme-actions-20261025/build.log)
- API: 준비·공개 주소 HTTP 각 13개 통과. 준비 배포의 10개 분류 목록·상세, 잘못된 분류 3종의 400, 실제 입찰 PDF도 확인했다. [분류](evidence/theme-actions-20261025/staged-categories.json), [운영 HTTP](evidence/theme-actions-20261025/production-http.json)
- 로컬 Chrome: 320/390/834/1440px와 5언어에서 44px 헤더 제어, 동작 줄바꿈, 초점·목록 복귀, 테마 저장/reload, 현재 시스템 Dark 추종을 확인했다. 원문 이미지·첨부와 한국어 경계는 유지했고 이미지 filter는 none이었다. [실측 26개](evidence/theme-actions-20261025/local-browser-qa.json), [추가 감사](GESTALT_APPEARANCE_AUDIT_20261025_KO.md)
- 준비/운영 Chrome: 1440px Dark, 320px VI, 공개 390px Light/Dark를 확인했다. 공개 캘린더 메뉴는 146px 높이이며 하단 y538px로 상세 하단 y779px 안에 있었다. 가로 넘침과 콘솔 오류·경고는 없었다. [준비 브라우저](evidence/theme-actions-20261025/staged-browser.json), [운영 브라우저](evidence/theme-actions-20261025/production-browser.json), [운영 캡처](evidence/theme-actions-20261025/production-mobile-calendar-dark.png)

캘린더의 날짜는 계속 공지 게시일이다. 옵션 위 5언어 안내와 생성되는 Google/.ics description으로 이를 명시했고, 실제 행사일 추출이나 캘린더 앱 저장을 검증한 것으로 표현하지 않는다. 기존 Light SVG 11개에 Figma의 Dark 아이콘 9개를 추가했으며 SunMoon은 기존 lucide-react의 20px 컴포넌트를 사용한다. 로고와 원문 이미지를 반전하지 않는다.

내용 전환은 opacity 150ms이고 reduced-motion은 0ms 분기이다. 실제 OS 모드 변경과 reduced-motion 미디어 실행은 현재 브라우저 제어가 지원하지 않아 미검증이다. 실제 모바일 기기·VoiceOver·200% 텍스트 확대도 별도 검증이 필요하다. 이번 배포 검사는 알림 권한이나 실제 전송을 실행하지 않았으며, 아래 단일 알림의 사용자 보고와 구분한다.

## 후속 운영 검증

- 분류·영속 알림 검증 배포 `dpl_2iqNiWE4xQWsRSSntYapSnFiRYsZ`: 단위 테스트 63개, 빌드한 API 통합 테스트 8개, 로컬·Vercel 원격 프로덕션 빌드 통과 후 승격했다.
- 일반·학사·입시·장학·입찰·국제교류·유학생·학술·안전·행사 10개 분류의 목록·상세를 실제 요청으로 확인했다. 최근 최대 120개 범위이며 안전은 45개, 나머지 9개는 각 120개였다. 잘못되거나 중복된 분류는 400이다. [분류 HTTP](evidence/notification-stage-20261025/categories-http.json)
- 운영 목록의 `x-notice-backend:rust`를 확인했다. 상세·첨부·식단·구독·푸시는 Node.js이며, 일반공지 푸시의 원본 확인도 Node.js 수집기를 사용한다.
- 실제 XLSX·입찰 PDF 다운로드와 잘못된 첨부의 502를 확인했다. 공개 주소 HTTP 검사 13개가 통과했다. [운영 HTTP](evidence/notification-stage-20261025/production-http.json)
- 실제 Upstash의 격리 영역에서 독립 인스턴스 간 구독·대기열·완료 기록·잠금 8개 검사가 통과했다. 실배포 API의 합성 구독 POST·재등록·DELETE도 확인했고 검증 후 구독은 0개였다. [Redis 검사](evidence/notification-persistence-20261025/redis-integration.json), [런타임 연결](evidence/notification-stage-20261025/notification-runtime.json)
- 운영 VAPID와 GitHub 크론 비밀값 연결 후 [수동 크론](https://github.com/letstakeabreak/dongguk_notice_service/actions/runs/40204136523)이 성공했다. 일반공지 전용이며 스케줄은 30분 간격이다. 검증 시 구독·대기·발송은 모두 0건이었다. [크론 결과](evidence/notification-stage-20261025/github-cron.json)
- 2026-10-26 새 운영 구독 1개에 테스트 알림을 한 번만 보냈고 발송 서비스가 수락했다. 사용자가 Mac Chrome에서 **“수신했고 공지도 열림”**이라고 확인했다. 자동 기기 시험이 아닌 한 환경의 사용자 보고다. [단일 구독 확인](evidence/notification-stage-20261025/single-device-test.json)

아래 화면 크기·글꼴·fixture 관찰과 명령 표는 초기 화면 적용 당시의 기록이다. 새 UI 외형의 최종 기기 검증으로 확대하지 않는다.

## 초기 적용 범위

- `src/app/page.tsx`: 공지 목록·선택·상세 요청·언어·알림 상태를 관리한다. 지난 상세 요청을 취소하고 결과 ID를 현재 선택과 대조한다. 빈 목록 응답에서는 모바일 상세 상태를 해제한다.
- `src/components/notice/`: 헤더, 공지 목록, 공통 본문·첨부·일정 동작, 아이콘을 분리했다. 휴대폰에서 내부 본문을 읽고 목록으로 돌아오며 포커스를 복원한다.
- `src/app/globals.css`: Figma의 분할 화면, 타이포그래피, 여백, 구분선과 모바일 전환을 적용했다. 한국어는 어절 단위로 줄을 바꾸고 긴 URL·파일명은 영역 안에서 줄바꿈한다.
- `src/lib/i18n.ts`: 한국어·영어·일본어·중국어 간체·베트남어 UI와 접근성 문구를 제공한다. 공지 원문은 한국어를 유지한다.
- `public/renewal/`: Figma에서 내려받은 SVG 11개를 사용한다. 아이콘은 20px, 펼침 표시는 12px, 학교 심볼은 32px/26px 원본 치수와 방향을 유지한다.

캘린더 동작은 선택한 공지의 제목·게시일·링크를 사용하도록 바꿨다. 행사 일시를 자동으로 추출하는 기능은 아니다. 구독 복원·성공 상태는 켜짐 문구와 모바일 표시점으로 구분한다.

## 초기 화면 적용의 명령 검사

| 검사 | 결과 | 기록 |
|---|---|---|
| `NEXT_TELEMETRY_DISABLED=1 npm run build` | 성공, TypeScript 포함 | [build-renewal.log](evidence/build-renewal.log) |
| `npx eslint src/app/page.tsx src/components/notice/*.tsx src/lib/i18n.ts` | 오류·경고 없음 | [lint-renewal.log](evidence/lint-renewal.log) |
| `npm test` | 기존 단위 테스트 7개 통과 | [unit-tests-renewal.log](evidence/unit-tests-renewal.log) |
| `npm run test:routes` | 기존 라우트 검사 5개 통과(상위 1·하위 4) | [route-tests-renewal.log](evidence/route-tests-renewal.log) |
| `git diff --check` | 통과 | 최종 변경 파일 대상 |

라우트 검사는 잘못된 입력·인증·첨부 URL 제한 등을 검증한다. 이 결과가 실제 공지 수집과 푸시 전달 성공을 뜻하지는 않는다.

## 실제 공지로 확인한 화면

최종 프로덕션 빌드를 로컬 3100 포트에서 실행해 in-app browser로 확인했다.

| 조건 | 관찰 |
|---|---|
| 1440 × 1024 | 목록 501px(구분선 포함), 본문 939px. 가로 문서 폭 1440px |
| 834 × 1194 | 목록 275px(구분선 포함), 본문 559px, 본문 안쪽 폭 495px |
| 390 × 844 | 목록과 본문 전환. 본문 진입 시 제목 포커스, 목록 복귀 시 선택한 행으로 포커스 복원 |
| 320 × 844, 5개 언어 | 문서 가로 폭 320px, 헤더 제어 오른쪽 308px. 겹침·가로 스크롤 없음 |
| 390px, 베트남어 | 전체 언어명과 제어가 영역 안에 표시됨 |
| 언어 전환 | UI의 computed font-family가 요청한 스택과 일치. 원문 `lang=ko`·Pretendard 유지 |
| 정적 SVG | 두 크기의 심볼과 기능 아이콘의 로컬 파일·연결 위치·실제 표시 크기 확인 |
| 최종 프로덕션 페이지 콘솔 | 검사 시점 오류·경고 0건 |

기록: [반응형 관찰](evidence/site-responsive.json), [5개 언어 관찰](evidence/site-locales-320.json), [데스크톱](evidence/site-desktop.png), [태블릿](evidence/site-tablet.png), [모바일 목록](evidence/site-mobile-list.png), [모바일 본문](evidence/site-mobile-detail.png), [320px 베트남어](evidence/site-320-vi.png).

## 제어한 응답으로 확인한 회귀

별도 [UI fixture 프록시](evidence/ui-fixture.cjs)의 두 공지와 첨부파일로 검사했다. SSR·정적 자산은 3100 서버에서 받고, 모든 `/api/*`는 로컬 fixture로 응답하거나 차단한다. 대학 서버와 푸시 서비스로 API를 전달하지 않는다.

- 두 번째 공지는 상세 요청 후 본문과 첨부가 표시됐다.
- 모바일 본문에서 새로고침이 성공·0건을 반환하면 ‘표시할 공지가 없습니다.’가 있는 목록으로 돌아왔다. [관찰](evidence/fixture-empty-mobile.json).
- 이후 정상 2건으로 복구해도 목록을 유지했다. [관찰](evidence/fixture-recovered-mobile.json).
- 목록 HTTP 503에서는 실패 안내와 새로고침 버튼을 표시했다.
- 베트남어 본문·첨부·일정·원문 동작 행이 390px 안에 표시됐다. [화면](evidence/fixture-mobile-vi.png).
- 일정 메뉴에서 Escape를 누르면 닫히고 summary에 포커스가 돌아왔다.

재현은 빌드 후 `npm run start -- -p 3100`, 다른 터미널에서 `node docs/renewal/evidence/ui-fixture.cjs`를 실행하고 3102 포트를 연다. `curl -X POST 'http://127.0.0.1:3102/__fixture?mode=empty'`로 빈 응답, `mode=error`로 503, `mode=normal`로 정상 응답을 선택한 뒤 화면에서 새로고침한다. 테스트 종료 후 프록시는 중지했다.

## 남은 검증 범위

Mac Chrome 한 환경의 단일 알림 수신·공지 열림만 사용자 보고로 확인했다. 다른 브라우저·모바일, 자동 기기 시험, 실제 신규 공지의 연속 크론 발송, 전체 VoiceOver 흐름과 캘린더 앱 저장은 확인하지 않았다. 실제 대학 첨부파일 HTTP 다운로드는 위 후속 검사로 확인했지만 기기의 파일 앱 저장까지 검증한 것은 아니다. 초기 ICS 클릭 검사에서는 브라우저 도구가 다운로드 이벤트를 반환하지 않았다. 후속 단위 검사에서 생성 문자열의 게시일 안내는 확인했으나 실제 파일 저장·앱 가져오기를 검증한 것은 아니다. 글꼴 스택 관찰은 각 글리프를 어느 폰트 파일이 그렸는지까지 증명하지 않는다.

백엔드는 별도 [검증 보고서](BACKEND_REVIEW_KO.md)에 수정 전 진단과 후속 상태를 구분했다. 후속 작업에서 메모리 상태를 Redis로 옮기고 여러 신규 공지 감지·구독별 재시도·크론 비밀값 연결을 적용했다. 한 환경의 사용자 보고를 넘어선 전달 검증과 발송 수락 직후 기록 전 종료에 따른 중복 가능성은 남는다.

`01–04`로 시작하는 초기 화면과 `*-multilingual.*`, `vietnamese-ui-header.png`는 리뉴얼 전 기준 자료다. 초기 화면 적용 결과는 `site-*`, `figma-*`, `*-renewal.log` 기록이며, 후속 운영 결과는 위 배포 ID와 별도 증거를 사용한다.
