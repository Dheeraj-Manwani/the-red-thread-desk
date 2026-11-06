import type { NextRequest } from "next/server";
import { processFollowUps } from "@/lib/followups";

export const maxDuration = 60;

/** Every-minute Vercel Cron (vercel.json): sends due follow-up steps (or makes tasks for you). */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await processFollowUps());
}
