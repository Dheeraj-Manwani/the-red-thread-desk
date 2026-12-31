import type { ScreenHelp } from "./types";

export const settings: ScreenHelp = {
  id: "settings",
  title: "Settings",
  intro: "Connect your accounts and choose how the app behaves.",
  whatThisIs:
    "The connections that make the app work: Instagram, Facebook and WhatsApp accounts and their webhooks, the AI (with its monthly spending cap), Cashfree payments, the catalogue source, and notifications on this device. Packages, Catalogue and Ice breakers open from the top of this page.",
  whyItMatters:
    "If a connection is broken, comments and messages arrive but nothing happens, and you lose leads silently. A quick look here rules that out.",
  whatToDo: [
    "Read the top card: it says how many essentials are ready and names what is left. Essentials are what you need before real customers.",
    "Work down the list. A green tick is ready, a red cross is missing, a yellow triangle works but needs a look, a grey dash is optional.",
    "Press “How to set it up” (or “Details”) under a line for the technical part: the key names, addresses and, for chat apps, “Subscribe to webhooks”. Press that once after connecting a channel, so Meta starts sending its events.",
    "Set the delivery time for custom orders: business days from complete details to delivery (Sundays off). Due dates and rush warnings use it; you can change it on a single order.",
    "Turn on alerts on your phone (from the installed app) so you hear when someone asks for you.",
    "Open Packages, Catalogue or Ice breakers from the cards at the top. You set these up once and change them now and then.",
  ],
  whenToCome: "Once at setup, and whenever something stops working.",
  terms: [
    {
      term: "Webhook",
      meaning: "Meta's way of telling the app about new comments and messages. Without it the app hears nothing.",
    },
    { term: "Token", meaning: "A long secret that lets the app act for your account. The ones used here don't expire." },
    { term: "AI cap", meaning: "The most the AI may spend in a month (in US dollars, as Anthropic bills it)." },
    { term: "Push notification", meaning: "An alert on your phone or computer, even when the app is closed." },
    {
      term: "Business days",
      meaning: "Working days. Here: Monday to Saturday. Sundays are skipped when due dates are counted (public holidays aren't).",
    },
    {
      term: "File storage",
      meaning:
        "Where customer photos, proofs and final invites are kept (Vercel Blob). Files get long secret links: only people given the link can open them.",
    },
  ],
  mistakes: [
    "Sharing tokens or secrets in chat or screenshots. Anyone with them can post and message as Red Thread.",
    "Expecting notifications on iPhone from Safari. Add the app to the home screen first (iOS 16.4+).",
  ],
  related: [
    { href: "/start", label: "Start here" },
    { href: "/packages", label: "Packages" },
    { href: "/catalogue", label: "Catalogue" },
    { href: "/ice-breakers", label: "Ice breakers" },
    { href: "/comments", label: "Comment log" },
  ],
};
