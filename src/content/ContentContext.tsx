import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { BlockGroup, SiteContent } from './types';
import { canMoveBlocks, type InsertTool, type ProseBlock, type ProseItem } from './proseBlocks';
import defaultContent from './site-content.json';

/**
 * The current admin "Move" selection. Homogeneous by design: either whole
 * sections (by id) or prose blocks within a single list (by array path + index).
 */
export type MoveSelection =
  | { domain: 'section'; ids: string[] }
  | { domain: 'block'; path: string; indices: number[] }
  /* A page's own markup: the children of one seam group, addressed by their
     position in the source. See `Seams` in EditableBlocks. */
  | { domain: 'part'; prefix: string; keys: string[] };

/**
 * Where the content lives in the repo and which repo/branch admin edits commit to.
 * The save target branch can be overridden from the admin bar at runtime.
 */
const CONTENT_PATH = 'src/content/site-content.json';
const REPO_OWNER = 'Adalithic-LLC';
const REPO_NAME = 'productdesignportfolio';
const DEFAULT_BRANCH = 'main';

const DRAFT_KEY = 'pdp.content.draft';
/* What this browser last saved, kept until the live build carries it. */
const SAVED_KEY = 'pdp.content.saved';
const TOKEN_KEY = 'pdp.admin.token';
const BRANCH_KEY = 'pdp.admin.branch';

export type SaveState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'success'; message: string }
  | { status: 'error'; message: string };

interface ContentContextValue {
  content: SiteContent;
  /** False while previewing, so every consumer renders as a visitor would. */
  isAdmin: boolean;
  /**
   * The admin session itself, preview or not. Copy stays editable in preview
   * -- a typo seen there is fixed there -- so `Editable` reads this while
   * everything that is admin *furniture* reads `isAdmin`.
   */
  canEdit: boolean;
  /** True while admin is showing the draft as the site, editing affordances off. */
  previewing: boolean;
  setPreviewing: (on: boolean) => void;
  dirty: boolean;
  token: string;
  branch: string;
  saveState: SaveState;
  /** The armed insert tool for placing new prose blocks, or null. */
  insertTool: InsertTool | null;
  setInsertTool: (tool: InsertTool | null) => void;
  /** Whether admin "Move" mode is active (select + reorder sections/blocks). */
  moveMode: boolean;
  /**
   * Whether admin "Duplicate" mode is active: the same block selection as
   * Move, but what you do with it is copy it in place or keep it under a name
   * to place again later.
   */
  groupMode: boolean;
  /** The current move selection, or null when nothing is selected. */
  selection: MoveSelection | null;
  /** Enter move mode (clears any insert tool and selection). */
  startMove: () => void;
  /** Exit move mode and clear the selection. */
  cancelMove: () => void;
  /** Enter duplicate mode (clears any insert tool and selection). */
  startGroup: () => void;
  /** Leave duplicate mode and clear the selection. */
  cancelGroup: () => void;
  /** Copy the selected blocks in directly below themselves. */
  duplicateSelection: () => void;
  /** Keep the selected blocks under a name, to place again later. */
  saveSelectionAsGroup: (name: string) => void;
  /** Forget a saved group. The blocks already placed from it are untouched. */
  deleteBlockGroup: (id: string) => void;
  /** Splice a saved group's blocks into the list at `path`, before `index`. */
  insertGroup: (path: string, index: number, id: string) => void;
  toggleSectionSelection: (id: string) => void;
  toggleBlockSelection: (path: string, index: number) => void;
  /** Select/deselect one of a seam group's own parts (page markup). */
  togglePartSelection: (prefix: string, key: string) => void;
  /** Move the selected sections before gap `targetGap` in the current order. */
  moveSectionsTo: (pageKey: string, naturalIds: string[], targetGap: number) => void;
  /** Move the selected blocks before gap `targetGap` within their list. */
  moveBlocksTo: (targetPath: string, targetGap: number) => void;
  /** Move the selected parts before gap `targetGap` in their seam group. */
  movePartsTo: (prefix: string, naturalKeys: string[], targetGap: number) => void;
  /** Hide (or bring back) one of a seam group's parts. */
  setPartHidden: (prefix: string, key: string, hidden: boolean) => void;
  setText: (path: string, value: string | number) => void;
  /** Write any value at `path` -- objects and arrays included, for the
      structural edits text alone cannot express (reordering a diagram's
      rows, resizing a cell, adding a column). */
  setValue: (path: string, value: unknown) => void;
  /** Insert a block into the array at `path` at the given index. */
  insertBlock: (path: string, index: number, block: ProseBlock) => void;
  /** Remove the array entry at `path`[index]. */
  removeBlock: (path: string, index: number) => void;
  /** Flip a card block between taking the full width and joining the row. */
  toggleBlockStack: (path: string, index: number) => void;
  /** Step a paragraph block through plain -> bulleted -> numbered -> plain. */
  cycleBlockList: (path: string, index: number) => void;
  /** Set (or with null clear) a paragraph block's list style. */
  setBlockList: (path: string, index: number, style: 'bullet' | 'number' | null) => void;
  /** Duplicate the array item at `path`[index], appending the copy to the end. */
  duplicateItem: (path: string, index: number) => void;
  /** Move the array item at `path`[index] by `delta` (-1 up / +1 down). */
  moveItem: (path: string, index: number, delta: number) => void;
  /** Remove the array item at `path`[index] and renumber if items carry `n`. */
  removeItem: (path: string, index: number) => void;
  setToken: (token: string) => void;
  setBranch: (branch: string) => void;
  save: () => Promise<void>;
  discardChanges: () => void;
  /** Commit an image file to the repo's public/ folder; returns the served path. */
  uploadAsset: (file: File) => Promise<string>;
}

const ContentContext = createContext<ContentContextValue | null>(null);


/** Read a nested value out of an object using a dot path like "hero.stats.0.label". */
function getByPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc == null || typeof acc !== 'object') return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

/** Immutably set a nested value using a dot path, cloning each level along the way. */
function setByPath<T>(obj: T, path: string, value: unknown): T {
  const keys = path.split('.');
  const clone: unknown = Array.isArray(obj) ? [...obj] : { ...(obj as object) };
  let cursor = clone as Record<string, unknown>;
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    const next = cursor[key];
    cursor[key] = Array.isArray(next) ? [...next] : { ...(next as object) };
    cursor = cursor[key] as Record<string, unknown>;
  }
  cursor[keys[keys.length - 1]] = value;
  return clone as T;
}

