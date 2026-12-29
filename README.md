# Red Thread Autoreply

Lead platform for Red Thread: comment-to-DM automation on Instagram and Facebook, WhatsApp, YouTube Shorts, and
where each sale came from.

- **Phase 1:** per-post comment automations, follow gate (Instagram), tracked links, comment log, STOP/START, token refresh.
- **Phase 2:** Facebook Page comments and Messenger on the same engine, per-post stats, Instagram story replies, ice breakers.
- **Phase 3:** flow builder (React Flow) with buttons/branches, questions, a package picker, tags and conditions.
- **Phase 4:** inbox and contacts for both channels, handoff to you (bot pauses 24 h), PWA with push notifications.
- **Phase 5:** catalogue sync from the Red Thread site, design carousel, Cashfree payment links + webhook, order
  intake, orders Kanban.
- **Phase 6:** WhatsApp Cloud API (Coexistence) in the inbox and flows, DM keyword automations on every channel,
  templates and broadcasts with a cost preview, AI intent for Hinglish with a monthly cap, full dashboard and funnel.
- **Phase 7:** advisory locks against double taps and duplicate DMs, webhook retries with Retry / Dismiss, stricter
  handoff words, emoji-only story replies ignored.
- **Phase 8:** an "i" help button on every screen and a Start here page.
- **Phase 9:** Content (creatives, per-post codes, funnel to revenue), one person across channels, link-in-bio page
  `/go` with a tracked WhatsApp button, click-to-WhatsApp ad and code attribution.

- **Phase 10:** YouTube Shorts: connect with Google, **Refresh YouTube** (never polled) reads uploads and new comments,
  automations draft replies with the Short's code for your review, quota meter (10,000 units a day).

- **Phase 11:** follow-up sequences (switched off until you turn them on) that stop when people pay, reply or opt
  out, tasks when Meta's window is closed, the Today screen as home, Hot / Warm / Cold leads, snooze and mark lost,
  a 9 am push.

- **Phase 12:** custom orders from quote to delivery: quote with scope, due dates (business days, Sundays off),
  rush warnings, a details form for customers (`/f/…`, with photo uploads), proofs they approve or comment on
  (`/p/…`), delivery of the final file on WhatsApp, a Calendar, and "event in February" broadcasts.

- **Post Kit:** one video, a ready-to-paste text and code for each platform (Instagram, YouTube, Facebook, Threads,
  Pinterest, Snapchat, ShareChat, Moj, and more), written by the app or pasted in as JSON. You post by hand; the app connects the post and counts who came from it.

Next up: phase 13 (after the sale) in [docs/roadmap.md](docs/roadmap.md).

> **None of this has been verified against Meta yet.** See [docs/verification.md](docs/verification.md) for the test
> checklist and [docs/known-issues.md](docs/known-issues.md) for known problems and risks.

## Local setup

```powershell
pnpm install
copy .env.example .env          # then fill in the values
pnpm db:up                      # Postgres in Docker on localhost:5432
pnpm db:migrate                 # creates the tables
pnpm prisma generate            # Prisma 7 no longer generates on migrate
pnpm typecheck
pnpm dev
```

Meta needs a public HTTPS URL for webhooks. Run a tunnel and put its URL in `APP_URL`:

```powershell
cloudflared tunnel --url http://localhost:3000
```

The URL changes on every restart: update `APP_URL` and both callback URLs in Meta each time.

## Meta setup

In Development mode Meta only sends webhooks for people with a role on the app, so add your test accounts as testers.
Real customers need App Review (Advanced Access) and business verification. See `docs/verification.md`.

### Instagram (API setup with Unified login)

New Meta apps can't use "API setup with Instagram login" any more. This app uses a **system-user token** on
`graph.facebook.com` and addresses the Instagram account by its ID. No Facebook Page is needed.

1. Use cases > Instagram API > API setup with Unified login: connect the Red Thread business portfolio.
2. Business Suite > Settings > Accounts > Instagram accounts: make sure the account is listed and copy its ID
   (starts with `1784…`) into `INSTAGRAM_ACCOUNT_ID`. Sign in to Business Suite with Facebook, not Instagram; an
   Instagram login can't open Settings.
3. Business Suite > Settings > Users > System users: give the system user full control of the app and the Instagram
   account, then Generate token (never expires) with `instagram_basic`, `instagram_manage_messages`,
   `instagram_manage_comments`. Put it in `INSTAGRAM_ACCESS_TOKEN`.
