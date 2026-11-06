import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * One client per process. In development the client is kept on globalThis so hot reloads don't open a new pool
 * each time, but only while the generated client is the same: after `prisma generate` (a migration) the class is
 * new, so a fresh client is made and the old one closed. Without that check the dev server keeps querying with
 * the old schema until it's restarted.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaClass?: typeof PrismaClient };

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

const reusable = globalForPrisma.prisma && globalForPrisma.prismaClass === PrismaClient;
if (globalForPrisma.prisma && !reusable) void globalForPrisma.prisma.$disconnect().catch(() => {});

export const db = reusable ? globalForPrisma.prisma! : createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
  globalForPrisma.prismaClass = PrismaClient;
}

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