/** The first field rendered for the block at `path` (a list entry), if any. */
/**
 * True when the element is carried by fixed or sticky chrome. Such an element
 * keeps its place in the window while the page scrolls under it, so scrolling
 * never moves it: held as an anchor it reports the same offset every frame and
 * the correction is applied again and again instead of settling.
 */
function isPinned(el: HTMLElement): boolean {
  for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) {
    const pos = getComputedStyle(n).position;
    if (pos === 'fixed' || pos === 'sticky') return true;
  }
  return false;
}

/** Usable anchors for a path: in the flow of the page, and actually drawn. */
function fieldsFor(selector: string): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => el.getBoundingClientRect().height > 0 && !isPinned(el)
  );
}

function findField(path: string): HTMLElement | null {
  return (
    fieldsFor(`[data-editable-path="${path}"], [data-editable-path^="${path}."]`)[0] ?? null
  );
}

/**
 * The element to measure a held path by. A path can be on the page more than
 * once -- a title repeated in the section rail, say -- so take the copy nearest
 * where the held one was rather than whichever comes first in the document.
 */
function findHeld(path: string, near: number): HTMLElement | null {
  const all = fieldsFor(`[data-editable-path="${path}"]`);
  let best: HTMLElement | null = null;
  let bestDist = Infinity;
  for (const el of all) {
    const d = Math.abs(el.getBoundingClientRect().top - near);
    if (d < bestDist) {
      bestDist = d;
      best = el;
    }
  }
  return best;
}

/**
 * The editable field to hold the view by: the visible one nearest a third of
 * the way down the window, where the eye usually is. Fields under the sticky
 * header, hidden ones, and `exclude`d paths are passed over.
 */
function pickAnchor(exclude?: (path: string) => boolean): HTMLElement | null {
  const line = window.innerHeight / 3;
  let best: HTMLElement | null = null;
  let bestDist = Infinity;
  document.querySelectorAll<HTMLElement>('[data-editable-path]').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.height === 0 || r.bottom <= 72 || r.top >= window.innerHeight) return;
    if (exclude?.(el.getAttribute('data-editable-path') ?? '')) return;
    if (isPinned(el)) return;
    const d = Math.abs(r.top - line);
    if (d < bestDist) {
      bestDist = d;
      best = el;
    }
  });
  return best;
}

/**
 * Rename a content path for entries of the list at `list` moving by `delta`:
 * entry indices from `from` on shift, so `list.4.text` becomes `list.5.text`
 * after an insertion at 2. Paths outside the list are returned unchanged.
 */
function shiftIndex(path: string, list: string, from: number, delta: number): string {
  if (!path.startsWith(`${list}.`)) return path;
  const rest = path.slice(list.length + 1).split('.');
  const k = Number(rest[0]);
  if (!Number.isInteger(k) || k < from) return path;
  rest[0] = String(k + delta);
  return `${list}.${rest.join('.')}`;
}

/**
 * If every item in a list is an object with a purely-numeric `n` field, reassign
 * those `n`s sequentially (1-based) so card numbering stays correct after a
 * duplicate / move / delete. The zero-padding width is preserved from the widest
 * existing value (e.g. "01".."09"). Lists without a numeric `n` are unchanged.
 */
function renumberList<T>(list: T[]): T[] {
  const numbered = list.every(
    (it) => it && typeof it === 'object' && 'n' in it && /^\d+$/.test(String((it as { n: unknown }).n))
  );
  if (!numbered || list.length === 0) return list;
  const width = Math.max(...list.map((it) => String((it as { n: unknown }).n).length), 1);
  return list.map((it, i) => ({ ...(it as object), n: String(i + 1).padStart(width, '0') })) as T[];
}

/** Base64-encode a UTF-8 string (btoa only handles latin1 on its own). */
function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  return bytesToBase64(bytes);
}

