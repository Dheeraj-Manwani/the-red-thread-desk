# Known issues

Problems and risks found while building phases 1–6. None of this has been verified against Meta, Cashfree or a real
device yet; [verification.md](verification.md) is the test checklist.

Tags: **[Certain]** confirmed (docs or code), **[Likely]** probably true, **[Guessing]** unknown until tested.

## Blockers before real customers

| # | Problem | Tag | What to do |
|---|---|---|---|
| 1 | Meta only sends comment and DM webhooks from people **without a role on your app** once the app is **Live** with **Advanced Access**. That needs App Review, and production needs business verification. The "own accounts only, no App Review" plan covers testing with tester accounts, not customers. Applies to Instagram and Facebook. | Certain (Meta docs) | Test with your second account added as an app tester. Plan App Review + business verification for `instagram_manage_comments`, `instagram_manage_messages` (Unified login / system-user permissions) and the Page / Messenger permissions. |
| 2 | **Coexistence onboarding** (your current WhatsApp number on the Cloud API) runs in Meta's Embedded Signup. Not confirmed that your own app can run it without a BSP. | Likely | Try it from your Meta app first; fall back to a BSP for onboarding only if Meta requires it. |
| 3 | WhatsApp business-initiated messages start at a low daily limit until the business is verified. | Likely | Business verification (same as #1). |
| 4 | ~~The local database still has the old tables.~~ **Resolved.** `prisma migrate status` reports the database up to date (Nov 2026), and the `webhook_retries` migration applied cleanly on top. | Certain | n/a |

## Bugs and races in the code

| # | Problem | Tag | Where |
|---|---|---|---|
| 5 | ~~**Broadcast double-send**~~ **Fixed.** Overlapping runs (cron + "Send now") could send the same recipients the template again. Now each run claims recipients in one `UPDATE … FOR UPDATE SKIP LOCKED` (PENDING → SENDING) before sending, a broadcast starts only once, and it is marked done only when no claims are in flight. A run that dies mid-send leaves its claims to be failed after 10 minutes, **not resent**: you may need to message those few people by hand. Tested against Postgres with 4 overlapping workers on 120 recipients: each claimed once; the old logic claimed each 4 times. | Certain | `src/lib/broadcasts.ts` (`claim`, `failStaleClaims`, `processBroadcasts`) |
| 6 | ~~**Flow double-advance**~~ **Fixed.** Each flow run (and each link session) now handles one message or tap at a time: `withLock` takes a Postgres advisory lock per run, so a second tap waits, then sees the run moved on (a tap on the old step is ignored as a stale button). A link-session tap within 15 s of the link going out no longer resends it. Waiters poll with a try-lock, so they don't hold database connections. | Certain | `src/lib/locks.ts`, `resumeFlow` / `continueAfterPayment` in `src/lib/flows/engine.ts`, `advanceSession` in `src/lib/engine/session.ts` |
| 7 | ~~**Once-per-person races**~~ **Fixed.** Comments from one person on one post are handled one at a time (lock per channel + post + person), so the second sees the first DM. Story and DM keyword automations lock per automation + person, and an open session from the last 10 minutes counts as started. Tested on Postgres: 6 parallel workers made 6 rows without the lock, 1 with it. | Certain | `src/lib/engine/comments.ts`, `src/lib/engine/story.ts` |
| 8 | **AI cap can overshoot a little:** the month's spend is checked before each call, so concurrent calls can go slightly past the cap. | Certain | `src/lib/ai.ts` |
| 9 | **Manual-reply detection is timing-based.** An echo whose message ID we haven't logged counts as you typing in the app and pauses the bot for 24 h. The bot's own sends get a 3-second head start. If a log write is slower, the bot pauses itself for that person. | Likely | `src/lib/engine/messages.ts` (`handleEcho`) |
| 10 | ~~**Failed webhook events are never retried**~~ **Fixed.** A failed event retries by itself up to three times (due after 2 min, 10 min and 1 h, but run by `/api/cron/webhooks`, which is once a day on the free plan), then waits for **Retry** or **Dismiss** on `/comments`. Events whose function died mid-way (still RECEIVED after 10 minutes) are picked up as failed. A comment row left without any outcome by a crashed try is reused on retry. If a retry finds the comment or message already saved ("duplicate"), it stays failed with a note to check the conversation, because the person may already have got part of the reply. | Certain | `src/lib/engine/process.ts`, `src/app/comments/page.tsx` |
| 11 | ~~**Handoff words match anywhere**~~ **Fixed.** Phrases ("talk to a human", "real person", "baat karni hai", "call me") count anywhere; a lone word ("human", "agent", "insaan") only when the whole message is a short request ("agent please", "I want to talk to an agent"). "My travel agent will pay" no longer hands off. 21 test sentences pass. | Certain | `wantsPerson` in `src/lib/matching.ts` |
| 12 | ~~**Catch-all story automations**~~ **Fixed.** Emoji-only story replies (reactions) no longer run story automations; they stay in the inbox without a notification. The story automation form warns that an automation without keywords answers every text reply. | Certain | `src/lib/engine/story.ts`, `src/app/triggers/trigger-form.tsx` |

## Unknowns that only a live test answers

| # | Question | Tag | Fallback in the code |
|---|---|---|---|
| 13 | Do Instagram / Messenger **private replies accept quick replies**? | Guessing | Resends as plain text asking them to reply "link" (or the button titles). |
| 14 | Does a quick-reply tap count as **consent for the follow check** (`is_user_follow_business`)? | Guessing | Asks them to reply "done"; gives up after 5 checks. |
| 15 | Does the **commenter ID match the DM sender ID**? | Likely | The person's DM ID is stored from the private reply's `recipient_id` (`Contact.dmId`); button payloads carry the session ID. |
| 16 | ~~Does graph.facebook.com accept the token as an **`Authorization: Bearer` header**?~~ **Yes**: every read call with the Instagram system-user token used the header and returned 200 (Nov 2026). | Certain | n/a |
| 17 | Instagram **story replies** arrive with `message.reply_to.story.id`; ice breakers need the `messaging_postbacks` field. | Likely | n/a |
| 18 | **Generic templates (carousels)** work on Instagram (graph.facebook.com, system-user token). | Likely | Design step skips when no designs; no other fallback. |
| 19 | WhatsApp **Coexistence echoes** arrive on `smb_message_echoes`; **ice breakers** (conversational prompts) arrive as the prompt's text. | Likely | n/a |
| 20 | **Catalogue feed format** of the Red Thread site. | Guessing | The sync accepts many common field names (top of `src/lib/catalogue.ts`). Needs the real URL. |
| 21 | Cashfree payment link webhook matches the docs: JSON body (one docs page says form data), signature over timestamp + body with no dot between (another says with one). | Likely | Order found by link ID. A wrong signature format shows as 401 in Cashfree's webhook logs. |

## Limits of the design (by choice, for now)

| # | Limit | Tag |
|---|---|---|
| 22 | ~~Contacts on different channels are linked by phone, not merged.~~ **Changed in phase 9.** Contacts now belong to a **person**: same phone = same person automatically, and you can join or separate chats by hand on the conversation screen. A chat you separate that shares a phone number with the other can be joined again the next time its phone is saved. | Certain |
| 23 | ~~**Photo answers from Instagram / Messenger** are CDN links that can expire.~~ **Fixed in phase 12:** when a flow saves a photo answer for an order, the photo (Instagram / Messenger link or WhatsApp media) is copied to storage once and shown on the order. It needs `BLOB_READ_WRITE_TOKEN` in production. Photos saved before phase 12 aren't copied. | Likely |
| 24 | Inbox replies are blocked **outside the 24 h window**. Meta's `HUMAN_AGENT` tag (7 days) needs its own App Review, so it isn't used. | Certain |
| 25 | **WhatsApp rates** in `.env` (₹0.86 marketing, ₹0.115 utility, before 18% GST) are the plan's estimates, not Meta's rate card. The broadcast preview is an upper bound: utility messages inside an open window are free. Spend this month is estimated from broadcasts only. | Likely |
| 26 | **AI model** defaults to `claude-opus-5-5` at low effort (about ₹0.15 per message). `AI_MODEL=claude-haiku-5-5` is much cheaper; untested which classifies Hinglish better. | Likely |
| 27 | **Push notifications** need HTTPS and a VAPID subject (an https `APP_URL` or `VAPID_SUBJECT`). On iPhone they only work from the installed app (iOS 16.4+). | Certain |
| 28 | **Cloudflared tunnel URL changes** on every restart: update `APP_URL` and every webhook callback in Meta and Cashfree each time. | Certain |
| 29 | **Prisma CLI's `latest` npm tag is a pre-release** (8.0.0-rc). The CLI is pinned to 7.10.1 to match the client; don't run `pnpm up prisma --latest`. | Certain |
| 30 | **Neon free tier scales to zero**, so the first webhook after an idle spell is slower. Meta tolerates it, but watch for timeouts. | Likely |
| 31 | Instagram **link-preview crawlers** are filtered from click counts by user agent; a crawler with an unknown UA would still count. | Likely |
| 32 | **Vercel Hobby runs cron jobs at most once a day**, so `vercel.json` only has daily jobs. Automatic webhook retries are up to a day apart (Retry on `/comments` is immediate). Follow-ups and broadcasts are parked (`src/lib/coming-later.ts`) and unscheduled: bringing them back needs their every-minute jobs again, so Pro or an outside scheduler calling the routes with `Authorization: Bearer $CRON_SECRET`. | Certain |
| 33 | **Attribution is "latest touch in 60 days".** An order is credited to the most recent comment, code or ad from that person in the 60 days before it (else their first touch). People who message directly, without a comment, code or ad, aren't credited to any post. Ready-made template sales on the Red Thread site aren't counted (roadmap open question 7). | Certain |
| 34 | **Click-to-WhatsApp ad fields** (`referral.source_type`, `source_id`, `headline`) and Messenger / Instagram `referral` (`ad_id`, `ref`, `source`) are read as Meta documents them, but not seen live yet. | Likely |
| 35 | **Codes match whole words**: "IG7" in a message counts, "IG70" doesn't count as IG7. Everyday words are refused as custom codes, but a code that's also a real word someone types (e.g. a name) would be recorded as a touch. | Certain |
| 36 | **Admin screens moved into the `src/app/(admin)` route group** so the public `/go` page doesn't get the admin nav. URLs are unchanged. Imports of route files use `@/app/(admin)/…`. | Certain |
| 37 | **YouTube channel-wide comment list** (`commentThreads?allThreadsRelatedToChannelId`) is used first; if Google refuses it, Refresh reads your last 30 days of videos one by one (max 15, 1 unit each) and says so. Not seen live yet. | Guessing |
| 38 | **Links in Shorts comment replies** are probably not clickable, and replies with links or phone numbers can be held as spam. The default replies point to your channel page and mention the code instead. | Likely |
| 39 | **YouTube quota meter counts this app's calls only.** Another tool using the same Google Cloud project would use quota the meter doesn't see; Google's console shows the true total. | Certain |
| 40 | **Only top-level YouTube comments are read**, not replies inside threads. A refresh reads at most 500 new comments; the first one looks back 7 days. Shorts are told apart by length (3 minutes or less). | Certain |
| 41 | **YouTube commenters can't be joined to their WhatsApp chat automatically** (YouTube gives no phone). Their code on WhatsApp is credited to the Short; join the two by hand with "Same person as…" if you want one person. | Certain |
| 42 | **Google sign-in expires after 7 days while the OAuth consent screen is in Testing.** Publish it (In production); for your own channel the "unverified app" warning is fine. If Google revokes access, Refresh says "Connect YouTube again". | Likely |
| 43 | **Follow-ups start from flows and link automations only** (comment DMs, story replies, DM keywords, code flows). Ice breaker replies without a flow and people who just message you don't start a sequence. | Certain |
| 44 | **A step due outside the 24-hour window is a task, not a message**, unless it's WhatsApp with an approved template. On Instagram and Messenger there's no way around Meta's window without the HUMAN_AGENT tag (#24). | Certain |
| 45 | **Lead status is computed, not stored**: Hot = buying interest in 3 days (flow, link session, order or code), or event within 60 days and active this week; Warm = active in 14 days. "Asked the price" by AI intent alone doesn't count unless an automation started. | Certain |
| 46 | **Stored files are public behind long random links** (Vercel Blob public access, random suffix). Anyone given a link can open the file, customer photos included. A photo removed in the form before sending stays in storage, unused. | Certain |
| 47 | **The form and proof pages are protected only by their link** (16 random characters). Anyone with a form link can see and change that order's details until it's delivered; anyone with a proof link can approve it. Don't post these links publicly. | Certain |
| 48 | **Business days skip Sundays only.** Diwali and other holidays aren't skipped: change the due date by hand on the Details tab. Rush is fixed at "ready less than 7 days before the event" (`GUEST_NOTICE_DAYS` in `src/lib/fulfilment.ts`), not a setting. | Certain |
| 49 | **WhatsApp downloads the final file from its link.** Limits as Meta documents them: images 5 MB, videos 16 MB (bigger go as a document), documents 100 MB (bigger go as a link). A file WhatsApp can't fetch fails later, as a failed message status, not when you press Send. Development links (`localhost`) can't be fetched. Not seen live. | Likely |
| 50 | **Approving on the proof page doesn't open Meta's 24-hour window** (a web page isn't a message). If the window has closed by then, the app can't send the final file: ask them to reply in chat, or send it from the WhatsApp app and press "Mark delivered". A WhatsApp utility template for "your invite is ready" isn't built. | Certain |
| 51 | **The quote amount is locked while an unpaid payment link is out**, because the link is for the old amount. To change it, wait for the link to expire and make a new one, or cancel the order and quote again. | Certain |
| 52 | **Vercel Blob storage and transfer cost money beyond the free allowance**, and invite videos are large. Check Vercel's Blob pricing for your plan; old proof videos can be deleted from the Blob store by hand. | Likely |
| 53 | **The dev server now picks up a new Prisma client after `prisma generate`** (`src/lib/db.ts` makes a fresh client when the generated code changes). Before this, every migration needed a dev-server restart. | Certain |
| 54 | **Post Kit doesn't post for you**, and upload page addresses belong to the platforms: if one changes, edit `uploadUrl` in `src/lib/post-platforms.ts`. AI can't watch the video; it writes from your description only. | Certain |
| 55 | **If a comment or an import arrives before the kit's post is recognised**, the post gets an automatic code as well. Both codes count for it, but Content shows the automatic one. | Certain |
| 56 | ~~**`next build` failed on every `[id]` admin page**~~ **Fixed (Dec 2026).** `usePathname()` in the new sidebar made whole pages wait for the address. Now only the menu highlights do (`WithPathname` in `src/components/app-shell.tsx`); don't call `usePathname` outside it. | Certain |
