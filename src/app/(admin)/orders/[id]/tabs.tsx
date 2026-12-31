import Link from "next/link";
import { markOrderPaid, renewPaymentLink, updateOrder } from "@/app/actions";
import {
  addProofAction,
  deliverAction,
  detailsDoneAction,
  saveQuote,
  sendFormAction,
  sendProofAction,
  sendQuoteLink,
} from "@/app/order-actions";
import { FileUpload } from "@/components/file-upload";
import { Badge, buttonClass, Card, Field, inputClass, Notice, secondaryButtonClass } from "@/components/ui";
import type { Contact, Order, OrderFile, Proof } from "@/generated/prisma/client";
import { formatDateTime, formatDay } from "@/lib/format";
import { proofUrl, type Rush, type Track } from "@/lib/fulfilment";
import { formUrl, paymentPhone, STAGES, stageLabels } from "@/lib/orders";
import { fileKind, type StorageMode } from "@/lib/storage";
import { ActionForm, SubmitButton } from "@/components/pending";
import { CopyField } from "@/components/copy-field";

export type FullOrder = Order & { contact: Contact; proofs: Proof[]; files: OrderFile[] };

const iso = (d: Date | null | undefined) => d?.toISOString().slice(0, 10) ?? "";

function WindowNote({ canMessage }: { canMessage: boolean }) {
  if (canMessage) return null;
  return (
    <Notice tone="warning">
      It&apos;s been over 24 hours since they wrote, so the app can&apos;t message them now. Copy the link and send it
      from the app you chat in, or wait for them to write.
    </Notice>
  );
}

export function RushCard({ rush }: { rush: Rush | null }) {
  if (!rush) return null;
  return (
    <Notice tone={rush.tooLate ? "error" : "warning"}>
      <p className="font-semibold">{rush.tooLate ? "Too late at the normal pace" : "Tight before the event"}</p>
      <p>{rush.message}</p>
    </Notice>
  );
}

export function QuoteTab({
  order,
  rush,
  defaultDays,
  canMessage,
  canCharge,
}: {
  order: FullOrder;
  rush: Rush | null;
  defaultDays: number;
  canMessage: boolean;
  canCharge: boolean;
}) {
  const paid = order.paymentStatus === "PAID";
  const linkOut = Boolean(order.paymentLinkId) && order.paymentStatus === "UNPAID";
  const needsLink = !paid && (!order.paymentLinkId || order.paymentStatus !== "UNPAID");
  return (
    <div className="space-y-4">
      <RushCard rush={rush} />
      <Card className="space-y-4">
        <h2 className="text-lg leading-snug font-semibold">Quote</h2>
        {paid ? (
          <div className="space-y-1 text-sm">
            <p>
              {order.title}, ₹{order.amountInr.toLocaleString("en-IN")}, paid {formatDateTime(order.paidAt)}
            </p>
            {order.scope && <p className="whitespace-pre-wrap text-neutral-700">Includes: {order.scope}</p>}
            <p className="text-neutral-600">
              Delivery time: {order.deliveryDays ?? defaultDays} business days after the details
              {order.deliveryDays ? " (set for this order)" : " (default)"}.
            </p>
          </div>
        ) : (
          <ActionForm action={saveQuote} className="space-y-4">
            <input type="hidden" name="id" value={order.id} />
            <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
              <Field label="What it's for">
                <input name="title" required maxLength={80} defaultValue={order.title} className={inputClass} />
              </Field>
              <Field label="Price in ₹" hint={linkOut ? "Locked: a payment link for this amount is out." : undefined}>
                <input
                  name="amountInr"
                  type="number"
                  min={1}
                  required
                  defaultValue={order.amountInr}
                  disabled={linkOut}
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="What's included" hint="Shown to them with the payment link, e.g. “names + venue + 3 photos + music, 2 languages”.">
              <textarea name="scope" rows={3} maxLength={1000} defaultValue={order.scope ?? ""} className={inputClass} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Event date">
                <input name="eventDate" type="date" defaultValue={iso(order.eventDate)} className={inputClass} />
              </Field>
              <Field label="Delivery time (business days)" hint={`Empty = the default, ${defaultDays}. Use fewer for a rush order.`}>
                <input
                  name="deliveryDays"
                  type="number"
                  min={1}
                  max={60}
                  defaultValue={order.deliveryDays ?? ""}
                  placeholder={String(defaultDays)}
                  className={inputClass}
                />
              </Field>
            </div>
            <SubmitButton className={secondaryButtonClass}>Save quote</SubmitButton>
          </ActionForm>
        )}
      </Card>

      <Card className="space-y-3 text-sm">
        <h2 className="text-lg leading-snug font-semibold">Payment</h2>
        {order.paymentLinkUrl && (
          <>
            <p>
              <Badge tone={paid ? "green" : order.paymentStatus === "UNPAID" ? "grey" : "red"}>
                {paid ? "Paid" : order.paymentStatus === "UNPAID" ? "Not paid yet" : "This link no longer works"}
              </Badge>
            </p>
            {!paid && <CopyField value={order.paymentLinkUrl} label="Payment link" />}
          </>
        )}
        {!paid && (
          <div className="flex flex-wrap gap-2">
            {needsLink && canCharge && (
              <ActionForm action={order.paymentLinkId ? renewPaymentLink : sendQuoteLink}>
                <input type="hidden" name="id" value={order.id} />
                {!paymentPhone(order.contact) && (
                  <input name="phone" type="tel" required placeholder="Their mobile number" aria-label="Mobile number" className={`${inputClass} mb-2`} />
                )}
                <SubmitButton className={buttonClass} disabled={!order.paymentLinkId && !canMessage}>
                  {order.paymentLinkId ? "Make a new link" : `Send payment link (₹${order.amountInr.toLocaleString("en-IN")})`}
                </SubmitButton>
              </ActionForm>
            )}
            <ActionForm action={markOrderPaid}>
              <input type="hidden" name="id" value={order.id} />
              <SubmitButton className={secondaryButtonClass}>They paid another way</SubmitButton>
            </ActionForm>
          </div>
        )}
        {!paid && !order.paymentLinkId && <WindowNote canMessage={canMessage} />}
        {!canCharge && !paid && <p className="text-xs text-neutral-500">To send payment links from here, Cashfree has to be connected first.</p>}
      </Card>
    </div>
  );
}

