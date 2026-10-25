# 동국공지 리뉴얼 디자인

2026-10-25. Figma에서 화면을 먼저 구성한 뒤 실제 사이트에 적용한다.

[Figma — 동국공지 리뉴얼](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=6-82), 고기범's team.

## 화면과 동작

| 화면 | 크기 | Figma |
|---|---|---|
| 데스크톱 | 1440 × 1024 | [목록과 본문](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=6-82) |
| 태블릿 | 834 × 1194 | [좁은 목록과 본문](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=6-224) |
| 휴대폰 목록 | 390 × 844 | [목록](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=6-366) |
| 휴대폰 본문 | 390 × 844 | [본문과 목록 복귀](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=6-453) |
| 언어 견본 | 1440 × 951 | [5개 언어](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=5-2) |

목록의 날짜와 공지 제목을 먼저 읽고 선택한 공지를 바로 확인한다. 휴대폰은 한 화면에 한 작업을 둔다. 모바일 프로토타입은 두 번째 공지를 누르면 본문으로 이동하고, ‘목록’을 누르면 돌아온다. Figma의 본문·첨부파일 예시는 화면 설계를 위한 가상 문구이며 실제 모집 공고를 검증한 자료가 아니다. 사이트는 기존 API의 실제 데이터를 계속 사용한다.

## 시각 기준

흰 배경, 검정 본문, 회색 보조 정보, 얇은 구분선을 기본으로 삼는다. 작은 동국대 심볼과 선택된 공지의 주황색 표시를 남긴다. 주황색 장식은 `#F38D00`, 작은 강조 글씨는 흰색 배경에서 대비 약 5.38:1인 `#9F5900`을 사용한다. 공지 탐색과 읽기에 필요하지 않은 배너·대형 카드·장식 패턴은 넣지 않는다.

OneThing에서의 한 가지 행동 집중, Embedded Swift Template에서의 예측 가능한 도구 흐름, BeforeON에서의 상태와 출처 구분, 대피도 작업에서의 정보 위계가 이번 디자인 판단의 기준이다. 경력 설명은 제품 화면에 넣지 않는다.

행은 날짜와 제목을 가진 편집 가능한 컴포넌트이며 넓이·선택 상태별 변형을 둔다. 동작은 아이콘을 교체하는 Action 컴포넌트로 구성했다. 화면은 Auto Layout, 변수, 텍스트 스타일을 사용한다. 전체 화면 PNG를 붙여 놓은 시안이 아니다.

## 언어와 글꼴

| UI 언어 | 웹 우선 글꼴 | Figma 표시 |
|---|---|---|
| 한국어 | Pretendard | Pretendard |
| 영어 | Pretendard | Pretendard |
| 일본어 | Yu Gothic | Noto Sans JP |
| 중국어 간체 | Noto Sans SC | Noto Sans SC |
| 베트남어 | Pretendard | Pretendard |

Yu Gothic은 현재 Figma 글꼴 환경에 없어 Noto Sans JP로 미리 본다. 사이트에서는 Yu Gothic을 우선하고 없을 때 Noto Sans JP로 대체한다. 공지 제목·본문·첨부파일 이름은 한국어 원문과 Pretendard를 유지한다. UI 언어 선택이 공지 번역을 뜻하지 않는다.

Pretendard 베트남어 검사에서는 사용 문구와 관련 유니코드의 cmap 누락이 없었다. 이 결과만으로 모든 브라우저의 실제 글꼴 다운로드·조합·표시를 보증하지 않는다. [글리프 검사 기록](evidence/pretendard-vietnamese-coverage.json).

## Figma 확인 기록

네 화면과 언어 패널에서 편집 가능한 텍스트 111개를 확인했다. 사용하는 글꼴을 로드한 뒤 누락 글꼴과 높이 10px 미만의 텍스트는 없었다. 데스크톱·태블릿·휴대폰 목록·본문의 렌더를 육안 확인했고 모바일 이동을 연결했다. 이 확인은 Figma 시안에 대한 것으로 실제 사이트의 반응형·키보드·API 동작 검증과 구분한다.

최종 데스크톱 렌더: [figma-desktop.png](evidence/figma-desktop.png). 언어 견본: [figma-typography.png](evidence/figma-typography.png).
