# 커스텀 컨트롤과 첨부파일 표시

2026-10-26. [Figma에서 제작한 컴포넌트](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=94-1353)를 사이트에 적용했다. 원본·내보내기·노드와 변수 기록은 [에셋 제작 기록](evidence/custom-assets-20261026/README_KO.md)에 있다.

## 화면 변경

- 새로고침·종·언어·접기·문서·다운로드·일정·원문·뒤로·해·달·시스템·체크·닫기·식단·첨부·정보·경고 아이콘 18종을 같은 1.65px 선으로 제작했다. SVG alpha mask에 `currentColor`를 적용해 라이트·다크·선택 색을 공유한다. 교체된 라이트/다크 중복 SVG와 미사용 lucide 의존성은 제거했다.
- 테마, 언어, 공지 분류, 모바일 식당 선택에 공통 `CustomSelect`를 사용한다. 트리거와 옵션은 최소 44px이고, 선택과 포커스를 따로 표시한다. 팝오버는 화면 경계 안에 배치한다.
- 선택창은 방향키·Home/End·문자 검색으로 탐색하며, Enter/Space 또는 Tab으로 확정한다. Escape는 탐색을 취소한다. [WAI select-only combobox 예제](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/)의 초점·선택 분리와 키보드 동작을 참고했다.
- 알림 오류의 기본 `alert` 3곳은 사이트 경고 배너와 닫기 버튼으로 옮겼다.
- 목록은 확인된 공지에 종이클립과 `첨부` 배지를 표시한다. 이미 읽은 파일 개수는 카테고리+공지 ID별로 유지한다. 상세 상단의 `첨부파일 N개` 버튼은 하단 파일 제목으로 초점을 옮기고 스크롤한다. 동작 줄임 설정에서는 즉시 이동한다.
- 한국어·영어·일본어·중국어·베트남어 문구와 기존 글꼴을 유지했다. 알림용 아이콘은 정상 192px PNG, 배지는 72px 투명 흰색 PNG, favicon은 16/32px PNG를 담은 ICO로 정리했다. 모두 Figma에서 내보낸 픽셀을 그대로 사용했다.

## 첨부 정보의 근거

Node와 Rust 목록 파서는 공식 목록의 `.etc > .file[title="첨부파일 있음"]` 또는 입찰 목록의 `td.td_file > .has_file[title="첨부파일 있음"]`를 읽는다. 양성 표식이 있으면 `hasAttachment: true`를 반환한다. 표식이 없으면 필드를 생략하며 첨부 없음으로 단정하지 않는다. 파일 개수는 실제 상세 응답의 `attachments`에서만 표시한다.

목록에서 공지마다 상세를 추가로 요청하지 않는다. 공통 fixture는 표식 있음·없음·유사 클래스·잘못된 위치를 구분하고, Node 테스트는 파일 표시를 얻는 데 목록 요청 1회만 사용하는지 확인한다. 기존 120개 실제 공지 fixture에서는 양성 표식 40개가 추출된다. 현재 운영 일반 목록은 120개 중 42개, 입찰 목록은 120개 중 117개에서 표식을 확인했다. 이 수치는 확인 시점의 데이터다.

## 검증과 배포

- Node 테스트 68개, Rust 테스트 13개, 빌드된 API 통합 검사 8개 통과. ESLint·Next.js 빌드·Rust fmt/clippy 통과.
- 로컬 브라우저: 일반 목록 120개/배지 42개, 첫 공지 파일 1개와 상단 표시, 파일 영역 초점 이동을 확인했다. 320px의 헤더 컨트롤 4개는 모두 44×44px이며 메뉴와 본문에 가로 넘침이 없었다. 베트남어 동작 줄바꿈, 일본어 Yu Gothic, 테마 탐색 취소·선택·Tab 이동, 10개 분류의 Home/End/문자 검색, 식당 변경도 확인했다.
- 준비 배포에서 일반 목록·실제 첨부 다운로드·SVG 18개·PNG 2개·favicon 등 HTTP 검사 25개와 브라우저 렌더를 확인했다. [HTTP 증거](evidence/custom-assets-20261026/staged-http.json), [브라우저 증거](evidence/custom-assets-20261026/browser-qa.json).
- 같은 빌드를 운영 별칭으로 승격한 뒤에도 [HTTP 검사 25개](evidence/custom-assets-20261026/production-http.json)를 통과했다. 운영 모바일 320px에서 네 개 헤더 컨트롤의 44px 조작 영역, 팝오버 경계, 파일 1개 표시와 첨부 제목 초점 이동을 확인했다. 콘솔 오류는 0개였다.
- UI 배포: `dpl_FBVG4GZHcoHcmgfWMDWs6Ry3pkMw`, 소스 `31f50bc6d24cc8ead80efd6eca3bce4f837fab41`, 프로젝트 `dongguk-notice-service`, 팀 `team_0clUjTbkxpD7Bdmlx4QyXqin`.
- Rust 배포: `dpl_A44Jo8PNNeqWJiKGCYfr3ypkFRNr`, 소스 `e85dd84d05941d579e24cc4a12c0b0525efaff77`, 프로젝트 `dongguk-notice-api`. 운영 별칭과 `x-notice-backend: rust`를 확인했다.

이번 확인은 디지털 에셋·HTTP·데스크톱 브라우저의 키보드 및 화면 크기 검사다. 실제 VoiceOver·모바일 터치 검증은 별도다. 경고 배너의 브라우저 권한 실패 경로는 코드와 빌드 검사 범위이며, 이번 작업에서 추가 알림을 발송하지 않았다. 기존 대학 심볼의 Next Image 치수 경고는 남아 있고, 확인한 화면의 콘솔 오류는 없었다.
