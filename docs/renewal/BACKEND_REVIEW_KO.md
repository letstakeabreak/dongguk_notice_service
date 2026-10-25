# 동국공지 백엔드 검증 기록

확인일: 2026-10-25 (한국 시간). 기준 커밋: `07acfa15ee0eae10fcd6b7a0a435b090b8949c04`.

현재 백엔드에는 알림 누락과 실패를 정상 응답으로 처리하는 경로가 있다. 아래 내용은 기존 소스 검토, 로컬 테스트 기록, mock 진단, GitHub Actions 로그를 구분해 정리한 것이다. **백엔드 코드·설정·비밀값은 변경하지 않았으며, 문제를 수정했다는 보고서가 아니다.**

## 확인 범위와 증거

| 증거 | 확인한 내용 | 확인하지 못한 내용 |
|---|---|---|
| 기존 단위 테스트 | 7개 통과. 첨부 URL·리다이렉트·크기 제한, HTML 정제, 푸시 입력, 크론 인증 | 실제 공지 수집·신규 공지 감지·푸시 전달 |
| 기존 라우트 통합 테스트 | 5개 통과(상위 테스트 1개와 하위 4개). 빌드한 로컬 API의 잘못된 입력·인증 거부 | 정상 구독·실제 알림 발송·운영 인스턴스 간 상태 공유 |
| 기존 빌드 | Next.js 프로덕션 빌드·TypeScript 검사 성공 | 배포 환경에서의 정상 동작 |
| mock 진단 | 변경하지 않은 소스를 실행해 아래 5개 시나리오 관찰 | 실제 대학 서버·푸시 서비스·사용자 기기·Vercel 인스턴스에서의 재현 |
| 실제 GitHub Actions 로그 | 최근 검사한 크론 작업이 API 호출 전에 실패 | 사이트 전체의 건강 상태, 실제 Vercel 환경변수와 별도 스케줄 설정 |

원본 기록: [단위 테스트](evidence/unit-tests.log), [라우트 테스트](evidence/route-tests.log), [빌드](evidence/build.log), [mock 결과](evidence/backend-observations.json), [mock 진단 코드](evidence/reproduce-backend.cjs).

mock 결과에는 기준 커밋과 실행한 백엔드 소스 5개의 SHA-256이 들어 있다. 문서 작성 시 현재 소스의 해시가 모두 일치함을 확인했다. HTTP·파서·인증·푸시 전송은 주입한 mock으로 대체했으며, 외부 네트워크 요청과 실제 푸시 발송은 각각 0회다. 따라서 이 결과는 **운영 서비스가 정상이라는 증거가 아니다.**

## 우선 확인·수정할 항목

### 1. 구독과 마지막 공지 ID가 메모리에만 있다

`PushService.subscriptions`는 인스턴스 배열이고, `lastNoticeId`는 알림 라우트의 모듈 변수다. 구독을 넣은 뒤 모듈을 새로 생성한 mock 진단에서 구독 수가 1건에서 0건이 됐다. 마지막 공지 ID도 새 모듈에서 `null`로 시작한다는 것은 소스에서 확인했다.

재시작·다중 인스턴스에 걸친 구독과 처리 기준의 유지 방식이 필요하다. 실제 운영에서 상태 유실이 발생했는지와 빈도는 검사하지 않았다.

