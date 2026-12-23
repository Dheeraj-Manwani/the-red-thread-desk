import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * Migrations need a direct connection: they hold a lock that Neon's pooler can drop. Vercel's Neon integration sets
 * DATABASE_URL_UNPOOLED next to the pooled DATABASE_URL the app uses. Not required here, because `prisma generate`
 * runs at install time, before a new Vercel project has a database.
 */
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  ...(url && { datasource: { url } }),
});
