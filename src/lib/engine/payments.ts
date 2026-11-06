import { db } from "@/lib/db";
import { safely } from "@/lib/attribution";
import { continueAfterPayment } from "@/lib/flows/engine";
import { afterPaid, sendFormLink } from "@/lib/fulfilment";
import { displayName, notifyAbout } from "@/lib/inbox";
import { orderLabel } from "@/lib/orders";
import type { RazorpayWebhook } from "@/lib/razorpay";

const rupees = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/**
 * payment_link.paid / .expired / .cancelled → order status, a push to you, the flow, and the details form link
 * (inside a flow's "paid" text if it has {form_link}, otherwise as its own message).
 */
export async function handleRazorpayEvent(body: RazorpayWebhook) {
  const link = body.payload?.payment_link?.entity;
  if (!link?.id) return "ignored";
  const order =
    (await db.order.findUnique({ where: { razorpayLinkId: link.id }, include: { contact: true } })) ??
    (link.reference_id
      ? await db.order.findUnique({ where: { id: link.reference_id }, include: { contact: true } })
      : null);
  if (!order) return "unknown_order";

  if (body.event === "payment_link.paid") {
    if (order.paymentStatus === "PAID") return "duplicate";
    const updated = await db.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: "PAID",
        paidAt: new Date(),
        razorpayPaymentId: body.payload?.payment?.entity?.id,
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

  if (body.event === "payment_link.expired" || body.event === "payment_link.cancelled") {
    if (order.paymentStatus === "PAID") return "ignored";
    await db.order.update({
      where: { id: order.id },
      data: { paymentStatus: body.event === "payment_link.expired" ? "EXPIRED" : "CANCELLED" },
    });
    if (order.flowRunId) return continueAfterPayment(order.flowRunId, "expired");
    return "link_closed";
  }
  return "ignored";
}
