# 남산학사·D-flex 식단 텍스트 추출 조사

확인: 2026-10-27 KST. 연구 산출물만 `/tmp/dongguk-meal-text-research`에 기록했고 서비스 코드는 수정하지 않았다.

## 원본과 최신 상태

공식 목록을 라이브로 확인한 결과 두 공급자 모두 2026-10-26~10-30 주간표가 최신이었다.

- 남산학사: https://dorm.dongguk.edu/article/food/list / https://dorm.dongguk.edu/article/food/detail/216072
- D-flex: https://www.dongguk.edu/article/FOODDFLEX/list / https://www.dongguk.edu/article/FOODDFLEX/detail/26766712

## 실제 파일 검증

| 항목 | 남산학사 | D-flex |
|---|---|---|
| 원본 PDF | 3,001,787 bytes / jsPDF2.5.1 / 1page | 134,291 bytes / Microsoft Excel LTSC / 1page |
| pdftotext 결과 | form-feed 1byte뿐 | 한국어 메뉴·날짜·가격·시간 추출 |
| PDFJS getTextContent | 0 items | 427 items |
| PDFJS 좌표 | 없음 | transform[4],[5],width,height 있음 |
| PDF 내 이미지 | 1017×737 RGB 및 동일크기 알파 마스크 | 텍스트PDF |
| 게시 PNG 대비 추가 해상도 | 없음, PDF 3MB는 원본 RGB 약2196KB+mask732KB | 해당없음 |

남산 PDF를 고해상도로 페이지 렌더해도 새로운 문자 디테일은 생기지 않는다. PDF를 선택했다는 사실만으로 정확한 텍스트 추출이 되는 것은 아니다.

## D-flex: 결정적 추출 가능

`pdfjs-dist/legacy/build/pdf.mjs` getDocument Uint8Array → getPage(1) → getTextContent 실행 성공. 문서 구조에 Table/TR/TD 태그도 있지만 Excel 병합셀 때문에 TR 내 TD 순서가 일관된 열 인덱스가 아니다. 태그 배열에 바로 날짜를 할당하면 안 된다.

권장 최소 규칙:

1. PDF 날짜 헤더를 같은 y좌표의 문자열로 조립하고, 공식 게시물 기간의 모든 날짜와 정확하게 대조한다.
2. 확인한 날짜 헤더 중심 x좌표로 열 경계를 계산한다. 고정 픽셀값을 임의의 다음 문서에 적용하지 않는다.
3. 중식/석식, 일반식A/특별식B, 가격 표시를 앵커로 구역을 확인한다. 메뉴 항목은 해당 구역과 날짜 열에 속한 글자만 행별로 조립한다.
4. 일반식 A/B와 석식의 주간5일 세트가 완전하고 날짜·가격·시간에 모순이 없을 때만 publish한다.
5. 누락/변경된 서식/겹치는 열/원문 밖 날짜 등은 추출 실패로 처리하고 원본표를 제공한다. 원문의 알레르기·원산지 주의문은 원문표에서 확인 가능하게 남긴다.

실제 화요일(2026-10-27) 중식 일반식A: 제육볶음비빔밥 / 멸치육수떡국 / 오징어핫바 / 새송이버섯볶음 / 배추김치. 가격6,500원, 중식11:30~14:00.

출력 파일: dflex-pdfjs.json, dflex-struct.json, dflex-marked.json, dflex-content-groups.json, table.mjs.

## 남산: 무료 서버 OCR 실행 가능, 자동 정확성 보장은 불가

고립된 `/tmp` npm 설치로 tesseract.js7, sharp를 시험했다. Node WASM이라 Linux/Vercel 서버에서 기술적으로 실행 가능한 경로이며 별도 유료 API 키가 필요 없다. 실제 Vercel에서 번들/worker/model 경로 실행은 이 조사에서 확인하지 않았다.

