"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { customerError, guarded } from "@/lib/action";
import { flash } from "@/lib/flash";
import { FORM_FIELDS, respondToProof, saveDetailsForm } from "@/lib/fulfilment";
import { parseUploads } from "@/lib/storage";

/**
 * Actions for customer pages (no login). Each one is only as strong as its token: the long random part of the
 * form or proof link. Nothing here can read other orders or change anything but that one order.
 */

/** The answers always come back, so the form (which React resets after sending) shows them when reopened. */
export type DetailsFormState = { error?: string; message?: string; saved?: boolean; due?: string; values?: Record<string, string> };

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`).optional();

const detailsSchema = z.object({
  couple_names: z.string().trim().min(2, "Write the names to show on the invite.").max(200),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the event date."),
  family_names: text(1000),
  venue: text(500),
  maps_link: z.union([z.literal(""), z.string().trim().url("The map link should start with https://")]).optional(),
  ceremonies: text(2000),
  language: text(100),
  music: text(500),
  notes: text(2000),
});

export async function submitDetails(token: string, _prev: DetailsFormState, form: FormData): Promise<DetailsFormState> {
  const raw = Object.fromEntries(["event_date", ...FORM_FIELDS].map((k) => [k, String(form.get(k) ?? "")]));
  const parsed = detailsSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form.", values: raw };
  try {
    const { dueAt } = await saveDetailsForm(token, parsed.data, parseUploads(form.get("photos")));
    return { saved: true, message: "Details sent. Thank you!", due: dueAt.toISOString().slice(0, 10), values: raw };
  } catch (error) {
    console.error("[details form] save failed", error);
    return { error: customerError(error), values: raw };
  }
}

export const answerProof = guarded(async (token: string, decision: "approve" | "changes", form: FormData) => {
  if (!/^[\w-]{10,40}$/.test(token)) redirect("/");
  await respondToProof(token, decision, String(form.get("comment") ?? ""));
  await flash(decision === "approve" ? "Approved. Thank you!" : "Changes sent. Thank you!");
  redirect(`/p/${token}?answered=${decision}`);
}, customerError);
