import type { ScreenHelp } from "./types";

export const today: ScreenHelp = {
  id: "today",
  title: "Today",
  intro: "Work down this list. When it's empty, you're done for the day.",
  whatThisIs:
    "Your to-do list, built fresh every time you open it: people waiting for a reply, chats whose 24-hour window is about to close, tasks (follow-ups the bot couldn't send, details that came in, proofs answered), orders due or late, rush quotes, hot leads who haven't paid, unpaid payment links, and events coming up.",
  whyItMatters:
    "Most lost sales aren't a “no”, they're a lead nobody got back to. Working down this list every morning makes sure the people closest to paying hear from you first, while Meta still lets you write to them freely.",
  whatToDo: [
    "Work from the top. It is one list, most urgent first, and the icon shows where each person wrote from. Press the button on the row, do the thing, come back.",
    "“Asked for you” and “No reply yet”: they are waiting for you. “Reply” opens the chat.",
    "“Reply now” and “Window closing”: under 3 hours left of Meta’s 24-hour window. After it closes, Instagram and Messenger won’t let you write, and WhatsApp needs a paid template.",
    "“Task”: something the bot couldn’t do for you (a follow-up it couldn’t send, details that came in, a proof the customer answered). Do it, then press Done.",
    "“Order due” and “Details missing”: custom orders late, due today or tomorrow, or paid 2+ days ago with no details. Open the order: send the proof, or nudge them for the form.",
    "“Rush quote”: the event is too close for your normal delivery time. Charge for rush or say no before they pay.",
    "“Hot lead”: they showed interest recently. A short personal message (“Shall I keep the 14 Feb date for you?”) often closes it.",
    "“Not paid” and “Link expired”: ask if anything is stopping them, or open the order for a new link.",
    "The ⋯ button hides someone until tomorrow, or marks them lost with a reason when it’s clearly a no. If they write again, they come back on their own.",
    "“Your socials” is under the list: paste the link to each profile you have. Open the profile from there, or press “What you can do” to see the screens in this app that work with it.",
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
    { term: "Hide until tomorrow", meaning: "Hides someone from Today for a while. A new message from them brings them back straight away." },
    {
      term: "Lost",
      meaning:
        "You've decided this lead won't buy. Their follow-ups stop, and the reason is counted on Stats so you can see why sales are lost (price? timing?).",
    },
  ],
  mistakes: [
    "Marking people lost too early. “Not now” often means “after Diwali”: hide them for now instead.",
    "Ignoring the closing windows. Messaging after they close costs money on WhatsApp and isn't possible on Instagram.",
  ],
  related: [
    { href: "/settings", label: "Settings" },
    { href: "/sequences", label: "Follow-ups" },
    { href: "/inbox", label: "Inbox" },
    { href: "/dashboard", label: "Dashboard" },
  ],
};
