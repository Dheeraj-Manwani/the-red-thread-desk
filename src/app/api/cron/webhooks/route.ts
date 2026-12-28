import type { NextRequest } from "next/server";
import { retryDueEvents } from "@/lib/engine/process";

export const maxDuration = 60;

/** Daily Vercel Cron (vercel.json; the free plan allows no more often): retries failed webhook events whose retry time has come. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await retryDueEvents());
}
