# 동국공지 — 식단·Rust 목록·디자인 감사 적용 기록

확인: 2026-10-25. [운영 사이트](https://dongguk-notice-service.vercel.app) · [식단](https://dongguk-notice-service.vercel.app/?view=meals)

## 배포된 범위

- 서울 상록원 1·2·3층 식단을 공식 생활협동조합 원문에서 읽는다. 날짜·식당·중식/석식·코너·가격·원문을 제공한다. 원문의 7일 범위를 따르고 휴무·미게시·불러오기 실패를 구분한다. 다른 캠퍼스 식당을 서울 메뉴에 섞지 않는다.
- 공지 목록 `/api/scrape`는 Rust 서비스로 연결된다. 상세·첨부·식단·구독·발송은 기존 Node 경로를 사용한다. 전체 백엔드를 Rust로 옮긴 것은 아니다.
- 목록에서 상세 20개를 미리 읽던 작업을 제거했다. 목록은 최대 3개 동시 요청, 중복 제거·순서 유지, CDN 60초 캐시와 최대 300초 재검증 유예를 사용한다. 최신 목록의 즉시 반영을 보장하지 않는다.
- Rust 수집은 고정 대학 원본만 허용하고 페이지당 10초·2MiB, 전체 40초, 최대 20페이지를 제한한다. 전환 자체를 모든 보안 문제의 해결로 간주하지 않는다.
- 프런트의 Node 함수와 Rust 함수는 서울 `icn1`에 둔다. `next dev`는 Node 목록을 사용하고 운영 빌드는 Rust로 연결한다.
- 상세 선택 후 키보드 초점, 모바일 식단 제목과 결과 안내, 선택 날짜 밑줄·굵기, 320px 베트남어 요일, 모바일 캘린더 메뉴 잘림을 보완했다.

## 실제 배포

| 대상 | 프로젝트 | 배포 ID | 공개 주소 |
| --- | --- | --- | --- |
| 프런트 | dongguk-notice-service | `dpl_3NiauQ5hnFFQ7GfWZtgYC5Rm29i6` | https://dongguk-notice-service.vercel.app |
| Rust 목록 | dongguk-notice-api | `dpl_3DMmCaS6ig3wEVmMuniR9C7q4acs` | https://dongguk-notice-rust-api.vercel.app/api/notices |

프런트 지정 배포 URL에서 13개 HTTP 검사를 통과한 빌드를 그대로 승격했다. 승격 직후 첫 운영 요청은 이전 빌드에 도달해 중단됐다. 도메인 승격 상태 `completed` 확인 후 전체 검사를 다시 실행해 13개가 통과했다. 보호 설정은 유지했으며, Rust용 공개 프로젝트 도메인을 새로 연결했다.

## 성능 측정의 의미

| 환경·요청 | CDN 상태 | TTFB |
| --- | --- | ---: |
| 이전 Node 운영 목록 3회 | MISS | 9.829 / 9.009 / 8.948초 |
| 새 프런트 지정 배포 경유 목록 | MISS | 2.206초 |
| 같은 배포의 후속 목록 | HIT | 0.129초 |
| 승격 후 운영 목록 2회 | HIT | 0.177 / 0.072초 |

소수의 실제 HTTP 요청 측정이며 지속적인 SLA나 브라우저 전체 표시 시간은 아니다. 순차 처리·불필요한 상세 수집·리전·캐시를 함께 바꿨으므로 Rust 언어만의 성능 효과로 설명할 수 없다. 별도 로컬 비교에서 개선한 Node 목록은 2.189초, Rust debug 빌드는 3.269초였다. [Rust 독립 검증](evidence/rust-deployment-20261025/README_KO.md)

## 검증

- 단위 테스트 45/45, 프로덕션 빌드, 기존 보안 라우트 통합 7/7 통과.
- Rust 단위 테스트 9개, format 검사, clippy 경고 금지 검사 통과.
- Rust 120개 공지의 ID·제목·게시일·링크·분류 및 순서가 Node fixture와 일치했다.
- 지정 배포와 운영에서 각각 HTTP 13개 검사 통과. 목록의 `x-notice-backend:rust`, 실제 상세, 정상 XLSX, 원본이 깨진 첨부의 502, 무인증 알림의 401, 잘못된 입력, 서비스 워커, 실제 식단 두 날짜를 확인했다.
- 실제 XLSX는 40,282 bytes이고 기존 원본 SHA-256과 일치했다. `nosniff`와 UTF-8 파일명도 확인했다.
- 운영 브라우저에서 공지 120개, Enter 후 상세 제목 초점, 식단 탐색, 10/26 상록원 3층의 실제 메뉴·7,000원, 390px 가로 넘침 없음, 콘솔 경고·오류 0건을 확인했다.

[지정 배포 HTTP](evidence/renewal-deployment-20261025/staged-http.json) · [운영 HTTP](evidence/renewal-deployment-20261025/production-http.json) · [운영 브라우저](evidence/renewal-deployment-20261025/production-browser-smoke.json) · [운영 식단 캡처](evidence/renewal-deployment-20261025/production-meals-mobile.png)

## 디자인·아이콘과 남은 작업

[HIG·Toss·게슈탈트 감사](DESIGN_AUDIT_20261025_KO.md)는 소스·브라우저·미검증 항목을 구분했다. 행사 일정 추가가 게시일을 사용하는 문제, 알림 설정 중 시각 피드백, 작은 화면의 일부 목표 폭이 남았다. 실제 VoiceOver 발화와 200% 텍스트 확대는 확인하지 않았다.

Figma 식단 프레임은 [동국공지 리뉴얼](https://www.figma.com/design/EpPPumw1rAiFW8B5bWLxG3/?node-id=15-231)에 있다. 아이콘 후보와 유리 문진 시안은 미승인 상태로 제작을 멈췄다. [2026 아이콘 리서치](icon-research/README.md)와 [비교 보드](icon-research/index.html)를 별도로 정리했다. 이번 배포에서 새 아이콘을 적용하지 않았다.

Upstash 약관 동의는 사용자가 미뤘다. 영구 구독 저장·VAPID·배포된 발송 일정 및 실제 푸시 도착은 완료하지 않았다. 알림 파이프라인의 방어 동작과 실제 알림 발송 성공은 구분해야 한다. 남산학사·D-FLEX는 공식 식단 링크를 제공하며 이번 표준화 메뉴에는 포함하지 않는다.
