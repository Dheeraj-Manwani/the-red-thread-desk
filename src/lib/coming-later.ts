/**
 * Features that are built but parked: Red Thread isn't paying for WhatsApp messages yet, so nothing may send on its
 * own. Their screens show a "Coming later" note, and the actions that would start sending refuse. Set to false to
 * bring one back, and add its job to "crons" in vercel.json again (/api/cron/followups or /api/cron/broadcasts,
 * "* * * * *"). Vercel only allows a job that often on the paid Pro plan.
 */
export const comingLater: { followUps: boolean; broadcasts: boolean } = { followUps: true, broadcasts: true };
