# 동국공지 연꽃 아이콘 레이어

2026-10-26. 사용자가 고른 [08-v2 방향](../../docs/renewal/icon-candidates-campus-20261025/08-v2.png)을 Figma의 편집 가능한 벡터로 다듬고, Icon Composer에서 5개 꽃잎 레이어로 제작했다. 최종 디자인 확정이나 실제 기기 검증 결과는 아니다. 운영 사이트의 아이콘은 이 시안으로 교체하지 않았다.

[외형·크기 비교 페이지](index.html) · [Icon Composer 원본](Dongguk-Lotus.icon/) · [제작·검증 기록](composer-verification.json)

![Icon Composer 기본 외형](lotus-default-1024.png)

## Icon Composer 결과

`Dongguk-Lotus.icon`을 네이티브 앱에서 저장하고 다시 열어, `Lotus · Five petals` 그룹 1개와 SVG 레이어 5개가 유지되는 것을 확인했다. 배경은 저장된 프로젝트의 root fill을 `#F38D00`으로 지정한 뒤 앱에서 다시 열어 확인했다. 래스터를 다시 칠한 결과가 아니다.

앱의 Design Generation 27에서 Individual 모드, Automatic specular, translucency 30%, neutral shadow 50%를 사용했다. Blur와 Refraction은 꺼져 있다. 이 값은 가져오기 후 기본 재질 설정을 유지한 것이다. Default·Dark·Mono 미리보기를 실제 앱에서 확인했고, `Dongguk-Lotus Exports/`에는 Export All로 만든 Default, Dark, Clear Light, Clear Dark, Tinted Light, Tinted Dark PNG 6개가 있다. 모두 1024×1024이며 틴트의 보라색은 앱의 미리보기 색상이다.

네이티브 화면은 `composer-default.png`, `composer-dark.png`, `composer-mono.png`에 보관했다. 한 번 내보낸 뒤 다음 내보내기 창이 진행되지 않는 현상은 저장한 문서를 닫고 다시 열어 해결했다. 결과 PNG 6개의 크기와 해시, 원본 SVG와 패키지 Assets의 일치를 검사했다. 실제 iPhone 설치·홈 화면·Dock 검증은 아직 하지 않았다.

Figma: [03 Lotus icon · 1024 master](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3?node-id=40-1136), 페이지 `40:1135`. 마스터는 배경 1개와 독립 꽃잎 5개를 포함한다. 꽃잎의 전체 폭은 756.93px(73.9%), 높이는 606.01px(59.2%)이며 1024px 정사각 안에서 가운데에 놓았다.

![1024px 벡터 마스터](figma-master-1024.png)

## Icon Composer 가져오기

배경은 `#F38D00` 단색으로 설정하거나 `00-background.svg`를 사용한다. 아래 SVG를 뒤에서 앞으로 순서대로 둔다. **모든 파일은 1024×1024, `viewBox="0 0 1024 1024"`이며 꽃잎 위치를 보존하는 투명 캔버스다.** 개별 꽃잎 경계로 잘라내거나 각 레이어를 다시 중앙 정렬하지 않는다.

| 순서 | SVG | Figma 노드 | 색 |
|---|---|---|---|
| 배경 | `00-background.svg` | `40:1137` | `#F38D00` |
| 1 | `01-back-center.svg` | `40:1138` | 아이보리 `#F8E5D1` |
| 2 | `02-middle-left.svg` | `40:1141` | 연분홍 `#F2B3CA` |
| 3 | `03-middle-right.svg` | `40:1144` | 연분홍 `#F2B3CA` |
| 4 | `04-foreground-left.svg` | `40:1147` | 아이보리 `#FFF5E7` |
| 5 | `05-foreground-right.svg` | `40:1150` | 아이보리 `#FFF5E7` |

`master.svg`는 비교용 전체 벡터다. 레이어별 가져오기에는 5개 개별 SVG를 사용한다. 모두 하나의 path만 가진 단순 벡터이며 꽃잎의 불투명도는 100%다. 질감·잎맥·테두리·그림자·유리 효과는 내장하지 않았다. 물성·빛·그림자는 Icon Composer에서 조정한다. 이 방식은 Apple의 [Icon Composer 제작 문서](https://developer.apple.com/documentation/Xcode/creating-your-app-icon-using-icon-composer)와 [WWDC26 Icon Composer Group Lab](https://developer.apple.com/videos/play/wwdc2026/8012/)에서 설명하는 레이어와 효과 분리에 맞춘 준비물이다.

## 크기 검토

Figma의 마스터와 실제 크기의 인스턴스를 각각 1024/180/120/60/32px로 확인했다. 32px에서도 중심 1개·분홍 2개·앞쪽 2개의 큰 꽃잎 실루엣을 유지한다. 아래 Figma 이미지는 평면 벡터 검토 자료이며, Icon Composer의 재질 효과가 적용된 PNG와 구분한다.

![실제 크기 인스턴스 비교](figma-size-previews.png)

- 1024px: `figma-master-1024.png`
- 180/120/60/32px: `preview-180.png`, `preview-120.png`, `preview-60.png`, `preview-32.png`
- 노드·색상·내보내기 기록: `manifest.json`

SVG 7개 모두 XML 파싱·1024 캔버스·래스터/필터/마스크 없음 검증을 통과했다. Figma 마스터는 vector 5개, image fill 0개이며 preview는 마스터의 인스턴스다. 제작 중 만든 임시·중복 페이지는 없다.
