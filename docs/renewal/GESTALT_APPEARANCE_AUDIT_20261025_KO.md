# 관련 동작의 묶임·테마 전환 추가 감사

2026-10-25 착수, 2026-10-26 KST 기록 완료. 범위는 공지 상세의 일정/원문 동작, 공통 헤더의 테마 선택, 공지·식단의 라이트/다크 및 짧은 내용 전환이다. Product Design audit 절차로 이번 실행에서 저장한 실제 브라우저 화면과 Figma 화면을 직접 열어 대조했다. 기존 [전체 디자인 감사](DESIGN_AUDIT_20261025_KO.md)의 다른 항목을 전면 재평가한 문서는 아니다.

**수정 전에는 같은 공지의 날짜와 동작이 본문을 사이에 두고 멀리 떨어져 있었다. 날짜 아래에 동작을 모으고, 게시일 기준을 명시하고, 테마 선택과 작은 화면 배치를 보완했다. Figma와 새 로컬 구현에서 이번 범위의 차단 결함 없이 확인했다.** 운영 배포 완료나 전체 접근성 준수에 대한 판정은 아니다.

## 사용자 작업과 관찰

1. **공지 선택·읽기 — 기본 구조 양호.** 목록의 날짜·제목이 같은 행에 반복 정렬되고 목록과 상세가 구분된다. 아래는 이번 실행의 localhost:3110 학사 공지다.

![수정 전 데스크톱 학사 공지](evidence/theme-actions-20261025/local-before-desktop.jpg)

2. **원문·일정 찾기 — P2, 발견성 문제.** 1440×1024에서 상세 보이는 영역은 y145~959px인데 일정/원문 동작은 y1936~1980px에 있었다. 게시일의 하단 y283px과 동작 시작 사이에 1653px가 있어 본문·첨부를 지나야 같은 공지의 동작을 찾을 수 있다. [당시 DOM 측정](evidence/theme-actions-20261025/local-before-dom.json). 화면 캡처는 동작이 초기 뷰포트에 보이지 않는다는 근거이며 사용자가 반드시 실패한다는 실험 결과는 아니다.

![수정 전 모바일 학사 상세](evidence/theme-actions-20261025/local-before-mobile.jpg)

3. **날짜·동작 묶음 — 구현 재검증 통과.** 같은 학사 공지·1440px에서 날짜 하단은 y283px 그대로이며 동작은 y1936px에서 y291px로 이동했다. 날짜와 8px 간격이고 본문 시작 y384px 앞에 있다. 두 동작은 왼쪽에서 16px 간격으로 배치했다. 긴 VI/JA 번역은 작은 화면에서 두 줄로 묶여 가로로 넘치지 않는다.

![수정 후 실제 데스크톱 학사 공지](evidence/theme-actions-20261025/local-after-desktop-light.jpg)

4. **다크·작은 화면·메뉴 — 확인한 범위 통과.** 320px VI/JA에서 헤더 제어 4개가 각각 44×44px이며 우측 끝은 x308px이다. 5언어 접근성 이름·옵션을 확인했다. Light/Dark 선택은 reload 후 유지되고, system을 선택하면 현재 기기의 Dark 선호를 따른다. 캘린더는 동작 아래로 열리고 게시일 기준 안내가 있다. 320px에서 KO/JA/zh-CN/VI 메뉴는 146px, EN은 166px 높이이며 최대 하단 y558px로 상세 하단 y771px 안에 있다. Escape 뒤 summary에 초점이 복원된다.

![실제 320px 베트남어 다크 상세](evidence/theme-actions-20261025/local-after-320-vi-detail-dark.jpg)

![게시일 안내와 아래로 여는 실제 캘린더](evidence/theme-actions-20261025/local-after-320-vi-calendar-dark.jpg)

5. **원문·식단·키보드 — 확인한 범위 통과.** 834px에서 원문 공지 이미지가 992×1403 원본으로 완전히 로드됐고 CSS filter는 none이다. 본문·파일 이름의 한국어 경계와 첨부 2개도 유지했다. 320px Dark 식단은 4개 코너와 실제 10/26 메뉴, VI 요일 구분을 유지한다. Tab은 테마→언어, 공지 Enter→h1→다음 Tab은 일정 summary로 이어진다. 모바일 목록 복귀 뒤 선택 행 초점이 복원된다.

![실제 320px 베트남어 다크 식단](evidence/theme-actions-20261025/local-after-meals-320-vi-dark.jpg)

## 원칙별 대조

| 원칙 | 관찰과 판정 | 이번 대응·남은 검증 |
|---|---|---|
| 근접성 | 수정 전 문제 → 이번 범위 보완 확인 | 날짜+동작을 묶고 본문 전 배치. 실제 날짜와 동작 간격 8px 확인 |
| 유사성 | 확인한 범위 양호. 목록·날짜·버튼·식단 코너의 반복된 글자 크기와 정렬이 있음 | 기존 Action 계열·다크 아이콘 유지. 5언어 CSS 폰트 계열과 원문 한국어 경계 확인 |
| 공통 영역 | 부분. 목록/상세와 식단 탐색/메뉴는 경계로 나뉨 | 동작 묶음과 본문 사이 구분선 유지. 불필요한 카드나 배경 박스를 추가하지 않음 |
| 전경과 배경 | Light 선택 배경 차이는 작음. Dark의 글자 대비와 구현 확인 | Dark 기본 배경 대비 16.612/8.267/10.508:1. 원문 이미지 무반전·테마 초점선·선택일 밑줄 확인. 실제 시력·색각 조건은 미확인 |
| 연속성과 상태 구별 | 분류별 목록/상세의 경계와 URL이 있음. 빠른 분류 선택 경합은 실제 재현 후 수정·재검증됨 | 헤더 위치 유지·내용 opacity150ms 계산값 확인. 초점·복귀 통과. reduced-motion0ms는 정적 검토 |