4. `META_APP_SECRET` = App settings > Basic > App secret. One secret signs Instagram, Facebook and WhatsApp webhooks.
5. Webhooks (same Unified login page, "Configure webhooks"): callback `https://<tunnel>/api/webhooks/instagram`,
   verify token = `INSTAGRAM_VERIFY_TOKEN`, fields `comments`, `messages`, `messaging_postbacks`.
6. In `/settings`, open the details under Instagram and click "Subscribe to webhooks".

### Facebook Page and Messenger

1. Add the Messenger product to the same Meta app. Red Thread's system-user token currently sees no Facebook Page
   (`GET /me/accounts` is empty), so connect or create the Page in the business portfolio first.
2. Get a Page token: in Graph API Explorer, get a user token with `pages_show_list`, `pages_manage_metadata`,
   `pages_messaging`, `pages_read_engagement`, `pages_manage_engagement` and `pages_read_user_content`. Exchange it for a
   long-lived token, then `GET /me/accounts` and copy the Page's `access_token` into `FACEBOOK_PAGE_ACCESS_TOKEN`.
   Untested alternative: assign the Page to the same system user and read `GET /{page-id}?fields=access_token` with
   its token, so one system user covers every channel.
3. Webhooks are signed with `META_APP_SECRET` (same app).
4. Webhooks > Page: callback `https://<tunnel>/api/webhooks/facebook`, verify token = `FACEBOOK_VERIFY_TOKEN` (or the
   Instagram one), fields `feed`, `messages`, `messaging_postbacks`.
5. In `/settings`, open the details under Facebook and click "Subscribe to webhooks".

### Cashfree

1. Merchant dashboard > Developers > API Keys, switched to **Test**: put the App ID and secret key in
   `CASHFREE_APP_ID` / `CASHFREE_SECRET_KEY` and leave `CASHFREE_ENV="sandbox"` until everything is verified.
2. Developers > Webhooks > Add webhook endpoint: `https://<tunnel>/api/webhooks/cashfree`, with the payment link
   events. Webhooks are signed with the secret key, so there is no separate webhook secret.
3. If creating a link fails with "link_creation_api is not enabled", ask Cashfree support to enable Payment Links.
4. To go live: switch the dashboard to **Prod**, use those keys and set `CASHFREE_ENV="production"`.

### WhatsApp (Coexistence)

1. Onboard your current WhatsApp Business number to the Cloud API with Coexistence (Meta's Embedded Signup);
   the WhatsApp Business app on your phone keeps working and its sends reach us as echoes.
2. Put the phone number ID, WhatsApp Business Account ID and a system-user token in `.env`.
3. Same Meta app > WhatsApp > Configuration: callback `https://<tunnel>/api/webhooks/whatsapp`, verify token
   `WHATSAPP_VERIFY_TOKEN`, fields `messages`, `message_template_status_update`, `smb_message_echoes`.
4. In `/settings`, open the details under WhatsApp and click "Subscribe to webhooks".

### AI intent

Set `ANTHROPIC_API_KEY`. Default model `claude-opus-5-5` at low effort (about ₹0.15 per message); set `AI_MODEL`
to `claude-haiku-5-5` to cut that sharply. `AI_MONTHLY_CAP_USD` stops calls for the month once reached.

### Catalogue

Set `CATALOGUE_URL` to a JSON list of designs on the Red Thread site (`CATALOGUE_TOKEN` if it needs a bearer token).
The field names it understands are listed at the top of `src/lib/catalogue.ts`.

### File storage (custom orders)

In Vercel: Storage → Create → Blob, connect it to the project, and copy the read-write token into
`BLOB_READ_WRITE_TOKEN`. Customer photos (details form), proofs and final invites go there, with long random links.
Uploads go straight from the browser to Blob, so large videos don't hit Vercel's 4.5 MB request limit. In development
without a token, files are kept in `.uploads/` (git-ignored) and served from `/api/files/`.

## How it works

Webhook routes verify the signature, save each event, answer 200, then process it with `after()`.

- **Comment** → automation match (post-specific, then all posts, then default) → private reply → either the fixed
  journey (button tap → follow check on Instagram → tracked link) or a **flow**.
- **Story reply** (Instagram) → story automation → DM → follow check → link, or a flow.
- **Ice breaker tap** → reply + link, or a flow.
- **Flows** run step by step and wait on buttons, answers and follow rechecks. After a private reply they pause until the
  person replies, because Meta allows no further messages before that.

Production: Vercel + Neon (free Hobby plan to set up and test, Pro for real customers), step by step in [docs/go-live.md](docs/go-live.md). `DATABASE_URL` is Neon's pooled connection
string; each production release runs the migrations itself (`scripts/vercel-build.mjs`).
