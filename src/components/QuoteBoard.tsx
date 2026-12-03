/**
 * The interview wall: what people actually said, on sticky notes, grouped the
 * way they were grouped when the insights came out of them.
 *
 * It opens over the page rather than sitting in it. The quotes are evidence
 * for a claim made elsewhere -- an insight card -- and evidence read before
 * the claim is just a wall of talk, so the card links to it and the board
 * arrives already scrolled to the cluster that card is about, with that
 * cluster lit for a moment so the eye lands in the right place.
 *
 * Structure follows the affinity map: a cluster per insight, and inside it
 * the subgroups the notes fell into. Both are addressable -- a cluster by its
 * own id, which is what a link carries, and the board can be deep-linked from
 * outside the page with `?quotes=<cluster-id>`.
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createContext } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, Link2, Maximize2, MessageSquareQuote, Minus, Plus, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Editable } from '@/content/Editable';
import { ItemGroup } from '@/content/EditableBlocks';
import { useContent } from '@/content/ContentContext';

/**
 * The sticky colours. Taken per affinity group rather than per column, and
 * counted across the whole board, so neighbouring groups never land on the
 * same colour and the wall reads as sorted rather than colour-coded. A note
 * can override its group with a `color` of its own.
 */
const NOTE_COLORS = ['yellow', 'green', 'blue', 'pink', 'orange', 'violet', 'teal'] as const;
type NoteColor = (typeof NOTE_COLORS)[number];

const isColor = (v: unknown): v is NoteColor =>
  typeof v === 'string' && (NOTE_COLORS as readonly string[]).includes(v);

/* Pastel in light, muted in dark, so a wall of them is readable either way
   rather than seven highlighters on a black page. */
const NOTE_STYLE: Record<NoteColor, string> = {
  yellow: 'bg-amber-200/80 text-amber-950 dark:bg-amber-300/15 dark:text-amber-100',
  green: 'bg-emerald-200/80 text-emerald-950 dark:bg-emerald-300/15 dark:text-emerald-100',
  blue: 'bg-sky-200/80 text-sky-950 dark:bg-sky-300/15 dark:text-sky-100',
  pink: 'bg-pink-200/80 text-pink-950 dark:bg-pink-300/15 dark:text-pink-100',
  orange: 'bg-orange-200/80 text-orange-950 dark:bg-orange-300/15 dark:text-orange-100',
  violet: 'bg-violet-200/80 text-violet-950 dark:bg-violet-300/15 dark:text-violet-100',
  teal: 'bg-teal-200/80 text-teal-950 dark:bg-teal-300/15 dark:text-teal-100',
};


interface BoardApi {
  /** Open the board, scrolled to this cluster. */
  open: (clusterId?: string) => void;
}

const BoardContext = createContext<BoardApi | null>(null);

/**
 * Opens the board from anywhere under the provider. `available` is false on a
 * page that has no board, so a button dropped there can take itself off
 * rather than sit on the page doing nothing when clicked.
 */
export function useQuoteBoard(): BoardApi & { available: boolean } {
  const api = useContext(BoardContext);
  return { open: api?.open ?? (() => {}), available: !!api };
}

/** Everything but letters and numbers goes, so punctuation cannot miss a match. */
const norm = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * The cluster a card is about, worked out from the card rather than typed in.
 *
 * A quotes button lives in a card's `inside` slot, so its own path names the
 * card that holds it: strip the slot off and the block left is the insight.
 * Its title is matched against the clusters -- exactly first, then by one
 * containing the other, then by how many words they share. Good enough to be
 * right without being asked, and `cluster` in the button's own data overrides
 * it when it is wrong.
 */
type BoardContent = {
  arcatext: { quoteBoard?: { clusters: { id: string; insight: string }[] } };
};

