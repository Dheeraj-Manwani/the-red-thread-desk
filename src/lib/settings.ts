import { db } from "@/lib/db";

/** Settings changed from the app. Add keys here so every use is typed. */
export type Settings = {
  /** Flow started when a code arrives and the code has no flow of its own. */
  codeFlowId: string | null;
};

const defaults: Settings = { codeFlowId: null };

export async function getSetting<K extends keyof Settings>(key: K): Promise<Settings[K]> {
  const row = await db.appSetting.findUnique({ where: { key } });
  return row ? (row.value as Settings[K]) : defaults[key];
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  await db.appSetting.upsert({
    where: { key },
    create: { key, value: value as never },
    update: { value: value as never },
  });
}
