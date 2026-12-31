import type { ScreenHelp } from "./types";

export const calendar: ScreenHelp = {
  id: "calendar",
  title: "Calendar",
  intro: "Event dates and the days you've promised to deliver.",
  whatThisIs:
    "A month view of your orders' event dates (🎉) and delivery due dates (📦), plus how many leads have their event on each day but haven't ordered yet. The column on the right counts the deliveries due each week.",
  whyItMatters:
    "Wedding seasons bunch up. Seeing a busy week before you say yes to another custom order lets you charge for rush, push back gently, or plan your time, instead of missing a promise.",
  whatToDo: [
    "Before agreeing to a custom order, open the month of its event and look at the “Due” count for the weeks before it. Four or more turns bold red.",
    "Red 📦 entries are overdue: open them first. Struck-through green ones are delivered.",
    "Use the “+n leads” counts to see which months are coming up: a good moment for a WhatsApp broadcast to people with events then (open Broadcasts and choose “Event in”).",
    "Tap any entry to open its order.",
  ],
  whenToCome: "Before quoting a custom order, and once a week to plan.",
  terms: [
    {
      term: "Due (weekly count)",
      meaning: "Deliveries promised that week (orders whose details are in). Delivered ones still count, struck through.",
    },
    {
      term: "Leads (on the calendar)",
      meaning: "People who told you their event date (in a flow or the form) and haven't paid for an order. Each person counts once.",
    },
  ],
  mistakes: ["Promising a delivery date without checking how many are already due that week."],
  related: [
    { href: "/orders", label: "Orders" },
    { href: "/broadcasts", label: "Broadcasts" },
    { href: "/settings", label: "Settings (delivery time)" },
  ],
};
