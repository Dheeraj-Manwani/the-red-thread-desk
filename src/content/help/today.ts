import type { ScreenHelp } from "./types";

export const today: ScreenHelp = {
  id: "today",
  title: "Today",
  whatThisIs:
    "Your to-do list, built fresh every time you open it: people waiting for a reply, chats whose 24-hour window is about to close, tasks (follow-ups the bot couldn't send, details that came in, proofs answered), orders due or late, rush quotes, hot leads who haven't paid, unpaid payment links, and events coming up.",
  whyItMatters:
    "Most lost sales aren't a “no”, they're a lead nobody got back to. Working down this list every morning makes sure the people closest to paying hear from you first, while Meta still lets you message them for free.",
  whatToDo: [
    "“Your socials”: paste the link to each profile you have (Instagram, YouTube, WhatsApp and so on). The app works out which platform it is. Open the profile from there, or press “What you can do” to see the screens in this app that work with it.",
    "Start at the top. “Waiting for a reply” are people who asked for you or wrote and got no answer: open each chat and reply.",
    "“24-hour windows closing”: reply now if there's anything to say. After the window closes, Instagram and Messenger won't let you write, and WhatsApp needs a paid template.",
    "“Follow-ups for you”: steps from your follow-up sequences that the bot couldn't send (the window was closed). Message the person yourself, then press Done.",
    "“Orders due”: custom orders overdue, due today or tomorrow, or paid with no details after 2 days. Open each one: send the proof, or nudge them for the form.",
    "“Rush quotes”: unpaid quotes whose event is too close for the normal delivery time. Charge for rush or say no before they pay.",
    "“Hot leads not paid”: they showed interest recently. A short personal message (“Shall I keep the 14 Feb date for you?”) often closes it.",
    "“Payment links not paid”: ask if anything is stopping them; send a fresh link from the chat if it expired.",
    "Use More → Snooze 1 day for someone you'll deal with tomorrow, or Mark lost with a reason when it's clearly a no. If they write again, they come back on their own.",
  ],
  whenToCome: "First thing every morning (a push at 9 am tells you what's waiting), and again in the evening before windows close overnight.",
  terms: [
    {
      term: "Connected / Link only",
      meaning:
        "Connected: this app has the keys for that account, so it can read and send for you. Link only: the card just opens the profile. Adding a link never connects an account; that's done in Settings.",
    },
    {
      term: "Hot lead",
      meaning:
        "Showed buying interest in the last 3 days (an automation or flow started for them, they got a payment link, or they sent a code) and hasn't paid. Also: their event is within 60 days and they were active this week.",
    },
    { term: "Warm / Cold", meaning: "Warm: active in the last 14 days. Cold: quiet for longer. Shown on the conversation screen." },
    { term: "Snooze", meaning: "Hides someone from Today for a while. A new message from them brings them back straight away." },
    {
      term: "Lost",
      meaning:
        "You've decided this lead won't buy. Their follow-ups stop, and the reason is counted on Stats so you can see why sales are lost (price? timing?).",
    },
  ],
  mistakes: [
    "Marking people lost too early. “Not now” often means “after Diwali”: snooze them instead.",
    "Ignoring the closing windows. Messaging after they close costs money on WhatsApp and isn't possible on Instagram.",
  ],
  related: [
    { href: "/settings", label: "Settings" },
    { href: "/sequences", label: "Follow-ups" },
    { href: "/inbox", label: "Inbox" },
    { href: "/dashboard", label: "Dashboard" },
  ],
};