/** Base64-encode raw bytes in chunks (avoids call-stack limits on large files). */
function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Make a filesystem-safe, unique-ish name for an uploaded asset. */
function safeAssetName(name: string): string {
  const dot = name.lastIndexOf('.');
  const ext = dot > -1 ? name.slice(dot).toLowerCase() : '';
  const base = (dot > -1 ? name.slice(0, dot) : name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'image';
  return `${base}-${Date.now().toString(36)}${ext}`;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Merge a saved draft over the default content. Draft values win for fields it
 * contains, but any key missing from the draft (e.g. a section added to the
 * schema after the draft was saved) falls back to the default — preventing
 * stale drafts from crashing the app with `undefined` content.
 */
function deepMerge<T>(base: T, override: unknown): T {
  if (isPlainObject(base) && isPlainObject(override)) {
    const out: Record<string, unknown> = { ...base };
    for (const key of Object.keys(override)) {
      out[key] = key in base ? deepMerge((base as Record<string, unknown>)[key], override[key]) : override[key];
    }
    return out as T;
  }
  // Arrays merge element by element, for the same reason objects do. Taking the
  // draft's array whole was the hole in the rule above: a field added inside an
  // array's items -- a new section on each case study, say -- was missing from
  // every item of a draft saved before it existed, and the page rendering it
  // read `undefined`. The draft still decides the length, so an item it added
  // or removed is honoured; each item it kept falls back to the default's keys.
  if (Array.isArray(base) && Array.isArray(override)) {
    return override.map((item, i) =>
      item === KEEP ? base[i] : i < base.length ? deepMerge(base[i], item) : item
    ) as unknown as T;
  }
  // A field that became a block list after the draft was saved. The draft still
  // holds it as one string, and handing that to a component expecting a list
  // renders nothing -- which reads as the text having been lost, when it is
  // sitting right there in the draft. Split it back into blocks on the same
  // blank lines that separated its paragraphs.
  if (Array.isArray(base) && typeof override === 'string') {
    return override
      .split('\n\n')
      .map((part) => part.trim())
      .filter(Boolean) as unknown as T;
  }
  // The reverse, for the same reason: a list where the schema now wants one
  // string joins back up rather than rendering "[object Object]".
  if (typeof base === 'string' && Array.isArray(override)) {
    return override
      .map((item) =>
        typeof item === 'string' ? item : String((item as { text?: string })?.text ?? '')
      )
      .filter(Boolean)
      .join('\n\n') as unknown as T;
  }
  // Primitives: take the draft's value when present, else the base.
  return (override === undefined ? base : (override as T));
}

/**
 * An array element a draft did not touch.
 *
 * An object only has to carry the keys that changed -- the rest come from the
 * base when it is merged -- but an array is positional, so a draft that wants
 * to change its third item has to say something about the first two. This is
 * that something: {@link deepMerge} reads it as "whatever is there now".
 *
 * A hole or a `null` cannot do the job: JSON turns a hole into `null`, and a
 * `null` is a value a merge would honour.
 */
const KEEP = '\u0000keep';

/**
 * What an admin changed, and nothing else.
 *
 * A draft used to be a copy of the whole page. That is fine while the bundle
 * it was taken from is still the live one, and quietly destructive after a
 * deploy: merged over the new content it puts every old value back, including
 * every array nobody touched, and saving then commits the lot. The save's own
 * staleness check does not catch it -- that checks the file has not moved
 * under this page, and after a reload it has not; the stale part is the draft
 * being merged on top.
 *
 * So a draft records the difference instead. Merged over a newer base it
 * re-applies the edits and leaves everything else to whatever is current.
 *
 * `undefined` means "no change here". An array whose length changed goes
 * whole, because an insert or a delete moves every index after it and there
 * is nothing positional left to line up -- the one case still able to carry
 * old values over, and the case the admin is at least aware of making.
 */
function diffContent(base: unknown, next: unknown): unknown {
  if (base === next) return undefined;

  if (isPlainObject(base) && isPlainObject(next)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(next)) {
      const d = diffContent((base as Record<string, unknown>)[key], next[key]);
      if (d !== undefined) out[key] = d;
    }
    return Object.keys(out).length ? out : undefined;
  }

  if (Array.isArray(base) && Array.isArray(next)) {
    if (base.length !== next.length) return next;
    let touched = false;
    const out = next.map((item, i) => {
      const d = diffContent(base[i], item);
      if (d === undefined) return KEEP;
      touched = true;
      return d;
    });
    return touched ? out : undefined;
  }

  return next;
}

/**
 * Bring a saved draft's shape up to date before it is merged.
 *
 * A draft holds whatever shape the page had when it was written, and a field
 * the schema has since dropped is simply not rendered -- so writing that is
 * sitting right there in the draft reads as lost. The case study sections went
 * through exactly that: `cards` and `whyItMatteredMore` were folded into
 * `whyItMattered` as ordinary blocks, so a draft from before that carries its
 * cards and its closing paragraphs in fields nothing reads any more.
 *
 * Fold them back in, in the order they appeared on the page: the opening
 * prose, then the cards, then the rest.
 */
function migrateDraft(draft: unknown): unknown {
  if (!isPlainObject(draft)) return draft;
  const arcatext = (draft as Record<string, unknown>).arcatext;
  if (!isPlainObject(arcatext)) return draft;
  const features = (arcatext as Record<string, unknown>).features;
  if (!Array.isArray(features)) return draft;

  const migrated = features.map((raw) => {
    if (!isPlainObject(raw)) return raw;
    const f = { ...(raw as Record<string, unknown>) };
    if (!('cards' in f) && !('whyItMatteredMore' in f)) return f;

    const lead = Array.isArray(f.whyItMattered) ? f.whyItMattered : [];
    const cards = Array.isArray(f.cards) ? f.cards : [];
    const rest = Array.isArray(f.whyItMatteredMore) ? f.whyItMatteredMore : [];

    f.whyItMattered = [
      ...lead,
      ...cards.map((c) => {
        const card = isPlainObject(c) ? (c as Record<string, unknown>) : {};
        const icons = Array.isArray(card.icons) ? card.icons.join(', ') : String(card.icons ?? '');
        return { type: 'element', variant: 'card-logo', data: { icons, body: String(card.body ?? '') } };
      }),
      ...rest,
    ];
    delete f.cards;
    delete f.whyItMatteredMore;
    return f;
  });

  /* Section headings became the first block of each section's own list. A
     draft written before that has them nowhere in its own data -- the page
     used to print them -- so a section would come up untitled. Seed one from
     whatever that draft still carries the label in. */
  const shared = isPlainObject((arcatext as Record<string, unknown>).caseStudy)
    ? ((arcatext as Record<string, unknown>).caseStudy as Record<string, unknown>)
    : {};
  const SECTION_KEYS: [string, string][] = [
    ['whatItIs', 'whatItIsTitle'],
    ['whyItMattered', 'whyItMatteredTitle'],
    ['problem', 'problemTitle'],
    ['constraints', 'constraintsTitle'],
    ['keyDecision', 'keyDecisionTitle'],
    ['solution', 'solutionTitle'],
    ['tradeoff', 'tradeoffTitle'],
    ['validation', 'validationTitle'],
    ['impact', 'impactTitle'],
  ];
  const titled = migrated.map((raw) => {
    if (!isPlainObject(raw)) return raw;
    const f = { ...(raw as Record<string, unknown>) };
    const own = isPlainObject(f.headings) ? (f.headings as Record<string, unknown>) : {};
    for (const [field, key] of SECTION_KEYS) {
      const blocks = f[field];
      if (!Array.isArray(blocks)) continue;
      const first = blocks[0];
      if (isPlainObject(first) && (first as Record<string, unknown>).type === 'heading') continue;
      const text = String(own[key] ?? shared[key] ?? '');
      if (!text) continue;
      f[field] = [{ type: 'heading', style: 'sectionLabel', text }, ...blocks];
    }
    return f;
  });

  return {
    ...(draft as Record<string, unknown>),
    arcatext: { ...(arcatext as Record<string, unknown>), features: titled },
  };
}

/**
 * A save this browser made that the loaded bundle may not have caught up with.
 *
 * A save clears the draft, but the new build takes a minute to deploy and
 * GitHub Pages can serve the old page for up to ten minutes after that. A page
 * loaded in that window, with no draft, showed the content from before the
 * save, which reads as the save having thrown the work away. So the saved
 * content is kept here and stands in for the bundled content while the bundle
 * is one of the versions it replaced.
 *
 * `from` is the content the first save was made over; `chain` is the content
 * each save produced, in order (several saves from one page). The copy applies
 * while the bundle is `from` or an earlier link of the chain; once the bundle
 * is the last link it has caught up, and anything else means someone has
 * saved since -- either way the copy is dropped.
 */
interface SavedCopy {
  from: string;
  chain: string[];
  content: SiteContent;
}

function readSaved(): SavedCopy | null {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as SavedCopy;
    const behind = [saved.from, ...saved.chain.slice(0, -1)];
    if (saved.chain.length > 0 && behind.includes(__CONTENT_SHA__)) {
      return { ...saved, content: migrateDraft(saved.content) as SiteContent };
    }
    localStorage.removeItem(SAVED_KEY);
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * The stored draft: the edits, and the content they were made over.
 *
 * `base` is not used to decide anything -- a patch applies over whatever is
 * current, which is the point of it being a patch -- but it says, in the
 * stored file, which version an edit was made against.
 */
interface DraftFile {
  v: 2;
  base: string;
  patch: unknown;
}

/**
 * The draft's edits, ready to merge over the current content.
 *
 * A draft written before this was a patch is a whole copy of the page. It is
 * still read -- throwing it away would throw away unsaved work -- and it still
 * carries the old hazard of re-applying everything it holds, so it is also the
 * last of its kind: the next edit rewrites it as a patch.
 */
function readDraft(): unknown | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    const patch =
      isPlainObject(parsed) && (parsed as Partial<DraftFile>).v === 2
        ? (parsed as unknown as DraftFile).patch
        : parsed;
    return migrateDraft(patch);
  } catch {
    return null;
  }
}

