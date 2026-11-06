import type { Contact } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/**
 * People: one human across channels. Each contact (an Instagram, Messenger or WhatsApp identity) belongs to
 * one person. Contacts with the same phone number are joined automatically; you can join or separate
 * others by hand from the conversation screen.
 */

/** The person this contact belongs to, created (or found by phone) the first time it's needed. */
export async function personFor(contact: Pick<Contact, "id" | "personId" | "phone">): Promise<string> {
  if (contact.personId) return contact.personId;
  const samePhone = contact.phone
    ? await db.contact.findFirst({
        where: { phone: contact.phone, personId: { not: null }, id: { not: contact.id } },
        orderBy: { createdAt: "asc" },
        select: { personId: true },
      })
    : null;
  const personId = samePhone?.personId ?? (await db.person.create({ data: {} })).id;
  // Only if nobody linked it meanwhile; otherwise use theirs (and drop the person we just made).
  const linked = await db.contact.updateMany({ where: { id: contact.id, personId: null }, data: { personId } });
  if (linked.count === 1) return personId;
  if (!samePhone) await db.person.delete({ where: { id: personId } }).catch(() => {});
  const current = await db.contact.findUniqueOrThrow({ where: { id: contact.id }, select: { personId: true } });
  return current.personId!;
}

/** Moves everything of `dropId` onto `keepId` and deletes `dropId`. */
export async function mergePeople(keepId: string, dropId: string) {
  if (keepId === dropId) return keepId;
  await db.$transaction([
    db.contact.updateMany({ where: { personId: dropId }, data: { personId: keepId } }),
    db.touch.updateMany({ where: { personId: dropId }, data: { personId: keepId } }),
    db.person.deleteMany({ where: { id: dropId } }),
  ]);
  return keepId;
}

/** After a contact's phone is set: join it with any other contact that has the same number. */
export async function linkByPhone(contactId: string) {
  const contact = await db.contact.findUnique({ where: { id: contactId } });
  if (!contact?.phone) return;
  const mine = await personFor(contact);
  const others = await db.contact.findMany({
    where: { phone: contact.phone, id: { not: contact.id }, personId: { not: null } },
    select: { personId: true, person: { select: { createdAt: true } } },
  });
  for (const other of others) {
    if (!other.personId || other.personId === mine) continue;
    // Keep the older person, so first touches stay first.
    const mineRow = await db.person.findUnique({ where: { id: mine }, select: { createdAt: true } });
    const keepOther = mineRow && other.person && other.person.createdAt < mineRow.createdAt;
    await mergePeople(keepOther ? other.personId : mine, keepOther ? mine : other.personId);
  }
}

/** "Same person as…": joins two contacts' people (the older person is kept). */
export async function joinContacts(contactId: string, otherContactId: string) {
  const [a, b] = await Promise.all([
    db.contact.findUniqueOrThrow({ where: { id: contactId } }),
    db.contact.findUniqueOrThrow({ where: { id: otherContactId } }),
  ]);
  const [pa, pb] = await Promise.all([personFor(a), personFor(b)]);
  if (pa === pb) return pa;
  const people = await db.person.findMany({ where: { id: { in: [pa, pb] } }, orderBy: { createdAt: "asc" } });
  return mergePeople(people[0].id, people[1].id);
}

/** "Not the same person": gives this contact (and its own touches) a person of its own again. */
export async function separateContact(contactId: string) {
  const contact = await db.contact.findUniqueOrThrow({ where: { id: contactId } });
  if (!contact.personId) return;
  const others = await db.contact.count({ where: { personId: contact.personId, id: { not: contact.id } } });
  if (others === 0) return;
  const person = await db.person.create({ data: {} });
  await db.$transaction([
    db.contact.update({ where: { id: contact.id }, data: { personId: person.id } }),
    db.touch.updateMany({ where: { contactId: contact.id }, data: { personId: person.id } }),
  ]);
}

/** Everyone sharing this contact's person, the contact itself excluded. */
export async function otherContacts(contact: Pick<Contact, "id" | "personId">) {
  if (!contact.personId) return [];
  return db.contact.findMany({
    where: { personId: contact.personId, id: { not: contact.id } },
    orderBy: { createdAt: "asc" },
  });
}
