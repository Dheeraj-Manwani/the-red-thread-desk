import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { authUrl, youtubeConfigured } from "@/lib/youtube";

const STATE_COOKIE = "yt_oauth_state";

/** "Connect YouTube": sends you to Google's consent page. Behind the admin login (proxy.ts). */
export function GET() {
  if (!youtubeConfigured()) {
    return new Response("Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env first.", { status: 503 });
  }
  const state = randomBytes(16).toString("hex");
  const response = NextResponse.redirect(authUrl(state));
  response.cookies.set(STATE_COOKIE, state, { httpOnly: true, sameSite: "lax", secure: true, maxAge: 600, path: "/api/youtube" });
  return response;
}
