"use client";

import { useActionState, useState, type ReactNode } from "react";
import { submitDetails, type DetailsFormState } from "@/app/public-actions";
import { FileUpload } from "@/components/file-upload";
import { SubmitButton } from "@/components/pending";
import { publicButton, publicInput } from "@/components/public-shell";
import { settle } from "@/components/toast";
import { Notice } from "@/components/ui";

type Defaults = Record<string, string>;

const longDay = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-base font-medium">{label}</span>
      {children}
      {hint && <span className="block text-sm text-neutral-500">{hint}</span>}
    </label>
  );
}

export function DetailsForm({
  token,
  defaults,
  languages,
  storage,
  photosSoFar,
  alreadySent,
}: {
  token: string;
  defaults: Defaults;
  languages: string[];
  storage: "blob" | "local" | null;
  photosSoFar: number;
  alreadySent: boolean;
}) {
  const [state, action, pending] = useActionState<DetailsFormState, FormData>(
    (prev, form) => settle(() => submitDetails(token, prev, form)),
    {},
  );
  const [editing, setEditing] = useState(!alreadySent);
  // Bumped each time the form reopens, so it starts fresh (photos already sent aren't sent again).
  const [round, setRound] = useState(0);
  const edit = () => {
    setRound((r) => r + 1);
    setEditing(true);
  };

  const values = { ...defaults, ...state.values };
  const sent = alreadySent || Boolean(state.saved);
  if (state.saved && !pending && !editing) {
    return <Thanks due={state.due} onEdit={edit} />;
  }
  if (!editing && !pending && !state.error) {
    return (
      <div className="space-y-4 rounded-xl border border-neutral-200 bg-surface p-5">
        <h2 className="text-xl font-semibold">We have your details, thank you</h2>
        <p className="text-sm text-neutral-600">Need to change something? You can update them below.</p>
        <button type="button" onClick={edit} className={publicButton}>
          Update details
        </button>
      </div>
    );
  }

  return (
    <form
      key={round}
      action={(data) => {
        setEditing(false);
        action(data);
      }}
      className="space-y-6 rounded-xl border border-neutral-200 bg-surface p-5"
    >
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <p className="text-sm text-neutral-600">Only the names and the date are needed. Leave anything else empty if you don&apos;t know it yet.</p>
      <Row label="Names on the invite" hint="As they should appear, for example “Priya & Rahul”.">
        <input name="couple_names" required defaultValue={values.couple_names} maxLength={200} className={publicInput} />
      </Row>
      <Row label="Event date" hint="The main day (wedding, reception...). List the other functions below.">
        <input name="event_date" type="date" required defaultValue={values.event_date} className={publicInput} />
      </Row>
      <Row label="Family names" hint="Parents' or grandparents' names, if they should be on the invite.">
        <textarea name="family_names" rows={3} defaultValue={values.family_names} maxLength={1000} className={publicInput} />
      </Row>
      <Row label="Venue" hint="Name and address.">
        <textarea name="venue" rows={2} defaultValue={values.venue} maxLength={500} className={publicInput} />
      </Row>
      <Row label="Google Maps link" hint="Open the venue in Google Maps, tap Share, and paste the link here.">
        <input name="maps_link" type="url" inputMode="url" defaultValue={values.maps_link} placeholder="https://maps.app.goo.gl/…" className={publicInput} />
      </Row>
      <Row label="Functions and timings" hint="One per line.">
        <textarea
          name="ceremonies"
          rows={4}
          defaultValue={values.ceremonies}
          maxLength={2000}
          placeholder={"Haldi: 12 Feb, 10 am\nSangeet: 13 Feb, 7 pm\nWedding: 14 Feb, 8 pm"}
          className={publicInput}
        />
      </Row>
      <Row label="Language of the invite">
        <select name="language" defaultValue={values.language || "English"} className={publicInput}>
          {languages.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </Row>
      <Row label="Music" hint="A song you'd like, or leave it to us.">
        <input name="music" defaultValue={values.music} maxLength={500} className={publicInput} />
      </Row>
      <div className="space-y-1">
        <span className="text-base font-medium">Photos</span>
        {storage ? (
          <FileUpload
            endpoint={`/api/f/${token}/upload`}
            mode={storage}
            kind="photo"
            name="photos"
            accept="image/*"
            label="Add photos"
            multiple
            maxFiles={10}
            shrinkImages
          />
        ) : (
          <p className="text-xs text-neutral-500">Send photos to us in the chat.</p>
        )}
        <span className="block text-sm text-neutral-500">
          Up to 10 photos of the couple (or the person the invite is for).
          {photosSoFar > 0 && ` We already have ${photosSoFar}; new ones are added to them.`}
        </span>
      </div>
      <Row label="Anything else?">
        <textarea name="notes" rows={3} defaultValue={values.notes} maxLength={2000} className={publicInput} />
      </Row>
      <SubmitButton className={publicButton} pendingLabel="Sending…">
        {sent ? "Update details" : "Send details"}
      </SubmitButton>
    </form>
  );
}

function Thanks({ due, onEdit }: { due?: string; onEdit: () => void }) {
  return (
    <div className="space-y-4 rounded-xl border border-neutral-200 bg-surface p-5">
      <span aria-hidden className="thread-x block h-1 w-16 rounded-full" />
      <h2 className="text-xl font-semibold">Thank you! We have everything we need.</h2>
      {due && (
        <p className="text-base text-neutral-600">
          We&apos;ll send the first preview by <strong>{longDay.format(new Date(`${due}T00:00:00Z`))}</strong>, in the same
          chat where you ordered.
        </p>
      )}
      <button type="button" onClick={onEdit} className="text-sm text-accent-strong underline">
        Change something
      </button>
    </div>
  );
}