/** The block at a content path, or undefined if nothing is there. */
function blockAt(content: unknown, path: string): Record<string, unknown> | undefined {
  const node = path.split('.').reduce<unknown>((acc, k) => {
    if (acc == null || typeof acc !== 'object') return undefined;
    return (acc as Record<string, unknown>)[k];
  }, content);
  return node && typeof node === 'object' ? (node as Record<string, unknown>) : undefined;
}

/** The cluster an insight card is about, matched from the card's own words. */
export function clusterForCard(content: BoardContent, cardPath: string): string | null {
  const clusters = content.arcatext.quoteBoard?.clusters ?? [];
  if (!clusters.length) return null;
  const block = blockAt(content, cardPath);
  const data = (block?.data as Record<string, string> | undefined) ?? {};
  const title = norm(data.title || data.text || data.desc || '');
  if (!title) return null;

  const exact = clusters.find((c) => norm(c.insight) === title);
  if (exact) return exact.id;
  const inside = clusters.find((c) => {
    const n = norm(c.insight);
    return n.includes(title) || title.includes(n);
  });
  if (inside) return inside.id;

  const words = new Set(title.split(' ').filter((w) => w.length > 3));
  let best: { id: string; score: number } | null = null;
  for (const c of clusters) {
    const score = norm(c.insight)
      .split(' ')
      .filter((w) => words.has(w)).length;
    if (score > (best?.score ?? 0)) best = { id: c.id, score };
  }
  return best && best.score >= 2 ? best.id : null;
}

/** The same, from the path of a button sitting in that card's `inside` slot. */
export function clusterForPath(content: BoardContent, path: string | null): string | null {
  if (!path) return null;
  const owner = path.replace(/\.inside\.\d+$/, '');
  if (owner === path) return null;
  return clusterForCard(content, owner);
}

/**
 * The quotes button in a card's own top-right corner.
 *
 * The button used to sit in the card's body, where the quotes-link block that
 * carries it was dropped -- between the finding and the product response, so
 * it split the card in two and every card lost a line to a control. A corner
 * is where a card's own affordances belong, and the body reads straight
 * through again.
 *
 * It is driven by that same block: a card with no quotes-link gets no button,
 * and the id typed into the block still overrides the match. So the card the
 * button names and the place it is drawn stay one thing.
 */
export function CardQuotesButton({ path, className }: { path: string | null; className?: string }) {
  const { content, isAdmin } = useContent();
  const { available } = useQuoteBoard();
  if (!path || !available) return null;
  const inside = blockAt(content, path)?.inside;
  const link = Array.isArray(inside)
    ? (inside as Record<string, unknown>[]).find((b) => b?.variant === 'quotes-link')
    : undefined;
  if (!link) return null;
  const typed = ((link.data as Record<string, string> | undefined)?.cluster ?? '').trim();
  const id = typed || clusterForCard(content, path) || '';
  /* In admin the block's own delete and width buttons own the corner out to
     64px from the card's wrapper; the card's padding covers 24 of that. */
  return <QuoteBoardLink clusterId={id} className={cn('mt-0', isAdmin && 'mr-11', className)} />;
}

export function QuoteBoardProvider({ children }: { children: ReactNode }) {
  const [focus, setFocus] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const api = useMemo<BoardApi>(
    () => ({
      open: (clusterId?: string) => {
        setFocus(clusterId ?? null);
        setOpen(true);
      },
    }),
    []
  );

  /* A link from outside the page: ?quotes=<cluster-id> opens the board on
     that cluster once the content is there to scroll to. */
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('quotes');
    if (!id) return;
    const t = window.setTimeout(() => api.open(id), 400);
    return () => window.clearTimeout(t);
  }, [api]);

  return (
    <BoardContext.Provider value={api}>
      {children}
      <QuoteBoardModal open={open} focusId={focus} onClose={() => setOpen(false)} />
    </BoardContext.Provider>
  );
}

/**
 * The link an insight card carries. Renders nothing when the board has no
 * cluster under that id, so a card whose quotes have not been written yet
 * does not offer a door into an empty room.
 */