- 한국어+영어 워커 초기화507ms(현재 머신에서 캐시/다운로드 포함 관찰값)
- 전체 PNG2배 확대:2260ms, 평균 confidence86. 표 병합/누락과 깨진 한국어가 많아 일괄 구조화에 부적합했다.
- 셀3배 확대+PSM6:24~50ms/cell, 평균 confidence86~92. 레이아웃은 좋아졌지만 글자 오류가 남았다.
- 한국어 단독4배 확대, Lanczos/nearest, 이진화3종 변형: 미트볼케찹조림·시금치된장나물 등의 오류가 계속됐다.
- macOS Vision도 confidence1.0인 항목에서 메추리알→메주리알 등 오류가 있어 confidence만으로 정답을 보증하지 못했다.

원문 대비 실제 오류 예:

| 원문 | Tesseract 3x 셀 출력 |
|---|---|
| 미트볼케찹조림 | 미트볼케참조림 |
| 시금치된장나물 | 시금치된장나룰 |
| 깍두기 | RE] |
| 금요일 공통 메추리알떡장조림 / 배추김치 / 쥬시쿨 | 해당3줄은 정확 |

권장: OCR을 사용하면 `이미지에서 자동 인식한 식단` 표시와 원본 접근, 날짜/행/가격 검증, 빈 셀 차단, 마지막 성공 주차의 범위를 지키는 저장을 함께 둬야 한다. 일반메뉴 오타를 감추려고 사전 치환하는 방식은 실제 새 메뉴명을 바꿀 수 있어 피한다. 알레르기/원산지 성분을 OCR추정으로 확정 제공하지 않는다. 완전 검수된 현재 주차 데이터는 source content hash에 묶은 검수본으로 저장할 수 있으나, 다음주까지 자동 검수되는 파이프라인의 증거가 되지는 않는다.

## 지속적인 수집 설계

공식 게시판에서 매주 새 문서 링크를 발견하는 것은 고정 이미지 URL 하드코딩보다 지속적인 방법이다. 다만 이용자 요청마다 학교 서버 목록+상세+OCR을 반복하는 동작은 개선해야 한다.

최소안은 정기 작업이 공식 게시물ID/기간 및 첨부파일 hash를 확인 → 새 콘텐츠만 텍스트 추출 → 구조검증 → 주차별 JSON 저장, UI/API는 저장본 반환이다. 학교 응답 실패/서식 변화에는 마지막 정상 자료를 해당 주차 참고자료로만 남기고, 현 주차로 날짜를 바꾸어 표시하지 않는다. hash가 바뀐 수정 게시물을 다시 추출하고, 크론 실행오류·미공개 주차·구조검증 실패를 구분해 기록해야 한다.

학교가 구조화된 공식 API/CSV를 제공한다면 우선 사용하되 이번 공개 페이지 조사에서 그러한 API 제공은 확인하지 못했다. `공개 API가 없다`고 단정하지 않는다.

## 외부 공식 문서

- Mozilla PDFJS Node example: https://github.com/mozilla/pdf.js/blob/master/examples/node/getinfo.mjs
- PDFJS API: https://mozilla.github.io/pdf.js/api/draft/api.js.html
- Tesseract.js scope: https://github.com/naptha/tesseract.js#scope (Node/browser WASM OCR, PDF 자체는 지원하지 않음)
- Tesseract.js API: https://github.com/naptha/tesseract.js/blob/master/docs/api.md (rectangle, output blocks, high-resolution preprocessing)

## 재현

`node research.mjs` : PDFJS 양쪽 items 및 Tesseract kor+eng 전체/셀 확인

`node ocr-variants.mjs` : kor단독4x/이진화 변형 확인

`swift ocr.swift <PNG>` : Apple Vision 참고측정

이 결과는 로컬 파일/공개 원본/로컬 런타임 측정이다. Vercel 배포의 OCR 실행, 향후 주차별 정확성, 실제 모바일 접근성은 별도 검증해야 한다.

### D-flex 이전 주차 추가 검증

공식 이전 게시물 26766627(10-19~23)의 PDF 137,478bytes를 내려받아 PDFJS438items 확인. 현재 주차427items와 page size, weekday labels, lunch/dinner prices and real-period anchorcoordinates가 동일했다. 파일SHA256:818b966f60a3bab0f3fc11b2789c1bd552931f83d0c256e5409b47dc8fd44f3d. 구체 앵커/메뉴행범위/검증 제안은 DFLEX_NOTES.txt에 기록했다.
