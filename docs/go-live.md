# Going live

How to put the app online, in order. **You** = needs your account, a payment or a secret. **Claude** = can be done for
you in a session. Values go in Vercel, never in the code.

## 1. Accounts

- [ ] **You:** make the GitHub repository private (it's public now): repository > Settings > General > Danger Zone >
      Change visibility.
- Vercel's free **Hobby** plan is enough to set up and test: every scheduled job in `vercel.json` runs once a day,
  which is all it allows. Vercel means Hobby for non-commercial use, so plan to move to **Pro** when real customers
  use the app. Follow-ups and broadcasts are parked (`src/lib/coming-later.ts`) and have no scheduled job.
- [ ] **You:** Vercel > Add New > Project: connect GitHub and give Vercel access to `the-red-thread-desk`. Stop before
      pressing Deploy.

## 2. Code and project

- [ ] **Claude:** commit and push whatever is new.
- [ ] **Claude:** create the Vercel project from the repository, without deploying yet.

## 3. Database

- [ ] **You:** project > Storage > Create Database > **Neon**, region **Singapore**, password sign-in (not OIDC), no
      custom prefix. Connect it to **Production** only. It adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for you.
      The app itself also runs in Singapore (`regions` in `vercel.json`), so the two are close together.

The tables are created by the first release (`scripts/vercel-build.mjs`), and updated by every later one.

## 4. Keys

**You:** project > Settings > Environment Variables, for **Production**. You can paste the contents of your `.env`, then:

- [ ] **Remove `DATABASE_URL`** from what you pasted. Yours points at your computer; Neon adds the right one.
- [ ] `APP_URL`: change it to the live address, e.g. `https://<project>.vercel.app`, with no slash at the end.
- [ ] `ADMIN_PASSWORD`: choose a long one. Without it nobody can log in, you included.
- [ ] `CRON_SECRET`: any long random text (letters and numbers). Vercel sends it with each scheduled job.

Later, when you set up each service (the steps are in the [README](../README.md)): `FACEBOOK_*`, `WHATSAPP_*`,
`GOOGLE_*`, `CASHFREE_*`, `ANTHROPIC_API_KEY`, `BLOB_READ_WRITE_TOKEN`. Changing a key needs a redeploy to take effect.

## 5. Deploy and check

- [ ] **Claude:** deploy to production and read the build log.
- [ ] `/` asks for the login, then shows Today. `/go` opens without a login.
- [ ] Settings shows @theredthreadcards.

## 6. Point Instagram at the live app

- [ ] **You:** Meta app > Use cases > Instagram API > API setup with Unified login > Configure webhooks. Callback
      `https://<live address>/api/webhooks/instagram`, verify token = your `INSTAGRAM_VERIFY_TOKEN`, fields `comments`,
      `messages`, `messaging_postbacks`.
- [ ] **You:** in the live app, Settings > Instagram > Details > Subscribe to webhooks.
- [ ] **You:** comment from an account that's a **tester** on the Meta app; it should show in Comment log. Then work
      through [verification.md](verification.md).

## 7. Real customers

- [ ] **You:** Meta business verification and App Review (Advanced Access). Until both pass, only testers get
      auto-replies. It can take weeks.