근거: [PushService.ts:14](../../src/lib/PushService.ts#L14), [notify/route.ts:7](../../src/app/api/notify/route.ts#L7).

### 2. 첫 공지 한 건 비교로 여러 신규 공지를 놓친다

mock 목록을 `100 → 103,102,101,100`으로 바꾸면 `103`만 발송하고 `102·101`은 보내지 않았다. 첫 항목을 `999`로 유지한 채 뒤에 `101`을 추가한 경우에도 `No new notices`와 발송 0회를 관찰했다. 두 번째 조건은 고정 공지처럼 첫 항목이 유지되는 상황을 가정한 것이며, 현재 원본 게시판의 고정 공지 정렬을 실측한 것은 아니다.

첫 항목의 변경 여부와 별개로 처리하지 않은 공지를 찾는 기준이 필요하다.

근거: [notify/route.ts:21](../../src/app/api/notify/route.ts#L21).

### 3. 푸시 503 실패도 성공으로 응답하고 처리 기준을 갱신한다

mock 푸시 전송이 503 오류를 내도록 했지만 API는 HTTP 200과 `New notice detected and notifications sent`를 반환했다. 다음 검사에서는 `No new notices`가 나왔고 추가 전송 시도는 없었다. `sendNotification()`이 오류를 기록하고 흡수한 뒤 알림 라우트가 `lastNoticeId`를 갱신하기 때문이다.

구독별 발송 결과 집계와 일시 실패의 재시도 기준을 정해야 한다. 이 진단은 푸시 서비스가 반환하는 오류의 처리만 확인했으며, 실제 기기에 도착했는지는 확인하지 않았다.

근거: [PushService.ts:69](../../src/lib/PushService.ts#L69), [notify/route.ts:33](../../src/app/api/notify/route.ts#L33).

### 4. 원본 수집 장애가 정상 빈 목록·상세 응답으로 반환된다

mock HTTP 요청을 실패시키면 목록 수집기는 예외를 흡수해 빈 배열을 반환하고, 목록 API는 HTTP 200·`success: true`·0건으로 응답했다. 상세 수집도 오류를 문구로 바꿔 반환하므로 상세 API는 HTTP 200·`success: true`와 `상세 내용을 가져오는 중에 오류가 발생했습니다.`를 반환했다.

실제 빈 게시판, 일부 수집 실패, 전체 원본 장애를 구분하는 응답과 화면 처리가 필요하다. 원본 서버의 실제 장애를 발생시키거나 관찰한 결과는 아니다.

근거: [NoticeScraper.ts:86](../../src/lib/NoticeScraper.ts#L86), [NoticeScraper.ts:268](../../src/lib/NoticeScraper.ts#L268), [scrape/route.ts:55](../../src/app/api/scrape/route.ts#L55), [상세 route.ts:32](../../src/app/api/scrape/[id]/route.ts#L32).

### 5. 최근 검사한 크론 작업은 API 호출 전에 실패했다

[GitHub Actions 실행 40142703826](https://github.com/letstakeabreak/dongguk_notice_service/actions/runs/40142703826)은 2026-10-25 08:25:52에 생성됐으며 결과는 `failure`다. `cron` 작업(`121017586164`)의 실패 로그에는 실행 환경의 `CRON_SECRET`이 비어 있고, `/usr/bin/bash -e`에서 `test -n "$CRON_SECRET"`가 exit 1로 끝난 것이 나타난다. 뒤의 `curl`은 실행할 스크립트 내용에 표시돼 있지만, 검사 실패 뒤 실행된 것은 아니다. 따라서 이 실행은 알림 API의 HTTP 실패를 보여 주는 증거가 아니다.

재확인 명령(읽기 전용):

```sh
gh run view 40142703826 --repo letstakeabreak/dongguk_notice_service --log-failed
```

이 로그로 확인할 수 있는 것은 해당 실행에 비밀값이 전달되지 않았다는 점이다. 저장소·조직의 비밀값 설정 상태 자체나 Vercel의 환경변수는 확인하지 않았고 변경하지도 않았다. README의 “Vercel Cron 5분” 설명과 저장소의 GitHub Actions 30분 스케줄도 다르므로 실제 운영 경로를 정리해야 한다.

근거: [크론 워크플로](../../.github/workflows/notify-cron.yml), [README](../../README.md).

## 재현 방법과 다음 검증 기준

저장소 루트에서 실행한다.

```sh
npm ci --ignore-scripts
npm test
NEXT_TELEMETRY_DISABLED=1 npm run build
npm run test:routes
node docs/renewal/evidence/reproduce-backend.cjs
```

마지막 명령은 현재 문제를 관찰하는 진단이며 `backend-observations.json`을 다시 작성한다. **exit 0은 기존 문제가 재현됐다는 뜻이며, 기대 동작이 통과했다는 뜻이 아니다.** 백엔드 수정 이후에는 같은 입력에서 누락·거짓 성공 응답이 사라지는 기대 동작 테스트로 전환해야 한다.

후속 구현의 완료 기준은 구독·처리 기준 유지, 여러 신규 공지와 첫 항목 유지 상황 감지, 일시 전송 실패 재시도, 원본 장애의 명확한 응답, 크론의 실제 API 호출 확인이다. 이후 별도로 통제된 테스트 구독에서 실제 기기 전달까지 확인해야 백엔드 운영 검증을 완료했다고 말할 수 있다.