export function QuoteBoardLink({
  clusterId,
  className,
}: {
  clusterId?: string;
  className?: string;
}) {
  const { content } = useContent();
  const board = content.arcatext.quoteBoard;
  const cluster = clusterId
    ? board?.clusters?.find((c) => c.id === clusterId)
    : undefined;
  const { open, available } = useQuoteBoard();
  if (!cluster || !available) return null;
  const count = cluster.groups.reduce((n, g) => n + g.notes.length, 0);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        open(cluster.id);
      }}
      className={cn(
        'mt-4 inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:border-primary/50 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className
      )}
    >
      <MessageSquareQuote className="h-3.5 w-3.5" />
      Quotes
      <span className="font-mono opacity-70">{count}</span>
    </button>
  );
}

/**
 * The quotes button as something droppable: put it in an insight card and it
 * finds the card's own cluster. In admin it says which one it landed on, and
 * says so when it lands on none, because a button that silently shows nothing
 * is indistinguishable from a broken one.
 */
export function QuoteLinkElement({
  path,
  data,
}: {
  path: string | null;
  data: Record<string, string>;
}) {
  const { content, isAdmin } = useContent();
  const { available } = useQuoteBoard();
  const board = content.arcatext.quoteBoard;
  const typed = (data.cluster ?? '').trim();
  const resolved = typed || clusterForPath(content, path) || '';
  const cluster = board?.clusters?.find((c) => c.id === resolved);

  if (!path) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary">
        <MessageSquareQuote className="h-3.5 w-3.5" />
        Quotes
      </span>
    );
  }

  /* One line of explanation, as a tooltip rather than as copy on the page:
     the first version printed the cluster id under the button in grey, which
     read as something the page was saying rather than as a control. */
  const hint = !available
    ? 'No quote board on this page, so the button is hidden from visitors.'
    : cluster
      ? `Opens the “${cluster.insight}” column.${typed ? ' Set here.' : ' Matched from the card above — type an id here to override it.'}`
      : `Nothing matched the card above. Type one of: ${(board?.clusters ?? []).map((c) => c.id).join(', ')}`;

  /* The button itself is drawn by the card, in its corner. This block stays
     where it was dropped as the thing that puts it there -- in admin as the
     id chip that says which column it opens, and for a visitor as nothing at
     all. Outside a card there is no corner to move to, so it keeps the
     button. */
  const inCard = !!path && /\.inside\.\d+$/.test(path);
  if (inCard && !isAdmin) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!inCard && <QuoteBoardLink clusterId={cluster?.id} className="mt-0" />}
      {isAdmin && (
        <span
          title={hint}
          className={cn(
            'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px]',
            cluster
              ? 'border-border/60 bg-muted/50 text-muted-foreground/70'
              : 'border-destructive/40 bg-destructive/10 text-destructive/80'
          )}
        >
          <Link2 className="h-3 w-3 opacity-60" aria-hidden />
          {!typed && <span className="opacity-70">{cluster ? cluster.id : 'no match'}</span>}
          <Editable as="span" path={`${path}.data.cluster`} className="inline-block min-w-3" />
        </span>
      )}
    </div>
  );
}

/**
 * Chosen notes, brought from the board onto the card.
 *
 * The notes are not copied: they are rendered from the board's own paths, so
 * editing one here edits the board and the two can never drift. What is
 * stored on the card is only which ones -- "<group>.<note>" refs, resolved
 * defensively, so a note taken off the board leaves no hole behind.
 */
