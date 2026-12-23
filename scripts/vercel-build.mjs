// Build on Vercel ("buildCommand" in vercel.json). A production release updates the database first, so new code
// never meets old tables; if a migration fails, the release stops and the live version keeps running.
// Preview builds never touch the database.
import { spawnSync } from "node:child_process";

function run(command) {
  console.log(`> ${command}`);
  const { status } = spawnSync(command, { stdio: "inherit", shell: true });
  if (status !== 0) process.exit(status ?? 1);
}

if (process.env.VERCEL_ENV === "production") {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL isn't set for Production. Connect the Neon database to this project in Vercel > Storage.");
    process.exit(1);
  }
  run("pnpm exec prisma migrate deploy");
}
run("pnpm build");
