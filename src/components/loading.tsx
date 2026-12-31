import { HoldTopLoader } from "@/components/top-loader";

const Bone = ({ className = "" }: { className?: string }) => <span className={`bone block ${className}`} />;
const times = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Uneven widths, so the placeholders read as text and not as a grid. */
const widths = ["w-40", "w-28", "w-48", "w-32", "w-44", "w-36"];
const sheet = "rounded-xl border border-neutral-200 bg-surface";

function Filters() {
  return (
    <div className="flex gap-1.5">
      {times(4).map((i) => (
        <Bone key={i} className="h-9 w-20 rounded-lg!" />
      ))}
    </div>
  );
}

function Rows({ n = 6, avatar = false }: { n?: number; avatar?: boolean }) {
  return (
    <div className={`${sheet} divide-y divide-neutral-100`}>
      {times(n).map((i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          {avatar && <Bone className="h-9 w-9 shrink-0 rounded-full!" />}
          <div className="min-w-0 flex-1 space-y-2">
            <Bone className={`h-3.5 max-w-full ${widths[i % widths.length]}`} />
            <Bone className="h-3 w-3/5" />
          </div>
          <Bone className="h-3 w-12 shrink-0" />
        </div>
      ))}
    </div>
  );
}

function Fields({ n = 4 }: { n?: number }) {
  return (
    <div className={`${sheet} space-y-5 p-5`}>
      {times(n).map((i) => (
        <div key={i} className="space-y-2">
          <Bone className="h-3.5 w-28" />
          <Bone className="h-10 w-full rounded-lg!" />
        </div>
      ))}
      <Bone className="h-10 w-32 rounded-lg!" />
    </div>
  );
}

function Cards({ n = 4 }: { n?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {times(n).map((i) => (
        <div key={i} className={`${sheet} space-y-3 p-5`}>
          <Bone className={`h-4 max-w-full ${widths[i % widths.length]}`} />
          <Bone className="h-3 w-full" />
          <Bone className="h-3 w-2/3" />
        </div>
      ))}
    </div>
  );
}

const shapes = {
  /** People, chats, to-dos. */
  list: () => (
    <div className="space-y-4">
      <Filters />
      <Rows avatar />
    </div>
  ),
  table: () => (
    <div className="space-y-4">
      <Filters />
      <Rows n={8} />
    </div>
  ),
  cards: () => <Cards />,
  form: () => <Fields />,
  /** Numbers first, then a table. */
  stats: () => (
    <div className="space-y-6">
      <div className={`${sheet} grid grid-cols-2 gap-6 p-5 lg:grid-cols-4`}>
        {times(4).map((i) => (
          <div key={i} className="space-y-2">
            <Bone className="h-3 w-24" />
            <Bone className="h-7 w-16" />
          </div>
        ))}
      </div>
      <Rows n={5} />
    </div>
  ),
  board: () => (
    <div className="space-y-4">
      <Filters />
      <div className="flex gap-3 overflow-hidden">
        {times(5).map((i) => (
          <div key={i} className="w-64 shrink-0 space-y-3 rounded-xl bg-neutral-100 p-3">
            <Bone className="h-4 w-24" />
            {times(3 - (i % 3)).map((j) => (
              <div key={j} className={`${sheet} space-y-2 p-3`}>
                <Bone className="h-3.5 w-32" />
                <Bone className="h-3 w-20" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  ),
  calendar: () => (
    <div className={`${sheet} grid grid-cols-7 gap-px overflow-hidden bg-neutral-200`}>
      {times(35).map((i) => (
        <div key={i} className="h-20 bg-surface p-2 sm:h-24">
          <Bone className="h-3 w-4" />
        </div>
      ))}
    </div>
  ),
  /** One person or order: a title, the main column and a side column. */
  detail: () => (
    <div className="space-y-6">
      <div className="space-y-3">
        <Bone className="h-3.5 w-20" />
        <Bone className="h-8 w-64 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Fields n={3} />
        </div>
        <Rows n={3} />
      </div>
    </div>
  ),
  chat: () => (
    <div className="space-y-6">
      <div className="space-y-3">
        <Bone className="h-3.5 w-20" />
        <Bone className="h-8 w-56 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className={`${sheet} space-y-4 p-4 lg:col-span-2`}>
          {["mr-auto w-2/5", "ml-auto w-1/2", "mr-auto w-1/3", "ml-auto w-3/5", "mr-auto w-1/2"].map((w, i) => (
            <Bone key={i} className={`h-11 rounded-2xl! ${w}`} />
          ))}
          <Bone className="h-20 w-full rounded-lg!" />
        </div>
        <Rows n={4} />
      </div>
    </div>
  ),
  canvas: () => (
    <div className={`${sheet} relative h-[60vh] overflow-hidden`}>
      <Bone className="absolute top-10 left-10 h-24 w-56 rounded-xl!" />
      <Bone className="absolute top-44 left-72 h-24 w-56 rounded-xl!" />
      <Bone className="absolute top-20 left-[36rem] h-24 w-56 rounded-xl!" />
    </div>
  ),
} as const;

/**
 * What a screen shows while its data is on the way: its own outline in grey, so nothing jumps when the real thing
 * lands. It also keeps the thread at the top running until then.
 */
export function Loading({ shape = "list", label = "Loading" }: { shape?: keyof typeof shapes; label?: string }) {
  return (
    <div role="status">
      <span className="sr-only">{label}…</span>
      <div aria-hidden>{shapes[shape]()}</div>
      <HoldTopLoader />
    </div>
  );
}

/** For customer pages: a short piece of thread running, with a few words under it. */
export function ThreadLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-16">
      <span aria-hidden className="block h-1 w-32 overflow-hidden rounded-full bg-neutral-200">
        <span className="thread-run block h-full w-1/3 rounded-full" />
      </span>
      <span className="text-sm text-neutral-500">{label}…</span>
    </div>
  );
}
