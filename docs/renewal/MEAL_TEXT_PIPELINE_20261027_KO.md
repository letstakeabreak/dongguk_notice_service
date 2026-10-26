# 날짜별 식단 텍스트와 수집 결과 저장

2026-10-27. [Figma 날짜별 텍스트 화면](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=107-1316)을 먼저 만들고 기존 상록원 식단 섹션을 재사용했다. D-flex는 날짜·끼니·코너·가격·운영시간·메뉴를 텍스트로 표시하고, 원본 주간표를 아래에서 펼칠 수 있다.

## 실제 원본에서 확인한 차이

- D-flex [10월 26~30일](https://www.dongguk.edu/article/FOODDFLEX/detail/26766712), [10월 19~23일](https://www.dongguk.edu/article/FOODDFLEX/detail/26766627) PDF에는 한국어 글자와 좌표가 있다. 실제 두 PDF를 PDF.js로 읽어 각각 5일·15개 식단을 추출하고 메뉴·가격·시간을 대조했다. PDF 태그의 TD 순서는 병합 셀 때문에 날짜 열과 일치하지 않아, 날짜 헤더와 가격·끼니·코너 앵커로 열·행을 검증한다. 날짜 누락·다른 주차·열 경계 넘침·빈 메뉴·미확인 서식은 원본 표로 돌아간다.
- [남산학사 현재 주간표](https://dorm.dongguk.edu/article/food/detail/216072)의 PDF는 1017×737 이미지와 알파 마스크만 포함한다. PDF.js 글자 항목은 0개이고, 게시 PNG보다 높은 해상도가 아니다. 무료 Tesseract와 macOS Vision을 실제 시험했지만 메뉴명 오인식이 남았다. 신뢰도 점수가 높아도 정답을 보증하지 못한다. 상세 재현과 비교는 [원본 조사](evidence/meal-text-20261027/SOURCE_RESEARCH_KO.md)에 남겼다.

남산학사 Google Cloud Vision 연결은 사용자가 결제 연결을 나중으로 미뤘다. 전용 GCP 프로젝트 `dongguk-notice-service`만 준비했으며 활성 결제계정 연결·Vision 활성화·키 발급·실제 OCR 호출은 하지 않았다. 서비스는 `ocr-not-configured` 상태와 원본 표를 제공한다. `MealVision.ts`의 현재 양식 검증과 API 제한은 모의 테스트 수준이며 실제 인식 정확도는 아직 확인하지 않았다.

## 수집·조회 경로

공식 게시판을 원본으로 유지한다. 공개 페이지 조사에서 구조화된 공식 API 제공은 확인하지 못했으며 API가 없다고 단정하지 않는다. 변경 전에는 첫 조회마다 목록과 상세를 다시 요청했지만, 지금은 공급자별로 수집 결과를 기존 Upstash에 저장해 날짜별 조회가 공유한다.

`공식 목록 → 게시물/기간 확인 → PDF 또는 이미지 SHA-256 → 바뀐 파일만 텍스트 추출 → 날짜/표 구조 검증 → 주간 JSON 저장 → 선택 날짜 표시`

- `/api/meals?source=namsan|dflex&date=YYYY-MM-DD`: 식단 전용 Redis namespace에서 주간 결과를 읽는다. 정상 결과는 1시간 신선·7일 보존이며 최신본과 주간별 본문을 분리한다. 처음 읽거나 만료되면 보충 수집한다. 개발에서만 명시적인 메모리 대체를 허용한다. 알림 namespace는 사용하지 않는다.
- 같은 게시물의 PDF/이미지 내용이 수정되면 해시가 달라져 다시 추출한다. 본문이 같으면 추출 결과를 재사용하고 마지막 확인 시각만 갱신한다. 바이트 원본은 Redis에 넣지 않는다.
- 수집 실패 시 마지막 정상 본문·확인 시각과 갱신 지연 상태를 반환한다. 게시 기간 밖 날짜에는 이전 주 메뉴를 그날의 식단으로 표시하지 않는다. 파일이 바뀌어 텍스트 검증이 실패하면 이전 메뉴 대신 새 원본 표를 제공한다.
- 공급자별 120초 분산 lock, 소유권을 확인하는 원자적 저장·해제, 실패 후 1분 재시도 제한으로 중복 작업을 줄인다. 문서는 64KiB, 추출 원본은 4MiB로 제한한다.
- `/api/meals/refresh`는 기존 `CRON_SECRET` 인증을 통과한 요청만 공급자별로 다시 확인한다. 공개 조회에서 강제 갱신을 받을 수 없다. 식단 workflow는 알림 workflow와 별개다.
- Google Vision은 서버 전용 `GOOGLE_CLOUD_VISION_API_KEY`가 있을 때만 사용한다. 향후 연결 시 이미지 내용이 바뀔 때 실행하며, 모든 배포 환경이 같은 Redis의 **UTC 월 20회** 제한을 공유한다. API 재시도는 하지 않고 인식본 안내와 원본 접근을 유지한다. 이 제한은 이 앱의 호출 제한이며 Google 계정 전체의 청구 한도가 아니다.

현재 주간표의 기간은 제목에서 읽으며, 첫 페이지의 최근 후보만 확인한다. 학교가 게시 형식·파일 경로·표 양식을 바꾸면 수집기 보수가 필요하다. Rust 전환만으로 원본 네트워크 지연이나 서식 변경이 해결되는 것은 아니다.

## 검증

- 단위 테스트 125개, 빌드한 API 통합 검사 10개, 대상 ESLint·TypeScript·Next.js 빌드 통과. 실제 PDF 두 주, 날짜/열/가격/시간 누락, 저장 재사용·서버 재시작·갱신 실패·복구·분산 lock·내용 수정·기간 밖 조회·OCR 호출 제한을 포함한다.
- 로컬 HTTP 검사에서 D-flex 메뉴, 날짜 간 같은 저장본 재사용, 남산학사 인증 보류·원본 유지, 기간 밖 빈 식단과 인증·입력 거부를 확인했다. [실행 스크립트](../../scripts/verify-meal-text.mjs)는 해당 주차 원본을 기준으로 고정한 재현 검사다.
- 로컬 브라우저에서 날짜 전환·텍스트 3개 코너·키보드 원본 펼치기·확대 후 Escape/초점 복귀를 확인했다. 320px 베트남어·다크 화면에서 가로 넘침은 없고 남산학사 원본 이미지도 정상 로드했다. [UI 기록](evidence/meal-text-20261027/UI_KO.md).
- 실제 모바일 터치·VoiceOver와 Google Vision 실제 인식 품질은 검증하지 않았다. 앞으로 게시될 모든 주차의 파싱 성공을 보증하지 않는다.

## 운영 반영

소스 `bcfb5f7005462845eb8395f8d7e0f874fd0d3e0f`를 `Miro's projects / dongguk-notice-service`의 운영 환경으로 준비 배포한 뒤, 확인한 `dpl_6feGV3zWEEFzoVUBoh5dvFQzrLPD`를 승격했다. 운영 주소의 배포 ID와 SHA가 일치하고 READY인 것을 확인했다. 로컬·준비·운영 HTTP 검사는 각각 13개 통과했다. 준비 환경에서는 기존 캐시에 없던 이전 주차 PDF도 실제로 추출했다.

운영 브라우저에서도 D-flex의 날짜별 텍스트·3개 코너와 접힌 원본 표를 확인했다. [운영 화면](evidence/meal-text-20261027/production-dflex-text.png), [HTTP 결과](evidence/meal-text-20261027/production-http.json), [브라우저 기록](evidence/meal-text-20261027/browser-qa.json)을 남겼다.

정기 실행이 동작하도록 검증한 소스를 기본 브랜치 `main`에 반영하고 `.github/workflows/meal-refresh.yml`을 등록했다. 스케줄은 매시 17·47분이다. [수동 실행 40363926481](https://github.com/letstakeabreak/dongguk_notice_service/actions/runs/40363926481)에서 두 공급자 모두 Redis 저장·재확인에 성공했다. 최초 확인 40363662701은 새 경로를 운영으로 승격하기 전에 호출해 404로 실패했으며 승격 후 재실행했다. [등록·실행 증거](evidence/meal-text-20261027/github-refresh.json)는 자동 스케줄 등록과 수동 실행 성공을 구분한다. 앞으로의 예약 실행이나 다음 주차 원본까지 관찰한 결과는 아니다.

기술 기준: [PDF.js Node 예제](https://github.com/mozilla/pdf.js/blob/master/examples/node/getinfo.mjs), [Google 문서 인식 응답](https://docs.cloud.google.com/vision/docs/fulltext-annotations), [Upstash REST](https://upstash.com/docs/redis/features/restapi). 원본과 저장 결과의 역할을 분리하고 실패 상태를 보존하는 것이 이번 개선의 핵심이다.
