import type { ScreenHelp } from "./types";

export const content: ScreenHelp = {
  id: "content",
  title: "Content",
  intro: "Which videos bring paying customers. Make more like the ones that do.",
  whatThisIs:
    "Which videos bring paying customers. Each video in the list groups its posts on every platform (the Reel, the Facebook post, the Short), with its numbers: comments, people, orders, paid orders and revenue.",
  whyItMatters:
    "Posting takes time. This screen tells you which ideas actually turn into money, so you can make more like them and stop making the ones that only get likes. A video with 20 comments and 3 paid orders beats one with 200 comments and none.",
  whatToDo: [
    "Press “Import recent posts” to fetch your latest Instagram and Facebook posts (posts with comments also appear on their own). YouTube Shorts arrive when you press Refresh on the YouTube screen.",
    "Under “Posts to sort”, press “This is a new video”, then use “Part of…” to add the same video's posts from the other platforms to it.",
    "Pick a time window (7, 30 or 90 days) and read the videos from the top: they're sorted by revenue.",
    "Look at the Paid column's percentage (paid orders out of people). A low one means people are interested but something in the chat or price stops them.",
    "Open a video to see each platform separately, the people it brought and the orders from it.",
    "Use “Codes and bio link” for the link to put in your bio and for codes on flyers or ads.",
  ],
  whenToCome: "Once a week, before planning next week's videos. Sort new posts into videos right after posting.",
  terms: [
    {
      term: "Video",
      meaning:
        "One video idea, however many platforms it's posted on. Grouping posts this way shows whether the idea works, not just one upload.",
    },
    {
      term: "People",
      meaning:
        "Different humans who commented on the post or sent its code, counted once even if they did both or came from two platforms.",
    },
    {
      term: "Credited order",
      meaning:
        "An order counts for the post that last touched the person in the 60 days before they ordered (or their very first touch if none is that recent). It's decided when the order is created and doesn't change later.",
    },
    {
      term: "Attribution",
      meaning:
        "Working out which post or ad brought a sale. Here: comments, codes and ads are recorded per person, and each order is credited to one of them.",
    },
    {
      term: "Revenue",
      meaning:
        "Money received for orders created in the time window that are now paid. Ready-made templates bought on the site aren't included yet.",
    },
  ],
  mistakes: [
    "Leaving posts ungrouped. A video's numbers only add up the posts you've put in it.",
    "Judging a video after a day. Wait a week or two: Reels keep bringing people for a while.",
    "Counting someone who messaged you directly (no comment, no code). They show in Orders, but not here, because nothing says which video they saw. Codes fix that.",
  ],
  related: [
    { href: "/content/codes", label: "Codes and bio link" },
    { href: "/stats", label: "Per-post stats" },
    { href: "/orders", label: "Orders" },
  ],
};

export const creative: ScreenHelp = {
  id: "creative",
  title: "One video",
  whatThisIs:
    "One video idea in detail: its numbers overall and per platform, its posts, the people it brought, and the orders from it. Plus your notes about the video.",
  whyItMatters:
    "Seeing the same video side by side on Instagram and Facebook (and YouTube later) shows where your buyers actually are, so you know where to post first and where to spend on ads.",
  whatToDo: [
    "Add the same video's post from each platform with “Add a post…”, and remove anything that doesn't belong.",
    "Compare platforms in the table: which one brings people who pay, not just comments?",
    "Open people from “People it brought” to see their chats, and orders from “Orders from it”.",
    "Write notes: the hook, the song, the design shown, what you'd change. Next time you'll know what worked.",
  ],
  whenToCome: "After posting a video on each platform, and when reviewing the week.",
  terms: [
    { term: "Bio taps", meaning: "Taps on the link-in-bio page buttons that carried one of this video's codes." },
    { term: "Paid", meaning: "Orders credited to it (created in the window) that are now paid." },
  ],
  mistakes: ["Putting two different videos together. Then you can't tell which one worked."],
  related: [
    { href: "/content", label: "All content" },
    { href: "/content/codes", label: "Codes and bio link" },
  ],
};

export const codes: ScreenHelp = {
  id: "codes",
  title: "Codes and bio link",
  intro: "Short codes that tell you where a customer came from.",
  whatThisIs:
    "Short codes like IG7 or YT42 that people send you on WhatsApp, so the app knows where they came from. Every post gets one automatically; your link-in-bio page has BIO; you can add your own for flyers, ads or collaborations.",
  whyItMatters:
    "When someone messages you on WhatsApp after seeing a video elsewhere, nothing tells you which video it was, unless they send its code. The bio page and its WhatsApp button type the code for them, so every lead counts for the right video.",
  whatToDo: [
    "Copy the link-in-bio link and put it in your Instagram bio and on your YouTube channel page.",
    "In a video or caption, tell people to message the code (“WhatsApp us YT42”), or share that code's link.",
    "Choose a default flow under “When a code arrives” (for example a greeting that shows designs), so people who send a code get an instant reply.",
    "Give a code its own flow when it should get a special reply (a fair offer, a collaboration discount).",
    "Add your own codes for anything that isn't a post: “MELA25” for a wedding-fair flyer.",
  ],
  whenToCome: "Once at setup, then whenever you print a flyer, start an ad or a collaboration.",
  terms: [
    {
      term: "Code",
      meaning:
        "A short word with letters and digits. When it appears in someone's message, the app records it as where they came from. Upper or lower case doesn't matter.",
    },
    {
      term: "Link-in-bio page",
      meaning:
        "A small public page at /go with a few designs and a “Chat with us on WhatsApp” button. /go?c=YT42 carries a specific code.",
    },
    {
      term: "Default code flow",
      meaning: "The flow started when a code arrives and the code has no flow of its own. Without one, the message is handled like any other.",
    },
    {
      term: "Bio taps",
      meaning: "How many times the page's buttons were tapped for that code. Link-preview robots aren't counted.",
    },
  ],
  mistakes: [
    "Using an everyday word as a code (PRICE, HELLO). It would match ordinary messages, so the app refuses them.",
    "Forgetting to set WHATSAPP_DISPLAY_NUMBER: without it the bio page can't open WhatsApp.",
    "A code arriving twice in a day from the same person counts once and starts its flow once.",
  ],
  related: [
    { href: "/content", label: "Content" },
    { href: "/flows", label: "Flows" },
  ],
};
