import type { ScreenHelp } from "./types";

export const sequences: ScreenHelp = {
  id: "sequences",
  title: "Follow-ups",
  intro: "Messages the bot sends when someone goes quiet.",
  whatThisIs:
    "Timed messages the bot sends when a lead goes quiet. “Interested, no order yet” starts when an automation or flow starts for someone; “Payment link not paid” starts when they get a payment link; “Paid, details form not filled” starts when they pay and stops once the form is in. All come switched off.",
  whyItMatters:
    "Many people mean to buy and simply forget. A friendly nudge a few hours later, and another the next day, brings back a share of them without you having to remember who to chase.",
  whatToDo: [
    "Read the steps of each sequence and press Edit steps to change the wording or timing.",
    "Press Turn on when you're happy with it. From then on, new leads are followed up automatically.",
    "Check the line under each sequence: how many people got every step, and why the others stopped (paid, replied, ordered…). Lots of “replied” means the nudges work.",
    "Turn one off any time: people in it stop at their next step.",
  ],
  whenToCome: "Once to set them up, then every few weeks to check the results and improve the wording.",
  terms: [
    {
      term: "Sequence",
      meaning: "A list of steps, each with a wait time and a message. Everyone who starts it goes through it on their own clock.",
    },
    {
      term: "Stops by itself",
      meaning:
        "Before every step the app checks: did they pay, order, reply to a follow-up, send STOP, get marked lost, or did you take over the chat? If so, the sequence stops for them.",
    },
    {
      term: "Window closed",
      meaning:
        "If 24 hours have passed since their last message, the bot can't write freely. On WhatsApp it uses the step's approved template if you chose one; otherwise the step becomes a task for you on Today.",
    },
  ],
  mistakes: [
    "Too many steps, too close together. Three steps over a few days is plenty; more feels pushy.",
    "Turning on the payment sequence with a wrong link placeholder. Check a step's text uses {link}, not a fixed link.",
  ],
  related: [
    { href: "/", label: "Today" },
    { href: "/broadcasts", label: "WhatsApp templates" },
  ],
};

export const sequence: ScreenHelp = {
  id: "sequence",
  title: "Edit follow-up",
  intro: "How long to wait, and what the bot says at each step.",
  whatThisIs:
    "The steps of one follow-up sequence: how long to wait, what the bot says, and which WhatsApp template to use if Meta's 24-hour window has closed by then.",
  whyItMatters:
    "Timing matters more than clever words: the first nudge works best within a few hours, and one before the 24-hour window closes doesn't need an approved template.",
  whatToDo: [
    "For each step, set the wait in hours (counted from the previous step) and write a short, friendly message.",
    "Use {name} for their first name. Payment follow-ups can also use {order}, {amount} and {link} (their payment link); details reminders can use {form} (their details form link).",
    "Optionally pick an approved WhatsApp template for when the window is closed, and fill its blanks (one line per {{1}}, {{2}}…).",
    "Leave a step's message and template empty to remove it. Press Save sequence.",
  ],
  whenToCome: "When setting up, or when results show people dropping off.",
  terms: [
    {
      term: "Wait (hours)",
      meaning: "Counted from the step before (the first step: from when the sequence started). 2, then 18 puts the second step at 20 h.",
    },
    {
      term: "Utility vs marketing template",
      meaning:
        "A payment reminder fits a utility template (cheaper, and allowed for anyone who chatted with you). Offers need a marketing template and the person's offers opt-in.",
    },
  ],
  mistakes: [
    "Putting the second step after 24 hours with no template: it will only reach you as a task, not the customer. Keep it before 24 h (like the default 20 h).",
  ],
  related: [
    { href: "/sequences", label: "All follow-ups" },
    { href: "/broadcasts", label: "WhatsApp templates" },
  ],
};
