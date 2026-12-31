import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { X } from "lucide-react";
import { connection } from "next/server";
import {
  addContactTag,
  completeTask,
  handBack,
  joinPerson,
  markLost,
  removeContactTag,
  sendPaymentLink,
  sendReply,
  separatePerson,
  setMarketingOptIn,
  snoozeContact,
  stopContactFollowUps,
  takeOver,
  unmarkLost,
  unsnoozeContact,
} from "@/app/actions";
import { AutoRefresh } from "@/app/(admin)/inbox/auto-refresh";
import { Section } from "@/app/(admin)/inbox/section";
import { createQuoteAction } from "@/app/order-actions";
import { ChannelIcon } from "@/components/channel-icon";
import { InfoButton } from "@/components/info-button";
import { BackLink, Badge, buttonClass, Card, Field, inputClass, Loading, Notice, secondaryButtonClass } from "@/components/ui";
import { help } from "@/content/help";
import { channelLabel } from "@/lib/channels";
import { postTitle } from "@/lib/content";
import { otherContacts, personFor } from "@/lib/people";
import { leadLabels, leadsFor, leadTones, LOST_REASONS } from "@/lib/leads";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { displayName, HANDOFF_HOURS, inHandoff, replyWindowOpen } from "@/lib/inbox";
import { orderLabel, stageLabels } from "@/lib/orders";
import { cashfreeConfigured } from "@/lib/cashfree";
import { paymentPhone } from "@/lib/orders";
import { ActionForm, SubmitButton } from "@/components/pending";

type Item =
  | { kind: "message"; at: Date; id: string; out: boolean; source: string; text: string; buttons: string[] }
  | { kind: "comment"; at: Date; id: string; text: string; mediaId: string; automation?: string };

const sourceLabel: Record<string, string> = { BOT: "Bot", ADMIN: "You", APP: "You (app)", CONTACT: "" };

