# 남산학사·D-flex 식단 파이프라인

2026-10-27 후속: [날짜별 텍스트·Redis 저장·갱신 기록](MEAL_TEXT_PIPELINE_20261027_KO.md). 아래는 이미지·PDF를 처음 연결한 시점의 기록이며, D-flex의 현재 표시와 수집 캐시는 후속 문서를 기준으로 읽는다.

2026-10-26. 식당 선택의 고정 5항목에서 상록원 3곳, 남산학사, D-flex 식단을 사이트 안에서 확인하도록 연결했다. [Figma 선행 화면](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=102-1136)과 [UI 제작 기록](evidence/meal-providers-20261026/UI_KO.md)을 기준으로 구현했다.

## 원본과 표시 방식

- 남산학사: [공식 주간 식단](https://dorm.dongguk.edu/article/food/list), 검증 게시물 [216072](https://dorm.dongguk.edu/article/food/detail/216072). 적용 기간 2026-10-26~10-30, 게시일 10-22. 원본 PNG 1017×737·89,565바이트와 PDF 3,001,787바이트를 확인했다.
- D-flex: [공식 주간 식단](https://www.dongguk.edu/article/FOODDFLEX/list), 검증 게시물 [26766712](https://www.dongguk.edu/article/FOODDFLEX/detail/26766712). 적용 기간 2026-10-26~10-30, 게시일 10-23. 원본 PNG 1114×791·224,483바이트와 PDF 134,291바이트를 확인했다.

두 게시판은 메뉴 HTML 표 대신 주간 이미지와 PDF를 제공한다. 원본 표의 메뉴·가격·알레르기·원산지·운영시간을 그대로 보존하고, 사이트 안의 확대 창에서 원본 크기로 읽도록 했다. 이미지에 필터를 적용하거나 메뉴를 OCR로 추정하지 않는다. 적용 기간과 게시일을 따로 표시한다.

## 수집·전달 경로

`GET /api/meals?source=sangrok|namsan|dflex&date=YYYY-MM-DD`가 선택한 원본만 조회한다. `source`를 생략하면 기존 상록원 API 동작이다. 잘못된 원본·중복 source/date·유효하지 않은 날짜는 외부 요청 전에 400으로 거부한다.

`WeeklyMealSource.ts`는 각 게시판 목록 1회와 선택한 상세 1회만 읽는다. 첫 페이지의 최대 10개 명시적 주간 게시물에서 요청 날짜를 포함하는 글을 찾고, 없으면 최신 명시 기간의 문서를 반환한다. 상세 ID·제목·기간을 다시 확인한다. 주간표 이미지와 같은 게시물의 PDF만 추출하며 HTML은 UTF-8, 2MiB, 요청당 10초, 리디렉트 없음으로 제한한다.

기간 안이면 `isInSourceWeek: true`이며, 기간 밖이면 `unavailable`로 표시한다. 최신 문서는 기간을 붙인 참고 자료로 남기되 주말 휴무나 해당 날짜의 메뉴를 추정하지 않는다. 게시 기간을 읽지 못하거나 원본이 실패하면 502/no-store다. 명시적 날짜의 주간 응답은 CDN 300초·stale-while-revalidate 60초, 날짜가 생략된 오늘 요청은 자정 경계를 위해 no-store로 처리한다. 상록원은 기존 no-store를 유지한다.

`GET /api/meals/image?source=namsan|dflex&url=...`는 같은 출처의 이미지 프록시다. 원본의 비표준 `image;charset=UTF-8` 대신 실제 PNG/JPEG/WebP signature로 MIME을 결정하고 nosniff를 적용한다. 허용한 HTTPS 호스트·`/cmmn/fileView`·식당별 디렉터리·숫자 파일명·query 3개만 받으며 리디렉트를 거부한다. 4MiB/10초로 제한하고 성공만 300초 캐시한다. 4MiB 제한은 버퍼 응답을 [Vercel의 응답 제한](https://vercel.com/docs/errors/function_response_payload_too_large) 안에 두기 위한 것이다.

PDF는 기존 `/api/attachment`를 사용한다. 남산학사에 추가한 허용 범위는 `dorm.dongguk.edu/cmmn/fileDown.do`, `/dorm/files/article/food/<숫자 ID>/`의 PDF와 정확한 filename/filepath/filerealname query뿐이다. 기존 www/gm 다운로드 규칙은 유지한다.

## 화면과 검증

- 특정 원본이 실패해도 고정 5개 식당 중 다른 곳을 선택할 수 있다. 상록원 층 전환은 현재 응답을 재사용하고, 원본 전환 시 오늘 날짜로 돌아간다. 원본·날짜·새로고침 키와 AbortController로 늦은 응답이 다른 식당의 화면에 섞이지 않게 한다.
- 공식 1~7일 범위만 날짜 선택으로 만들며 상록원 7일과 두 새 식당의 5일을 지원한다. 문구는 5개 언어로 제공하고 식단 이미지·파일명은 원문으로 유지한다.
- 확대 창은 같은 사이트의 native dialog다. Escape·닫기 후 확대 버튼으로 초점이 돌아온다. 320px에서 원본 1114px 표를 가로로 읽을 수 있고 키보드 방향키 이동도 확인했다. 화면 비활성 시 열린 창은 닫힌다.
- 단위 테스트 88개, 빌드한 API 통합 검사 9개, 대상 ESLint·TypeScript·Next.js 빌드를 통과했다. [테스트](evidence/meal-providers-20261026/tests.log), [라우트](evidence/meal-providers-20261026/routes.log), [빌드](evidence/meal-providers-20261026/build.log).
- 로컬과 준비 배포에서 식당 3개 원본, 원본과 byte가 같은 PNG 2개, 실제 PDF 2개, 범위 밖 unavailable, 잘못된 입력·이미지 URL 거부 등 HTTP 각 14개가 통과했다. [준비 HTTP](evidence/meal-providers-20261026/staged-http.json), [실제 브라우저](evidence/meal-providers-20261026/browser-qa.json).
- 운영 승격 뒤에도 [HTTP 14개](evidence/meal-providers-20261026/production-http.json)를 통과했다. 운영 브라우저에서 두 식당의 원본 이미지·게시 기간·PDF 링크와 확대·Escape 닫기를 확인했고 콘솔 오류는 0개였다. [운영 확대 화면](evidence/meal-providers-20261026/production-dflex-expanded.png).

UI·API 배포는 `dpl_Bw6WbHChSyDQHQDaKgYR1DFYVUB4`, 소스 `d2ca94f35335d8c15a8747f046ec3179dbbfd95a`, 대상은 `Miro's projects / dongguk-notice-service`다. 이번 변경은 기존 Next.js/Node.js 식단 경로를 확장하며 Rust 공지 수집기와 알림 발송 경로는 변경하지 않는다.

검증은 공개 원본·HTTP·데스크톱 브라우저의 화면 크기/키보드 수준이다. 실제 모바일 터치·VoiceOver와 이미지 속 메뉴의 텍스트 추출은 검증하지 않았다. 날짜 범위 밖 안내는 단위/API와 Figma로 확인했으며 실제 브라우저는 현재 주간의 정상 경로를 확인했다. 남산 PDF는 최초 단순 연구 요청에서 시간 초과가 있었으나 Referer가 포함된 실제 다운로드 경로에서 정상 수신을 확인했다.
