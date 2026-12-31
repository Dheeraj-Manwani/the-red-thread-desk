import type { ScreenHelp } from "./types";

export const postKits: ScreenHelp = {
  id: "post-kits",
  title: "Post Kit",
  intro: "Upload a video once and get the text for every platform.",
  whatThisIs:
    "Gets one video ready for every platform. You upload it once and say what's in it, and you get a separate text for each platform you tick (Instagram, YouTube, Facebook, Threads, Pinterest, Snapchat, ShareChat, Moj and more), each with its own code. If an AI chat writes your texts, paste its JSON instead. You do the posting yourself; the app never posts for you.",
  whyItMatters:
    "Every platform shows your video to different families. Posting the same video in several places takes a few extra minutes and costs nothing, and the codes tell you which place brings paying customers.",
  whatToDo: [
    "Upload the original video file, without another app's logo or watermark on it.",
    "Name it the way a customer would search for it, for example “Haldi Ceremony Invitation”.",
    "Say what's in the video. The better this is, the better the texts are.",
    "Add a price or offer only if it's true today.",
    "Tap the icon of any platform you don't use to untick it, then press “Make the Post Kit”. TikTok and Google Business start unticked: TikTok is blocked in India, and Google doesn't allow online-only businesses.",
    "To have an AI chat write the texts: choose “Paste from an AI chat”, tick your platforms, press “Copy instructions for AI”, paste them into the chat, fill in the video details at the end, then paste its reply into the box.",
  ],
  whenToCome: "Each time you have a new video. Three to five good videos a week is plenty to start with.",
  terms: [
    { term: "Kit", meaning: "One video with its texts for all the platforms you picked." },
    {
      term: "Call to action",
      meaning: "The line that tells people what to do next, such as “Comment PRICE” or “WhatsApp us code IG7”. Without one, people watch and leave.",
    },
    { term: "JSON", meaning: "A way of writing information as labelled boxes that an app can read. Copy it whole, from the first { to the last }." },
    { term: "Hashtag",meaning: "A word starting with # that helps platforms understand what the video is about. A few exact ones beat thirty general ones." },
  ],
  mistakes: [
    "Posting the same text everywhere. A Pinterest description is for searching; an Instagram first line is for stopping people.",
    "Promising a price or delivery time in a caption that you can't keep. Captions stay up for months.",
    "Posting and leaving. Replies in the first minutes win the most orders.",
  ],
  related: [
    { href: "/content", label: "Content (which videos bring orders)" },
    { href: "/triggers", label: "Automations" },
    { href: "/content/codes", label: "Codes and bio link" },
  ],
};

export const postKit: ScreenHelp = {
  id: "post-kit",
  title: "Posting a kit",
  intro: "Pick a platform, open its upload page, copy the text, then mark it posted.",
  whatThisIs:
    "The texts for one video. Each platform is an icon: pick one to see its text, with buttons to open the upload page and copy it. A tick on the icon means you've posted there, and “Results so far” shows how many people sent each code and how many paid.",
  whyItMatters:
    "It turns posting everywhere into copy, paste, post. And because each platform has its own code, you can see after a few weeks where your buyers come from and stop spending time on the rest.",
  whatToDo: [
    "Press “Open all upload pages”. The first time, your browser may block the extra tabs: allow pop-ups for this app once, then press it again.",
    "Pick a platform's icon. On its upload page, add the video file from your computer, then copy the title and text and paste them.",
    "Read it once more, then press Post on that platform.",
    "Copy the new post's link, paste it under the text and press “I've posted it”. The next platform opens.",
    "Stay 10 to 15 minutes and reply to comments.",
  ],
  whenToCome: "When you're ready to post, and a week or two later to compare the platforms.",
  terms: [
    {
      term: "Reserved code",
      meaning: "A code like IG7 set aside for this post before it's published, so it can go in the caption. Nobody else's post will get it.",
    },
    {
      term: "Connected",
      meaning: "The app has recognised the published post, so its comments, people and orders count together on Content. Only Instagram, Facebook and YouTube can be connected; on every other platform the codes still count.",
    },
  ],
  mistakes: [
    "Deleting the code from the text. Then nothing says which post a customer came from.",
    "Dropping adverts into Reddit or Quora groups that don't allow them. That gets accounts banned.",
    "On Facebook, posting from your personal profile instead of your Page. Comments there can't get automatic replies.",
    "Asking people to comment a word that no automation answers. The platform's panel warns you when that's the case.",
  ],
  related: [
    { href: "/post-kit", label: "All kits" },
    { href: "/content", label: "Content" },
    { href: "/triggers", label: "Automations" },
  ],
};
