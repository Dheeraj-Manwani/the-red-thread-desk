// Lets Meta deliver Facebook and Instagram messages and comments to the app on this PC.
// Run `node scripts/meta-webhooks.mjs` while the dev server is up, and leave it running.
//
// It opens a free public address (Cloudflare quick tunnel) that passes through ONLY those two
// webhooks, never the dashboard, tells Meta that address, and subscribes the accounts. If the tunnel
// drops (sleep, phone hotspot), it opens a new one and tells Meta again. The address is temporary,
// so this is for testing.
//
// For a deployed app, run `node scripts/meta-webhooks.mjs https://<your-app>` once: it gives Meta that
// permanent address and exits. The keys in this .env must be the same as the deployed app's.
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

// Pass the dev server's port if it isn't 3000 (node scripts/meta-webhooks.mjs 3005), or a deployed address.
const target = process.argv[2] ?? "3000";
const LIVE = target.startsWith("https://") ? target.replace(/\/+$/, "") : null;
const APP = LIVE ?? `http://localhost:${target}`;
const PORT = 3100;
const STATUS = "127.0.0.1:3101"; // cloudflared's own health page

const text = readFileSync(".env", "utf8");
const read = (key) => text.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1].trim().replace(/^["']|["']$/g, "") ?? "";
const secret = read("META_APP_SECRET");
const pageToken = read("FACEBOOK_PAGE_ACCESS_TOKEN");
const instagramToken = read("INSTAGRAM_ACCESS_TOKEN");
const instagramId = read("INSTAGRAM_ACCOUNT_ID");
// A channel is connected only when its key is in .env.
const CHANNELS = [
  pageToken && {
    object: "page",
    path: "/api/webhooks/facebook",
    fields: "feed,messages,messaging_postbacks,message_echoes",
    verifyToken: read("FACEBOOK_VERIFY_TOKEN") || read("INSTAGRAM_VERIFY_TOKEN"),
    token: pageToken,
    account: () => graph("GET", "me", pageToken, { fields: "id,name" }),
  },
  instagramToken && instagramId && {
    object: "instagram",
    path: "/api/webhooks/instagram",
    fields: "comments,messages,messaging_postbacks",
    verifyToken: read("INSTAGRAM_VERIFY_TOKEN"),
    token: instagramToken,
    account: () => graph("GET", instagramId, instagramToken, { fields: "id,username" }),
  },
].filter(Boolean);
const version = read("GRAPH_API_VERSION") || "v26.0";
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const clean = (s) => [secret, ...CHANNELS.flatMap((c) => [c.token, c.verifyToken])].filter(Boolean).reduce((t, x) => t.split(x).join("***"), String(s));
const time = () => new Date().toLocaleTimeString();

let tunnel;
function stop(message) {
  console.error(clean(message));
  process.exit(1);
}
process.on("exit", () => tunnel?.kill());
process.on("SIGINT", () => stop("Stopped. Meta can no longer reach the app."));

async function graph(method, path, token, params = {}) {
  const url = new URL(`https://graph.facebook.com/${version}/${path}`);
  const body = new URLSearchParams(params);
  // App tokens ("id|secret") are sent without a proof.
  if (!token.includes("|")) body.set("appsecret_proof", createHmac("sha256", secret).update(token).digest("hex"));
  if (method === "GET") url.search = body.toString();
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body: method === "GET" ? undefined : body,
      });
      const json = await res.json();
      if (json.error) throw new Error(`Meta said: ${json.error.message}`);
      return json;
    } catch (error) {
      if (attempt === 6) throw error;
      await wait(5000);
    }
  }
}

/** True when the app answers Meta's subscription check. */
async function appIsUp({ path, verifyToken }) {
  const url = `${APP}${path}?hub.mode=subscribe&hub.challenge=ok&hub.verify_token=${encodeURIComponent(verifyToken)}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    return res.ok && (await res.text()) === "ok";
  } catch {
    return false;
  }
}

/** Starts a tunnel (closing any earlier one) and returns its address. */
function openTunnel() {
  tunnel?.kill();
  // http2 runs over TCP, which survives mobile hotspots better than the default.
  const child = spawn("cloudflared", [
    "tunnel", "--no-autoupdate", "--protocol", "http2", "--metrics", STATUS, "--url", `http://127.0.0.1:${PORT}`,
  ]);
  tunnel = child;
  return new Promise((done, fail) => {
    let log = "";
    let found;
    const timer = setTimeout(() => fail(new Error("Cloudflare gave no address within a minute.")), 60_000);
    child.on("error", () => stop("cloudflared isn't installed: winget install Cloudflare.cloudflared"));
    child.stderr.on("data", (chunk) => {
      log = (log + chunk).slice(-20_000);
      found ??= log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
      if (found && log.includes("Registered tunnel connection")) {
        clearTimeout(timer);
        done(found);
      }
    });
  });
}

