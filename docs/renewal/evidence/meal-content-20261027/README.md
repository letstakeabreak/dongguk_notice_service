# 식단 시간과 강조 표시 검증

2026-10-27. Figma 시안을 먼저 만든 뒤 기존 식단 화면에 반영했다.

## 변경

- `src/lib/MealContent.ts`의 `parseMealContent()`가 원문을 소제목·운영시간·휴게시간·주문 마감·판매 안내·일반 메뉴 행으로 해석한다. 날짜, 식당명, 메뉴명, 시간 값을 고정하지 않는다.
- 원래 메뉴 순서를 유지하므로 1층의 11시·12시 시작 시간이 각 메뉴 바로 앞에 남는다. 메타데이터에만 있는 D-flex 시간은 보충하고 이미 본문에 있는 시간은 중복 표시하지 않는다.
- `parseMealEmphasis()`가 균형 맞는 별표를 텍스트 토큰으로 분리한다. React의 `strong`/`em`으로 렌더링하며 원문 HTML을 실행하지 않는다. 실제 원문 `****솥밥****`은 소제목, `*자율배식*`은 강조, `**12시부터 한정판매`는 판매 안내로 표시한다. 음식 연결자 `날치알김치볶음밥*요구르트`는 그대로 둔다.
- 메뉴와 가격의 원래 인덱스를 보존한다. 원문 API의 `items`, `hours`, `itemPrices`는 바꾸지 않는다. 알 수 없는 시간·별표 형식은 임의 삭제하지 않고 원문을 표시한다.
- 시간 라벨은 기존 5개 UI 언어로 제공한다. 원문 메뉴와 안내 값은 한국어를 유지한다. CSS subgrid로 같은 목록의 시간 값 열을 맞추고 기존 82px 가격 열을 유지한다.

## 확인

- `npm test`: 145개 통과. 새 콘텐츠 테스트 11개는 실제 fixture의 시간/메뉴 관계, 메타 중복, D-flex 시간, 가격 인덱스, 새 시간 값, 모호한 별표, 같은 행의 음식 연결자와 강조, HTML 문자열 보존을 검사한다.
- `npm run test:routes`: 빌드된 API 경로 테스트 10개 통과.
- 변경한 TypeScript/TSX와 새 테스트의 ESLint, `npm run build` 통과.
- 로컬 브라우저에서 상록원 1층 소제목과 6개 시간 행, 2층 자율배식의 실제 `em`/600 굵기, 3층 판매 안내의 실제 `strong`, D-flex 운영시간과 주문 마감을 확인했다.
- 320px dark 한국어/베트남어에서 가로 넘침이 없고 가격 열 82px을 유지했다. 베트남어 운영/휴게시간 값의 x 좌표는 동일하다. 측정값은 `browser-local.json`에 있다.
- `source-checks.json`: 동일한 2026-10-27 원문에 대해 로컬·배포용 빌드·최종 운영본의 식당/메뉴/가격/시간/원산지 전체가 기존 운영본 `source-baseline.json`과 일치한다.

## 배포

- 코드 커밋 `98d8842164f50ae7d1357ae23f1b2d8caa3fc876`을 `codex/renewal-baseline`과 `main`에 push했다.
- CLI 배포용 빌드 `dpl_8PZYLqX7gTjNeSQiyW3dMQ7vB2DN`에서 원문 데이터 일치를 확인했다.
- 같은 커밋의 Git `main` 배포 `dpl_EDw86aPNx3t2qhVeZKNRfQjkU4mb`이 `READY`이며 [운영 사이트](https://dongguk-notice-service.vercel.app/?view=meals)에 연결됨을 Vercel API로 확인했다. 상세 식별자는 `deployment.json`에 있다.
- 운영 브라우저에서 상록원 1층의 소제목·시간 순서·17개 가격, 2층 실제 강조와 음식 연결자, 3층 한정판매 안내, D-flex 운영시간과 주문 마감을 확인했다. 결과와 데스크톱 화면은 `browser-production.json`, `production-first-desktop.jpg`에 기록했다.

Figma: [시간·강조 비교 보드](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=115-1590). 구체적 시안 수치와 편집 레이어 검증은 `UI_KO.md`에 기록했다.

실제 메뉴·시간이 바뀌는 다음 게시 주기는 아직 관찰하지 않았다. 변동 입력에 대한 자동 테스트와 현재 공식 데이터의 표시를 검증한 결과다.
