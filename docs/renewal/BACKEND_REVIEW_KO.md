# 동국공지 백엔드 검증 기록

최초 진단일: 2026-10-25 (한국 시간). 진단 기준 커밋: `07acfa15ee0eae10fcd6b7a0a435b090b8949c04`.

이 문서는 수정 전 진단을 보존하고 후속 구현·운영 검증 상태를 덧붙인 기록이다. 아래 수정 전 항목을 현재 운영 상태로 읽지 않는다.

## 후속 구현·운영 검증 완료

- 운영 배포 `dpl_2iqNiWE4xQWsRSSntYapSnFiRYsZ`에 구독·관찰 기준·대기 공지·구독별 완료 기록의 Upstash 영속 저장을 적용했다. 독립 저장소 인스턴스 간 상태 유지와 잠금·완료 처리는 실제 Redis의 격리 영역에서 8개 검사를 통과했다. [실제 Redis](evidence/notification-persistence-20261025/redis-integration.json)
- 첫 항목이 유지되어도 여러 신규 ID를 찾는다. 크론 잠금·구독별 성공 기록·미완료 공지의 대기열 회전을 적용했다. 반복 실패 구독이 있어도 25개 신규 공지가 정상 구독자에게 모두 시도되는 회귀를 포함해 단위 테스트 63개가 통과했다. 이는 mock 전달 검사다.
- 원본 장애는 목록·상세의 502로 구분한다. 알림 확인 중 원본을 읽지 못한 경우도 502이며, 기존 대기 작업의 재시도는 유지한다. 저장소 장애·미완료 발송은 503이다.
- 운영 목록은 Rust, 상세·첨부·식단·구독·푸시는 Node.js다. 일반·학사·입시·장학·입찰·국제교류·유학생·학술·안전·행사 10개 분류의 목록·상세를 실제 요청으로 검증했다. 분류별 최근 최대 120개이며 검증 시 안전은 45개였다. [분류 검사](evidence/notification-stage-20261025/categories-http.json)
- VAPID와 크론 비밀값을 production에 설정했다. 합성 구독의 실배포 POST·중복 재등록·DELETE와 최종 삭제를 확인했다. 이 런타임 연결 검사는 실제 푸시 발송 없이 수행했다. [런타임 연결](evidence/notification-stage-20261025/notification-runtime.json)
- GitHub Actions 비밀값 연결 후 [수동 크론 40204136523](https://github.com/letstakeabreak/dongguk_notice_service/actions/runs/40204136523)이 성공했다. 일반공지 전용, 30분 간격이며 검증 응답은 구독 0·대기 0·발송 0이었다. [실행 증거](evidence/notification-stage-20261025/github-cron.json)
- 2026-10-26 새 운영 구독이 정확히 1개인 것을 확인하고 해당 구독에 테스트 알림을 한 번만 보냈다. 발송 서비스가 수락했고 사용자는 Mac Chrome에서 **“수신했고 공지도 열림”**이라고 확인했다. 한 환경의 사용자 보고이며 자동 기기 시험은 아니다. [단일 구독 증거](evidence/notification-stage-20261025/single-device-test.json)

Upstash 생성 시 무료 플랜과 `primaryRegion=hnd1`, `autoUpgrade=false`, `eviction=false`, `prodPack=false`를 요청한 명령이 성공했다. 연결된 DB의 사용 가능성과 실제 저장은 확인했지만 별도 청구 프로필·비용 0원은 검증하지 않았다.

다른 브라우저·모바일, 자동 기기 시험, 실제 신규 공지의 연속 크론 발송과 장기 운영, 120개 조회 범위를 벗어난 누락 복구는 이 검증에 포함하지 않았다. 발송 수락 직후 Redis 기록 전에 종료되면 중복이 생길 수 있다. 추가 다크 모드·모션 UI 배포도 이 배포 ID의 검증에 포함하지 않는다.

## 수정 전 진단의 확인 범위와 증거

| 증거 | 확인한 내용 | 확인하지 못한 내용 |
|---|---|---|
| 기존 단위 테스트 | 7개 통과. 첨부 URL·리다이렉트·크기 제한, HTML 정제, 푸시 입력, 크론 인증 | 실제 공지 수집·신규 공지 감지·푸시 전달 |
| 기존 라우트 통합 테스트 | 5개 통과(상위 테스트 1개와 하위 4개). 빌드한 로컬 API의 잘못된 입력·인증 거부 | 정상 구독·실제 알림 발송·운영 인스턴스 간 상태 공유 |
| 기존 빌드 | Next.js 프로덕션 빌드·TypeScript 검사 성공 | 배포 환경에서의 정상 동작 |
| mock 진단 | 변경하지 않은 소스를 실행해 아래 5개 시나리오 관찰 | 실제 대학 서버·푸시 서비스·사용자 기기·Vercel 인스턴스에서의 재현 |
| 실제 GitHub Actions 로그 | 최근 검사한 크론 작업이 API 호출 전에 실패 | 사이트 전체의 건강 상태, 실제 Vercel 환경변수와 별도 스케줄 설정 |

원본 기록: [단위 테스트](evidence/unit-tests.log), [라우트 테스트](evidence/route-tests.log), [빌드](evidence/build.log), [mock 결과](evidence/backend-observations.json), [mock 진단 코드](evidence/reproduce-backend.cjs).

mock 결과에는 기준 커밋과 당시 실행한 백엔드 소스 5개의 SHA-256이 들어 있다. 최초 진단 작성 시 해시 일치를 확인했으며, 이후 수정된 현행 소스와 같다는 뜻은 아니다. HTTP·파서·인증·푸시 전송은 주입한 mock으로 대체했고 외부 요청·실제 발송은 0회였다. 이 원본 진단은 **운영 서비스가 정상이라는 증거가 아니다.**

## 수정 전 진단 5개 — 기준 커밋의 관찰

### 1. 구독과 마지막 공지 ID가 메모리에만 있었다

`PushService.subscriptions`는 인스턴스 배열이고, `lastNoticeId`는 알림 라우트의 모듈 변수다. 구독을 넣은 뒤 모듈을 새로 생성한 mock 진단에서 구독 수가 1건에서 0건이 됐다. 마지막 공지 ID도 새 모듈에서 `null`로 시작한다는 것은 소스에서 확인했다.

재시작·다중 인스턴스에 걸친 구독과 처리 기준의 유지 방식이 필요하다. 실제 운영에서 상태 유실이 발생했는지와 빈도는 검사하지 않았다.

근거: [PushService.ts:14](https://github.com/letstakeabreak/dongguk_notice_service/blob/07acfa15ee0eae10fcd6b7a0a435b090b8949c04/src/lib/PushService.ts#L14), [notify/route.ts:7](https://github.com/letstakeabreak/dongguk_notice_service/blob/07acfa15ee0eae10fcd6b7a0a435b090b8949c04/src/app/api/notify/route.ts#L7).

### 2. 첫 공지 한 건 비교로 여러 신규 공지를 놓쳤다

mock 목록을 `100 → 103,102,101,100`으로 바꾸면 `103`만 발송하고 `102·101`은 보내지 않았다. 첫 항목을 `999`로 유지한 채 뒤에 `101`을 추가한 경우에도 `No new notices`와 발송 0회를 관찰했다. 두 번째 조건은 고정 공지처럼 첫 항목이 유지되는 상황을 가정한 것이며, 현재 원본 게시판의 고정 공지 정렬을 실측한 것은 아니다.

첫 항목의 변경 여부와 별개로 처리하지 않은 공지를 찾는 기준이 필요하다.

근거: [notify/route.ts:21](https://github.com/letstakeabreak/dongguk_notice_service/blob/07acfa15ee0eae10fcd6b7a0a435b090b8949c04/src/app/api/notify/route.ts#L21).

### 3. 푸시 503 실패도 성공으로 응답하고 처리 기준을 갱신했다

mock 푸시 전송이 503 오류를 내도록 했지만 API는 HTTP 200과 `New notice detected and notifications sent`를 반환했다. 다음 검사에서는 `No new notices`가 나왔고 추가 전송 시도는 없었다. `sendNotification()`이 오류를 기록하고 흡수한 뒤 알림 라우트가 `lastNoticeId`를 갱신하기 때문이다.

구독별 발송 결과 집계와 일시 실패의 재시도 기준을 정해야 한다. 이 진단은 푸시 서비스가 반환하는 오류의 처리만 확인했으며, 실제 기기에 도착했는지는 확인하지 않았다.

근거: [PushService.ts:69](https://github.com/letstakeabreak/dongguk_notice_service/blob/07acfa15ee0eae10fcd6b7a0a435b090b8949c04/src/lib/PushService.ts#L69), [notify/route.ts:33](https://github.com/letstakeabreak/dongguk_notice_service/blob/07acfa15ee0eae10fcd6b7a0a435b090b8949c04/src/app/api/notify/route.ts#L33).

### 4. 원본 수집 장애가 정상 빈 목록·상세 응답으로 반환됐다

mock HTTP 요청을 실패시키면 목록 수집기는 예외를 흡수해 빈 배열을 반환하고, 목록 API는 HTTP 200·`success: true`·0건으로 응답했다. 상세 수집도 오류를 문구로 바꿔 반환하므로 상세 API는 HTTP 200·`success: true`와 `상세 내용을 가져오는 중에 오류가 발생했습니다.`를 반환했다.

실제 빈 게시판, 일부 수집 실패, 전체 원본 장애를 구분하는 응답과 화면 처리가 필요하다. 원본 서버의 실제 장애를 발생시키거나 관찰한 결과는 아니다.

근거: [NoticeScraper.ts:86](https://github.com/letstakeabreak/dongguk_notice_service/blob/07acfa15ee0eae10fcd6b7a0a435b090b8949c04/src/lib/NoticeScraper.ts#L86), [NoticeScraper.ts:268](https://github.com/letstakeabreak/dongguk_notice_service/blob/07acfa15ee0eae10fcd6b7a0a435b090b8949c04/src/lib/NoticeScraper.ts#L268), [scrape/route.ts:55](https://github.com/letstakeabreak/dongguk_notice_service/blob/07acfa15ee0eae10fcd6b7a0a435b090b8949c04/src/app/api/scrape/route.ts#L55), [상세 route.ts:32](https://github.com/letstakeabreak/dongguk_notice_service/blob/07acfa15ee0eae10fcd6b7a0a435b090b8949c04/src/app/api/scrape/[id]/route.ts#L32).

### 5. 최초 진단에서 검사한 크론 작업은 API 호출 전에 실패했다

[GitHub Actions 실행 40142703826](https://github.com/letstakeabreak/dongguk_notice_service/actions/runs/40142703826)은 2026-10-25 08:25:52에 생성됐으며 결과는 `failure`다. `cron` 작업(`121017586164`)의 실패 로그에는 실행 환경의 `CRON_SECRET`이 비어 있고, `/usr/bin/bash -e`에서 `test -n "$CRON_SECRET"`가 exit 1로 끝난 것이 나타난다. 뒤의 `curl`은 실행할 스크립트 내용에 표시돼 있지만, 검사 실패 뒤 실행된 것은 아니다. 따라서 이 실행은 알림 API의 HTTP 실패를 보여 주는 증거가 아니다.

재확인 명령(읽기 전용):

```sh
gh run view 40142703826 --repo letstakeabreak/dongguk_notice_service --log-failed
```

이 과거 로그로 확인할 수 있는 것은 해당 실행에 비밀값이 전달되지 않았다는 점이다. 최초 진단에서는 저장소·조직 비밀값이나 Vercel 환경변수를 확인·변경하지 않았다. 당시 README의 “Vercel Cron 5분”과 GitHub Actions 30분의 차이는 후속 문서에서 30분 경로로 정리했다. 위의 새 수동 크론 성공과 이 과거 실패는 서로 다른 실행이다.

근거: [크론 워크플로](../../.github/workflows/notify-cron.yml), [README](../../README.md).

## 현행 검사와 과거 재현의 구분

저장소 루트에서 실행한다.

```sh
npm ci --ignore-scripts
npm test
NEXT_TELEMETRY_DISABLED=1 npm run build
npm run test:routes
```

`evidence/reproduce-backend.cjs`와 `backend-observations.json`은 수정 전 characterization 기록이다. 당시 **exit 0은 문제가 재현됐다는 뜻**이며 기대 동작 검증이 아니었다. 현행 소스는 저장소 의존성과 비동기 계약이 바뀌었으므로 이 과거 harness를 그대로 실행해 원본 증거를 덮어쓰지 않는다. 현행 기대 동작은 `test/notification-persistence.test.mjs`, `test/push-delivery.test.mjs`, 수집기·보안 테스트로 검사한다.

구독·처리 기준 유지, 여러 신규 ID 감지, 일반 재시도의 성공 대상 제외, 원본 장애 응답과 크론의 실제 API 호출은 위 범위에서 확인했다. 실제 알림은 Mac Chrome 한 환경의 단일 테스트 수신·공지 열림을 사용자 보고로 확인했다. 이를 모든 브라우저나 실제 새 공지의 지속 전달 검증으로 확대하지 않는다.