export function QuoteNotesElement({
  path,
  data,
}: {
  path: string | null;
  data: Record<string, string>;
}) {
  const { content, isAdmin, setText } = useContent();
  const board = content.arcatext.quoteBoard;
  const typed = (data.cluster ?? '').trim();
  const resolved = typed || clusterForPath(content, path) || '';
  const ci = (board?.clusters ?? []).findIndex((c) => c.id === resolved);
  const cluster = ci >= 0 ? board!.clusters[ci] : undefined;

  const picked = (data.notes ?? '')
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);

  const toggle = (ref: string) => {
    if (!path) return;
    const next = picked.includes(ref) ? picked.filter((r) => r !== ref) : [...picked, ref];
    setText(`${path}.data.notes`, next.join(','));
  };

  /* Colour follows the board: a note keeps the colour of the group it was
     sorted into, so the same quote is the same colour in both places. */
  let g0 = 0;
  for (let k = 0; k < Math.max(0, ci); k++) g0 += board!.clusters[k].groups.length;

  const resolve = (ref: string) => {
    const [g, n] = ref.split('.').map(Number);
    const note = cluster?.groups?.[g]?.notes?.[n];
    if (!note) return null;
    const override = (note as { color?: string }).color;
    return {
      g,
      n,
      note,
      color: isColor(override) ? override : NOTE_COLORS[(g0 + g) % NOTE_COLORS.length],
    };
  };

  if (!path) {
    return (
      <div className="rounded-[10px] bg-amber-200/80 px-4 py-3.5 text-sm leading-snug text-amber-950 dark:bg-amber-300/15 dark:text-amber-100">
        A quote from the board, chosen for this card.
      </div>
    );
  }

  if (!cluster) {
    return isAdmin ? (
      <p className="font-mono text-[10px] text-destructive/80">
        Quotes: nothing matched this card. Set a cluster on the Quotes button, or here:{' '}
        <Editable as="span" path={`${path}.data.cluster`} className="inline-block min-w-8" />
      </p>
    ) : null;
  }

  return (
    <div>
      {/* Capped and upright, unlike the board's. A degree and a half of tilt
          reads as a hand-placed sticky at the 288px a board column gives it;
          across the full width of a card the same angle drops one end 30px
          below the other and the note reads as a wedge. */}
      <div className="flex max-w-[34rem] flex-col gap-2.5">
        {picked.map((ref) => {
          const r = resolve(ref);
          if (!r) return null;
          return (
            <div
              key={ref}
              className={cn('rounded-[10px] px-4 py-3 shadow-sm', NOTE_STYLE[r.color])}
            >
              <Editable
                as="p"
                multiline
                className="whitespace-pre-line text-sm leading-snug"
                path={`arcatext.quoteBoard.clusters.${ci}.groups.${r.g}.notes.${r.n}.text`}
              />
              <Editable
                as="p"
                className="mt-2 font-mono text-[10px] uppercase tracking-wide opacity-55"
                path={`arcatext.quoteBoard.clusters.${ci}.groups.${r.g}.notes.${r.n}.who`}
              />
            </div>
          );
        })}
      </div>

      {isAdmin && (
        <div contentEditable={false} className="mt-3 rounded-lg border border-dashed border-border/70 p-2.5">
          <p className="mb-2 font-mono text-[10px] uppercase tracking-wide text-muted-foreground/70">
            Notes from “{cluster.insight}” · {picked.length} chosen
          </p>
          <div className="flex flex-col gap-2">
            {cluster.groups.map((group, g) => (
              <div key={g}>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                  {group.title}
                </p>
                <div className="flex flex-col gap-1">
                  {group.notes.map((note, n) => {
                    const ref = `${g}.${n}`;
                    const on = picked.includes(ref);
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => toggle(ref)}
                        className={cn(
                          'flex items-start gap-2 rounded-md border px-2 py-1.5 text-left text-xs leading-snug transition-colors',
                          on
                            ? 'border-primary/50 bg-primary/10 text-foreground'
                            : 'border-transparent bg-muted/40 text-muted-foreground hover:bg-muted'
                        )}
                      >
                        <span className="mt-0.5 shrink-0">
                          {on ? <Check className="h-3 w-3 text-primary" /> : <Plus className="h-3 w-3 opacity-50" />}
                        </span>
                        <span className="line-clamp-2">{note.text}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Note({
  path,
  color,
  who,
}: {
  path: string;
  color: NoteColor;
  who: string;
}) {
  const { isAdmin } = useContent();
  return (
    <div
      className={cn(
        'rounded-[10px] px-4 py-3.5 shadow-sm transition-shadow duration-200 hover:shadow-md',
        NOTE_STYLE[color]
      )}
    >
      <Editable
        as="p"
        path={`${path}.text`}
        multiline
        className="whitespace-pre-line text-sm leading-snug"
      />
      {(who || isAdmin) && (
        <Editable
          as="p"
          path={`${path}.who`}
          className="mt-2 font-mono text-[10px] uppercase tracking-wide opacity-55"
        />
      )}
      {isAdmin && (
        <Editable
          as="p"
          path={`${path}.color`}
          className="mt-1 font-mono text-[9px] opacity-40"
        />
      )}
    </div>
  );
}

/** The board itself, centred over the page. */
function QuoteBoardModal({
  open,
  focusId,
  onClose,
}: {
  open: boolean;
  focusId: string | null;
  onClose: () => void;
}) {
  const { content, isAdmin } = useContent();
  const board = content.arcatext.quoteBoard;
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState<string | null>(null);
  /* The board is panned and zoomed rather than scrolled, the way the board it
     is a picture of would be: a wall is looked around, not paged through. */
  const [view, setView] = useState<{ x: number; y: number; z: number }>({ x: 0, y: 0, z: 1 });
  const pan = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const [panning, setPanning] = useState(false);
  /* Set the moment the reader moves the board themselves, so the settling
     re-fit below never pulls it back out from under them. */
  const touched = useRef(false);

  const clampZoom = (z: number) => Math.min(2, Math.max(0.25, z));

  /* Zoom about a point, so the thing under the cursor stays under it. */
  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    touched.current = true;
    const box = scroller.current?.getBoundingClientRect();
    setView((v) => {
      const z = clampZoom(v.z * factor);
      if (z === v.z) return v;
      const px = cx ?? (box ? box.width / 2 : 0);
      const py = cy ?? (box ? box.height / 2 : 0);
      const k = z / v.z;
      return { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }, []);

  /* Fits the whole wall in view, which is how the board opens: the shape of
     it -- how many columns, how long each one runs -- is the first thing
     worth seeing. */
  const fit = useCallback(() => {
    touched.current = false;
    const box = scroller.current?.getBoundingClientRect();
    const inner = canvas.current;
    if (!box || !inner) return;
    const w = inner.scrollWidth;
    const h = inner.scrollHeight;
    if (!w || !h) return;
    const z = clampZoom(Math.min((box.width - 32) / w, (box.height - 32) / h, 1));
    setView({ z, x: (box.width - w * z) / 2, y: Math.max(16, (box.height - h * z) / 2) });
  }, []);

  /* Wheel and pinch are handled natively rather than through React, because
     the browser's own page zoom has to be cancelled and React's wheel
     listener is passive -- `preventDefault` there is ignored, and a pinch
     over the board would zoom the whole page behind it.

     A trackpad pinch arrives as a wheel with ctrlKey set; a plain wheel moves
     the wall the way it would scroll a page. */
  useEffect(() => {
    const el = scroller.current;
    if (!open || !el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      touched.current = true;
      const box = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        zoomAt(Math.exp(-e.deltaY / 220), e.clientX - box.left, e.clientY - box.top);
      } else {
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [open, zoomAt]);

  /* Safari sends these for a pinch instead of a ctrl-wheel, and zooms the
     page if nobody objects. */
  useEffect(() => {
    if (!open) return;
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', stop);
    document.addEventListener('gesturechange', stop);
    document.addEventListener('gestureend', stop);
    return () => {
      document.removeEventListener('gesturestart', stop);
      document.removeEventListener('gesturechange', stop);
      document.removeEventListener('gestureend', stop);
    };
  }, [open]);

  /* Opened on the whole wall, so its shape is the first thing seen. A deep
     link overrides this a frame later with the column it names. */
  useEffect(() => {
    if (!open) return;
    touched.current = false;
    const first = window.setTimeout(fit, 20);
    /* Measured again once the web fonts have landed: a column's height moves
       when the type does, and a fit taken before that leaves the wall either
       cropped or adrift. */
    const settle = window.setTimeout(() => {
      if (!touched.current) fit();
    }, 240);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(settle);
    };
  }, [open, fit]);

  /* Moved to, then lit for a beat: the board is wide, and arriving at the
     right cluster with nothing to say so reads as having arrived at the top. */
  useEffect(() => {
    if (!open || !focusId) return;
    /* Lit, not flown to. The board opens showing every note, because the
       first thing worth seeing is how much there is and how it was sorted;
       jumping to one column at reading size threw that away and left the
       reader somewhere in the middle of a wall they had not seen. */
    const t = window.setTimeout(() => setLit(focusId), 60);
    const off = window.setTimeout(() => setLit(null), 3200);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(off);
    };
  }, [open, focusId]);

  /* Escape closes it, and the page behind it stays put: the scrollbar's width
     is handed back as padding so nothing shifts under the overlay. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const gap = window.innerWidth - document.documentElement.clientWidth;
    const { overflow, paddingRight } = document.body.style;
    document.body.style.overflow = 'hidden';
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
    };
  }, [open, onClose]);

  const copyLink = useCallback((id: string) => {
    const url = `${window.location.origin}${window.location.pathname}?quotes=${id}#/arcatext`;
    navigator.clipboard?.writeText(url).catch(() => {});
  }, []);

  if (!open || !board) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={board.label || 'Interview quotes'}
      onClick={onClose}
      className="fixed inset-0 z-[90] overflow-hidden"
    >
      <div className="absolute inset-0 bg-background/85 backdrop-blur-md" />
      <div className="relative flex h-full flex-col p-4 sm:p-6 lg:p-8">
        <div
          onClick={(e) => e.stopPropagation()}
          className="mx-auto flex h-full w-full max-w-[1400px] flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/95 shadow-2xl"
        >
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border/50 px-5 py-4 sm:px-7">
            <div>
              <Editable
                as="p"
                path="arcatext.quoteBoard.label"
                className="text-xs font-semibold uppercase tracking-[0.18em] text-primary"
              />
              <Editable
                as="p"
                path="arcatext.quoteBoard.intro"
                multiline
                className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted-foreground"
              />
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close the board"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border/60 bg-background/80 text-foreground/70 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* A wall rather than a page: the columns sit on a canvas that is
              dragged around and zoomed, so a board too wide for any window
              can still be taken in whole and then looked at closely. */}
          <div
            ref={scroller}
            onPointerDown={(e) => {
              /* Dragging the wall is for the wall. A note being edited, a
                 button, or a link keeps its own pointer. */
              const t = e.target as HTMLElement;
              if (t.closest('button, a, [contenteditable="true"]')) return;
              if (e.button !== 0 && e.button !== 1) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              touched.current = true;
              pan.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
              setPanning(true);
            }}
            onPointerMove={(e) => {
              const p0 = pan.current;
              if (!p0) return;
              setView((v) => ({ ...v, x: p0.vx + (e.clientX - p0.x), y: p0.vy + (e.clientY - p0.y) }));
            }}
            onPointerUp={() => {
              pan.current = null;
              setPanning(false);
            }}
            onPointerCancel={() => {
              pan.current = null;
              setPanning(false);
            }}
            className={cn(
              'relative flex-1 touch-none overflow-hidden',
              panning ? 'cursor-grabbing' : 'cursor-grab'
            )}
          >
            <div
              ref={canvas}
              style={{
                transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`,
                transformOrigin: '0 0',
              }}
              className="absolute left-0 top-0 flex w-max items-start gap-5 p-6"
            >
            <ItemGroup as="div" path="arcatext.quoteBoard.clusters" className="flex items-start gap-5">
              {board.clusters.map((cluster, ci) => {
                /* Groups before this column, so the colour keeps walking
                   across the board instead of restarting at every cluster. */
                let g0 = 0;
                for (let k = 0; k < ci; k++) g0 += board.clusters[k].groups.length;
                return (
                  <section
                    key={cluster.id || ci}
                    data-cluster={cluster.id}
                    className={cn(
                      'flex w-[320px] shrink-0 flex-col rounded-xl border border-border/50 bg-muted/30 p-4',
                      lit === cluster.id && 'cluster-lit'
                    )}
                  >
                    <div className="mb-3 flex items-start gap-2">
                      <span className="mt-0.5 font-mono text-[11px] text-primary/70">
                        {String(ci + 1).padStart(2, '0')}
                      </span>
                      <Editable
                        as="h3"
                        path={`arcatext.quoteBoard.clusters.${ci}.insight`}
                        className="flex-1 text-sm font-semibold leading-snug text-foreground"
                      />
                      <button
                        type="button"
                        onClick={() => copyLink(cluster.id)}
                        title="Copy a link to this cluster"
                        aria-label={`Copy a link to ${cluster.insight}`}
                        className="shrink-0 text-muted-foreground/60 transition-colors hover:text-primary"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {isAdmin && (
                      <Editable
                        as="p"
                        path={`arcatext.quoteBoard.clusters.${ci}.id`}
                        className="mb-3 font-mono text-[10px] text-muted-foreground/60"
                      />
                    )}

                    <div className="flex flex-col gap-4">
                      {cluster.groups.map((group, gi) => {
                        const color = NOTE_COLORS[(g0 + gi) % NOTE_COLORS.length];
                        return (
                        <div key={gi}>
                          <Editable
                            as="p"
                            path={`arcatext.quoteBoard.clusters.${ci}.groups.${gi}.title`}
                            className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
                          />
                          <ItemGroup
                            as="div"
                            path={`arcatext.quoteBoard.clusters.${ci}.groups.${gi}.notes`}
                            className="flex flex-col gap-2.5"
                          >
                            {group.notes.map((note, ni) => (
                              <Note
                                key={ni}
                                color={isColor(note.color) ? note.color : color}
                                who={note.who ?? ''}
                                path={`arcatext.quoteBoard.clusters.${ci}.groups.${gi}.notes.${ni}`}
                              />
                            ))}
                          </ItemGroup>
                        </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </ItemGroup>
            </div>

            {/* The controls sit on the window, not the wall, so they stay put
                and stay the same size however far the wall is zoomed. */}
            <div className="pointer-events-none absolute bottom-4 right-4 flex items-center gap-1 rounded-full border border-border/60 bg-background/90 p-1 shadow-lg backdrop-blur">
              <button
                type="button"
                onClick={() => zoomAt(1 / 1.25)}
                aria-label="Zoom out"
                className="pointer-events-auto grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={fit}
                aria-label="Fit the whole board"
                className="pointer-events-auto grid h-8 min-w-12 place-items-center rounded-full px-2 font-mono text-[11px] tabular-nums text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {Math.round(view.z * 100)}%
              </button>
              <button
                type="button"
                onClick={() => zoomAt(1.25)}
                aria-label="Zoom in"
                className="pointer-events-auto grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Plus className="h-4 w-4" />
              </button>
              <span className="mx-1 h-5 w-px bg-border/70" aria-hidden />
              <button
                type="button"
                onClick={fit}
                aria-label="Fit the whole board"
                className="pointer-events-auto grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
