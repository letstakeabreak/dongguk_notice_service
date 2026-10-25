# Apple 앱 아이콘 조사 — 2026-10-25

2026년 Apple의 방향은 **형태의 선명도, 제한된 투명도, 겹친 레이어 사이의 광학적 관계**로 읽힌다. 실제 앱 원본에는 불투명한 종이, 단순한 지도, 사실적인 렌즈도 함께 있다. 아래 시각 분석은 공식 정적 이미지에서 관찰한 결과이며 Apple의 모든 아이콘에 적용되는 의무 규칙은 아니다. 기존에 거절된 유리 문진 형태의 시안은 근거·성공 사례로 사용하지 않았다.

## 날짜와 버전을 먼저 구분

| 시점 | 공식 확인 내용 | 이번 조사에서의 구분 |
| --- | --- | --- |
| 2024-06-10 | HIG에 dark/tinted 변형 지침 추가 | 2026 신기능으로 소개하면 안 됨 |
| 2025-06-09 | 첫 Icon Composer, 레이어 아이콘, Liquid Glass, 플랫폼 일관성 지침 | 유리·레이어·사용자 지정 모드 자체는 2025부터 |
| 2026-06-08 | Icon Composer 2 beta 공개, HIG의 Liquid Glass 지침 수정 | 2026 개정의 날짜 근거 |
| WWDC26 | 더 선명한 렌더링, refraction, 새 specular/shadow 제어 | 기존 디자인을 다듬는 2026 재질 변화 |

