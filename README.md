# 동국공지

동국대학교 공지 10개 분류의 목록·본문·첨부파일과 서울캠퍼스 상록원·남산학사·D-flex 식단을 보여 주는 독립 서비스입니다.

- 운영 주소: https://dongguk-notice-service.vercel.app
- 화면: Next.js 16.4 / React 19 / TypeScript. 데스크톱·태블릿 분할 화면과 모바일 목록·상세 전환.
- UI 언어: 한국어·영어·일본어·중국어 간체·베트남어. 공지 원문은 한국어 유지.
- 디자인 및 Figma: [디자인 기록](docs/renewal/DESIGN_KO.md)
- 공통 UI 에셋·선택 메뉴·첨부파일 표시: [커스텀 컨트롤 기록](docs/renewal/CUSTOM_CONTROLS_20261026_KO.md)
- 식단 수집·원본 표·확대·PDF: [남산학사·D-flex 파이프라인](docs/renewal/MEAL_PROVIDERS_20261026_KO.md)
- 날짜별 식단 텍스트·저장·정기 갱신: [텍스트 수집 기록](docs/renewal/MEAL_TEXT_PIPELINE_20261027_KO.md). D-flex 텍스트 제공, 남산학사 OCR 연결은 보류 중.
- 상록원 개별 가격·공통 가격 표시와 재사용 파서: [가격 분리 기록](docs/renewal/evidence/sangrok-prices-20261027/UI_KO.md).
- 연꽃 아이콘 후보: [Figma 레이어·Icon Composer 원본·6개 외형](design/lotus-icon-20261026/README_KO.md). 운영 아이콘과 별도로 검토 중.

## 실행과 검증

```sh
npm ci
npm run dev
npm test
npm run build
npm run test:routes
```

공지 수집과 첨부파일은 동국대학교 서버를 읽습니다. `/api/scrape`는 목록,
`/api/scrape/:id`는 본문·첨부를 반환합니다. 원본 장애를 빈 목록 성공으로 처리하지 않습니다.
일반·학사·입시·장학·입찰·국제교류·유학생·학술·안전·행사를 지원하며 분류별 최근 최대 120개를 읽습니다.
2026-10-25 실요청에서 안전은 45개, 나머지 9개 분류는 각 120개를 확인했습니다. 전체 과거 공지 검색은 아닙니다.
운영 목록은 별도 Rust API로 연결하고 상세·첨부·식단·구독·푸시는 Next.js/Node.js에서 처리합니다.
`/api/attachment`는 대학의 HTTPS `/cmmn/fileDown.do`만 허용하고 리다이렉트도 같은 규칙을 적용합니다.
파일 크기·시간 제한과 HTML 오류 응답 검사를 통과한 파일만 다운로드합니다.

## 알림 운영 상태

**운영 VAPID·Redis 저장·GitHub Actions 크론 연결을 완료했습니다.** 구독, 관찰한 공지 ID,
대기열과 구독별 발송 완료 기록을 Upstash에 저장합니다. 최초 실행은 과거 공지를 발송하지 않고
기준만 만들며, 여러 신규 공지를 감지하고 기록된 성공 대상은 일반 재시도에서 건너뜁니다.
미완료 공지를 뒤로 돌려 한 구독의 반복 실패가 뒤쪽 공지까지 계속 막지 않게 합니다.

푸시 범위는 **일반공지(`GENERALNOTICES`)만**입니다. 화면에서 다른 분류를 고르는 동작은
해당 분류의 푸시 구독을 의미하지 않습니다. [운영 크론 검증](docs/renewal/evidence/notification-stage-20261025/github-cron.json)은
구독 0개에서 성공했고 발송도 0건입니다. 이후 새 구독 1개에 테스트 알림을 한 번만 보냈고 발송 서비스가 수락했습니다.
2026-10-26 사용자는 Mac Chrome 한 환경에서 **“수신했고 공지도 열림”**이라고 확인했습니다.
이는 [사용자 보고](docs/renewal/evidence/notification-stage-20261025/single-device-test.json)이며 자동 기기 시험이 아닙니다.
다른 브라우저·모바일과 실제 신규 공지의 연속 크론 발송은 아직 검증하지 않았습니다.
발송 수락 직후 완료 기록 전에 프로세스가 종료되면 중복이 생길 수 있어 정확히 한 번 전달을 보장하지 않습니다.

발송에 필요한 환경변수:

- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`: 브라우저에 제공하는 공개키
- `VAPID_PRIVATE_KEY`: 서버 전용 비밀키
- `VAPID_SUBJECT`: 실제 서비스 연락처 또는 HTTPS 사이트 주소
- `CRON_SECRET`: 16자 이상의 임의 비밀값. Vercel과 GitHub Actions에 같은 값 설정
- `KV_REST_API_URL`, `KV_REST_API_TOKEN`: 서버 전용 Upstash REST 연결

현재 저장소 스케줄은 GitHub Actions의 **30분 간격**입니다.
`/api/notify`는 정확한 `Authorization: Bearer <CRON_SECRET>`만 허용합니다.
비밀값을 소스·브라우저 코드·로그에 기록하지 않습니다.
운영·준비·로컬 저장 키는 `VERCEL_ENV`로 구분합니다. 단일 구독 테스트 스크립트는
`scripts/send-test-notification.mjs`이며 명시적인 구독 ID가 없으면 발송하지 않습니다.

## 배포

Vercel 대상은 `Miro's projects / dongguk-notice-service`입니다.
환경을 확인한 뒤 프로덕션 빌드를 도메인 연결 없이 먼저 배포하고,
실제 목록·첨부·화면을 확인한 같은 빌드를 승격합니다.

```sh
vercel project inspect --non-interactive
vercel deploy --prod --skip-domain
# 위 배포 URL에서 검증 후
vercel promote <verified-deployment-url>
```

[백엔드 기록](docs/renewal/BACKEND_REVIEW_KO.md)은 수정 전 진단과 후속 운영 상태를 구분합니다.
[화면 검증](docs/renewal/VERIFICATION_KO.md)과 후속 배포 기록을 구분해 읽습니다.
분류·알림 배포와 추가 다크 모드·모션·동작 UI의 검증·배포 ID는 [배포 기록](docs/renewal/DEPLOYMENT_20261025_KO.md)에서 구분합니다.
