# 커스텀 컨트롤과 첨부 표시

2026-10-26. 기능 중심의 기존 화면에 맞춰 Figma에서 먼저 제작한 사이트 전용 UI 에셋이다.

- [Figma 검토 프레임](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=94-1353), `04 Custom controls` 페이지 `94:1135`.
- `figma-controls.png`: 실제 Figma 화면 내보내기. 라이트·다크, 기본·선택·포커스·비활성, 첨부 유무·개수 예시를 포함한다.
- `figma-assets.json`: 노드 ID, 원본 SVG, 변수·스타일 바인딩, 치수, 검사 결과와 파일 해시.

## 에셋 계약

`public/renewal/controls/`에 refresh, bell, globe, chevron, file, download, calendar, external, back, sun, moon, system, check, close, utensils, attachment, info, warning SVG 18개를 저장했다. Figma의 독립 벡터 컴포넌트에서 직접 내보냈으며, 단색 `#111111`만 `currentColor`로 치환했다. 경로와 형태는 내보낸 결과 그대로다. 캔버스는 20×20이며 chevron은 12×12다. 배경 채움 없이 1.65px 둥근 선으로 구성했다.

외부 SVG의 `currentColor`는 문서 색을 상속하지 않으므로, 프론트엔드는 이 파일을 CSS alpha mask로 사용하고 `background-color: currentColor`를 적용한다. 기존 학교 심볼과 연꽃 앱 아이콘 후보는 이 UI 아이콘 세트와 별도로 둔다.

## 컴포넌트 값

| 요소 | 값 |
|---|---|
| 아이콘 버튼·선택 트리거·옵션 | 조작 영역 최소 44px |
| 모서리 | 기존 radius/4 변수, 4px |
| 선택 옵션 | 44px 높이, 상하 8px·좌우 12px, 아이콘 간격 8px |
| 팝오버 | 내부 여백 4px, 경계 1px |
| 선택 상태 | `--selected-bg` 배경, `--accent-text` 텍스트·체크 |
| 포커스 | `--accent-text` 2px 경계 |
| 비활성 | 불투명도 45% |
| 첨부 배지 | 아이콘 16px, 글자 13/20px, 간격 4px, 여백 4px 8px |

기존 Dongguk Notice Light/Dark 변수와 Pretendard 텍스트 스타일을 재사용했다. 아이콘과 선택 강조에 필요한 범위만 가진 alias 변수 2개를 추가했다. 아이콘 18개, 아이콘 버튼 8개, 선택 옵션 8개, 선택 트리거 8개, 첨부 표시 4개를 컴포넌트 변형으로 만들었다. 검토 프레임에는 메인 컴포넌트 대신 인스턴스를 사용했다.

첨부 표시의 예시는 목록에서 확인된 공지에 `첨부`, 상세에는 실제 파일 수인 `첨부파일 3개`를 보여 준다. 미확인 정보를 첨부 없음으로 추정하지 않는다. 목록 예시는 날짜와 배지를 같은 메타 행에 놓고 제목을 아래에 두었다. 상세 배지를 이동 버튼으로 구현할 경우 실제 조작 영역은 44px 이상 확보한다.

## Web Push 배지 후보

`badge-72-candidate.png`는 Figma 컴포넌트 `96:1437`을 네이티브 PNG로 내보낸 72×72 투명 흰색 종 아이콘이다. 네 모서리의 alpha 0, 보이는 픽셀의 흰색 단색을 확인했다. 운영 파일로의 반영은 루트 작업에서 별도로 확인한다.

`notification-icon-192-candidate.png`, `favicon-32-candidate.png`, `favicon-16-candidate.png`는 같은 커스텀 종을 사용한 고정 색상 PNG다. 192px 컴포넌트 `98:1428`을 만들고 32/16px 인스턴스를 비례 축소해 Figma에서 직접 내보냈다. 배경은 `#F6F6F4`, 종은 기존 brand 변수의 `#F38D00`이며 정사각 모서리를 미리 둥글게 자르지 않았다. 세 PNG의 실제 치수·불투명 배경·네 모서리 색상을 검사했다. 노드 ID와 해시는 `native-icon-exports.json`에 있다. 기존 알림 아이콘의 종 모티프를 같은 그림체와 표준 크기로 정리한 에셋이며 연꽃 브랜드 시안 채택과는 별개다.

SVG 18개는 XML·캔버스·투명 배경·단색·래스터/필터/마스크/스크립트 없음 검사를 통과했다. 이 기록은 디자인과 디지털 에셋 검증이며 웹 동작·키보드 조작·운영 배포 검증은 프론트엔드 작업에서 확인한다.