async function Thread({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const contact = await db.contact.findUnique({
    where: { id },
    include: {
      messages: { orderBy: { createdAt: "desc" }, take: 200 },
      comments: { orderBy: { createdAt: "desc" }, take: 20, include: { trigger: { select: { name: true } } } },
      tags: { include: { tag: true }, orderBy: { createdAt: "asc" } },
      links: { orderBy: { createdAt: "desc" }, take: 10 },
      flowRuns: { orderBy: { updatedAt: "desc" }, take: 5, include: { flow: { select: { name: true } } } },
      orders: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });
  if (!contact) notFound();
  const packages = await db.package.findMany({
    where: { active: true },
    orderBy: [{ position: "asc" }, { priceInr: "asc" }],
  });
  const canCharge = cashfreeConfigured();
  // The same human on other channels (joined by phone, or by you), and where they came from.
  const personId = await personFor(contact);
  const [lead, followUps, tasks] = await Promise.all([
    leadsFor([contact]).then((m) => m.get(contact.id)!),
    db.enrollment.findMany({
      where: { contactId: contact.id, status: "ACTIVE" },
      include: { sequence: { include: { steps: { orderBy: { position: "asc" } } } } },
    }),
    db.task.findMany({ where: { contactId: contact.id, doneAt: null }, orderBy: { dueAt: "asc" } }),
  ]);
  const snoozed = contact.snoozedUntil && contact.snoozedUntil > new Date() ? contact.snoozedUntil : null;
  const [linked, touches, joinable] = await Promise.all([
    otherContacts({ id: contact.id, personId }),
    db.touch.findMany({
      where: { personId },
      orderBy: { createdAt: "asc" },
      take: 30,
      include: { post: { include: { code: true } }, code: true },
    }),
    db.contact.findMany({
      where: { channel: { not: contact.channel }, OR: [{ personId: null }, { personId: { not: personId } }] },
      orderBy: [{ lastMessageAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: 50,
    }),
  ]);

  // Opening the thread marks it read.
  if (contact.lastInboundAt && (!contact.lastReadAt || contact.lastInboundAt > contact.lastReadAt)) {
    await db.contact.update({ where: { id }, data: { lastReadAt: new Date() } });
  }

  const now = new Date();
  const paused = inHandoff(contact, now);
  const canReply = replyWindowOpen(contact, now);
  const fields = Object.entries((contact.fields ?? {}) as Record<string, string>);

  const items: Item[] = [
    ...contact.messages.map(
      (m): Item => ({
        kind: "message",
        at: m.createdAt,
        id: m.id,
        out: m.direction === "OUT",
        source: m.source,
        text: m.text,
        buttons: m.buttons,
      }),
    ),
    ...contact.comments.map(
      (c): Item => ({ kind: "comment", at: c.createdAt, id: c.id, text: c.text, mediaId: c.mediaId, automation: c.trigger?.name }),
    ),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  const tagNames = contact.tags.map(({ tag }) => tag.name).join(", ");
  const paidInr = contact.orders.filter((o) => o.paymentStatus === "PAID").reduce((sum, o) => sum + o.amountInr, 0);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <AutoRefresh />
      <div className="min-w-0 space-y-3">
        <BackLink href="/inbox" label="Inbox" />
        <div className="flex items-center gap-3">
          <ChannelIcon channel={contact.channel} className="h-10 w-10" />
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="truncate text-xl font-semibold">{displayName(contact)}</h1>
              <InfoButton help={help.conversation} />
            </div>
            <p className="text-sm text-neutral-500">{channelLabel[contact.channel]}</p>
          </div>
        </div>

        {/* Who is answering right now, and the way to change it. */}
        <div
          className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-4 py-2.5 text-sm ${
            paused || contact.handoffAskedAt ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-900"
          }`}
        >
          <p className="min-w-0 flex-1 basis-56">
            {paused ? (
              <>
                <span className="font-semibold">You&apos;re answering.</span> The bot is paused until {formatDateTime(contact.handoffUntil)}.
              </>
            ) : contact.handoffAskedAt ? (
              <>
                <span className="font-semibold">They asked for you.</span> Reply below and the bot steps back.
              </>
            ) : (
              <>
                <span className="font-semibold">The bot is answering.</span> Take over to write to them yourself.
              </>
            )}
          </p>
          {paused ? (
            <ActionForm action={handBack}>
              <input type="hidden" name="contactId" value={contact.id} />
              <SubmitButton className={secondaryButtonClass}>Hand back to bot</SubmitButton>
            </ActionForm>
          ) : (
            <ActionForm action={takeOver}>
              <input type="hidden" name="contactId" value={contact.id} />
              <SubmitButton className={secondaryButtonClass} title="Automations and flows stop messaging this person">
                Take over for {HANDOFF_HOURS} hours
              </SubmitButton>
            </ActionForm>
          )}
        </div>

        {/* Reversed on the outside so the chat opens at the newest message. */}
        <Card className="flex max-h-[48vh] flex-col-reverse overflow-y-auto sm:max-h-[56vh]">
          <div className="space-y-2.5">
            {items.length === 0 && <p className="text-sm text-neutral-500">No messages yet.</p>}
            {items.map((item) =>
              item.kind === "comment" ? (
                <div key={`c-${item.id}`} className="text-center text-xs text-neutral-500">
                  Commented “{item.text}” on post {item.mediaId}
                  {item.automation ? `, answered by “${item.automation}”` : ""}. {formatDateTime(item.at)}
                </div>
              ) : (
                <div key={item.id} className={`flex ${item.out ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm sm:max-w-[75%] ${
                      item.out
                        ? item.source === "BOT"
                          ? "rounded-br-sm bg-neutral-100"
                          : "rounded-br-sm bg-green-100"
                        : "rounded-bl-sm border border-neutral-300 bg-surface"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{item.text}</p>
                    {item.buttons.length > 0 && (
                      <p className="mt-1.5 flex flex-wrap gap-1">
                        {item.buttons.map((b) => (
                          <span key={b} className="rounded-md border border-neutral-400 px-2 text-xs">
                            {b}
                          </span>
                        ))}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-neutral-500">
                      {sourceLabel[item.source]}
                      {sourceLabel[item.source] ? ", " : ""}
                      {formatDateTime(item.at)}
                    </p>
                  </div>
                </div>
              ),
            )}
          </div>
        </Card>

        {canReply ? (
          <ActionForm action={sendReply} className="space-y-2 rounded-xl border border-neutral-200 bg-surface p-3">
            <input type="hidden" name="contactId" value={contact.id} />
            <textarea name="text" rows={3} required maxLength={1000} className={inputClass} placeholder={`Write to ${displayName(contact)}`} aria-label="Your reply" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-neutral-500">When you reply, the bot stays quiet for {HANDOFF_HOURS} hours.</span>
              <SubmitButton className={`${buttonClass} ml-auto min-w-24`}>Send</SubmitButton>
            </div>
          </ActionForm>
        ) : contact.channel === "YOUTUBE" ? (
          <Notice tone="warning">
          <p>
            YouTube has no private messages. Reply to their comment on the{" "}
            <Link href="/youtube" className="underline">
              YouTube screen
            </Link>
            , and ask them to WhatsApp you the Short&apos;s code so the conversation can continue there.
          </p>
          </Notice>
        ) : (
          <Notice tone="warning">
          <p>
            Meta only allows replies within 24 hours of the person&apos;s last message
            {contact.lastInboundAt ? ` (last: ${formatDateTime(contact.lastInboundAt)})` : ""}. Reply from the{" "}
            {channelLabel[contact.channel]} app, or wait for them to message again.
          </p>
          </Notice>
        )}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          {snoozed ? (
            <ActionForm action={unsnoozeContact}>
              <input type="hidden" name="contactId" value={contact.id} />
              <span className="text-neutral-600">Hidden from Today until {formatDateTime(snoozed)}. </span>
              <SubmitButton className="font-medium text-accent-strong hover:underline">Show now</SubmitButton>
            </ActionForm>
          ) : (
            <ActionForm action={snoozeContact} className="flex items-center gap-2">
              <input type="hidden" name="contactId" value={contact.id} />
              <select name="days" defaultValue="1" className={`${inputClass} w-auto!`} aria-label="Hide from Today for">
                <option value="1">1 day</option>
                <option value="3">3 days</option>
                <option value="7">1 week</option>
              </select>
              <SubmitButton className={secondaryButtonClass}>Hide from Today</SubmitButton>
            </ActionForm>
          )}
          {contact.lostAt ? (
            <ActionForm action={unmarkLost}>
              <input type="hidden" name="contactId" value={contact.id} />
              <SubmitButton className={secondaryButtonClass}>Not lost after all</SubmitButton>
            </ActionForm>
          ) : (
            <ActionForm action={markLost} className="flex items-center gap-2">
              <input type="hidden" name="contactId" value={contact.id} />
              <select name="reason" defaultValue="no_reply" className={`${inputClass} w-auto!`} aria-label="Why they won't buy">
                {Object.entries(LOST_REASONS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <SubmitButton className={`${secondaryButtonClass} whitespace-nowrap`}>Mark as lost</SubmitButton>
            </ActionForm>
          )}
        </div>

        {canReply && canCharge && (
          <Section id={`${contact.id} Send a payment link`} title="Send a payment link">
            <ActionForm action={sendPaymentLink} className="space-y-2">
              <input type="hidden" name="contactId" value={contact.id} />
              <select name="packageId" defaultValue="" className={inputClass} aria-label="Package">
                <option value="">Another amount (fill in below)</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}, ₹{p.priceInr.toLocaleString("en-IN")}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-[1fr_6rem] gap-2">
                <input name="title" placeholder="What it's for" aria-label="What it's for" maxLength={80} className={inputClass} />
                <input name="amountInr" type="number" min={1} placeholder="₹" aria-label="Amount in rupees" className={inputClass} />
              </div>
              {!paymentPhone(contact) && (
                <input name="phone" type="tel" required placeholder="Their mobile number" aria-label="Mobile number" className={inputClass} />
              )}
              <SubmitButton className={buttonClass}>Send payment link</SubmitButton>
            </ActionForm>
          </Section>
        )}
        {contact.channel !== "YOUTUBE" && (
          <Section id={`${contact.id} Make a custom quote`} title="Make a custom quote">
            <ActionForm action={createQuoteAction} className="space-y-3">
              <input type="hidden" name="contactId" value={contact.id} />
              <Field label="What it's for">
                <input name="title" required maxLength={80} placeholder="Custom video invite" className={inputClass} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Price in ₹">
                  <input name="amountInr" type="number" min={1} required className={inputClass} />
                </Field>
                <Field label="Event date">
                  <input name="eventDate" type="date" defaultValue={contact.eventDate?.toISOString().slice(0, 10) ?? ""} className={inputClass} />
                </Field>
              </div>
              <Field label="What's included">
                <textarea name="scope" rows={2} maxLength={1000} placeholder="Names, venue, 3 photos, music" className={inputClass} />
              </Field>
              <SubmitButton className={buttonClass}>Save quote</SubmitButton>
              <p className="text-xs text-neutral-500">Opens the order, where you check for rush and send the payment link.</p>
            </ActionForm>
          </Section>
        )}
        {!canCharge && <p className="text-xs text-neutral-500">To send payment links from here, Cashfree has to be connected first.</p>}
      </div>

      <aside className="min-w-0 space-y-3">
        <Card className="space-y-2 text-sm">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold">How close to buying</h2>
            <Badge tone={leadTones[lead.status]}>{leadLabels[lead.status]}</Badge>
          </div>
          <p className="text-neutral-600">{lead.why}</p>
          {followUps.map((e) => (
            <ActionForm key={e.id} action={stopContactFollowUps} className="space-y-1 border-t border-neutral-100 pt-2">
              <input type="hidden" name="contactId" value={contact.id} />
              <p>
                Follow-up “{e.sequence.name}”: step {e.nextStep + 1} of {e.sequence.steps.length}
                {e.nextAt ? ` on ${formatDateTime(e.nextAt)}` : ""}
              </p>
              <SubmitButton className="text-xs text-neutral-500 hover:text-accent hover:underline">Stop follow-ups</SubmitButton>
            </ActionForm>
          ))}
          {tasks.map((t) => (
            <ActionForm key={t.id} action={completeTask} className="space-y-1 border-t border-neutral-100 pt-2">
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="back" value={`/inbox/${contact.id}`} />
              <p className="text-amber-800">To do: {t.text}</p>
              <SubmitButton className={secondaryButtonClass}>Done</SubmitButton>
            </ActionForm>
          ))}
        </Card>

        {/* Kept in view: it stops you asking them the same thing twice. */}
        {fields.length > 0 && (
          <Card className="space-y-1.5 text-sm">
            <h2 className="font-semibold">What they told us</h2>
            {fields.map(([k, v]) => (
              <p key={k} className="break-words">
                <span className="block text-xs text-neutral-500 first-letter:uppercase">{k.replaceAll("_", " ")}</span>
                {String(v)}
              </p>
            ))}
          </Card>
        )}

        <Section
          id={`${contact.id} Orders`}
          title="Orders"
          open={contact.orders.length > 0}
          note={contact.orders.length === 0 ? "none yet" : paidInr > 0 ? `₹${paidInr.toLocaleString("en-IN")} paid` : "not paid yet"}
        >
          {contact.orders.length === 0 && <p className="text-neutral-500">None yet.</p>}
          {contact.orders.map((o) => (
            <p key={o.id}>
              <Link href={`/orders/${o.id}`} className="font-medium hover:underline">
                {o.title}
              </Link>
              <br />
              {orderLabel(o)}, ₹{o.amountInr.toLocaleString("en-IN")},{" "}
              <span className={o.paymentStatus === "PAID" ? "font-medium text-green-700" : "text-neutral-500"}>
                {o.paymentStatus === "PAID" ? "paid" : stageLabels[o.stage].toLowerCase()}
              </span>
            </p>
          ))}
        </Section>

        <Section id={`${contact.id} Tags`} title="Tags" note={tagNames || "none"}>
          <div className="flex flex-wrap gap-1">
            {contact.tags.map(({ tag }) => (
              <ActionForm key={tag.id} action={removeContactTag} className="inline">
                <input type="hidden" name="contactId" value={contact.id} />
                <input type="hidden" name="tagId" value={tag.id} />
                <SubmitButton className="inline-flex items-center gap-1 rounded-md bg-neutral-100 px-2 py-1 text-xs font-medium hover:bg-red-50 hover:text-accent-strong" title={`Remove ${tag.name}`}>
                  {tag.name} <X className="h-3 w-3" aria-hidden />
                </SubmitButton>
              </ActionForm>
            ))}
          </div>
          <ActionForm action={addContactTag} className="flex gap-2">
            <input type="hidden" name="contactId" value={contact.id} />
            <input name="tag" required maxLength={40} placeholder="Add tag" className={inputClass} />
            <SubmitButton className={secondaryButtonClass}>Add</SubmitButton>
          </ActionForm>
        </Section>

        <Section id={`${contact.id} Journey`} title="Journey" note={linked.length ? `also on ${linked.map((l) => channelLabel[l.channel]).join(", ")}` : undefined}>
          {touches.length === 0 && <p className="text-neutral-500">No post, code or ad yet: they messaged directly.</p>}
          {touches.map((t) => (
            <p key={t.id}>
              <span className="text-xs text-neutral-500">{formatDateTime(t.createdAt)}</span>
              <br />
              {t.kind === "COMMENT" && <>Commented on {channelLabel[t.channel]} </>}
              {t.kind === "CODE" && <>Sent code {t.code?.code} </>}
              {t.kind === "AD" && <>Came from an ad{t.detail ? `: ${t.detail}` : ""} </>}
              {t.post && (
                <Link href={t.post.creativeId ? `/content/${t.post.creativeId}` : "/content"} className="text-accent-strong hover:underline">
                  {t.kind === "COMMENT" && t.post.code ? `${t.post.code.code}: ` : ""}
                  {postTitle(t.post)}
                </Link>
              )}
            </p>
          ))}
          {linked.length > 0 && (
            <div className="space-y-1 border-t border-neutral-100 pt-2">
              <p className="text-xs font-medium text-neutral-500">Same person on</p>
              {linked.map((l) => (
                <ActionForm key={l.id} action={separatePerson} className="flex items-center gap-2">
                  <input type="hidden" name="contactId" value={contact.id} />
                  <input type="hidden" name="separateId" value={l.id} />
                  <Link href={`/inbox/${l.id}`} className="hover:underline">
                    {channelLabel[l.channel]}: {displayName(l)}
                  </Link>
                  <SubmitButton className="ml-auto text-xs text-neutral-500 hover:text-accent hover:underline">Not the same person</SubmitButton>
                </ActionForm>
              ))}
            </div>
          )}
          {joinable.length > 0 && (
            <ActionForm action={joinPerson} className="space-y-1 border-t border-neutral-100 pt-2">
              <input type="hidden" name="contactId" value={contact.id} />
              <label className="block text-xs font-medium text-neutral-500" htmlFor="join-other">
                Same person as…
              </label>
              <div className="flex gap-1">
                <select id="join-other" name="otherId" defaultValue="" required className={`${inputClass}`}>
                  <option value="" disabled>
                    Pick their other chat
                  </option>
                  {joinable.map((j) => (
                    <option key={j.id} value={j.id}>
                      {channelLabel[j.channel]}: {displayName(j)}
                    </option>
                  ))}
                </select>
                <SubmitButton className={secondaryButtonClass}>Join</SubmitButton>
              </div>
            </ActionForm>
          )}
        </Section>

        <Section id={`${contact.id} About them`} title="About them" note={contact.phone ? `+${contact.phone}` : undefined}>
          <p>Follows you: {contact.isFollower === null ? "unknown" : contact.isFollower ? "yes" : "no"}</p>
          <p>Automatic messages: {contact.optedOut ? "off (sent STOP)" : "on"}</p>
          {contact.phone && <p>Phone: +{contact.phone}</p>}
          {contact.channel === "WHATSAPP" && (
            <ActionForm action={setMarketingOptIn} className="pt-1">
              <input type="hidden" name="contactId" value={contact.id} />
              <input type="hidden" name="on" value={contact.marketingOptInAt ? "0" : "1"} />
              <p>
                WhatsApp offers: {contact.marketingOptInAt ? `opted in ${formatDateTime(contact.marketingOptInAt)}` : "not opted in"}
              </p>
              <SubmitButton className={`${secondaryButtonClass} mt-1`}>
                {contact.marketingOptInAt ? "Remove opt-in" : "They agreed in chat: opt in"}
              </SubmitButton>
            </ActionForm>
          )}
          <p className="text-xs text-neutral-500">First seen {formatDateTime(contact.createdAt)}</p>
          {(contact.links.length > 0 || contact.flowRuns.length > 0) && (
            <div className="space-y-1 border-t border-neutral-100 pt-2">
              {contact.flowRuns.map((r) => (
                <p key={r.id}>
                  Flow “{r.flow.name}”: {r.status.toLowerCase().replaceAll("_", " ")}
                </p>
              ))}
              {contact.links.map((l) => (
                <p key={l.id} className="truncate">
                  Link {l.clicks ? `clicked ${l.clicks}×` : "not clicked"}: {l.url}
                </p>
              ))}
            </div>
          )}
        </Section>
      </aside>
    </div>
  );
}

export default function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading shape="chat" />}>
      <Thread params={params} />
    </Suspense>
  );
}