출처: [Apple Design 변경 기록](https://developer.apple.com/design/whats-new/), [HIG App icons 변경 기록](https://developer.apple.com/design/human-interface-guidelines/app-icons/).

제품명은 **Icon Composer 2 / 2.0**, 개발 도구는 **Xcode 27**이다. “Icon Composer 27”로 합쳐 쓰지 않는다. [Xcode 27 릴리스 노트](https://developer.apple.com/documentation/xcode-release-notes/xcode-27-release-notes)는 새 렌더링의 refraction, 외측 specular, 깊어진 그림자와 이전 세대 미리보기를 설명한다. 다만 해당 문서에 “upcoming 2027 operating systems”라는 표현도 있으므로 버전 번호 27을 달력 연도와 임의로 동일시하지 않았다. 공개 연도는 위 날짜 기록과 WWDC26으로 확인했다.

## 2026 재질의 명시적 변화

[현재 Icon Composer 공식 소개](https://developer.apple.com/icon-composer/)는 다음을 직접 명시한다.

- **위에서 내려오는 수직 조명**으로 주변 인터페이스와 방향을 맞춘다.
- 더 뚜렷한 specular로 레이어 가장자리의 대비를 보존한다. Inside / Outside / Automatic을 선택한다.
- 레이어별 refraction으로 뒤에 있는 색과 모양을 전달·왜곡한다. 약한 가장자리 굴절부터 렌즈 같은 왜곡까지 조절한다.
- 기존 `.icon`을 가져오면 선명한 새 재질이 자동 적용되고, 이후 그림자·굴절 등을 조절한다.

공식 Inspector 화면의 숫자는 특정 예제 설정이다. 모든 아이콘에 적용할 투명도·굴절률·두께 권장값으로 해석하지 않는다.

![Apple 공식 specular/refraction Inspector](https://developer.apple.com/icon-composer/images/vx-poster-specular-round_2x.png)

## 버전 비교가 명확한 Photos 원본 3장

아래 순서는 **iOS 26 원래 아이콘 → 같은 파일의 iOS 27 자동 렌더링 → iOS 27용 추가 조정**이다. 이 대응 관계는 [WWDC26 Lab 23:47 장](https://developer.apple.com/videos/play/wwdc2026/8012/?time=1427)에서 확인된다.

| Original | Imported | Optimized |
| --- | --- | --- |
| ![Photos original](https://developer.apple.com/icon-composer/images/vx-poster-annotation-original_2x.png) | ![Photos imported](https://developer.apple.com/icon-composer/images/vx-poster-annotation-imported_2x.png) | ![Photos optimized](https://developer.apple.com/icon-composer/images/vx-poster-annotation-optimized_2x.png) |

**이미지 관찰:** 꽃의 전체 윤곽과 색상 배열은 유지된다. Original의 넓고 부드러운 테두리는 Imported에서 더 명확해진다. Optimized에서는 꽃잎 중심색이 더 분명하고, 겹침 주변의 밝은 가장자리와 아래 색이 보이는 부분이 선택적으로 조정된다. 이미지로 실제 레이어 수나 설정 수치를 역산할 수는 없다.

## 실제 Apple 앱 11개: 원본 이미지와 시각적 구조

아래 파일은 Apple 공식 lookup 응답의 `artistName: Apple`과 `artworkUrl512`를 확인해 보존했다. 날짜는 **현 버전 출시 시각**이다. 그 날짜가 아이콘 변경일이라는 뜻은 아니며, 홈 화면에서 실행 중인 iOS 27의 실시간 렌더를 캡처한 것도 아니다. 각 이미지를 직접 열어 형태를 확인했다.

### Notes — 종이의 구조가 먼저 보임

![Notes 공식 현재 이미지](assets/apple-notes.jpg)

노란 머리 부분, 하얀 종이 면, 제본 구멍, 회색 두 줄로 노트를 인식시킨다. 하얀 면은 대부분 불투명하다. 얕은 가장자리 음영은 있어도 종이 전체가 투명한 덩어리로 바뀌지 않는다. 화면을 가득 쓰는 익숙한 노란색·흰색 구성이 유지된다.

버전 2.6 · 2026-09-14T20:09:43Z · [App Store](https://apps.apple.com/us/app/notes/id1110145109/) · [공식 이미지](https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/bc/b1/1c/bcb11c9d-ea61-089f-3b84-0f8911dd175d/notesCalistoga-0-0-1x_U007epad-0-1-85-220.png/512x512bb.jpg)

### Reminders — 재질을 체크 원형에 배분

![Reminders 공식 현재 이미지](assets/apple-reminders.jpg)

흰 목록 면 위에 파랑·빨강·주황 원형과 회색 줄이 정렬된다. 원형은 밝은 테두리와 옅은 안쪽 면을 갖지만 글줄은 평평하게 남는다. 강조할 요소와 바탕 정보에 같은 재질을 일괄 적용하지 않는다.

버전 2.10 · 2026-10-19T20:46:34Z · [App Store](https://apps.apple.com/us/app/reminders/id1108187841/) · [공식 이미지](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/4b/b4/39/4bb43986-4714-adc7-459a-1b7c7aafff1d/remindersCalistoga-0-0-1x_U007epad-0-1-0-0-85-220.png/512x512bb.jpg)

### Books — 페이지와 표지의 관계

![Books 공식 현재 이미지](assets/apple-books.jpg)

정면에 가까운 펼친 책이다. 흰 페이지, 가운데 접힘, 아래와 옆으로 조금 보이는 표지 형태로 구성한다. 페이지는 읽기 쉬운 단단한 흰 실루엣이고, 뒤쪽 표지와 얇은 밝은 가장자리에서 재질 차이가 보인다. 실제 책을 사선으로 세운 제품 사진이 없어도 대상이 분명하다.

버전 5.4 · 2026-09-14T19:02:15Z · [App Store](https://apps.apple.com/us/app/apple-books/id364709193/) · [공식 이미지](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/d3/c1/14/d3c1140b-f2a5-9e50-cacb-aa9b77516f55/booksCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg)

### Maps — 지도와 위치 원판의 서로 다른 역할

![Maps 공식 현재 이미지](assets/apple-maps.jpg)

지도 띠와 도로는 대체로 평평하고 색이 분명하다. 위치를 뜻하는 파란 원판에는 흰 화살표가 들어간다. 바깥쪽 투명한 고리에서 뒤의 지도 색과 도로가 달라 보인다. 굴절을 기능적으로 의미 있는 위치 표시 부분에 집중한다.

버전 5.11 · 2026-09-14T19:40:09Z · [App Store](https://apps.apple.com/us/app/apple-maps/id915056765/) · [공식 이미지](https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/ca/4d/f5/ca4df539-d60c-6a55-1423-49723876b1b0/mapsCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg)

### Mail — 봉투를 이루는 면과 접힘

![Mail 공식 현재 이미지](assets/apple-mail.jpg)

파란 바탕에 흰 봉투라는 오래된 인지 단서가 유지된다. 앞면·옆 접힘·뚜껑이 구별되고, 사선의 얇은 밝은 경계가 접힌 구조를 보여 준다. 윗 뚜껑은 불투명한 흰 면이고 나머지는 옅은 파란색을 받아 서로 분리된다. 환경 반사가 봉투를 덮거나 배경 풍경이 안에 비치지 않는다.

버전 2.11 · 2026-10-19T20:45:29Z · [App Store](https://apps.apple.com/us/app/mail/id1108187098/) · [공식 이미지](https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/6e/20/b2/6e20b217-8f80-9b20-136f-50ee09e2937c/mailCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg)

### Contacts — 주소록 표지·색인 탭·인물 표식

![Contacts 공식 현재 이미지](assets/apple-contacts.jpg)

넓은 회색 표지가 오른쪽 파랑·주황·초록 탭을 가린다. 인물은 흰 원과 어깨의 단순한 실루엣이다. 원형 테두리와 표지 가장자리만 얕게 밝아진다. 작은 요소를 반복해서 사실적인 종이책을 만들지 않고 색인 탭으로 주소록을 설명한다.

버전 1.12 · 2026-10-19T20:44:44Z · [App Store](https://apps.apple.com/us/app/contacts/id1069512615/) · [공식 이미지](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/db/00/f5/db00f5fc-c446-f84c-29b9-1a46bb028ca6/contactsCalistoga-0-0-1x_U007epad-0-1-0-0-85-220.png/512x512bb.jpg)

### Passwords — 알아볼 수 있는 세 열쇠와 앞뒤 순서

![Passwords 공식 현재 이미지](assets/apple-passwords.jpg)

노랑·초록·파랑 열쇠가 앞뒤로 겹친다. 둥근 머리, 구멍, 서로 다른 톱니는 열쇠의 인지 단서다. 전면의 파란 열쇠가 가장 분명하고 겹치는 영역에만 아래 색의 영향이 보인다. 어두운 바탕과 얇은 가장자리의 대비가 색을 강조한다. 구멍과 톱니까지 사라지는 흐린 유리 실루엣이 아니다.

버전 1.5 · 2026-09-14T20:10:03Z · [App Store](https://apps.apple.com/us/app/passwords/id6473799789/) · [공식 이미지](https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/26/0b/aa/260baa30-47e3-7c3e-220f-9a3efff5728b/passwordsCalistoga-0-0-1x_U007epad-0-1-85-220.png/512x512bb.jpg)

### Photos — 같은 형태의 반복과 국소적인 색 겹침

![Photos 공식 현재 이미지](assets/apple-photos.jpg)

여덟 꽃잎의 윤곽은 두툼하지만 복잡하지 않다. 원형 배열과 중앙 여백이 유지된다. 꽃잎 중심의 고유색은 또렷하고, 이웃 꽃잎과 겹치는 곳에서만 색이 섞이고 가장자리가 변한다. 꽃 바깥의 흰 공간은 충분히 남아 형태와 배경을 분리한다.

버전 3.6 · 2026-10-19T20:46:11Z · [App Store](https://apps.apple.com/us/app/photos/id1584215428/) · [공식 이미지](https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/72/6e/79/726e7943-4a7d-091d-3c55-1d46477cdf08/photosCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg)

### Camera — 사실적인 래스터가 허용되는 사례

![Camera 공식 현재 이미지](assets/apple-camera.jpg)

카메라 본체 전체 대신 렌즈 하나를 크게 사용한다. 동심원 테두리, 어두운 렌즈 몸체, 푸른 반사광으로 기능을 바로 전달한다. 회색 바탕은 조용하고 렌즈는 질감이 풍부하다. 다른 앱처럼 모든 면을 흰 반투명 판으로 처리하지 않는다.

버전 1.9 · 2026-10-19T20:44:15Z · [App Store](https://apps.apple.com/us/app/camera/id1584216193/) · [공식 이미지](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/fd/d6/b2/fdd6b24d-071d-b41d-045c-b72aa99cf9fa/cameraCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg)

### Preview — 이미지와 확대 도구의 의미 있는 겹침

![Preview 공식 현재 이미지](assets/apple-preview.jpg)

청록·분홍 이미지 사각형의 오른쪽 아래에 원형 확대 도구가 걸친다. 검은 안쪽 고리, 투명한 바깥 고리, 안에 보이는 이미지로 도구의 역할을 보여 준다. 사각형과 원의 겹침 자체가 앱 기능을 설명한다. 배경·사진·렌즈에 서로 다른 재질과 대비가 쓰인다.

버전 1.9 · 2026-10-19T20:46:25Z · [App Store](https://apps.apple.com/us/app/preview/id536344167/) · [공식 이미지](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/28/09/bf/2809bf95-5128-c387-eec1-8b5081491f9b/previewCalistoga-0-0-1x_U007epad-0-1-sRGB-85-220.png/512x512bb.jpg)

### Apple Developer — 이니셜과 도구를 동시에 읽는 구조

![Apple Developer 공식 현재 이미지](assets/apple-apple-developer.jpg)

연필·붓·자가 A를 이룬다. 도구의 팁·지우개·눈금은 알아볼 정도만 남는다. 각 도구가 서로 위아래로 지나가는 부분의 그림자와 가림이 전체 문자의 인식을 방해하지 않는다. 의미 있는 이니셜과 실제 도구를 함께 읽게 하는 공식 사례다.

버전 11.1.1 · 2026-10-22T22:30:35Z · [App Store](https://apps.apple.com/us/app/apple-developer/id640199958/) · [공식 이미지](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/16/8d/2b/168d2bf6-bb3b-bd94-782d-caf1224dc8d6/AppIcon-Release-0-1x_U007epad-0-0-0-1-0-sRGB-85-220-0.png/512x512bb.jpg)

## 원본에서 추출한 7가지 시각적 특성

다음은 위 이미지들을 비교한 **관찰·해석**이다.

1. **대상의 문법이 재질보다 먼저 읽힌다.** Notes의 제본, Books의 페이지 접힘, Mail의 봉투 접힘처럼 최소 인지 단서를 남긴다.
2. **정면 중심의 도식이 많다.** Contacts·Reminders·Passwords는 사선 제품 촬영보다 실루엣과 정렬로 전달한다. Camera·Preview처럼 렌즈 표현에 필요한 사실감은 남는다.
3. **실제 의미가 다른 부위는 재질도 다르다.** Maps의 지도/위치 고리, Preview의 이미지/검은 렌즈/투명 고리, Reminders의 글줄/체크 원형이 구분된다.
4. **겹침과 접촉이 깊이를 설명한다.** Photos·Passwords는 가림 순서가 명확하다. Developer는 겹친 도구가 A의 읽힘을 유지한다.
5. **굴절은 관계가 있는 곳에 집중된다.** Maps의 고리, Photos의 교집합, Preview의 렌즈에서 뒤 레이어가 무엇인지 추적할 수 있다.
6. **단단한 중심색과 얇은 밝은 경계가 공존한다.** Mail의 흰 면, Passwords의 색 몸체처럼 중심의 대비를 지켜 외곽의 광학 효과가 형태를 지우지 않게 한다.
7. **아이콘 안에서 대상이 완결된다.** 스튜디오 바닥·받침대·풍경·유리 조형물의 그림자를 설명할 필요가 없다. 색·실루엣·여백이 작은 크기의 인지에 기여한다.

## WWDC26 Lab: 실제 발언으로 확인할 구간

아래 시간은 문장 시작의 정밀 프레임 시각이 아니라 공식 장 시작이다. 전체 요약을 과도하게 확장하지 않고 핵심만 기록한다.

| 장 | 확인한 내용 |
| --- | --- |
| [13:47](https://developer.apple.com/videos/play/wwdc2026/8012/?time=827) | 굴절은 형태 수·크기·겹침에 민감하다. 작은 크기, 다른 배경, 기기에서 확인한다. |
| [16:43](https://developer.apple.com/videos/play/wwdc2026/8012/?time=1003) | Camera/Preview 래스터와 native 효과를 혼합할 수 있다. Figma/Sketch의 유리 표현은 Composer와 1:1 일치하지 않는다. |
| [23:47](https://developer.apple.com/videos/play/wwdc2026/8012/?time=1427) | 기존 파일도 자동으로 더 선명해진다. Apple은 여러 자체 아이콘의 translucency도 줄였다. 투명도 조정은 자동이 아니며 아이콘별 판단이다. |
| [34:37](https://developer.apple.com/videos/play/wwdc2026/8012/?time=2077) | Clear 아이콘은 시스템 전체 Liquid Glass 투명도 슬라이더에 연동되지 않는다. |
| [36:25](https://developer.apple.com/videos/play/wwdc2026/8012/?time=2185) | 같은 브랜드도 매체에 맞게 표현한다. 음각 구멍을 겹친 단단한 모양으로 재구성할 수 있다. |
| [41:08](https://developer.apple.com/videos/play/wwdc2026/8012/?time=2468) | 가져온 레이어는 기본 glass지만 Camera/Preview의 사전 렌더 래스터 등은 효과를 끌 수 있다. |
| [47:13](https://developer.apple.com/videos/play/wwdc2026/8012/?time=2833) | Developer의 교차 도구는 여러 조각으로 나누고 다시 겹친다. 그림자가 위아래 관계를 돕는다. |

## 2025부터 유지된 원칙과 브랜드의 자유

[WWDC25: Say hello to the new look of app icons](https://developer.apple.com/videos/play/wwdc2025/220/)는 이미 단순화, 작은 크기에서의 식별, 굵은 형태, 레이어, dark/clear/tinted 변형을 다뤘다. Chess 예시에서는 복잡한 3D 원근보다 정면 표현을 권했지만, Preview의 돋보기처럼 의미 있는 원근은 활용했다. 따라서 “Apple 아이콘은 모두 평면 벡터여야 한다”도 정확하지 않다.

[HIG App icons](https://developer.apple.com/design/human-interface-guidelines/app-icons/)는 명확한 foreground 경계, 벡터 선호, 시스템 효과와 충돌하지 않는 시각 효과, 전체를 채우는 불투명 배경을 권한다. 브랜드에 필수적인 글자나 첫 글자 mnemonic을 사용할 여지도 명시한다. 코끼리와 이니셜의 결합을 배제하는 근거로 읽을 수 없다.

[WWDC26: Communicate your brand identity on iOS](https://developer.apple.com/videos/play/wwdc2026/251/)는 Apple 앱과 동일한 외형을 요구하지 않는다. 익숙한 조작과 브랜드의 고유 표현이 함께 가야 한다. [14:17 Iconography 장](https://developer.apple.com/videos/play/wwdc2026/251/?time=857)의 custom iconography는 앱 안의 조작 아이콘도 포함하므로, 이를 앱 브랜드 마크가 SF Symbols를 따라야 한다는 지침으로 혼동하지 않는다.

## 증거의 범위와 원본 파일

- App Store 원본은 `assets/apple-*.jpg`, 원본 URL과 버전 날짜는 `apple-asset-sources.json`에 보존했다. 이미지 편집·합성·재생성은 하지 않았다. Photos의 별도 `*-display.jpg` 파일은 보드 표시를 위해 원본을 축소·재인코딩한 사본이다.
- 11개 App Store 원본의 공식 lookup URL·현 버전 날짜는 저장소의 `apple-asset-sources.json`에 통합했다. 조사 중 분리 저장한 JSON들은 `/tmp/dongguk-icon-apple-assets/`의 임시 자료다.
- 처음 받은 Notes/Reminders/Books/Maps 파일의 확장자는 `.png`지만 Apple 서버가 전달한 내용은 JPEG다. 재인코딩하지 않았다.
- `vx-poster-annotation-*_2x.png` 전체 해상도 원본은 위 공식 URL에 있으며 다운로드 사본은 `/tmp/dongguk-icon-apple-assets/`에 임시 보존했다. 저장소에는 표시용 `assets/photos-{original,imported,optimized}-display.jpg`를 넣었다. 공식 grid 원본은 `assets/apple-composer-current-grid.png`로 보존했다.
- [apple.com/apps](https://www.apple.com/apps/)의 작은 아이콘과 iOS 27 Notes 도움말 안의 작은 아이콘은 예전 평면 이미지가 남아 있어 **2026 재질의 근거에서 제외**했다. 파일 이름의 Calistoga 역시 단독으로 버전 증거가 되지 않는다.
- 공식 페이지·영상 transcript·정적 이미지를 조사했다. 영상 프레임 캡처, Composer 프로젝트 내부 값, native 앱 설치·기기 렌더, 접근성 실험은 수행하지 않았다.
- 이 조사로 정적 웹/PWA 아이콘이 native `.icon`의 동적 조명·모드 변화를 그대로 갖는다고 확인할 수 없다. 코끼리+이니셜 제작이나 시안 평가는 이 조사에 포함하지 않았다.
