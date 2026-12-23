---
title: "Newsletter Editor System"
description: "Newsletter Editor System"
---

# Newsletter Editor System

## Overview

Separate newsletter creation/sending system at `/subscriber/newsletter`, independent from the members portal. Uses OTP-based auth (not Clerk).

## Architecture

```
Members Board (/members)                 /subscriber/newsletter
─────────────────────────                 ──────────────────────
Newsletter panel (power >= 100):          OTP login → editor:
- Add/remove authorized emails            - Create/edit/delete drafts (Newsletters tab)
- Manages WHO can access the editor       - Send event announcements (Event Mail tab)
                                          - Upload PDF/Word → extract text
                                          - Send to all subscribers
```

## Auth Flow (OTP)

1. User enters email at `/subscriber/newsletter`
2. Backend checks authorization:
   - Is email in `newsletter_authorized_emails` table? → allowed
   - Is email a registered member with power_level != 30? → allowed
   - Otherwise → 403
3. 6-digit OTP sent through `sendEmail()` (Spacemail SMTP via `MailTransport`; expires 5 min)
4. User enters OTP → verified → 24h session token created
5. Session stored in `localStorage` as `nl_editor_session`

## Database Tables (`NEWSLETTER_DB`, `newsletter-db`)

These tables live in the separate `newsletter-db` D1 database (binding `NEWSLETTER_DB`).
The copies in `180dc-db` are frozen legacy backups. `ensureNewsletterTables` creates them.

```sql
newsletter_authorized_emails (email TEXT PRIMARY KEY, added_by TEXT, created_at DATETIME)
newsletter_otp_codes (id TEXT, email TEXT, code TEXT, expires_at DATETIME, used INTEGER)
newsletter_sessions (id TEXT, email TEXT, expires_at DATETIME)
newsletter_subscribers (id TEXT, email TEXT UNIQUE, active INTEGER)
newsletters (id TEXT, title TEXT, description TEXT, content TEXT, source_file_url TEXT, image_url TEXT, email_subject TEXT, sent_at DATETIME, recipient_count INTEGER)
```

## Backend Endpoints

All under `apps/admin-api/index.ts`.

### Public (no auth)
- `POST /api/newsletter-editor/otp/send` — send OTP to email
- `POST /api/newsletter-editor/otp/verify` — verify OTP, return session token

### OTP Session Auth (Bearer: session token)
- `GET /api/newsletter-editor/me` — check session
- `POST /api/newsletter-editor/logout` — destroy session
- `GET /api/newsletter-editor/drafts` — list own drafts
- `POST /api/newsletter-editor/drafts` — create/update draft
- `DELETE /api/newsletter-editor/drafts/:id` — delete own draft
- `POST /api/newsletter-editor/send` — send your own post to all subscribers; `testEmail` must be the session email
- `POST /api/newsletter-editor/send-event` — send event mail; test sends only to the session email; attachments are rejected

### Admin (requires board power_level >= 100, uses admin token auth)
- `GET /api/newsletter-editor/admin/authorized-emails` — list authorized emails
- `POST /api/newsletter-editor/admin/authorized-emails` — add email
- `DELETE /api/newsletter-editor/admin/authorized-emails/:email` — remove email

### Existing Public Newsletter Endpoints (were broken, now fixed)
- `GET /api/newsletter` — list published posts
- `GET /api/newsletter/:id` — single published post with sanitized `content`; drafts 404
- `POST /api/newsletter/subscribe` — subscribe (idempotent, rate-limited)
- `POST /api/newsletter/unsubscribe/request` — mail a tokenized unsubscribe link
- `POST /api/newsletter/unsubscribe/:token` — unsubscribe by token; updates local subscriber storage
- `GET /api/newsletter/unsubscribe?email=...` — retired; 302s to the request page
- `GET /api/newsletter/subscribers/count` — public count (rate-limited)
- `GET /api/health` — health/provider check

## Frontend Files

| File | Purpose |
|------|---------|
| `apps/frontend/src/pages/NewsletterEditorPage.tsx` | OTP login + newsletter/event mail editor page |
| `apps/frontend/src/pages/SubscriberPage.tsx` | Public subscriber page (Clerk Google auth) |
| `apps/frontend/src/pages/NewsletterPostPage.tsx` | Public post page (`/newsletter/:slug`) |
| `apps/frontend/src/pages/UnsubscribePage.tsx` | Public unsubscribe request/token page (`/unsubscribe`, `/unsubscribe/:token`) |
| `apps/frontend/src/sections/NewsletterSection.tsx` | Landing page newsletter section |
| `apps/frontend/src/pages/members/NewsletterSection.tsx` | Members board — authorized email management only |
| `apps/frontend/src/main.tsx` | Routes: `/subscriber`, `/subscriber/newsletter`, `/newsletter/:slug`, `/unsubscribe` |

## Routes (main.tsx)

- `/subscriber` — Clerk-based subscriber page (Google sign-in, Terms & Conditions consent)
- `/subscriber/newsletter` — OTP-based newsletter/event mail editor (no Clerk)
- `/newsletter/:slug` — Public newsletter post
- `/unsubscribe` and `/unsubscribe/:token` — unsubscribe request/token page

## Key Fixes Applied

