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
import { Badge, buttonClass, Card, Field, inputClass, secondaryButtonClass } from "@/components/ui";
import type { Contact, Order, OrderFile, Proof } from "@/generated/prisma/client";
import { formatDateTime, formatDay } from "@/lib/format";
import { proofUrl, type Rush, type Track } from "@/lib/fulfilment";
import { formUrl, paymentPhone, STAGES, stageLabels } from "@/lib/orders";
import { fileKind, type StorageMode } from "@/lib/storage";
import { ActionForm, SubmitButton } from "@/components/pending";

export type FullOrder = Order & { contact: Contact; proofs: Proof[]; files: OrderFile[] };

const iso = (d: Date | null | undefined) => d?.toISOString().slice(0, 10) ?? "";

function WindowNote({ canMessage }: { canMessage: boolean }) {
  if (canMessage) return null;
  return (
    <p className="text-xs text-amber-800">
      The 24-hour window is closed, so the app can&apos;t message them now. Copy the link and send it from the app, or
      wait for them to write.
    </p>
  );
}

function CopyLink({ url }: { url: string }) {
  return <input readOnly value={url} className={`${inputClass} font-mono text-xs`} aria-label="Link to copy" />;
}

export function RushCard({ rush }: { rush: Rush | null }) {
  if (!rush) return null;
  return (
    <Card className={`space-y-1 text-sm ${rush.tooLate ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`}>
      <p className="font-medium">{rush.tooLate ? "Rush: too late at the normal pace" : "Rush: tight before the event"}</p>
      <p>{rush.message}</p>
    </Card>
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
        <h2 className="font-medium">Quote</h2>
        {paid ? (
          <div className="space-y-1 text-sm">
            <p>
              {order.title} · ₹{order.amountInr.toLocaleString("en-IN")} · paid {formatDateTime(order.paidAt)}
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
              <Field label="For">
                <input name="title" required maxLength={80} defaultValue={order.title} className={inputClass} />
              </Field>
              <Field label="Amount (₹)" hint={linkOut ? "A link for this amount is out. Locked." : undefined}>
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
        <h2 className="font-medium">Payment</h2>
        {order.paymentLinkUrl && (
          <p className="break-all">
            <a href={order.paymentLinkUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">
              {order.paymentLinkUrl}
            </a>{" "}
            <Badge tone={paid ? "green" : order.paymentStatus === "UNPAID" ? "grey" : "red"}>
              {order.paymentStatus.toLowerCase()}
            </Badge>
          </p>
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
              <SubmitButton className={secondaryButtonClass}>Mark paid (outside Cashfree)</SubmitButton>
            </ActionForm>
          </div>
        )}
        {!paid && !order.paymentLinkId && <WindowNote canMessage={canMessage} />}
        {!canCharge && !paid && <p className="text-xs text-neutral-500">Add Cashfree keys in .env to send payment links.</p>}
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
        <h2 className="font-medium">Details form</h2>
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
            {link && <CopyLink url={link} />}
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
                  <SubmitButton className={secondaryButtonClass}>They sent the details in chat: start the clock</SubmitButton>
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
              {track && track.key !== "on_track" ? ` · ${track.label}` : ""}.
            </>
          ) : (
            `The delivery clock starts when the details are in: ${order.deliveryDays ?? defaultDays} business days, Sundays off.`
          )}
        </p>
      </Card>

      {(order.files.length > 0 || chatPhotos.length > 0) && (
        <Card className="space-y-3 text-sm">
          <h2 className="font-medium">Photos</h2>
          {order.files.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {order.files.map((f) => (
                <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className="block" title={f.name ?? undefined}>
                  {fileKind(f.contentType ?? f.url) === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element -- customer uploads
                    <img src={f.url} alt={f.name ?? "Photo"} className="aspect-square w-full rounded border border-neutral-200 object-cover" />
                  ) : (
                    <span className="flex aspect-square items-center justify-center rounded border border-neutral-200 text-xs">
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
              className={`${inputClass} font-mono text-xs`}
            />
          </Field>
          <Field label="Notes (only you see these)">
            <textarea name="notes" rows={3} defaultValue={order.notes ?? ""} className={inputClass} />
          </Field>
          <SubmitButton className={buttonClass}>Save</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}

const proofTone = { SENT: "amber", APPROVED: "green", CHANGES: "red" } as const;
const proofLabel = { SENT: "waiting for them", APPROVED: "approved", CHANGES: "changes asked" } as const;

export function ProofsTab({ order, storage, canMessage }: { order: FullOrder; storage: StorageMode | null; canMessage: boolean }) {
  const proofs = [...order.proofs].sort((a, b) => b.version - a.version);
  const next = (proofs[0]?.version ?? 0) + 1;
  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h2 className="font-medium">Send version {next}</h2>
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
            <p className="text-xs text-neutral-500">Uploads need BLOB_READ_WRITE_TOKEN. Paste a link instead.</p>
          )}
          <Field label="…or a link" hint="Google Drive, unlisted YouTube or Canva. Make sure anyone with the link can view it.">
            <input name="link" type="url" placeholder="https://" className={inputClass} />
          </Field>
          <Field label="What's new (optional)" hint="Shown on the approval page, e.g. “Names bigger, venue time fixed”.">
            <input name="note" maxLength={500} className={inputClass} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="send" defaultChecked={canMessage} disabled={!canMessage} className="h-4 w-4 accent-red-700" />
            Send them the approval link now
          </label>
          <WindowNote canMessage={canMessage} />
          <SubmitButton className={buttonClass}>Add version {next}</SubmitButton>
        </ActionForm>
      </Card>

      {proofs.length > 0 && (
        <Card className="space-y-3 text-sm">
          <h2 className="font-medium">Versions</h2>
          <ul className="divide-y divide-neutral-100">
            {proofs.map((p, i) => (
              <li key={p.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">v{p.version}</span>
                  <Badge tone={i > 0 && p.status === "SENT" ? "grey" : proofTone[p.status]}>
                    {i > 0 && p.status === "SENT" ? "replaced" : proofLabel[p.status]}
                  </Badge>
                  <span className="text-xs text-neutral-500">
                    {p.sentAt ? `sent ${formatDateTime(p.sentAt)}` : "link not sent by the app"}
                    {p.respondedAt ? ` · answered ${formatDateTime(p.respondedAt)}` : ""}
                  </span>
                </div>
                {p.note && <p className="text-neutral-600">What&apos;s new: {p.note}</p>}
                {p.comment && <p className="whitespace-pre-wrap rounded bg-red-50 p-2 text-accent-strong">They asked: {p.comment}</p>}
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <a href={p.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                    Preview file
                  </a>
                  <Link href={`/p/${p.token}`} target="_blank" className="text-accent hover:underline">
                    Approval page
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
                {i === 0 && p.status === "SENT" && <CopyLink url={proofUrl(p)} />}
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
        <h2 className="font-medium">{delivered ? "Send the final file again" : "Final file"}</h2>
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
            <p className="text-xs text-neutral-500">Uploads need BLOB_READ_WRITE_TOKEN. Paste a link instead.</p>
          )}
          <Field label="…or a link" hint={order.finalUrl ? "Empty = the file already saved." : undefined}>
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
                Mark delivered (sent another way)
              </SubmitButton>
            )}
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
