# 리뉴얼 적용과 검증

2026-10-25. Figma 시안을 먼저 만든 뒤 로컬 사이트에 적용했다. 배포·푸시 발송은 수행하지 않았다.

## 적용 범위

- `src/app/page.tsx`: 공지 목록·선택·상세 요청·언어·알림 상태를 관리한다. 지난 상세 요청을 취소하고 결과 ID를 현재 선택과 대조한다. 빈 목록 응답에서는 모바일 상세 상태를 해제한다.
- `src/components/notice/`: 헤더, 공지 목록, 공통 본문·첨부·일정 동작, 아이콘을 분리했다. 휴대폰에서 내부 본문을 읽고 목록으로 돌아오며 포커스를 복원한다.
- `src/app/globals.css`: Figma의 분할 화면, 타이포그래피, 여백, 구분선과 모바일 전환을 적용했다. 한국어는 어절 단위로 줄을 바꾸고 긴 URL·파일명은 영역 안에서 줄바꿈한다.
- `src/lib/i18n.ts`: 한국어·영어·일본어·중국어 간체·베트남어 UI와 접근성 문구를 제공한다. 공지 원문은 한국어를 유지한다.
- `public/renewal/`: Figma에서 내려받은 SVG 11개를 사용한다. 아이콘은 20px, 펼침 표시는 12px, 학교 심볼은 32px/26px 원본 치수와 방향을 유지한다.

캘린더 동작은 선택한 공지의 제목·게시일·링크를 사용하도록 바꿨다. 행사 일시를 자동으로 추출하는 기능은 아니다. 구독 복원·성공 상태는 켜짐 문구와 모바일 표시점으로 구분한다.

## 명령 검사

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

실제 기기의 Safari·Chrome, 전체 VoiceOver 흐름, 실제 푸시 구독·전달, 실제 대학 첨부파일 다운로드와 캘린더 앱 저장은 확인하지 않았다. ICS 버튼은 실행했지만 브라우저 도구가 다운로드 이벤트를 반환하지 않아 파일 생성·내용을 검증한 것으로 기록하지 않았다. 글꼴 스택 관찰은 각 글리프를 어느 폰트 파일이 그렸는지까지 증명하지 않는다.

백엔드는 별도 [검증 보고서](BACKEND_REVIEW_KO.md)에 정리했다. 메모리 상태·공지 감지·실패 처리·크론 비밀값 전달 문제가 남아 있다. 코드·운영 설정·비밀값은 이번 화면 적용에서 변경하지 않았다.

`01–04`로 시작하는 초기 화면과 `*-multilingual.*`, `vietnamese-ui-header.png`는 리뉴얼 전 기준 자료다. 이번 적용의 최종 결과는 `site-*`, `figma-*`, `*-renewal.log` 기록을 사용한다.
