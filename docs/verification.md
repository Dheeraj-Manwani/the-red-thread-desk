# Verification checklist

Everything below is **built but not verified against Meta**. Code compiles, lints and builds. Tick items off during live testing.

Tags: [Certain] / [Likely] / [Guessing] = how sure we are the code matches Meta's real behaviour.
Known problems and risks, including code races to fix: [known-issues.md](known-issues.md).

## Before any live test

- [ ] Reset the local DB to the squashed `init` migration: `pnpm prisma migrate reset` (Prisma asks for your consent), then `pnpm db:migrate`.
- [ ] Fill `.env`: `META_APP_SECRET`, `INSTAGRAM_VERIFY_TOKEN`, `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_ACCOUNT_ID`, `FACEBOOK_PAGE_ACCESS_TOKEN`, `ADMIN_PASSWORD`.
- [ ] Add your second Instagram / Facebook account as a **tester** on the Meta app. In Development mode Meta only sends webhooks for people with a role on the app. [Certain, Meta docs]
- [ ] `cloudflared tunnel --url http://localhost:3000`, put the URL in `APP_URL`, restart `pnpm dev`.

## Post Kit

- [ ] Run `pnpm db:deploy` (migrations `post_kit`, `post_kit_tiktok` and `post_kit_more_platforms`).
- [ ] In Edge, signed in everywhere: "Open all upload pages" opens every tab after pop-ups are allowed once. Do Facebook's and Pinterest's pages land on the upload form? [Likely]
- [ ] Post a real Reel with its text, paste the link, press "I've posted it": the card says Connected and the Reel shows in its creative on Content. [Likely]
- [ ] Same for a Facebook Page reel (a "share" link has no post number, so it's recognised by the code in the text). [Likely]
- [ ] Same for a Short: Connected at once, no YouTube quota used; after Refresh there's no second copy of it on Content.
- [ ] Send the Pinterest code on WhatsApp from another phone: the Pinterest card says 1 person.
- [ ] Upload pages and steps for the newer platforms are from memory or third-party guides: try each once and fix what's wrong (Snapchat web, Moj, ShareChat and Arattai especially). [Guessing]
- [ ] Paste JSON: "Copy instructions for AI", give them to an AI chat, paste its reply. The kit has only those platforms and every text has its real code.
- [ ] With `ANTHROPIC_API_KEY` set: AI texts keep to the facts you gave, include the code, and the cost shows on Dashboard.
- [ ] In production: a video over 20 MB uploads straight to Blob, plays on the kit page and downloads.

## Phase 1: Instagram comment → DM → follow → link

- [ ] Webhook verification (GET) succeeds in the Meta dashboard.
- [ ] A comment webhook arrives and shows in `/comments`.
- [ ] Private reply is delivered. **Does it accept quick replies?** If not, the text fallback is sent ("Reply link"). [Guessing]
- [ ] `recipient_id` from the private reply matches the DM sender ID (Contact.dmId gets set if not). [Likely]
- [ ] Public reply posts under the comment.
- [ ] Tapping the button gives consent for the follow check (`is_user_follow_business`). If not, the "reply done" path runs. [Guessing]
- [ ] Non-follower → follow prompt → follow → recheck → link.
- [ ] Short link redirects and counts a click; the link-preview crawler is not counted.
- [ ] STOP / START (exact message only).
- [ ] Instagram token: system-user token, no refresh needed. `/settings` shows the account (@theredthreadcards).

## Phase 2: Facebook, stats, story replies, ice breakers

- [ ] Page webhook (object `page`) verifies at `/api/webhooks/facebook` and is signed with the Meta app secret. [Likely]
- [ ] Page comment → private reply (Messenger) → tap → link. No follow gate.
- [ ] Facebook public reply via `POST /{comment-id}/comments`.
- [x] Graph API accepts the `Authorization: Bearer` header on graph.facebook.com. [Certain: verified with the Instagram system-user token]
- [ ] Instagram story reply arrives with `message.reply_to.story.id` and runs a story automation. [Likely]
- [ ] Ice breakers publish (Instagram: `/{ig-id}/messenger_profile`, Facebook: `me/messenger_profile` with the Page token) on both channels; a tap arrives as a postback. Instagram needs the `messaging_postbacks` webhook field. [Likely]
- [ ] `/stats` numbers match the comment log; follows gained counts only people who weren't following at the first check.

## Phase 3: Flow builder

- [ ] Build a flow in `/flows`, attach it to an automation, and run it from a comment.
- [ ] After the private reply, the flow pauses until the person replies (the 24 h window isn't open yet). [Certain: Meta rule]
- [ ] Buttons (quick replies, max 13, 20-character titles) branch correctly; typing a button's title also works.
- [ ] Question node stores the answer on the contact and re-asks on invalid input.
- [ ] Package picker lists active packages; the link node can send the chosen package's URL.
- [ ] Tags are added/removed; the condition node branches on tag, field or follower.
- [ ] A flow started from an ice breaker or a story reply can send straight away.

## Phase 4: Inbox, contacts, handoff, push

- [ ] Every DM in and out shows in `/inbox/[id]`: the person, Bot, You (inbox), You (app).
- [ ] Our own API sends come back as echoes and are **not** shown twice (deduped by `mid`, 3 s head start). [Likely]
- [ ] Messenger echoes arrive once `message_echoes` is subscribed (Settings > Facebook > Details). Instagram sends echoes on `messages`. [Likely]
- [ ] Replying by hand in the Instagram / Messenger app pauses the bot for 24 h (echo with an unknown `mid`). [Likely]
- [ ] "human" / "agent" / "baat karni hai" etc. → ack message, bot paused, "wants you" badge, urgent push.
- [ ] While paused: comments are logged with skip reason `handoff` (no DM), and DMs only notify.
- [ ] Inbox reply works inside 24 h and is blocked after (Meta's standard window; no HUMAN_AGENT tag). [Certain: Meta rule]
- [ ] Facebook reply goes to the PSID learnt from the private reply (`Contact.dmId`). [Likely]
- [ ] "Hand off to me" flow step ends the flow, pauses the bot, notifies.
- [ ] Push: turn on in Settings over **https** (the tunnel), get the test push, tap opens the conversation. Needs `VAPID_SUBJECT` or an https `APP_URL`.
- [ ] iPhone: push only after "Add to Home Screen" (iOS 16.4+). [Certain, Next.js PWA guide]
- [ ] Service worker, manifest and icons load without the basic-auth prompt.
- [ ] Unread badge clears when a thread is opened; the inbox refreshes every 8 s.

## Phase 5: Sales

- [ ] **Catalogue feed format is a guess.** Point `CATALOGUE_URL` at the Red Thread site's designs JSON; `src/lib/catalogue.ts` lists the field names it accepts. [Guessing] Sync from `/catalogue`, then the daily cron.
- [ ] Design carousel (generic template) renders on Instagram and Messenger with Preview and Buy; Buy arrives as a postback. [Likely]
- [ ] Carousel images load (Meta fetches `image_url`; it must be public https).
- [ ] Cashfree test keys (`CASHFREE_ENV="sandbox"`): a flow's Payment link step creates an order and a link; the link opens and pays in test mode.
- [ ] Webhook at `/api/webhooks/cashfree`: the signature check passes on a real delivery, the body is JSON, and a repeat delivery is ignored.
- [ ] Paid → order Paid, urgent push, the flow continues on "paid" (detail questions fill the order); outside 24 h the thank-you is skipped.
- [ ] Inbox "Send payment link" (package or custom amount) and order page "New link" / "Mark paid".
- [ ] Orders board: drag between stages sticks after refresh; list view; days-to-event.
- [ ] Photo answers: Instagram/Messenger attachment URLs are CDN links that may expire. [Likely]. Copy photos you need.
- [ ] Revenue shows on the dashboard and per post in `/stats` (flow-started orders only).

## Phase 6: WhatsApp, broadcasts, AI intent, dashboard

- [ ] **Coexistence onboarding** of your current WhatsApp Business number (Meta's Embedded Signup flow; your phone app keeps working). Then `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, a system-user `WHATSAPP_ACCESS_TOKEN`. [Likely]: confirm your own app can run Coexistence signup without a BSP.
- [ ] Webhook `/api/webhooks/whatsapp` verifies; fields `messages`, `message_template_status_update`, `smb_message_echoes`; signed with the Meta app secret (`META_APP_SECRET`). [Likely]
- [ ] Inbound text, button and list replies reach flows; ≤3 choices = reply buttons, 4–10 = list menu; designs = list with preview links.
- [ ] Replies you type in the WhatsApp Business app arrive as `smb_message_echoes` and pause the bot. [Likely]
- [ ] WhatsApp photos open through `/api/whatsapp/media/<id>` (needs your login).
- [ ] WhatsApp "ice breakers" = conversational prompts; a tap arrives as the prompt text. [Likely]
- [ ] Same phone across channels shows "Also on …" in the inbox (a link, not a merge).
- [ ] DM keyword automations on IG, Messenger and WhatsApp; catch-all (no keyword, no intent) is refused on save.
- [ ] Opt-in flow step sets consent; STOP clears it; broadcasts go only to opted-in WhatsApp contacts.
- [ ] Template submit → PENDING → APPROVED by webhook; "Sync from WhatsApp" matches Meta.
- [ ] Broadcast review shows count × rate × 1.18; send-now runs right away, the every-minute cron continues (parked: no cron until broadcasts are brought back); delivered/read/failed update from statuses. Rates in `.env` are estimates [Likely]: check Meta's India rate card.
- [ ] AI intent: set `ANTHROPIC_API_KEY`; Hinglish samples ("kitne ka hai", "designs dikhao", "mera invite kab milega", "kisi se baat karni hai") land on the right intent; cost logs in Settings; the cap stops calls.
- [ ] Dashboard today/7-day numbers, handoffs, closing windows, top posts, spend; Stats funnel and revenue by channel.

## Phase 7: Hardening (code)

- [ ] Double-tap a flow button quickly: one step runs, the second tap is ignored (no repeated messages, no skipped step).
- [ ] Type two answers fast to a flow question: they're handled in order, one per step.
- [ ] Double-tap the link button of a plain automation: the link arrives once.
- [ ] Comment twice within a second on the same post (once-per-person automation): one DM.
- [ ] Send a DM keyword twice quickly: the automation starts once.
- [ ] Stop the database for a moment, send a webhook, start it again: the event shows on `/comments` as failed, then goes through on its own (2 min) or with Retry. Dismiss hides it.
- [ ] "Travel agent" in a message doesn't hand off; "agent please" and "kisi se baat karni hai" do.
- [ ] Reply to a story with only an emoji: logged in the inbox, no automation, no notification.
- [ ] Cron: `/api/cron/webhooks` runs once a day on the free plan (see known issue #32).

## Phase 12: Custom orders (quote → details → proofs → delivery)

- [ ] Run `pnpm db:deploy`. Create a Vercel Blob store, connect it, set `BLOB_READ_WRITE_TOKEN`, redeploy. Settings → Custom orders says "Vercel Blob"; set the delivery time.
- [ ] From a tester's chat: Custom quote… with an event date about a week away. The order opens on Quote with a Rush warning, and Today shows it under "Rush quotes".
- [ ] Send payment link, pay with Cashfree test mode: the thank-you with the details form link arrives in the chat.
- [ ] Open the form on a phone, add 2–3 phone photos (they shrink before upload), send. The order shows the photos, due date = today + delivery time (Sundays skipped), and Today has "Details are in".
- [ ] Upload a proof video (over 4.5 MB, to check direct upload) and send it. The tester opens `/p/…`, the video plays, Ask for changes with a note: push + task on Today; the order shows the note.
- [ ] Send v2, the tester approves it. Delivery tab: upload the final file, Send and mark delivered. On WhatsApp the video arrives as a video (under 16 MB) or a document (bigger).
- [ ] On Instagram: the same final step sends the link. A Messenger / Instagram photo sent in a flow after payment shows under Photos as a stored copy.
- [ ] A flow whose Payment step's paid text has `{form_link}`: one message with the link, no second one.
- [ ] Turn on "Paid, details form not filled", pay without filling the form: a reminder with the link 24 h later; filling the form stops it.
- [ ] Calendar: the event and due date appear; overdue in red, delivered struck through; weekly "Due" counts.
- [ ] Broadcasts: Event in (a month) + "haven't ordered yet" shows the expected count before sending.

## Phase 11: Follow-ups and Today

- [ ] Run `pnpm db:deploy`. Open Follow-ups: two sequences appear, both off. Read and edit the wording, then Turn on.
- [ ] Comment on a reel from a tester account (or start a flow) and don't order: 2 h later the first follow-up arrives (sooner: lower step 1's wait to 1 h while testing).
- [ ] Reply to it: the next steps don't come (stopped: replied).
- [ ] Send a payment link and don't pay: the payment follow-up arrives with the order number, amount and link; pay: no more reminders.
- [ ] Let a window close (24 h without writing) before a step: the step appears on Today under "Tasks for you"; Done removes it.
- [ ] WhatsApp with an approved utility template on a step: it's used when the window is closed.
- [ ] Today: someone who asked for you, an unanswered chat, a window closing, a hot lead and an unpaid link each appear once; Snooze hides them; a new message brings them back.
- [ ] Mark someone lost with a reason: their follow-ups stop; Stats shows the reason; a new message from them clears it.
- [ ] 9 am IST: the morning push arrives (needs notifications on, and the cron running: see known issue #32).

## Phase 10: YouTube Shorts

- [ ] Google Cloud: YouTube Data API v3 on, OAuth client (Web) with redirect `https://<app>/api/youtube/callback`, consent screen **In production**. Set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET, run `pnpm db:deploy`.
- [ ] Connect YouTube: Google's screen, then back on /youtube with the channel name.
- [ ] Refresh YouTube: latest uploads listed with YT codes (Shorts labelled), comments from the last week saved, the quota bar moves by a few units.
- [ ] Is the channel-wide comment list accepted, or did Refresh say it read videos one by one? [Guessing]
- [ ] Add a YouTube comments automation; comment "price?" from another account; Refresh: a draft with the Short's code waits under "Replies to review".
- [ ] Edit and send it: the reply appears under the comment on YouTube; the quota bar moves by 50. Check it isn't held for review by YouTube. [Likely]
- [ ] Skip a draft; reply by hand to another comment.
- [ ] Send the code from WhatsApp: Journey shows it, and Content credits the Short.
- [ ] A day later: the meter shows 0 after midnight Pacific (about 1:30 pm IST in winter, 12:30 pm in US summer time).

## Phase 9: Content, codes, people

- [ ] Run `pnpm db:deploy` in production: the `content_attribution` migration gives every contact a person (joined by phone), and creates posts, codes and touches from past comments.
- [ ] Set `WHATSAPP_DISPLAY_NUMBER` (digits with country code) and `SITE_URL`. Open `/go` logged out: designs, "Chat with us on WhatsApp" and "See all designs" show, no admin nav.
- [ ] Tap the WhatsApp button on a phone: WhatsApp opens with "(Code BIO)" typed. Send it: the conversation's Journey shows "Sent code BIO", and the default code flow (if set on Codes) starts once.
- [ ] Send the same code again the same day: no second flow.
- [ ] Comment on a reel: the post appears on Content with its code (IG<n>); the commenter's Journey shows the comment.
- [ ] "Import recent posts" fills captions and pictures for Instagram and Facebook.
- [ ] Group a Reel and its Facebook post into one creative; send a payment link to someone who commented; the order's "Came from" names the creative; the creative's Paid and Revenue update after paying.
- [ ] Give a phone number in an Instagram flow, then message from WhatsApp with that number: one person, "Same person on Instagram".
- [ ] "Same person as…" and "Not the same person" on the conversation screen.
- [ ] Click-to-WhatsApp ad (when you run one): Journey shows "Came from an ad". [Likely]

## Phase 8: Info buttons

- [ ] Every admin page shows an "i" next to its title (`pnpm check:help` passes; it also runs with `pnpm typecheck`).
- [ ] The "i" pulses until opened once on that browser; after that it stays still (also after a reload).
- [ ] The modal opens and closes with click, Esc and the backdrop; it scrolls on a phone and in the installed PWA.
- [ ] "Related screens" and "Start here" links in the modal navigate and close it.
- [ ] `/start` lists the daily and weekly routine, the setup order, every screen, and the glossary.
- [ ] Read each screen's help once and correct anything that doesn't match how you actually work.

## Before production (not code)

- [ ] Meta **App Review** + Advanced Access for comment and messaging permissions, and **business verification**. Needed for webhooks from people without an app role. [Certain, Meta docs]
- [ ] Switch the app to Live mode.