/** Gives Meta the app's address (the deployed one, or a new tunnel) and subscribes each account. */
async function connect() {
  const base = LIVE ?? (await openTunnel());
  console.log(`${time()} Public address: ${base}`);
  if (!LIVE) await wait(8000); // A new address takes a few seconds to exist everywhere.
  const app = await graph("GET", "app", CHANNELS[0].token);
  for (const channel of CHANNELS) {
    await graph("POST", `${app.id}/subscriptions`, `${app.id}|${secret}`, {
      object: channel.object,
      callback_url: `${base}${channel.path}`,
      verify_token: channel.verifyToken,
      fields: channel.fields,
      include_values: "true",
    });
    const account = await channel.account();
    await graph("POST", `${account.id}/subscribed_apps`, channel.token, { subscribed_fields: channel.fields });
    console.log(`${time()} Meta accepted it and "${account.name ?? account.username}" is subscribed (${channel.object}).`);
  }
  console.log(`${time()} ${LIVE ? "Done. Nothing needs to stay running." : "Leave this running; Ctrl+C stops it."}`);
}

async function tunnelIsConnected() {
  try {
    return (await fetch(`http://${STATUS}/ready`, { signal: AbortSignal.timeout(10_000) })).ok;
  } catch {
    return false;
  }
}

if (!secret || !CHANNELS.length || CHANNELS.some((c) => !c.verifyToken)) {
  stop("Need META_APP_SECRET, a verify token and a Facebook Page or Instagram access token in .env.");
}
for (const channel of CHANNELS) {
  if (await appIsUp(channel)) continue;
  await wait(200); // Exiting at once after a failed request trips a Node assertion on Windows.
  stop(
    LIVE
      ? `${APP}${channel.path} didn't accept the verify token. Check the address and the deployed app's keys.`
      : `This app isn't answering on ${APP}${channel.path}. Start it with pnpm dev, and pass its port if it isn't 3000.`,
  );
}

// A deployed app has a permanent address: register it once. No tunnel, nothing left running.
if (LIVE) await connect().catch((error) => stop(error.message));
else await relay();

async function relay() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://tunnel");
    const known = CHANNELS.some((c) => c.path === url.pathname);
    if (!known || !["GET", "POST"].includes(req.method)) return res.writeHead(404).end();
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1_000_000) return res.writeHead(413).end();
        chunks.push(chunk);
      }
      const headers = {};
      for (const name of ["content-type", "x-hub-signature-256", "user-agent"]) {
        if (req.headers[name]) headers[name] = req.headers[name];
      }
      const upstream = await fetch(`${APP}${url.pathname}${url.search}`, {
        method: req.method,
        headers,
        body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
        redirect: "manual",
      });
      res.writeHead(upstream.status).end(Buffer.from(await upstream.arrayBuffer()));
      console.log(`${time()} ${req.method} ${url.pathname} -> app answered ${upstream.status}`);
    } catch {
      res.writeHead(502).end();
      console.log(`${time()} The app isn't answering on ${APP}.`);
    }
  });
  server.on("error", (error) => stop(`Port ${PORT} is busy (${error.code}). Is this script already running?`));
  await new Promise((done) => server.listen(PORT, "127.0.0.1", done));

  let registered = false;
  await connect().then(() => (registered = true), (error) => stop(error.message));

  // Watch the tunnel; after two minutes without a connection, start a new one.
  for (let misses = 0; ; ) {
    await wait(30_000);
    misses = registered && (await tunnelIsConnected()) ? 0 : misses + 1;
    if (misses < 4) continue;
    console.log(`${time()} The tunnel lost its connection. Opening a new one.`);
    registered = false;
    try {
      await connect();
      registered = true;
      misses = 0;
    } catch (error) {
      console.log(clean(`${time()} ${error.message} Trying again shortly.`));
      misses = 3;
    }
  }
}
