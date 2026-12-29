// Turns a short-lived Graph API Explorer token into the lasting Facebook Page token the app uses.
// 1. Paste the Explorer's "User Token" into .env as FACEBOOK_USER_TOKEN="..."
// 2. Run: node scripts/facebook-page-token.mjs
// It writes FACEBOOK_PAGE_ACCESS_TOKEN into .env, removes FACEBOOK_USER_TOKEN and never prints a token.
import { createHmac } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const PAGE_ID = process.argv[2] ?? "1641491549028979"; // the Red Thread Page
const NEEDED = [
  "pages_show_list",
  "pages_manage_metadata",
  "pages_messaging",
  "pages_read_engagement",
  "pages_manage_engagement",
  "pages_read_user_content",
];

const text = readFileSync(".env", "utf8");
const read = (key) => text.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1].trim().replace(/^["']|["']$/g, "") ?? "";
const userToken = read("FACEBOOK_USER_TOKEN");
const secret = read("META_APP_SECRET");
const version = read("GRAPH_API_VERSION") || "v26.0";

function stop(message) {
  console.error(message);
  process.exit(1);
}

async function get(path, token, query = {}) {
  const url = new URL(`https://graph.facebook.com/${version}/${path}`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  url.searchParams.set("appsecret_proof", createHmac("sha256", secret).update(token).digest("hex"));
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json();
      if (json.error) stop(`Meta said: ${json.error.message}`);
      return json;
    } catch (error) {
      if (attempt === 3) stop(`Couldn't reach Meta (${error.message}). Try again.`);
    }
  }
}

if (!userToken) stop('Add FACEBOOK_USER_TOKEN="..." to .env first (Graph API Explorer > Generate Access Token).');
if (!secret) stop("META_APP_SECRET is missing from .env.");

const app = await get("app", userToken);
const long = await get("oauth/access_token", userToken, {
  grant_type: "fb_exchange_token",
  client_id: app.id,
  client_secret: secret,
  fb_exchange_token: userToken,
});

const granted = (await get("me/permissions", long.access_token)).data
  .filter((p) => p.status === "granted")
  .map((p) => p.permission);
const missing = NEEDED.filter((p) => !granted.includes(p));
if (missing.length) stop(`Nothing saved. The token is missing: ${missing.join(", ")}. Add them in the Explorer and generate again.`);

const page = await get(PAGE_ID, long.access_token, { fields: "name,access_token" });
if (!page.access_token) stop("Nothing saved. Meta gave no Page token: tick the Red Thread Page when the Explorer asks, and generate again.");

const eol = text.includes("\r\n") ? "\r\n" : "\n";
const lines = text.split(/\r?\n/).filter((l) => !l.startsWith("FACEBOOK_USER_TOKEN="));
const line = `FACEBOOK_PAGE_ACCESS_TOKEN="${page.access_token}"`;
const at = lines.findIndex((l) => l.startsWith("FACEBOOK_PAGE_ACCESS_TOKEN="));
if (at >= 0) lines[at] = line;
else lines.push(line);
writeFileSync(".env", lines.join(eol));

console.log(`Saved the Page token for "${page.name}" to .env. Restart the dev server to use it.`);
