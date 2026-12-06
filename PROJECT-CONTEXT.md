# Stayea — Project Context

- **Project:** Stayea — Phu Quoc travel, stay, transport rental, experience & PMS marketplace serving Customer (`stayea.com`), Partner Hub (`hub.stayea.com`), and Admin Portal (`admin.stayea.com`).
- **Tech stack:** Next.js 16 (Turbopack, `apps/admin-shadcn`), NestJS 11 + Drizzle ORM (`apps/api`, `packages/database`), PostgreSQL 17, Redis 7 (`stayea-cache` Pub/Sub SSE), PM2 cluster + Nginx on Ubuntu VPS.
- **Current phase:** Live production with real partners, fleet verification, bookings, and SePay VietQR webhooks.
- **Key constraints:** Zero-downtime live deployments, daily automated PostgreSQL backups (`/usr/local/sbin/stayea-db-backup.sh`), strict server-side pricing and PCI-safe payments (SePay VietQR / bank transfer only; no raw card PAN collection).
- **Definition of done:** `typecheck`, unit tests, PostgreSQL E2E tests, and production builds green on `main`, followed by verified live deploy.