### Auth Middleware (index.ts)
1. Added newsletter public routes to `isPublicRoute()`:
   - `POST /api/newsletter/subscribe`
   - `GET /api/newsletter/unsubscribe`
   - `GET /api/newsletter/subscribers/count`
2. Added `GET /api/newsletter` to public GET routes
3. OTP endpoints bypass admin token auth:
   ```typescript
   if (url.pathname.startsWith("/api/newsletter-editor/") && !url.pathname.startsWith("/api/newsletter-editor/admin/")) {
     await next(); return;
   }
   ```
4. Admin endpoints (`/api/newsletter-editor/admin/*`) still require board auth

### Wrangler Migration (wrangler.toml)
- Removed `[[migrations]]` block for ChatRoomDO — it was already deleted via dashboard
- Migration tags conflict with dashboard-deployed versions

## Environment Variables

| Variable | Location | Purpose |
|----------|----------|---------|
| `SPACEMAIL_SMTP_USER` | Cloudflare Worker secret + `.dev.vars` | Spacemail mailbox login |
| `SPACEMAIL_SMTP_PASS` | Cloudflare Worker secret + `.dev.vars` | Spacemail mailbox password |
| `VITE_CLERK_PUBLISHABLE_KEY` | `apps/frontend/.env` | Clerk auth for subscriber page |
| `SITE_URL` | `wrangler.toml` `[vars]` + `.dev.vars` | Public post/CTA base (`https://180dcvitc.org`). |
| `NEWSLETTER_DB` | D1 binding (`wrangler.toml`) | Separate `newsletter-db` database holding all newsletter tables. |

## Email Delivery

All sending goes through the provider-agnostic `MailTransport` interface
(`apps/admin-api/lib/mail-transport.ts`); `apps/admin-api/lib/spacemail.ts` is the
Spacemail SMTP adapter. `sendEmail()` in `index.ts` is the single composition point.

- **Provider:** Spacemail SMTP over TLS at `mail.spacemail.com:465`, authenticated with
  `SPACEMAIL_SMTP_USER` and `SPACEMAIL_SMTP_PASS`. There is no Nightmail or Resend fallback.
  Marketing and transactional mail both use the same SMTP transport.
- **Queue:** newsletter/event/meet campaigns insert an `email_queue` row and return
  `queued`/`total`; the `* * * * *` cron drains one personalized message per recipient,
  tracking outcomes in `email_deliveries`.
- **Attachments:** newsletter attachments were removed with the R2 upload routes. Post
  images are external URLs; event mail rejects `sourceFileUrl`. The Letter Studio PDF path
  uses a MIME attachment over SMTP.
- **Secrets:** SMTP credentials are read from Worker secrets and never logged.

## Email Templates

Newsletter drafts store `content` as plain text or basic HTML; the API sanitizes it on save.
There is no PDF/DOCX/image upload for newsletters or event mail. Post images must be
externally hosted HTTPS URLs.

All subscriber emails include a tokenized unsubscribe link. The queue replaces
`%%UNSUBSCRIBE_URL%%` per recipient:
```
To stop receiving emails from 180DC, click here to unsubscribe.
→ https://180dcvitc.org/unsubscribe/<unsubscribe_token>
```
Welcome and welcome-back emails carry the subscriber's token URL directly.

### Newsletter post + email
- The canonical post is rendered by the SPA at `/newsletter/:slug`.
- `apps/admin-api/lib/newsletter-email.ts` renders the same sanitized post as table-based,
  inline-styled email: masthead, issue bar, title/dek, cover, content, "View in browser",
  "Read on the web" CTA, and an unsubscribe footer.
- When the full embed exceeds 100,000 bytes, the renderer falls back to a teaser (title,
  dek, CTA) so Gmail's ~102 KB clip never cuts the message.

### Event Mail (`eventMailEmailHtml`)
- Dark header with green accent text, "Upcoming Event" label, title/description, optional
  external poster image, "Learn More" CTA, unsubscribe footer.
- Attachments are rejected; link to long-form files in the description.

### Welcome/Re-subscribe Emails
- Sent on first subscribe or re-subscribe; include the subscriber's tokenized link.
- Re-subscribe rotates the token.

### Send Mail (members portal, `/api/send-email`)
- Uses a plain personal template (system fonts, no images/social footer) instead of the
  branded marketing shell. Newsletter/event mail keeps the branded template.

## Subscriber Terms & Conditions

The `/subscriber` page displays Terms and Conditions that include:
1. Consent to receive newsletter communications
2. Consent to receive event updates (workshops, seminars, promotional events)
3. Link to unsubscribe at `180dcvitc.org/unsubscribe`

## Deploy Commands

```bash
# Backend
cd apps/admin-api
npx wrangler deploy

# Frontend
cd apps/frontend
npm run build
# Then deploy to Cloudflare Pages
```

## Known Gotchas

1. **ChatRoomDO migration error**: Don't use migration tags if class was already deleted via Cloudflare Dashboard. Remove `[[migrations]]` block.
2. **Newsletter public routes**: Must be explicitly in `isPublicRoute()` or the auth middleware returns 401.
3. **Newsletter editor admin routes**: Must NOT bypass auth middleware — they need board-level auth for `requireBoard()`.
4. **Power level 30 exclusion**: OTP access is denied to members with power_level == 30. Everyone else (including non-members in the authorized list) can access.
