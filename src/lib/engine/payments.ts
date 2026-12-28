import { db } from "@/lib/db";
import { safely } from "@/lib/attribution";
import { continueAfterPayment } from "@/lib/flows/engine";
import { afterPaid, sendFormLink } from "@/lib/fulfilment";
import { displayName, notifyAbout } from "@/lib/inbox";
import { orderLabel } from "@/lib/orders";
import type { CashfreeWebhook } from "@/lib/cashfree";

const rupees = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/**
 * A link that was paid, expired or cancelled → order status, a push to you, the flow, and the details form link
 * (inside a flow's "paid" text if it has {form_link}, otherwise as its own message).
 */
export async function handleCashfreeEvent(body: CashfreeWebhook) {
  const link = body.data;
  if (!link?.link_id) return "ignored";
  const order =
    (await db.order.findUnique({ where: { paymentLinkId: link.link_id }, include: { contact: true } })) ??
    // An older link for the same order: its ID is the order's, then "-" and a suffix.
    (await db.order.findUnique({ where: { id: link.link_id.split("-")[0] }, include: { contact: true } }));
  if (!order) return "unknown_order";

  if (link.link_status === "PAID") {
    if (order.paymentStatus === "PAID") return "duplicate";
    const updated = await db.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: "PAID",
        paidAt: new Date(),
        paymentId: link.order?.transaction_id ? String(link.order.transaction_id) : undefined,
        ...(order.stage === "LEAD" || order.stage === "PAYMENT_SENT" ? { stage: "PAID" as const } : {}),
      },
    });
    await notifyAbout(
      order.contact,
      `Paid ₹${rupees.format(order.amountInr)}: ${orderLabel(order)}`,
      `${displayName(order.contact)} · ${order.title}`,
      { urgent: true },
    );
    if (order.flowRunId) {
      // The flow thanks them (and may include {form_link}); the form link follows if it didn't.
      await safely("details form", () => afterPaid(updated.id, { sendForm: false }));
      const result = await continueAfterPayment(order.flowRunId, "paid");
      const after = await db.order.findUnique({ where: { id: order.id }, select: { formSentAt: true, detailsAt: true } });
      if (after && !after.formSentAt && !after.detailsAt) await safely("details form", () => sendFormLink(order.id));
      return result;
    }
    // Link sent by hand: thank them with the details form link, if Meta still lets us.
    await safely("details form", () => afterPaid(updated.id, { sendForm: true }));
    return "paid";
  }

  if (link.link_status === "EXPIRED" || link.link_status === "CANCELLED") {
    if (order.paymentStatus === "PAID") return "ignored";
    await db.order.update({
      where: { id: order.id },
      data: { paymentStatus: link.link_status },
    });
    if (order.flowRunId) return continueAfterPayment(order.flowRunId, "expired");
    return "link_closed";
  }
  return "ignored";
}
