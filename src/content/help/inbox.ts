import type { ScreenHelp } from "./types";

export const inbox: ScreenHelp = {
  id: "inbox",
  title: "Inbox",
  intro: "Every chat from Instagram, Facebook and WhatsApp. The bot answers most; step in where you're needed.",
  whatThisIs:
    "Every conversation from Instagram, Facebook Messenger and WhatsApp in one list, newest first. The bot answers most messages itself; this is where you step in.",
  whyItMatters:
    "The bot handles the routine questions, but sales usually close when a real person answers the tricky ones: custom changes, dates, price. A fast, personal reply here is often what turns a lead into a paid order.",
  whatToDo: [
    "Open conversations marked “Asked for you” first. These people asked for a person, and the bot is waiting for you.",
    "“Can't reply now” means it's been over 24 hours since they wrote, so messages from here are blocked. Reply to the others before that happens to them.",
    "Use “Waiting for you” to see only people who need you, or search by name.",
    "Tap a conversation to read it and reply.",
  ],
  whenToCome: "Several times a day. Turn on notifications in Settings so your phone tells you when someone asks for you.",
  terms: [
    {
      term: "Asked for you",
      meaning:
        "The person asked for a real person (“talk to a human”, “agent please”, “kisi se baat karni hai”), or a flow reached “Hand off to me”. Just mentioning a word like “agent” in a longer sentence doesn't count. The bot pauses for them until you reply or hand them back.",
    },
    {
      term: "Bot paused",
      meaning:
        "The bot won't answer this person for 24 hours because you (or they) took over. It resumes on its own after that, or when you press “Hand back to bot”.",
    },
    {
      term: "Can't reply now",
      meaning:
        "More than 24 hours since their last message. Meta blocks normal replies until they write again. On WhatsApp you can still reach them with an approved template (Broadcasts).",
    },
  ],
  mistakes: [
    "Replying from the Instagram app on your phone instead of here. It works, but the app has to guess that it was you and pauses the bot. Replying here keeps the record clean.",
  ],
  related: [
    { href: "/contacts", label: "Contacts" },
    { href: "/settings", label: "Notifications (Settings)" },
  ],
};
