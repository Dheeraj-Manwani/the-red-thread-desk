import type { NextRequest } from "next/server";
import { sendPush } from "@/lib/push";
import { todayLists, todaySummary } from "@/lib/today";

export const maxDuration = 60;

/** Daily Vercel Cron at 9:00 India time (03:30 UTC, vercel.json): a push with what's waiting on Today. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const body = todaySummary(await todayLists());
  try {
    await sendPush({ title: "Good morning! Today at Red Thread", body, url: "/", tag: "digest" });
  } catch (error) {
    // Push not set up, or no devices: the summary is still on the Today screen.
    return Response.json({ sent: false, body, error: error instanceof Error ? error.message : String(error) });
  }
  return Response.json({ sent: true, body });
}
