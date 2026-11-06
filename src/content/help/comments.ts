import type { ScreenHelp } from "./types";

export const comments: ScreenHelp = {
  id: "comments",
  title: "Comment log",
  whatThisIs:
    "Every comment the app received, newest first: who wrote what, which automation it matched (or why it was skipped), the result, and link clicks. At the top, any webhook events that failed to process.",
  whyItMatters:
    "When someone says “I commented but got nothing”, this is where you find out why. It also shows what words real people use, so you can improve your keywords.",
  whatToDo: [
    "Check “Failed webhook events” at the top. The app retries these by itself (after 2 minutes, 10 minutes and 1 hour). If one is still there, read the reason, then press Retry once the problem is fixed.",
    "If a failed event says it was partly handled, open that person's conversation, check what they got, and reply by hand. Then press Dismiss.",
    "Look at comments with “no match”. If many say the same thing (“price?”, “rate”), add that as a keyword.",
    "Look at the Result column for skipped comments: already got the DM (once per person), opted out, or an error.",
  ],
  whenToCome: "When something seems wrong, and once a week to find new keywords.",
  terms: [
    {
      term: "Webhook",
      meaning:
        "How Instagram, Facebook and WhatsApp tell the app that something happened (a comment, a message). If the app can't process one, it's listed as failed.",
    },
    {
      term: "Retry / Dismiss",
      meaning:
        "Retry runs the failed event again now. Dismiss hides it once you've dealt with it yourself; nothing is sent.",
    },
    { term: "No match", meaning: "No automation's keywords fitted this comment, so the bot did nothing." },
    { term: "Once per person", meaning: "The bot sends the DM for an automation only once to each person, even if they comment again." },
  ],
  mistakes: ["Expecting comments from your own or a teammate's account to trigger anything while the Meta app is in development mode."],
  related: [
    { href: "/triggers", label: "Automations" },
    { href: "/stats", label: "Per-post stats" },
  ],
};
