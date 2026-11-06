import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { exchangeCode, myChannel, YOUTUBE_SCOPE } from "@/lib/youtube";

const STATE_COOKIE = "yt_oauth_state";

function back(query: string) {
  const response = NextResponse.redirect(`${env().APP_URL.replace(/\/$/, "")}/youtube?${query}`);
  response.cookies.delete({ name: STATE_COOKIE, path: "/api/youtube" });
  return response;
}

/** Google sends you back here after "Connect YouTube": saves the channel and its refresh token. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const expected = request.cookies.get(STATE_COOKIE)?.value;
  if (params.get("error")) return back(`error=${encodeURIComponent(params.get("error")!)}`);
  if (!expected || params.get("state") !== expected) return back("error=state");
  const code = params.get("code");
  if (!code) return back("error=no_code");

  try {
    const token = await exchangeCode(code);
    if (!token.refresh_token) return back("error=no_refresh_token");
    if (token.scope && !token.scope.split(" ").includes(YOUTUBE_SCOPE)) return back("error=scope");
    const channel = await myChannel(token.access_token);
    const data = {
      externalId: channel.id,
      username: channel.snippet.title,
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      tokenExpiresAt: new Date(Date.now() + token.expires_in * 1000),
    };
    await db.account.upsert({ where: { channel: "YOUTUBE" }, create: { channel: "YOUTUBE", ...data }, update: data });
    return back("connected=1");
  } catch (error) {
    console.error("[youtube] connect failed", error);
    return back(`error=${encodeURIComponent(error instanceof Error ? error.message.slice(0, 200) : "failed")}`);
  }
}