function photoHref(p: string) {
  return p.startsWith("wa-media:") ? `/api/whatsapp/media/${p.slice(9)}` : p;
}

export function DetailsTab({
  order,
  track,
  defaultDays,
  canMessage,
  chatPhotos,
}: {
  order: FullOrder;
  track: Track | null;
  defaultDays: number;
  canMessage: boolean;
  chatPhotos: string[];
}) {
  const paid = order.paymentStatus === "PAID";
  const details = Object.entries((order.details ?? {}) as Record<string, string>);
  const link = formUrl(order);
  return (
    <div className="space-y-4">
      <Card className="space-y-3 text-sm">
        <h2 className="text-lg leading-snug font-semibold">Details form</h2>
        {!paid && !link ? (
          <p className="text-neutral-600">The form link is made when the order is paid, and sent to them by itself.</p>
        ) : (
          <>
            <p>
              {order.detailsAt ? (
                <Badge tone="green">Filled in {formatDateTime(order.detailsAt)}</Badge>
              ) : order.formSentAt ? (
                <Badge tone="amber">Sent {formatDateTime(order.formSentAt)}, not filled yet</Badge>
              ) : (
                <Badge tone="red">Not sent yet</Badge>
              )}
            </p>
            {link && <CopyField value={link} label="Details form link" />}
            <div className="flex flex-wrap gap-2">
              <ActionForm action={sendFormAction}>
                <input type="hidden" name="id" value={order.id} />
                <SubmitButton className={order.formSentAt || order.detailsAt ? secondaryButtonClass : buttonClass} disabled={!canMessage}>
                  {order.formSentAt || order.detailsAt ? "Send the link again" : "Send the form link"}
                </SubmitButton>
              </ActionForm>
              {!order.detailsAt && (
                <ActionForm action={detailsDoneAction}>
                  <input type="hidden" name="id" value={order.id} />
                  <SubmitButton className={secondaryButtonClass}>They sent the details in chat</SubmitButton>
                </ActionForm>
              )}
            </div>
            <WindowNote canMessage={canMessage} />
          </>
        )}
        <p className="text-neutral-600">
          {order.dueAt ? (
            <>
              Due <strong>{formatDay(order.dueAt)}</strong>
              {track && track.key !== "on_track" ? `, ${track.label.toLowerCase()}` : ""}.
            </>
          ) : (
            `The delivery clock starts when the details are in: ${order.deliveryDays ?? defaultDays} business days, Sundays off.`
          )}
        </p>
      </Card>

      {(order.files.length > 0 || chatPhotos.length > 0) && (
        <Card className="space-y-3 text-sm">
          <h2 className="text-lg leading-snug font-semibold">Photos</h2>
          {order.files.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {order.files.map((f) => (
                <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className="block" title={f.name ?? undefined}>
                  {fileKind(f.contentType ?? f.url) === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element -- customer uploads
                    <img src={f.url} alt={f.name ?? "Photo"} className="aspect-square w-full rounded-lg border border-neutral-200 object-cover" />
                  ) : (
                    <span className="flex aspect-square items-center justify-center rounded-lg border border-neutral-200 p-1 text-center text-xs break-all">
                      {f.name ?? "File"}
                    </span>
                  )}
                </a>
              ))}
            </div>
          )}
          {chatPhotos.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs text-neutral-500">From the chat (Instagram / Messenger links can expire; copies above when storage is set up):</p>
              {chatPhotos.map((p, i) => (
                <a key={p} href={photoHref(p)} target="_blank" rel="noreferrer" className="block text-accent hover:underline">
                  Chat photo {i + 1}
                </a>
              ))}
            </div>
          )}
        </Card>
      )}

      <Card>
        <ActionForm action={updateOrder} className="space-y-4">
          <input type="hidden" name="id" value={order.id} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Stage">
              <select name="stage" defaultValue={order.stage} className={inputClass}>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {stageLabels[s]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Event date">
              <input name="eventDate" type="date" defaultValue={iso(order.eventDate)} className={inputClass} />
            </Field>
            <Field label="Due date" hint="Set by itself when the details come in.">
              <input name="dueAt" type="date" defaultValue={iso(order.dueAt)} className={inputClass} />
            </Field>
          </div>
          <Field label="Details" hint="One per line as key: value. The form and flow answers land here.">
            <textarea
              name="details"
              rows={8}
              defaultValue={details.map(([k, v]) => `${k}: ${String(v).replace(/\n/g, " / ")}`).join("\n")}
              className={inputClass}
            />
          </Field>
          <Field label="Notes (only you see these)">
            <textarea name="notes" rows={3} defaultValue={order.notes ?? ""} className={inputClass} />
          </Field>
          <SubmitButton className={buttonClass}>Save changes</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}