이는 지각 원칙에 비추어 본 설계 판단이다. 게슈탈트의 모든 법칙을 만족한다는 인증이나 이 제품의 인지 효과를 입증한 사용자 실험은 아니다. 공통 영역이 있다는 사실만으로 관련 없는 정보를 같은 박스에 넣는 것도 권장하지 않는다.

## 접근성·동작 확인 범위

테마 제어는 44×44 CSS px, native select와 5언어 접근성 이름으로 설계했다. 시스템을 기본으로 두고 명시적 선택을 저장한다. Apple HIG는 시스템 외관 추종을 권하며 앱별 외관 설정은 피하라고도 안내한다. 이번에는 사용자가 요청한 테마 선택을 제공하되 시스템 기본을 유지하는 웹의 선택으로 기록한다. HIG를 그대로 준수했다는 주장과 구분한다.

150ms opacity 전환과 reduced-motion의 0ms를 사양에 넣었다. W3C의 설명에서 위치·크기·모양을 바꾸지 않는 opacity만의 변화는 SC2.3.3의 motion animation 정의에서 제외된다. 그래도 사용자 선호를 존중해 전환을 끄도록 했다. 실제 보조기술 읽기·200% 텍스트 확대·실물 터치·명암 환경·사용자 테스트는 미검증이다.

기존 캘린더의 게시일 기준은 [전체 감사의 P1 항목](DESIGN_AUDIT_20261025_KO.md)에서 지적했다. 이번에는 5언어 visible note와 접근성 설명, 생성되는 일정 description으로 기준을 명시해 오인 위험을 줄였다. 실제 행사 날짜를 추정하거나 바꿔 주는 기능은 추가하지 않았다. 알림 권한 요청·실제 발송·외부 캘린더 등록은 이 감사에서 실행하지 않았다.

## 근거

- [Palmer (1992), Common region](https://pubmed.ncbi.nlm.nih.gov/1516361/): 원 연구 초록에서 공통 영역과 지각적 묶임을 확인했다.
- [Wagemans et al. (2012), perceptual grouping and figure–ground organization](https://www.elderlab.yorku.ca/wp-content/uploads/2016/12/WagemansPsychBull12.pdf): 연구자 소속 대학의 원 논문 검색 추출로 근접성·묶임 개념을 참고했다. 이번 본문 재열기는 타임아웃이어서 새 전문 독해라고 주장하지 않는다.
- [Apple HIG Dark Mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode): 공식 Markdown 본문에서 시스템 추종, 양쪽 모드의 가독성, 적응형 의미 색상을 확인했다.
- [W3C C39](https://www.w3.org/WAI/WCAG22/Techniques/css/C39.html), [SC2.3.3 이해](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions): 움직임 선호를 반영하는 기법과 기준의 적용 범위를 구분했다.
- 상세 토큰·폰트·노드: [구현 사양](THEME_ACTIONS_SPEC_20261025_KO.md).

## 구현 후 재검증

[실측 JSON](evidence/theme-actions-20261025/local-browser-qa.json)에 26개 검사 기록이 있다. 개발 HMR 시점에 script client-render 오류가 한 번 기록됐으나, 소스 안정 후 하드 새로고침 범위에서는 오류·hydration 오류가 없고 테마 초기화가 정상이다. 기존 Next Image의 university SVG 종횡비 경고는 남는다.

확인한 320/390/834/1440px에서 가로 넘침은 없었다. 실제 OS 선호 변경 중인 상황과 reduced-motion의 media 에뮬레이션은 현재 브라우저 기능이 제공되지 않아 실행하지 못했다. 0ms 분기와 시스템 change listener는 소스로 확인했다. 원래 기기의 현재 Dark 선호를 따라가는 동작은 실측했다. native select는 Tab·초점 표시와 옵션 변경을 확인했지만 OS 팝업의 화살표 선택을 직접 검증한 것은 아니다. 실제 VoiceOver 발화, 200% 텍스트 확대, 실물 기기 검증은 미확인으로 남긴다.

Figma의 [모바일 Light](evidence/theme-actions-20261025/figma-mobile-detail-light.png), [데스크톱 Dark](evidence/theme-actions-20261025/figma-desktop-dark.png), [320px VI](evidence/theme-actions-20261025/figma-320-vi-dark.png), [캘린더](evidence/theme-actions-20261025/figma-calendar-open.png)와 실제 구현 캡처를 같은 검토 입력에서 직접 열어 비교했다. Figma는 예시 콘텐츠이며 원문이 다른 화면에 대해 픽셀 단위 동일성을 주장하지 않았다.
