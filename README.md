# Dongguk Notice Scraper & Notification Service

동국대학교 일반공지를 스크래핑하여 보여주고, 푸시 알림을 제공하는 서비스입니다.

[![Vercel Deployment](https://deploy-badge.vercel.app/project/dongguk-notice-service)](https://vercel.com/letstakeabreak/dongguk-notice-service)

## Features

- **Web Push Notifications**: 새로운 공지가 올라오면 실시간으로 알림을 보냅니다.
- **Apple Style Design**: iOS/macOS 사용자를 위한 친숙하고 프리미엄한 UI.
- **Responsive Layout**: 데스크톱(2단 컬럼)과 모바일(1단 컬럼) 모두 최적화.
- **Calendar Integration**: 공지 일정을 캘린더에 바로 추가.
- **Interactive Preview**: 목록 클릭 시 상세 내용을 즉시 미리보기.

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Styling**: Vanilla CSS (Variables, Glassmorphism)
- **Scraper**: Cheerio, Axios
- **Notification**: Web Push API, Service Worker

## Deployment

Powered by **Vercel** with Cron Jobs (Every 5 minutes).

`/api/notify` requires an exact `Authorization: Bearer <CRON_SECRET>` header.
Configure the same random secret (at least 16 characters) in each Vercel project
and in the existing GitHub Actions `CRON_SECRET` secret. Missing secrets fail
closed with HTTP 401. Do not place the secret in browser code.

Attachments are limited to the university's HTTPS `/cmmn/fileDown.do` endpoint,
including redirects, and 25 MiB per response. Push subscriptions accept only
the FCM, Mozilla Push and Apple Web Push service hosts; additional providers
require an explicit reviewed host entry. The current subscription store is
in memory and limited to 1,000 entries per process; it is not durable storage
or a distributed rate limiter.

Run `npm test` for the SSRF, HTML sanitization, push, cron authorization and
request size regression checks.

© 2026 Dongguk Notice Service
