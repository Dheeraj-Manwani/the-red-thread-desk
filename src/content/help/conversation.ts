import type { ScreenHelp } from "./types";

export const conversation: ScreenHelp = {
  id: "conversation",
  title: "Conversation",
  whatThisIs:
    "One person's full chat. The reply box and your selling actions sit under the chat; what the app knows about them is on the side (below on a phone). Tap a heading such as Tags or Journey to open it.",
  whyItMatters:
    "This is where you close sales: answer questions, send a payment link with the right amount, and note what they want, all in one place without switching apps.",
  whatToDo: [
    "Read the chat and the “Answers” panel (names, dates and choices they already gave) so you don't ask twice.",
    "Type your reply and press Send. Sending pauses the bot for this person for 24 hours so it doesn't talk over you. To pause it before you reply (say, while you check something), press “Take over (24 h)” at the top.",
    "When they're ready to buy, open “Send a payment link” under the reply box, pick a package or enter a custom amount and press the button. An order is created and moves to Paid by itself when Cashfree confirms the payment. Cashfree needs their mobile number: if the app doesn’t know it, type it next to the button. For work you need to price first, open “Make a custom quote”.",
    "Open “Tags” to add some (for example “wedding-feb” or “custom”) so you can find and message similar people later.",
    "If they said in chat that they want offers on WhatsApp, open “About them” and press “They agreed in chat: opt in”. Only opted-in people get broadcasts.",
    "When you're done, press “Hand back to bot” at the top so automations work for them again.",
    "Check the Lead card: Hot, Warm, Cold, Customer or Lost, and why. Under the reply box, press “Hide from Today” if you'll get back later, or “Mark as lost” (with a reason) if it's a no. Follow-ups are stopped from the Lead card.",
    "Open “Journey” to see which post, code or ad brought them. If the same person also wrote to you on another channel and the app didn't join them (different or no phone number), pick their other chat under “Same person as…”.",
  ],
  whenToCome: "Whenever someone in the Inbox needs you.",
  terms: [
    {
      term: "Hand back to bot",
      meaning: "Ends your takeover early. Without it, the bot stays quiet for 24 hours after your last reply.",
    },
    {
      term: "Opt-in",
      meaning:
        "The person's permission to receive marketing messages on WhatsApp. Meta requires it, and messaging people without it can get your number restricted.",
    },
    {
      term: "Payment link",
      meaning:
        "A Cashfree link for a set amount. The customer pays by UPI, card or netbanking; the app hears about it and marks the order paid.",
    },
    {
      term: "Tag",
      meaning: "A label you put on a person, for filtering contacts and targeting broadcasts. Flows can add tags too.",
    },
    {
      term: "Lead status",
      meaning:
        "Hot: showed buying interest in the last 3 days, or their event is close. Warm: active in the last 14 days. Cold: quiet longer. Customer: has paid. Lost: you marked it.",
    },
    {
      term: "Follow-up",
      meaning: "A timed message from a sequence on the Follow-ups screen. The card shows the next step and when; Stop ends it for this person.",
    },
    {
      term: "Journey",
      meaning:
        "Everything that brought this person to you, oldest first: comments on posts, codes they sent, ads they came from. Their orders are credited to the latest one (within 60 days).",
    },
    {
      term: "Same person",
      meaning:
        "One human can write from Instagram, Messenger and WhatsApp. Chats with the same phone number are joined automatically; join others by hand, or press “Not the same person” to split a wrong join.",
    },
  ],
  mistakes: [
    "Sending a payment link before agreeing the price and what's included for custom work. Agree scope in chat first.",
    "Forgetting to hand back to the bot, so the person gets no automatic replies for a day.",
  ],
  related: [
    { href: "/inbox", label: "Inbox" },
    { href: "/orders", label: "Orders" },
    { href: "/packages", label: "Packages" },
  ],
};
