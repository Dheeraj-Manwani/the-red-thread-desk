import type { ScreenHelp } from "./types";

export const order: ScreenHelp = {
  id: "order",
  title: "Order",
  whatThisIs:
    "One order from quote to delivery, in four steps along the top: Quote (price, what's included, payment link), Details (the customer's form, photos, due date), Proofs (preview versions they approve or comment on) and Delivery (the final file). The step that needs you opens first.",
  whyItMatters:
    "Custom invites are where the money is, and where mistakes cost most: a wrong name or a late invite. Keeping the quote, the details, every version and the delivery in one place means nothing gets lost in chats and you always know what's due.",
  whatToDo: [
    "Quote: write what's included and the price, check the event date (a Rush warning appears if it's too close), then press “Send payment link”. While the link is out, the amount is locked; to change it, wait for the link to expire and make a new one, or cancel the order and quote again.",
    "If they paid outside Cashfree (cash, direct UPI), press “Mark paid (outside Cashfree)”, then send the form link from Details.",
    "Details: after a Cashfree payment the app sends them the details form by itself. When they fill it in, the due date is set (that day + the delivery time, Sundays off) and a task appears on Today. If they sent everything in chat instead, press “They sent the details in chat: start the clock”.",
    "Proofs: upload the preview (or paste a Drive / YouTube link), say what's new, and send. They open a page where they tap Approve or Ask for changes; you get a notification and a task on Today either way. Send the next version the same way. There's no limit on versions.",
    "Delivery: once a version is approved, upload the final file and press “Send and mark delivered”. On WhatsApp the file itself is sent; on Instagram and Messenger, the link.",
    "Use the message box for anything else (“Edits done”, a question). It only works while the 24-hour window is open.",
  ],
  whenToCome: "When you quote, when a payment or the details arrive, for each proof, and to deliver.",
  terms: [
    {
      term: "Quote",
      meaning: "The price and what's included for a custom invite, saved on the order before you send the payment link.",
    },
    {
      term: "Due date",
      meaning:
        "When you've promised the finished invite: the day the details were complete plus the delivery time in business days (Sundays don't count). You can change it on the Details step.",
    },
    {
      term: "Rush",
      meaning:
        "The event is so close that at the normal pace the invite would be ready less than a week before it (guests need time to receive it), or after it. Charge extra for rush work, or say no.",
    },
    {
      term: "Details form",
      meaning:
        "A page only this customer has the link to, where they type names, date, venue and timings and add photos. Replaces long question-and-answer chats.",
    },
    {
      term: "Proof",
      meaning: "A preview version of the invite (v1, v2…) that the customer approves or asks changes on, from their own approval page.",
    },
    { term: "Notes (only you see these)", meaning: "Private notes. Never sent to the customer." },
    {
      term: "Came from",
      meaning:
        "The post (and its video), code or ad this order is credited to, decided when the order was created. “A direct message” means nothing showed where they came from.",
    },
  ],
  mistakes: [
    "Starting work before the payment shows as paid.",
    "Quoting a normal price for a Rush order.",
    "Sending a Google Drive link only you can open. Set it to “Anyone with the link”.",
    "Delivering before they approved a version (unless they approved it in chat).",
  ],
  related: [
    { href: "/orders", label: "All orders" },
    { href: "/calendar", label: "Calendar" },
    { href: "/inbox", label: "Inbox" },
  ],
};
