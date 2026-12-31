import Link from "next/link";
import { Card, PageTitle } from "@/components/ui";
import { glossary, help, type ScreenHelp } from "@/content/help";
import { comingLater } from "@/lib/coming-later";

const screens: { href: string; help: ScreenHelp }[] = [
  { href: "/", help: help.today },
  { href: "/dashboard", help: help.dashboard },
  { href: "/inbox", help: help.inbox },
  { href: "/contacts", help: help.contacts },
  { href: "/orders", help: help.orders },
  { href: "/post-kit", help: help.postKits },
  { href: "/content", help: help.content },
  { href: "/content/codes", help: help.codes },
  { href: "/youtube", help: help.youtube },
  { href: "/broadcasts", help: help.broadcasts },
  { href: "/triggers", help: help.automations },
  { href: "/flows", help: help.flows },
  { href: "/stats", help: help.stats },
  { href: "/comments", help: help.comments },
  { href: "/ice-breakers", help: help.iceBreakers },
  { href: "/packages", help: help.packages },
  { href: "/catalogue", help: help.catalogue },
  { href: "/settings", help: help.settings },
];

const daily = [
  { what: "Today: work down the list from the top: replies waiting, windows closing, follow-ups for you, hot leads, unpaid links.", href: "/" },
  { what: "Inbox: reply to everyone marked “wants you”, oldest first.", href: "/inbox" },
  { what: "Orders: nudge people in “Payment sent”, start work on “Paid”, check event dates.", href: "/orders" },
  { what: "Post Kit: post your video on every platform, then reply to comments for 10 to 15 minutes.", href: "/post-kit" },
  { what: "YouTube: press Refresh after posting a Short, review the suggested replies and send them.", href: "/youtube" },
  { what: "Evening: one more pass through the Inbox before windows close overnight.", href: "/inbox" },
];

const weekly = [
  { what: "Content: which videos brought paid orders? Sort new posts into videos, then plan next week's videos around the winners.", href: "/content" },
  { what: "Comment log: find words people use that your keywords miss.", href: "/comments" },
  { what: "Catalogue and packages: anything new to show, anything to hide?", href: "/catalogue" },
  ...(comingLater.broadcasts
    ? []
    : [{ what: "Broadcasts: is there a season or festival worth messaging opted-in people about?", href: "/broadcasts" }]),
  { what: "Dashboard: check this month's WhatsApp and AI spend.", href: "/dashboard" },
];

const setup = [
  { what: "Connect Instagram, Facebook and WhatsApp, and turn on their messages (webhooks).", href: "/settings" },
  { what: "Add your packages with prices.", href: "/packages" },
  { what: "Sync designs from the Red Thread site.", href: "/catalogue" },
  { what: "Build a first flow: greet them, show designs or packages, ask the event date, send the payment link.", href: "/flows" },
  { what: "Create a Default comment automation per channel, then one for each reel with a call to action.", href: "/triggers" },
  { what: "Add ice breakers for new chats.", href: "/ice-breakers" },
  { what: "Put your link-in-bio page in your Instagram bio and YouTube channel, and pick a default flow for codes.", href: "/content/codes" },
  { what: "Connect YouTube and add a YouTube comments automation.", href: "/youtube" },
  { what: "Turn on notifications on your phone.", href: "/settings" },
  { what: "Test everything from a second account (added as a tester in the Meta app).", href: "/comments" },
];

function Steps({ items }: { items: { what: string; href: string }[] }) {
  return (
    <ol className="list-decimal space-y-2.5 pl-5 text-sm marker:font-semibold marker:text-neutral-500">
      {items.map((i) => (
        <li key={i.what}>
          <Link href={i.href} className="hover:text-accent hover:underline">
            {i.what}
          </Link>
        </li>
      ))}
    </ol>
  );
}

export default function StartPage() {
  const terms = glossary();
  return (
    <>
      <PageTitle title="Start here" help={help.start} />
      <div className="space-y-6">
        <Card className="max-w-3xl space-y-2">
          <p>
            Red Thread finds customers through short videos on Instagram, Facebook and YouTube. People comment
            or message, the bot answers instantly and guides them to designs and a payment link, and you step in for
            the conversations that need a person. Paid orders then move across the Orders board until delivery, and
            the Content screen shows which videos they came from.
          </p>
          <p>
            Every screen has a question mark next to its title. Press it for what the screen is for and what to do there.
          </p>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="text-lg leading-snug font-semibold">Every day</h2>
            <Steps items={daily} />
          </Card>
          <Card className="space-y-3">
            <h2 className="text-lg leading-snug font-semibold">Every week</h2>
            <Steps items={weekly} />
          </Card>
        </div>

        <Card className="space-y-3">
          <h2 className="text-lg leading-snug font-semibold">Setting up, in this order</h2>
          <Steps items={setup} />
        </Card>

        <Card className="space-y-3">
          <h2 className="text-lg leading-snug font-semibold">The screens</h2>
          <dl className="divide-y divide-neutral-100 text-sm">
            {screens.map((s) => (
              <div key={s.href} className="grid gap-1 py-2.5 sm:grid-cols-[10rem_1fr] sm:gap-4">
                <dt>
                  <Link href={s.href} className="font-medium text-accent-strong hover:underline">
                    {s.help.title}
                  </Link>
                </dt>
                <dd className="text-neutral-700">
                  {s.help.whatThisIs}
                  <span className="mt-0.5 block text-xs text-neutral-500">When: {s.help.whenToCome}</span>
                </dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-lg leading-snug font-semibold">Glossary</h2>
          <dl className="grid gap-x-8 gap-y-4 text-sm md:grid-cols-2">
            {terms.map((t) => (
              <div key={t.term}>
                <dt className="font-medium">
                  {t.term} <span className="text-xs font-normal text-neutral-500">({t.screen})</span>
                </dt>
                <dd className="text-neutral-700">{t.meaning}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </>
  );
}
