# 2026-10-25 리뉴얼 배포 기록

대상: **Miro's projects / dongguk-notice-service** (`prj_rckTDgOGtnCHXxnDm1g5OOl2Kb3o`).
운영 주소: https://dongguk-notice-service.vercel.app

## 변경

- Figma에서 정리한 반응형 화면과 5개 언어 UI를 배포했다.
- 파일명에 쉼표·괄호가 들어간 대학 첨부 링크를 정확히 파싱한다.
- 대학이 HTTP 200으로 보내는 HTML 오류 페이지를 파일로 저장시키지 않고 502로 거부한다.
- 실제 파일은 초기 512바이트 검사 후 스트리밍한다. 최대 25MiB·업스트림 10초 제한을 유지한다.
- 대학 수집 장애를 정상 빈 목록·본문으로 위장하지 않고 오류로 전달한다.
- 알림 클릭 시 해당 공지를 선택한다. 현재 120개 목록에 없는 ID는 안전하게 목록으로 돌아간다.
- 기존 브라우저 구독도 서버에 다시 등록해 성공한 경우에만 켜짐으로 표시한다.
- 잘못된 푸시 JSON, 외부 사이트 클릭 URL, 공지끼리 같은 알림 태그로 덮이는 문제를 보완한다.
- 일시 발송 실패를 집계하고 503으로 응답한다. 404/410만 만료 구독으로 제거한다.

## 실행한 검사

- 단위 테스트: 28개 통과.
- 빌드한 Next.js API 통합 테스트: 7개 통과(상위 1개 + 하위 6개).
- Next.js 프로덕션 빌드 및 TypeScript 검사 통과.
- 변경한 프런트·API·수집기·보안·푸시·서비스워커 파일 ESLint 통과.
- `git diff --check` 통과.

증거는 [배포 검증 폴더](evidence/deployment-20261025)에 저장한다.
자동 테스트의 푸시 요청은 mock이며 실제 기기 전달 증거가 아니다.

## 실제 첨부 재현

공지 `26763359`의 `2026년 봄 단과대학(원) 개별 학위수여식, 학위복 대여 일정 및 장소(20260209).xlsx`.

수정 전 파싱 URL은 HTTP 200이지만 318바이트 HTML 오류였다. 수정 URL은 40,282바이트 XLSX이며
SHA-256은 `7ca6b529f3e7cdcb9cd14b608aa3c40612b2595c04889a6e208beb45a9df98fa`다.
라이브 요청 증거는 [원본 검증](evidence/attachments-upstream-observations.json)과 배포 환경 HTTP 검증을 구분한다.
25MiB에 가까운 실제 첨부파일은 내려받지 않았으므로 최대 크기 실환경 검증으로 해석하지 않는다.

## 보류한 알림 운영 작업

사용자가 “조금 이따 동의할게. 다른 거 먼저.”라고 요청해 Upstash 연결은 대기 중이다.
무료 요금제, 자동 유료 전환 끔, eviction 끔, 도쿄 리전, production 연결을 요청했으나
Marketplace 약관 단계에서 멈췄으며 **저장소가 생성된 상태가 아니다**.

운영 환경에는 VAPID 키가 없고 GitHub Actions 비밀값도 미설정이다. 이 배포에서는
비밀값을 생성·교체하지 않고 실제 구독 생성·푸시 발송을 하지 않았다.

남은 작업은 영속 구독 저장, 전체 신규 공지 ID 비교, 구독별 완료·재시도 큐,
크론 인증값 연결, 통제된 실제 구독을 통한 기기 수신·클릭 확인이다.
현재 메모리 방식의 재시작 유실, 여러 신규 공지 누락, 부분 성공 후 중복 재전송은 미해결이다.
발송 배치는 30초가 지나면 다음 배치를 미루지만 web-push의 10초는 소켓 타임아웃이므로
절대 실행 시간 상한을 보장하지 않는다. 재시도 재개 위치도 큐 구현 전에는 유지되지 않는다.

Rust는 [전환 검토](RUST_MIGRATION_KO.md)에 정리했다. 이번 배포의 런타임은 기존 Next.js/TypeScript다.

## 배포 및 공개 URL 검증 완료

- 배포 ID: `dpl_8zTM7Tx4TJ9NRLZAQvs2M6F1UkU4`, 상태 READY, production.
- 배포 커밋: `2dde5f833dd6599e432f7462edcace6f3d70f0e0`.
- 소스 브랜치: `codex/renewal-baseline` (원격 푸시 완료). `main`에는 병합하지 않았다.
- Vercel 원격 빌드 성공 후, 보호된 준비 배포에서 HTTP 검사 8개를 통과한 같은 빌드를 운영 도메인에 승격했다.
- 공개 운영 URL에서 인증 없는 HTTP 검사 8개 재통과: 홈·120개 목록·상세·실제 XLSX·잘못된 첨부 502·무인증 notify 401·잘못된 구독 400·신규 SW.
- XLSX는 위 SHA-256과 일치하며 ZIP CRC 오류 없음, `xl/workbook.xml` 존재(17개 항목)를 확인했다.
- 운영 브라우저: 데스크톱 1280px, 모바일 390px 공지 딥링크와 제목 포커스, 목록 복귀와 포커스, 320px 베트남어 UI 가로 넘침 없음.
- 브라우저 콘솔 오류·경고 0개. 배포 ID에 한정한 최근 30분 Vercel error/warning 조회는 결과 0개였다. 이는 해당 조회 시점의 기록이며 장기 모니터링 증거가 아니다.
- 준비 배포 인증은 설치된 CLI 59.16.0에서 SSO 리다이렉트가 발생해 `npx vercel@65.2.0 curl`로 검증했다. Deployment Protection 설정을 변경하지 않았다. 공개 URL 검증은 일반 curl을 사용했다.

[HTTP 검증](evidence/deployment-20261025/production-http.json), [브라우저 관찰](evidence/deployment-20261025/production-browser.json), [운영 화면](evidence/deployment-20261025/production-desktop.png).
