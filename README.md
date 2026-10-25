# 동국공지

동국대학교 일반공지를 모아 목록·본문·첨부파일을 보여 주는 독립 서비스입니다.

- 운영 주소: https://dongguk-notice-service.vercel.app
- 화면: Next.js 16.4 / React 19 / TypeScript. 데스크톱·태블릿 분할 화면과 모바일 목록·상세 전환.
- UI 언어: 한국어·영어·일본어·중국어 간체·베트남어. 공지 원문은 한국어 유지.
- 디자인 및 Figma: [디자인 기록](docs/renewal/DESIGN_KO.md)

## 실행과 검증

```sh
npm ci
npm run dev
npm test
npm run build
npm run test:routes
```

공지 수집과 첨부파일은 동국대학교 서버를 읽습니다. `/api/scrape`는 목록,
`/api/scrape/:id`는 본문·첨부를 반환합니다. 원본 장애를 빈 목록 성공으로 처리하지 않습니다.
`/api/attachment`는 대학의 HTTPS `/cmmn/fileDown.do`만 허용하고 리다이렉트도 같은 규칙을 적용합니다.
파일 크기·시간 제한과 HTML 오류 응답 검사를 통과한 파일만 다운로드합니다.

## 알림 운영 상태

**현재 운영 푸시는 아직 활성화되지 않았습니다.** 2026-10-25 점검에서 VAPID 키 미설정,
GitHub Actions `CRON_SECRET` 미설정, 메모리 기반 구독·공지 처리 상태를 확인했습니다.
Upstash 무료 Redis 연결은 사용자의 Marketplace 약관 동의를 기다리고 있습니다.
구독 저장·다중 공지 감지·구독별 재시도를 영구 저장소로 옮긴 뒤 발송을 활성화해야 합니다.

이번 수정은 알림 딥링크·서비스워커·기존 구독 재등록, 발송 결과 집계,
404/410 구독 만료 처리, 임시 오류의 503 응답을 포함합니다. 임시 오류가 발생하면
마지막 공지 ID를 진행시키지 않습니다. 현재 메모리 상태에서는 재시작 유실과 부분 성공 후
중복 재전송이 여전히 가능하므로, 이 변경만으로 운영 알림 완료를 주장하지 않습니다.

발송에 필요한 환경변수:

- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`: 브라우저에 제공하는 공개키
- `VAPID_PRIVATE_KEY`: 서버 전용 비밀키
- `VAPID_SUBJECT`: 실제 서비스 연락처 또는 HTTPS 사이트 주소
- `CRON_SECRET`: 16자 이상의 임의 비밀값. Vercel과 GitHub Actions에 같은 값 설정

현재 저장소 스케줄은 GitHub Actions의 **30분 간격**입니다.
`/api/notify`는 정확한 `Authorization: Bearer <CRON_SECRET>`만 허용합니다.
비밀값을 소스·브라우저 코드·로그에 기록하지 않습니다.

## 배포

Vercel 대상은 `Miro's projects / dongguk-notice-service`입니다.
환경을 확인한 뒤 프로덕션 빌드를 도메인 연결 없이 먼저 배포하고,
실제 목록·첨부·화면을 확인한 같은 빌드를 승격합니다.

```sh
vercel project inspect --non-interactive
vercel deploy --prod --skip-domain
# 위 배포 URL에서 검증 후
vercel promote <verified-deployment-url>
```

[기존 백엔드 진단](docs/renewal/BACKEND_REVIEW_KO.md)은 수정 전 기록입니다.
[화면 검증](docs/renewal/VERIFICATION_KO.md)과 후속 배포 기록을 구분해 읽습니다.