export function ContentProvider({
  isAdmin: unlocked,
  children,
}: {
  isAdmin: boolean;
  children: ReactNode;
}) {
  /* Preview turns every editing affordance off without ending the admin
     session: `isAdmin` goes false for consumers, so the page renders exactly
     as a visitor's would, while the draft stays in memory and the bar that
     turns preview off reads `previewing` instead. */
  const [previewing, setPreviewingState] = useState(false);
  const isAdmin = unlocked && !previewing;
  /* Editing outlives preview: the point of preview is to read the page as a
     visitor would, and the thing most often wanted on reading it is to change
     a word. The furniture stays away; the caret does not. */
  const canEdit = unlocked;

  /* The content on GitHub as far as this browser knows: the bundled file, or
     a save of its own the bundle has not caught up with yet. `baseSha` is that
     content's blob SHA, which a save checks the branch against. */
  const [savedCopy] = useState(readSaved);
  const baseRef = useRef<SiteContent>(savedCopy?.content ?? (defaultContent as SiteContent));
  const baseShaRef = useRef<string>(savedCopy ? savedCopy.chain[savedCopy.chain.length - 1] : __CONTENT_SHA__);
  const savedRef = useRef<SavedCopy | null>(savedCopy);
  const [content, setContent] = useState<SiteContent>(() => {
    const draft = readDraft();
    return draft ? deepMerge(baseRef.current, draft) : baseRef.current;
  });
  const [dirty, setDirty] = useState<boolean>(() => readDraft() != null);
  const [token, setTokenState] = useState<string>(() => localStorage.getItem(TOKEN_KEY) ?? '');
  const [branch, setBranchState] = useState<string>(
    () => localStorage.getItem(BRANCH_KEY) ?? DEFAULT_BRANCH
  );
  const [saveState, setSaveState] = useState<SaveState>({ status: 'idle' });
  const [insertTool, setInsertToolState] = useState<InsertTool | null>(null);
  const [moveMode, setMoveMode] = useState(false);
  const [groupMode, setGroupMode] = useState(false);
  const [selection, setSelection] = useState<MoveSelection | null>(null);

  /* Admin actions change the layout around the reader: arming a tool opens an
     insertion line in every gap and stacks card rows into one column, and
     inserting, deleting or moving a block reflows what follows. Holding the
     scroll offset still lets everything on screen slide by whatever changed
     above it, so instead one element on screen is held where it is: before the
     change, `holdScroll` notes an editable field in view and its distance from
     the top of the window; after the commit, in a layout effect (pre-paint),
     the page is scrolled by however far that field moved. Browser scroll
     anchoring is off meanwhile so it does not make its own correction on top.

     `prefer` names the field to hold (the block above an insertion); otherwise
     the one nearest a third of the way down the window is used, skipping any
     `exclude`d paths (the blocks being removed or moved). `remap` renames the
     held path for the change -- an insertion above it shifts its index -- so it
     can be found again afterwards. The first hold of a batch wins: an insert
     and the tool disarming after it are one change, held by the insert. */
  const holdRef = useRef<{ path: string | null; top: number; y: number } | null>(null);
  const holdScroll = useCallback(
    (
      opts: {
        prefer?: string;
        exclude?: (path: string) => boolean;
        remap?: (path: string) => string;
      } = {}
    ) => {
      if (typeof window === 'undefined' || holdRef.current) return;
      const el = (opts.prefer && findField(opts.prefer)) || pickAnchor(opts.exclude);
      const path = el?.getAttribute('data-editable-path') ?? null;
      const hold = {
        path: path && opts.remap ? opts.remap(path) : path,
        top: el ? el.getBoundingClientRect().top : 0,
        y: window.scrollY,
      };
      holdRef.current = hold;
      const html = document.documentElement;
      html.style.overflowAnchor = 'none';
      /* A call that changes nothing never re-renders, so the hold would sit
         waiting and land on some later, unrelated render. */
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (holdRef.current !== hold) return;
          holdRef.current = null;
          html.style.overflowAnchor = '';
        })
      );
    },
    []
  );
  useLayoutEffect(() => {
    const hold = holdRef.current;
    if (!hold) return;
    holdRef.current = null;
    const html = document.documentElement;
    const prevBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto'; // restore instantly, not smoothly
    /* A correction that repeats unchanged is not converging -- the anchor is
       not moving with the page -- so it is dropped rather than applied every
       frame, which would walk the page away from where it started. */
    let lastMoved: number | null = null;
    let stuck = 0;
    const settle = () => {
      const el = hold.path ? findHeld(hold.path, hold.top) : null;
      if (el) {
        const moved = el.getBoundingClientRect().top - hold.top;
        if (Math.abs(moved) < 1) return;
        if (lastMoved !== null && Math.abs(moved - lastMoved) < 1 && ++stuck >= 2) return;
        lastMoved = moved;
        window.scrollBy(0, moved);
      } else if (window.scrollY !== hold.y) {
        window.scrollTo(0, hold.y);
      }
    };
    settle();
    // Kept in place against late reflows -- a wide block measuring its parent,
    // an image settling -- then scroll anchoring and smooth scrolling return.
    // Long enough to outlast a layout effect and the resize observer it arms;
    // a correction that stops converging is dropped by `settle` itself, so the
    // longer window costs nothing when the page is already still.
    let frame = 0;
    const tick = () => {
      settle();
      if (++frame < 24) {
        requestAnimationFrame(tick);
      } else {
        html.style.overflowAnchor = '';
        html.style.scrollBehavior = prevBehavior;
      }
    };
    requestAnimationFrame(tick);
  });
  /* Entering or leaving preview adds or removes every piece of admin furniture
     on the page -- delete crosses, insertion lines, a diagram's row and column
     controls -- so everything below the first of them shifts. Held like any
     other layout change, so the reader stays on the same line. */
  const setPreviewing = useCallback(
    (on: boolean) => {
      holdScroll();
      setPreviewingState(on);
    },
    [holdScroll]
  );

  /** Hold the view across a change to the lists at `paths`, anchoring outside them. */
  const requestScrollRestore = useCallback(
    (...paths: string[]) =>
      holdScroll({ exclude: (p) => paths.some((l) => p === l || p.startsWith(`${l}.`)) }),
    [holdScroll]
  );

  // Insert and Move are mutually exclusive modes; arming one exits the other.
  const setInsertTool = useCallback((tool: InsertTool | null) => {
    holdScroll();
    if (tool) {
      setMoveMode(false);
      setGroupMode(false);
      setSelection(null);
    }
    setInsertToolState(tool);
  }, [holdScroll]);

  const startMove = useCallback(() => {
    holdScroll();
    setInsertToolState(null);
    setGroupMode(false);
    setSelection(null);
    setMoveMode(true);
  }, [holdScroll]);

  const cancelMove = useCallback(() => {
    holdScroll();
    setMoveMode(false);
    setSelection(null);
  }, [holdScroll]);

  const startGroup = useCallback(() => {
    holdScroll();
    setInsertToolState(null);
    setMoveMode(false);
    setSelection(null);
    setGroupMode(true);
  }, [holdScroll]);

  const cancelGroup = useCallback(() => {
    holdScroll();
    setGroupMode(false);
    setSelection(null);
  }, [holdScroll]);

  const toggleSectionSelection = useCallback((id: string) => {
    setSelection((prev) => {
      if (prev?.domain === 'section') {
        const ids = prev.ids.includes(id)
          ? prev.ids.filter((x) => x !== id)
          : [...prev.ids, id];
        return ids.length ? { domain: 'section', ids } : null;
      }
      return { domain: 'section', ids: [id] };
    });
  }, []);

  const toggleBlockSelection = useCallback((path: string, index: number) => {
    setSelection((prev) => {
      // Block selection is constrained to a single list; selecting in a
      // different list starts a fresh selection there.
      if (prev?.domain === 'block' && prev.path === path) {
        const indices = prev.indices.includes(index)
          ? prev.indices.filter((x) => x !== index)
          : [...prev.indices, index];
        return indices.length ? { domain: 'block', path, indices } : null;
      }
      return { domain: 'block', path, indices: [index] };
    });
  }, []);

  const togglePartSelection = useCallback((prefix: string, key: string) => {
    setSelection((prev) => {
      // One group at a time: selecting in another starts a fresh selection.
      if (prev?.domain === 'part' && prev.prefix === prefix) {
        const keys = prev.keys.includes(key)
          ? prev.keys.filter((k) => k !== key)
          : [...prev.keys, key];
        return keys.length ? { domain: 'part', prefix, keys } : null;
      }
      return { domain: 'part', prefix, keys: [key] };
    });
  }, []);

  const persistDraft = useCallback((next: SiteContent) => {
    try {
      /* Against the content this page holds, not against the bundle: after a
         save from this page, that is what the next edit is a change to. */
      const patch = diffContent(baseRef.current, next);
      if (patch === undefined) {
        localStorage.removeItem(DRAFT_KEY);
      } else {
        const file: DraftFile = { v: 2, base: baseShaRef.current, patch };
        localStorage.setItem(DRAFT_KEY, JSON.stringify(file));
      }
    } catch {
      /* ignore quota errors */
    }
    setDirty(true);
    setSaveState({ status: 'idle' });
  }, []);

  const setText = useCallback(
    (path: string, value: string | number) => {
      setContent((prev) => {
        const current = getByPath(prev, path);
        if (current === value) return prev;
        const next = setByPath(prev, path, value);
        persistDraft(next);
        return next;
      });
    },
    [persistDraft]
  );

  const setValue = useCallback(
    (path: string, value: unknown) => {
      setContent((prev) => {
        const next = setByPath(prev, path, value);
        persistDraft(next);
        return next;
      });
    },
    [persistDraft]
  );

  const insertBlock = useCallback(
    (path: string, index: number, block: ProseBlock) => {
      /* The block above the new one stays put, so the new block opens where
         the line that was clicked sat; anything held further down is renamed
         by the insertion. */
      holdScroll({
        prefer: index > 0 ? `${path}.${index - 1}` : undefined,
        remap: (p) => shiftIndex(p, path, index, 1),
      });
      setContent((prev) => {
        const arr = getByPath(prev, path);
        const list = Array.isArray(arr) ? [...arr] : [];
        const at = Math.max(0, Math.min(index, list.length));
        list.splice(at, 0, block);
        const next = setByPath(prev, path, list);
        persistDraft(next);
        return next;
      });
    },
    [persistDraft, holdScroll]
  );

  const removeBlock = useCallback(
    (path: string, index: number) => {
      holdScroll({
        exclude: (p) => p === `${path}.${index}` || p.startsWith(`${path}.${index}.`),
        remap: (p) => shiftIndex(p, path, index + 1, -1),
      });
      setContent((prev) => {
        const arr = getByPath(prev, path);
        if (!Array.isArray(arr) || index < 0 || index >= arr.length) return prev;
        const list = [...arr];
        list.splice(index, 1);
        const next = setByPath(prev, path, list);
        persistDraft(next);
        return next;
      });
    },
    [persistDraft, holdScroll]
  );

  const toggleBlockStack = useCallback(
    (path: string, index: number) => {
      requestScrollRestore(path);
      setContent((prev) => {
        const arr = getByPath(prev, path);
        if (!Array.isArray(arr) || index < 0 || index >= arr.length) return prev;
        const block = arr[index];
        if (typeof block !== 'object' || block === null) return prev;
        const list = [...arr];
        list[index] = { ...(block as ProseBlock), stack: !(block as ProseBlock).stack };
        const next = setByPath(prev, path, list);
        persistDraft(next);
        return next;
      });
    },
    [persistDraft, requestScrollRestore]
  );

  const setBlockList = useCallback(
    (path: string, index: number, style: 'bullet' | 'number' | null) => {
      setContent((prev) => {
        const arr = getByPath(prev, path);
        if (!Array.isArray(arr) || index < 0 || index >= arr.length) return prev;
        const item = arr[index];
        const block =
          typeof item === 'string' ? { type: 'paragraph' as const, text: item } : { ...item };
        if (block.type !== 'paragraph') return prev;
        if (style) block.list = style;
        else delete block.list;
        const list = [...arr];
        list[index] = block;
        const next = setByPath(prev, path, list);
        persistDraft(next);
        return next;
      });
    },
    [persistDraft]
  );

  const cycleBlockList = useCallback(
    (path: string, index: number) => {
      holdScroll();
      setContent((prev) => {
        const arr = getByPath(prev, path);
        if (!Array.isArray(arr) || index < 0 || index >= arr.length) return prev;
        const item = arr[index];
        /* A legacy plain string becomes a block so it can carry the style;
           the text itself is untouched. */
        const block =
          typeof item === 'string' ? { type: 'paragraph' as const, text: item } : { ...item };
        if (block.type !== 'paragraph') return prev;
        const next = block.list === 'bullet' ? 'number' : block.list === 'number' ? undefined : 'bullet';
        if (next) block.list = next;
        else delete block.list;
        const list = [...arr];
        list[index] = block;
        const updated = setByPath(prev, path, list);
        persistDraft(updated);
        return updated;
      });
    },
    [persistDraft, holdScroll]
  );

  const duplicateItem = useCallback(
    (path: string, index: number) => {
      requestScrollRestore(path);
      setContent((prev) => {
        const arr = getByPath(prev, path);
        if (!Array.isArray(arr) || index < 0 || index >= arr.length) return prev;
        const copy = JSON.parse(JSON.stringify(arr[index]));
        const next = setByPath(prev, path, renumberList([...arr, copy]));
        persistDraft(next);
        return next;
      });
    },
    [persistDraft, requestScrollRestore]
  );

  const moveItem = useCallback(
    (path: string, index: number, delta: number) => {
      requestScrollRestore(path);
      setContent((prev) => {
        const arr = getByPath(prev, path);
        if (!Array.isArray(arr)) return prev;
        const j = index + delta;
        if (index < 0 || index >= arr.length || j < 0 || j >= arr.length) return prev;
        const list = [...arr];
        [list[index], list[j]] = [list[j], list[index]];
        const next = setByPath(prev, path, renumberList(list));
        persistDraft(next);
        return next;
      });
    },
    [persistDraft, requestScrollRestore]
  );

  const removeItem = useCallback(
    (path: string, index: number) => {
      requestScrollRestore(path);
      setContent((prev) => {
        const arr = getByPath(prev, path);
        if (!Array.isArray(arr) || index < 0 || index >= arr.length) return prev;
        const list = [...arr];
        list.splice(index, 1);
        const next = setByPath(prev, path, renumberList(list));
        persistDraft(next);
        return next;
      });
    },
    [persistDraft, requestScrollRestore]
  );

  const moveSectionsTo = useCallback(
    (pageKey: string, naturalIds: string[], targetGap: number) => {
      if (selection?.domain !== 'section') return;
      const ids = selection.ids;
      requestScrollRestore();
      setContent((prev) => {
        const orderPath = `${pageKey}.sectionOrder`;
        const stored = getByPath(prev, orderPath) as string[] | undefined;
        // Current rendered order: stored ids that still exist, then any new ones.
        const current =
          stored && stored.length
            ? [...stored.filter((id) => naturalIds.includes(id)), ...naturalIds.filter((id) => !stored.includes(id))]
            : naturalIds;
        const removedBefore = current.slice(0, targetGap).filter((id) => ids.includes(id)).length;
        const moving = current.filter((id) => ids.includes(id)); // preserve relative order
        const remaining = current.filter((id) => !ids.includes(id));
        const at = Math.max(0, Math.min(targetGap - removedBefore, remaining.length));
        const nextOrder = [...remaining.slice(0, at), ...moving, ...remaining.slice(at)];
        const next = setByPath(prev, orderPath, nextOrder);
        persistDraft(next);
        return next;
      });
      cancelMove();
    },
    [selection, persistDraft, cancelMove, requestScrollRestore]
  );

  const moveBlocksTo = useCallback(
    (targetPath: string, targetGap: number) => {
      if (selection?.domain !== 'block') return;
      const { path: sourcePath, indices } = selection;
      if (!canMoveBlocks(sourcePath, indices, targetPath)) return;
      requestScrollRestore(sourcePath, targetPath);
      setContent((prev) => {
        const arr = getByPath(prev, sourcePath);
        if (!Array.isArray(arr)) return prev;
        const sorted = [...indices].sort((a, b) => a - b);
        const moving = sorted.map((i) => arr[i]); // preserve top-to-bottom order
        const remaining = arr.filter((_, i) => !sorted.includes(i));

        if (sourcePath === targetPath) {
          const removedBefore = sorted.filter((i) => i < targetGap).length;
          const at = Math.max(0, Math.min(targetGap - removedBefore, remaining.length));
          const nextArr = [...remaining.slice(0, at), ...moving, ...remaining.slice(at)];
          const next = setByPath(prev, targetPath, nextArr);
          persistDraft(next);
          return next;
        }

        /* Across lists (into or out of a grid cell): take the blocks out, then
           put them in. A target nested inside the source list -- a cell of a
           grid further down it -- is renamed by the blocks taken out above it,
           so its index is shifted to match before it is written. */
        let next = setByPath(prev, sourcePath, remaining);
        let target = targetPath;
        if (targetPath.startsWith(`${sourcePath}.`)) {
          const rest = targetPath.slice(sourcePath.length + 1).split('.');
          const k = Number(rest[0]);
          rest[0] = String(k - sorted.filter((i) => i < k).length);
          target = `${sourcePath}.${rest.join('.')}`;
        }
        const dst = getByPath(next, target);
        const list = Array.isArray(dst) ? [...dst] : [];
        list.splice(Math.max(0, Math.min(targetGap, list.length)), 0, ...moving);
        next = setByPath(next, target, list);
        persistDraft(next);
        return next;
      });
      cancelMove();
    },
    [selection, persistDraft, cancelMove, requestScrollRestore]
  );

  /**
   * Reorder a seam group's own parts. The stored order is a list of the
   * children's source positions; anything the source has since added is kept
   * in place at the end, the same rule `moveSectionsTo` follows for sections.
   */
  const movePartsTo = useCallback(
    (prefix: string, naturalKeys: string[], targetGap: number) => {
      if (selection?.domain !== 'part' || selection.prefix !== prefix) return;
      const keys = selection.keys;
      requestScrollRestore();
      setContent((prev) => {
        const orderPath = `${prefix}.order`;
        const stored = getByPath(prev, orderPath) as string[] | undefined;
        const current =
          stored && stored.length
            ? [
                ...stored.filter((k) => naturalKeys.includes(k)),
                ...naturalKeys.filter((k) => !stored.includes(k)),
              ]
            : naturalKeys;
        const removedBefore = current.slice(0, targetGap).filter((k) => keys.includes(k)).length;
        const moving = current.filter((k) => keys.includes(k)); // keep relative order
        const remaining = current.filter((k) => !keys.includes(k));
        const at = Math.max(0, Math.min(targetGap - removedBefore, remaining.length));
        const next = setByPath(prev, orderPath, [
          ...remaining.slice(0, at),
          ...moving,
          ...remaining.slice(at),
        ]);
        persistDraft(next);
        return next;
      });
      cancelMove();
    },
    [selection, persistDraft, cancelMove, requestScrollRestore]
  );

  /* Hidden rather than deleted: the part is markup, not content, so there is
     nothing to throw away and everything to gain from being able to put it
     back. Move mode lists what a group is hiding. */
  const setPartHidden = useCallback(
    (prefix: string, key: string, hidden: boolean) => {
      requestScrollRestore();
      setContent((prev) => {
        const path = `${prefix}.hidden`;
        const raw = getByPath(prev, path);
        const list = Array.isArray(raw) ? (raw as string[]) : [];
        if (hidden === list.includes(key)) return prev;
        const nextList = hidden ? [...list, key] : list.filter((k) => k !== key);
        const next = setByPath(prev, path, nextList);
        persistDraft(next);
        return next;
      });
    },
    [persistDraft, requestScrollRestore]
  );

  /* A deep copy, so a duplicate and its original share nothing: editing one
     must never reach into the other, and a saved group has to survive the
     blocks it was taken from being changed or deleted. */
  const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

  /** The selected blocks, in page order, or null when the selection is not blocks. */
  const selectedBlocks = useCallback((): { path: string; indices: number[] } | null => {
    if (selection?.domain !== 'block' || selection.indices.length === 0) return null;
    return { path: selection.path, indices: [...selection.indices].sort((a, b) => a - b) };
  }, [selection]);

  /* Placed directly under the last of them rather than at the end of the
     list: a duplicate you then have to hunt for is barely a duplicate, and
     the thing being copied is a run that reads in order. */
  const duplicateSelection = useCallback(() => {
    const picked = selectedBlocks();
    if (!picked) return;
    const { path, indices } = picked;
    requestScrollRestore(path);
    setContent((prev) => {
      const arr = getByPath(prev, path);
      if (!Array.isArray(arr)) return prev;
      const copies = indices.map((i) => clone(arr[i] as ProseItem));
      const at = Math.min(arr.length, indices[indices.length - 1] + 1);
      const list = [...arr];
      list.splice(at, 0, ...copies);
      const next = setByPath(prev, path, list);
      persistDraft(next);
      return next;
    });
    setSelection(null);
  }, [selectedBlocks, persistDraft, requestScrollRestore]);

  const saveSelectionAsGroup = useCallback(
    (name: string) => {
      const picked = selectedBlocks();
      const label = name.trim();
      if (!picked || !label) return;
      const { path, indices } = picked;
      setContent((prev) => {
        const arr = getByPath(prev, path);
        if (!Array.isArray(arr)) return prev;
        const group: BlockGroup = {
          id: `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
          name: label,
          blocks: indices.map((i) => clone(arr[i] as ProseItem)),
        };
        const existing = Array.isArray(prev.blockGroups) ? prev.blockGroups : [];
        const next = setByPath(prev, 'blockGroups', [...existing, group]);
        persistDraft(next);
        return next;
      });
      setSelection(null);
    },
    [selectedBlocks, persistDraft]
  );

  const deleteBlockGroup = useCallback(
    (id: string) => {
      setContent((prev) => {
        const existing = Array.isArray(prev.blockGroups) ? prev.blockGroups : [];
        if (!existing.some((g) => g.id === id)) return prev;
        const next = setByPath(prev, 'blockGroups', existing.filter((g) => g.id !== id));
        persistDraft(next);
        return next;
      });
    },
    [persistDraft]
  );

  /* Copies again on the way in, so placing one group twice gives two runs
     that drift apart as they are edited rather than one shared by reference. */
  const insertGroup = useCallback(
    (path: string, index: number, id: string) => {
      requestScrollRestore(path);
      setContent((prev) => {
        const group = (prev.blockGroups ?? []).find((g) => g.id === id);
        if (!group || group.blocks.length === 0) return prev;
        const arr = getByPath(prev, path);
        const list = Array.isArray(arr) ? [...arr] : [];
        const at = Math.max(0, Math.min(index, list.length));
        list.splice(at, 0, ...group.blocks.map((b) => clone(b as ProseItem)));
        const next = setByPath(prev, path, list);
        persistDraft(next);
        return next;
      });
    },
    [persistDraft, requestScrollRestore]
  );

  const setToken = useCallback((value: string) => {
    setTokenState(value);
    try {
      if (value) localStorage.setItem(TOKEN_KEY, value);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const setBranch = useCallback((value: string) => {
    const next = value.trim() || DEFAULT_BRANCH;
    setBranchState(next);
    try {
      localStorage.setItem(BRANCH_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const discardChanges = useCallback(() => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    setContent(baseRef.current);
    setDirty(false);
    setSaveState({ status: 'idle' });
    setInsertTool(null);
    setMoveMode(false);
    setSelection(null);
  }, [setInsertTool]);

  const save = useCallback(async () => {
    if (!token) {
      setSaveState({ status: 'error', message: 'Enter a GitHub token first.' });
      return;
    }
    setSaveState({ status: 'saving' });
    const apiUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${CONTENT_PATH}`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };

    try {
      const json = `${JSON.stringify(content, null, 2)}\n`;

      // Read the file's current blob SHA, bypassing any HTTP cache so we never
      // send a stale SHA — GitHub rejects those with a 409 "…does not match…".
      const fetchSha = async (): Promise<string | undefined> => {
        const getRes = await fetch(
          `${apiUrl}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`,
          { headers, cache: 'no-store' }
        );
        if (getRes.ok) {
          const data = (await getRes.json()) as { sha?: string };
          return data.sha;
        }
        if (getRes.status === 404) return undefined; // file doesn't exist yet
        throw new Error(`Could not read existing file (${getRes.status}).`);
      };

      const commit = (sha: string | undefined) =>
        fetch(apiUrl, {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            message: 'Update site content via admin mode',
            content: utf8ToBase64(json),
            branch,
            sha,
          }),
        });

      // Refuse a stale write rather than force one through.
      //
      // A save sends the WHOLE content file, built from what this page loaded.
      // If the file on the branch has moved since this bundle was built, the
      // fields edited elsewhere in the meantime are still at their old values
      // here, and saving reverts every one of them. That is not a conflict to
      // retry past -- retrying is precisely what overwrites the newer work --
      // so the save stops and asks for a reload.
      const currentSha = await fetchSha();
      if (currentSha && currentSha !== baseShaRef.current) {
        throw new Error(
          'This page was loaded before the content changed on GitHub, so saving ' +
            'would revert those changes. Reload the page, then redo this edit. ' +
            '(Your unsaved edits are kept in this browser until you Discard.)'
        );
      }

      // A 409 now means the file moved between that check and the PUT, which
      // is the same hazard a moment later -- so it also stops rather than
      // retrying over the top of it.
      const putRes = await commit(currentSha);

      if (!putRes.ok) {
        let detail = `${putRes.status}`;
        try {
          const err = (await putRes.json()) as { message?: string };
          if (err.message) detail = err.message;
        } catch {
          /* ignore */
        }
        if (putRes.status === 401 || putRes.status === 403) {
          detail = 'Authentication failed — check the token has "Contents: write" on this repo.';
        } else if (putRes.status === 409) {
          detail = 'The file changed while saving — reload the page and redo this edit.';
        }
        throw new Error(detail);
      }

      /* This page now holds what is on the branch, so a further save from it
         is not stale; and the content is kept until the live build has it. */
      let newSha: string | undefined;
      try {
        newSha = ((await putRes.json()) as { content?: { sha?: string } }).content?.sha;
      } catch {
        /* ignore */
      }
      baseRef.current = content;
      if (newSha) {
        const prev = savedRef.current;
        const saved: SavedCopy = {
          from: prev?.from ?? __CONTENT_SHA__,
          chain: [...(prev?.chain ?? []), newSha],
          content,
        };
        savedRef.current = saved;
        baseShaRef.current = newSha;
        try {
          localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
        } catch {
          /* ignore quota errors */
        }
      }
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      setDirty(false);
      setSaveState({
        status: 'success',
        message: `Committed to ${branch}. The live site updates on the next build.`,
      });
    } catch (e) {
      setSaveState({
        status: 'error',
        message: e instanceof Error ? e.message : 'Save failed.',
      });
    }
  }, [token, branch, content]);

  const uploadAsset = useCallback(
    async (file: File): Promise<string> => {
      if (!token) throw new Error('Enter a GitHub token first.');
      const fileName = safeAssetName(file.name);
      const repoPath = `public/uploads/${fileName}`;
      const buffer = new Uint8Array(await file.arrayBuffer());
      const apiUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${repoPath}`;
      const res = await fetch(apiUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: JSON.stringify({
          message: `Upload image ${fileName} via admin mode`,
          content: bytesToBase64(buffer),
          branch,
        }),
      });
      if (!res.ok) {
        let detail = `${res.status}`;
        try {
          const err = (await res.json()) as { message?: string };
          if (err.message) detail = err.message;
        } catch {
          /* ignore */
        }
        throw new Error(detail);
      }
      // Served from the site root once the build copies public/ into the bundle.
      return `/uploads/${fileName}`;
    },
    [token, branch]
  );

  const value = useMemo<ContentContextValue>(
    () => ({
      content,
      isAdmin,
      canEdit,
      previewing,
      setPreviewing,
      dirty,
      token,
      branch,
      saveState,
      insertTool,
      setInsertTool,
      moveMode,
      groupMode,
      selection,
      startMove,
      cancelMove,
      startGroup,
      cancelGroup,
      duplicateSelection,
      saveSelectionAsGroup,
      deleteBlockGroup,
      insertGroup,
      toggleSectionSelection,
      toggleBlockSelection,
      togglePartSelection,
      moveSectionsTo,
      moveBlocksTo,
      movePartsTo,
      setPartHidden,
      setText,
      setValue,
      insertBlock,
      removeBlock,
      toggleBlockStack,
      cycleBlockList,
      setBlockList,
      duplicateItem,
      moveItem,
      removeItem,
      setToken,
      setBranch,
      save,
      discardChanges,
      uploadAsset,
    }),
    [content, isAdmin, canEdit, previewing, setPreviewing, dirty, token, branch, saveState, insertTool, setInsertTool, moveMode, groupMode, selection, startMove, cancelMove, startGroup, cancelGroup, duplicateSelection, saveSelectionAsGroup, deleteBlockGroup, insertGroup, toggleSectionSelection, toggleBlockSelection, togglePartSelection, moveSectionsTo, moveBlocksTo, movePartsTo, setPartHidden, setText, insertBlock, removeBlock, toggleBlockStack, cycleBlockList, setBlockList, duplicateItem, moveItem, removeItem, setToken, setBranch, save, discardChanges, uploadAsset]
  );

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

export function useContent(): ContentContextValue {
  const ctx = useContext(ContentContext);
  if (!ctx) {
    throw new Error('useContent must be used within a ContentProvider');
  }
  return ctx;
}

// Re-exported so the admin bar can show the user where edits land.
export const ADMIN_TARGET = { owner: REPO_OWNER, repo: REPO_NAME, path: CONTENT_PATH };
