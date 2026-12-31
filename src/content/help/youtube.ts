import type { ScreenHelp } from "./types";

export const youtube: ScreenHelp = {
  id: "youtube",
  title: "YouTube",
  intro: "Your Shorts and their comments. Nothing is fetched until you press Refresh YouTube.",
  whatThisIs:
    "Your YouTube Shorts and their comments. YouTube has no private messages, so the app replies publicly to people who ask about prices and points them to WhatsApp with the Short's code. Nothing is read until you press Refresh YouTube.",
  whyItMatters:
    "Shorts reach people who don't follow you yet. A quick, friendly reply to “price?” turns a viewer into a WhatsApp chat, and the code (YT7) tells you which Short brought them, so Content shows whether YouTube is worth your time.",
  whatToDo: [
    "Once: connect your channel with Connect YouTube, and create a YouTube comments automation (on Automations, press “New automation” and choose YouTube comments) with keywords like price, kitn*, rate.",
    "Press Refresh YouTube after posting a Short, and once or twice a day. It reads your latest uploads and only the comments that are new since last time.",
    "Under “Replies to review”, read each comment and its suggested reply. Edit the reply if needed, untick the ones you don't want, then press “Send ticked replies”. Skip removes one without replying.",
    "Reply by hand to any other comment under “Recent comments”.",
    "Make sure your channel page has your link-in-bio link (it's on Content, under “Codes and bio link”), because replies tell people to tap it.",
    "Watch the quota bar. Refreshing is cheap; replies cost 50 units each.",
  ],
  whenToCome: "After you post a Short, and once or twice a day while it's getting views.",
  terms: [
    {
      term: "Refresh YouTube",
      meaning:
        "Reads your channel only when you press it (the app never checks on its own). Uses a few units: about 2 for uploads and 1 for each 100 new comments.",
    },
    {
      term: "Quota",
      meaning:
        "Google gives the app 10,000 units a day for free. Reading costs 1 unit per list; posting a reply costs 50. It resets at midnight Pacific time (around 12:30–1:30 pm in India). When it's used up, replies wait until the reset.",
    },
    {
      term: "Short",
      meaning: "A YouTube video of 3 minutes or less. Longer uploads are listed as videos; both get codes.",
    },
    {
      term: "YT code",
      meaning:
        "Every Short gets a code (YT1, YT2…). Replies mention it, and when someone sends it on WhatsApp the app knows which Short they came from.",
    },
    {
      term: "Review",
      meaning:
        "Replies drafted by your automations wait here until you send them, unless the automation is set to post without review.",
    },
  ],
  mistakes: [
    "Putting a link in replies. Links in Shorts comments usually aren't clickable and can get your reply hidden as spam. Point people to the link on your channel page instead.",
    "Sending the same reply to everyone. Give your automation three or four different replies so they don't look copied.",
    "Leaving the Google app in “Testing” mode: Google ends the sign-in after 7 days and you'd have to connect again.",
  ],
  related: [
    { href: "/triggers/new?type=yt-comment", label: "New YouTube automation" },
    { href: "/content", label: "Content" },
    { href: "/content/codes", label: "Codes and bio link" },
  ],
};