const proofTone = { SENT: "amber", APPROVED: "green", CHANGES: "red" } as const;
const proofLabel = { SENT: "Waiting for them", APPROVED: "Approved", CHANGES: "Changes asked" } as const;

export function ProofsTab({ order, storage, canMessage }: { order: FullOrder; storage: StorageMode | null; canMessage: boolean }) {
  const proofs = [...order.proofs].sort((a, b) => b.version - a.version);
  const next = (proofs[0]?.version ?? 0) + 1;
  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h2 className="text-lg leading-snug font-semibold">Send version {next}</h2>
        <ActionForm action={addProofAction} className="space-y-3">
          <input type="hidden" name="id" value={order.id} />
          {storage ? (
            <FileUpload
              endpoint="/api/upload"
              mode={storage}
              kind="proof"
              name="file"
              accept="image/*,video/*,application/pdf"
              label="Upload the preview (video, image or PDF)"
            />
          ) : (
            <Notice>File uploads aren&apos;t set up yet. Paste a link instead.</Notice>
          )}
          <Field label="Or paste a link" hint="Google Drive, unlisted YouTube or Canva. Make sure anyone with the link can view it.">
            <input name="link" type="url" placeholder="https://" className={inputClass} />
          </Field>
          <Field label="What's new (optional)" hint="Shown on the approval page, e.g. “Names bigger, venue time fixed”.">
            <input name="note" maxLength={500} className={inputClass} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="send" defaultChecked={canMessage} disabled={!canMessage} />
            Send them the approval link now
          </label>
          <WindowNote canMessage={canMessage} />
          <SubmitButton className={buttonClass}>Add version {next}</SubmitButton>
        </ActionForm>
      </Card>

      {proofs.length > 0 && (
        <Card className="space-y-3 text-sm">
          <h2 className="text-lg leading-snug font-semibold">Versions</h2>
          <ul className="divide-y divide-neutral-100">
            {proofs.map((p, i) => (
              <li key={p.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">Version {p.version}</span>
                  <Badge tone={i > 0 && p.status === "SENT" ? "grey" : proofTone[p.status]}>
                    {i > 0 && p.status === "SENT" ? "Replaced" : proofLabel[p.status]}
                  </Badge>
                  <span className="text-xs text-neutral-500">
                    {p.sentAt ? `sent ${formatDateTime(p.sentAt)}` : "link not sent by the app"}
                    {p.respondedAt ? `, answered ${formatDateTime(p.respondedAt)}` : ""}
                  </span>
                </div>
                {p.note && <p className="text-neutral-600">What&apos;s new: {p.note}</p>}
                {p.comment && <p className="whitespace-pre-wrap rounded-lg bg-red-50 px-3 py-2 text-accent-strong">They asked: {p.comment}</p>}
                <div className="flex flex-wrap items-center gap-4">
                  <a href={p.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                    Open the file
                  </a>
                  <Link href={`/p/${p.token}`} target="_blank" className="text-accent hover:underline">
                    See their approval page
                  </Link>
                  {i === 0 && p.status === "SENT" && !p.sentAt && (
                    <ActionForm action={sendProofAction}>
                      <input type="hidden" name="proofId" value={p.id} />
                      <SubmitButton className={secondaryButtonClass} disabled={!canMessage}>
                        Send the link
                      </SubmitButton>
                    </ActionForm>
                  )}
                </div>
                {i === 0 && p.status === "SENT" && <CopyField value={proofUrl(p)} label="Approval page link" />}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

export function DeliveryTab({ order, storage, canMessage }: { order: FullOrder; storage: StorageMode | null; canMessage: boolean }) {
  const latest = [...order.proofs].sort((a, b) => b.version - a.version)[0];
  const delivered = order.stage === "DELIVERED";
  return (
    <div className="space-y-4">
      {delivered ? (
        <Card className="space-y-1 border-green-300 bg-green-50 text-sm">
          <p className="font-medium text-green-900">Delivered {formatDateTime(order.deliveredAt)}</p>
          {order.finalUrl && (
            <a href={order.finalUrl} target="_blank" rel="noreferrer" className="break-all text-accent hover:underline">
              Final file
            </a>
          )}
        </Card>
      ) : latest?.status === "APPROVED" ? (
        <Card className="border-green-300 bg-green-50 text-sm text-green-900">
          Version {latest.version} was approved {formatDateTime(latest.respondedAt)}. Upload the final file and send it.
        </Card>
      ) : (
        <Card className="border-amber-300 bg-amber-50 text-sm text-amber-900">
          {latest ? `The latest version (v${latest.version}) isn't approved yet.` : "No proof sent yet."} You can still deliver
          if they approved it in chat.
        </Card>
      )}

      <Card className="space-y-3">
        <h2 className="text-lg leading-snug font-semibold">{delivered ? "Send the final file again" : "Final file"}</h2>
        <ActionForm action={deliverAction} className="space-y-3">
          <input type="hidden" name="id" value={order.id} />
          {storage ? (
            <FileUpload
              endpoint="/api/upload"
              mode={storage}
              kind="final"
              name="file"
              accept="image/*,video/*,application/pdf,application/zip"
              label="Upload the final invite"
            />
          ) : (
            <Notice>File uploads aren&apos;t set up yet. Paste a link instead.</Notice>
          )}
          <Field label="Or paste a link" hint={order.finalUrl ? "Empty = the file already saved." : undefined}>
            <input name="link" type="url" placeholder="https://" className={inputClass} />
          </Field>
          <p className="text-xs text-neutral-500">
            On WhatsApp, an uploaded file is sent as the file itself (videos up to 16 MB play in the chat; bigger ones go as a
            document up to 100 MB, beyond that as a link). Instagram and Messenger get the link.
          </p>
          <WindowNote canMessage={canMessage} />
          <div className="flex flex-wrap gap-2">
            <SubmitButton name="mode" value="send" className={buttonClass} disabled={!canMessage}>
              Send{delivered ? " again" : " and mark delivered"}
            </SubmitButton>
            {!delivered && (
              <SubmitButton name="mode" value="mark" className={secondaryButtonClass}>
                I sent it another way
              </SubmitButton>
            )}
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
