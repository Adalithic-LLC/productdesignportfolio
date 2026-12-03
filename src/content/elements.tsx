import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CSSProperties, ElementType, ReactNode } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Editable } from './Editable';
import { BlockSlot } from './EditableBlocks';
import { EditableImage } from './EditableImage';
import { useContent } from './ContentContext';
import { ArcatextStrategicOptions } from '@/components/ArcatextStrategicOptions';
import { useFullBleed } from '@/lib/useFullBleed';
import { Mark } from '@/components/BrandMark';
import RewordOptionScreen, { OPTION_SCREENS, type OptionScreen } from '@/components/RewordOptionScreen';
import { PromptArchitecture } from '@/components/PromptArchitecture';
import { CardQuotesButton, QuoteLinkElement, QuoteNotesElement } from '@/components/QuoteBoard';
import { MARK_KEYS } from '@/lib/brandMarks';
import { cn } from '@/lib/utils';
import type { ProseBlock, ProseItem } from './proseBlocks';

/**
 * Registry of insertable "UI element" variations (card designs, callouts, …).
 *
 * Each element renders from a flat `data` map of editable fields. When given a
 * `path` (a live block in the content store) the fields are editable via
 * <Editable>; with `path: null` they render static text from `data` — used for
 * the admin palette's hover preview. New elements are stored as block objects
 * `{ type:'element', variant, data }` in any seam array, so they can be inserted
 * anywhere on the page alongside paragraphs and headings.
 */

type FieldTag = 'span' | 'p' | 'div' | 'h3' | 'h4';
interface ElementCtx {
  path: string | null;
  data: Record<string, string>;
}
interface FieldProps {
  field: string;
  as?: FieldTag;
  className?: string;
  multiline?: boolean;
}
export interface ElementDef {
  id: string;
  label: string;
  group: string;
  /* Brings its own picture. A case study runs the blocks above its first media
     element beside the section figure and the rest full width, so the figure
     stops travelling once a block carries its own. */
  media?: boolean;
  defaultData: Record<string, string>;
  body: (ctx: ElementCtx) => ReactNode;
}

/** Build a field renderer: editable when a path is set, static text otherwise. */
function makeField(ctx: ElementCtx) {
  return function F({ field, as = 'span', className, multiline = false }: FieldProps) {
    const value = ctx.data[field] ?? '';
    if (ctx.path) return <EditableField ctx={ctx} field={field} as={as} className={className} multiline={multiline} />;
    /* An emptied field is a removed one: nothing drawn, and no empty line
       left where it was. In admin it stays reachable -- see EditableField. */
    if (!value.trim()) return null;
    const Tag = as as ElementType;
    return <Tag className={className}>{value}</Tag>;
  };
}

/**
 * A live element field. Split out of `makeField` because it needs a hook:
 * cleared text has to keep its slot in admin -- that empty box is the only
 * way back to a field once it is emptied -- while a visitor sees nothing at
 * all, which is what makes clearing a field the way to remove it.
 */
function EditableField({
  ctx,
  field,
  as,
  className,
  multiline,
}: FieldProps & { ctx: ElementCtx }) {
  const { isAdmin } = useContent();
  const value = ctx.data[field] ?? '';
  if (!isAdmin && !value.trim()) return null;
  return (
    <Editable
      as={as}
      path={`${ctx.path}.data.${field}`}
      className={className}
      multiline={multiline}
    />
  );
}

/**
 * Room inside a card for anything its own fields do not cover: another
 * paragraph, a heading, a picture, a whole card.
 *
 * Every element has one, at the foot of its content and inside its padding,
 * so a note added to a card reads as part of the card rather than as
 * something sitting under it. Created on first insert, so a card that never
 * uses it carries no key and renders nothing extra.
 *
 * `prose={false}`: the type inside a card is the card's, a step down from the
 * page's body text, so the slot leaves it to whatever it is dropped into.
 */
function ElementSlot({ ctx, className }: { ctx: ElementCtx; className?: string }) {
  if (!ctx.path) return null;
  return (
    <BlockSlot prose={false} path={`${ctx.path}.inside`} className={cn('my-0 mt-4', className)} />
  );
}

/**
 * A card headed by one or more logos.
 *
 * The marks are stored as a comma-separated list of keys in a single `icons`
 * field, because element data is a flat string map. That field is not much use
 * as prose, so it is surfaced only in admin, as a small hint line naming the
 * keys that are available -- a visitor sees the marks alone.
 */
function LogoCard({ ctx }: { ctx: ElementCtx }) {
  const { isAdmin } = useContent();
  const keys = (ctx.data.icons ?? '')
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  /* Both optional, and both shown in admin even when empty: an empty slot is
     the only way to reach the field and fill it, and clearing the text is how
     one is removed again. A visitor sees only what has been filled in. */
  const title = ctx.data.title ?? '';
  const image = ctx.data.image ?? '';
  const markText = ctx.data.markText ?? '';

  return (
    <div className="flex h-full flex-col gap-4 rounded-xl border border-border/50 bg-card/60 p-5">
      {/* Marks row: logos, and a typed one beside them for anything with no
          logo to borrow -- "NMT", say. Set at the icons' own 24px so a
          wordmark lines up with the glyphs on the other cards rather than
          sitting a size below them. */}
      <div className="flex min-h-6 items-center gap-3">
        {keys.map((name) => (
          <Mark key={name} name={name} />
        ))}
        {(markText || (ctx.path && isAdmin)) &&
          (ctx.path ? (
            <Editable
              as="span"
              path={`${ctx.path}.data.markText`}
              className={`text-2xl font-semibold leading-6 text-foreground/70 ${
                isAdmin ? 'inline-block min-h-6 min-w-10' : ''
              }`}
            />
          ) : (
            <span className="text-2xl font-semibold leading-6 text-foreground/70">{markText}</span>
          ))}
      </div>

      {(image || (ctx.path && isAdmin)) && (
        <div className="overflow-hidden rounded-lg border border-border/50 bg-muted/40">
          {ctx.path ? (
            <EditableImage
              path={`${ctx.path}.data.image`}
              altPath={`${ctx.path}.data.imageAlt`}
              className="block h-auto w-full"
              wrapperClassName="block w-full min-h-24"
            />
          ) : (
            image && <img src={image} alt="" className="block h-auto w-full" />
          )}
        </div>
      )}

      {(title || (ctx.path && isAdmin)) &&
        (ctx.path ? (
          <Editable
            as="h4"
            path={`${ctx.path}.data.title`}
            className={`text-base font-semibold leading-snug text-foreground ${
              isAdmin ? 'min-h-6' : ''
            }`}
          />
        ) : (
          <h4 className="text-base font-semibold leading-snug text-foreground">{title}</h4>
        ))}
      {/* Rendered directly rather than through `makeField`: that builds a
          component during render, which remounts the field on every keystroke
          and drops the caret. */}
      {ctx.path ? (
        <Editable
          as="p"
          path={`${ctx.path}.data.body`}
          multiline
          className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground"
        />
      ) : (
        <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
          {ctx.data.body ?? ''}
        </p>
      )}
      <ElementSlot ctx={ctx} />
      {ctx.path && isAdmin && (
        <p className="mt-auto text-left text-xs text-muted-foreground/70">
          <span className="font-medium">Logos:</span>{' '}
          <Editable as="span" path={`${ctx.path}.data.icons`} />
          <span className="ml-1 opacity-60">
            — one or more of {MARK_KEYS.join(', ')}; anything else goes in the text mark beside them
          </span>
        </p>
      )}
    </div>
  );
}

/**
 * A card of nothing but text, at whatever size suits what it is carrying.
 *
 * The size is picked in admin from a fixed scale rather than typed, because
 * the classes have to be literal strings for Tailwind to see them, and because
 * a scale is the point: one of six steps, not an arbitrary pixel value that
 * puts the card off the site's type ramp. A visitor gets the text alone.
 *
 * Six steps rather than a size field also means the card covers both jobs it
 * keeps being asked to do -- a small aside, and a line of copy set large
 * enough to lead a section.
 */
const TEXT_CARD_SIZES = {
  xs: { label: 'XS', className: 'text-xs leading-relaxed' },
  sm: { label: 'S', className: 'text-sm leading-relaxed' },
  base: { label: 'M', className: 'text-base leading-relaxed' },
  lg: { label: 'L', className: 'text-lg leading-relaxed' },
  xl: { label: 'XL', className: 'text-xl leading-snug' },
  '2xl': { label: '2XL', className: 'text-2xl leading-snug' },
} as const;

type TextCardSize = keyof typeof TEXT_CARD_SIZES;

const textCardSize = (value: string | undefined): TextCardSize =>
  value && value in TEXT_CARD_SIZES ? (value as TextCardSize) : 'sm';

function TextCard({ ctx }: { ctx: ElementCtx }) {
  const { isAdmin, setText } = useContent();
  const size = textCardSize(ctx.data.size);
  const body = cn(
    'whitespace-pre-line text-muted-foreground',
    TEXT_CARD_SIZES[size].className
  );

  return (
    <div className="rounded-2xl bg-muted/40 p-6 lg:p-8">
      {/* Rendered directly rather than through `makeField`: that builds a
          component during render, which remounts the field on every keystroke
          and drops the caret. */}
      {ctx.path ? (
        <Editable as="p" path={`${ctx.path}.data.body`} multiline className={body} />
      ) : (
        <p className={body}>{ctx.data.body ?? ''}</p>
      )}
      <ElementSlot ctx={ctx} />
      {ctx.path && isAdmin && (
        <div contentEditable={false} className="mt-4 flex items-center gap-1">
          <span className="mr-1 text-[10px] uppercase tracking-wider text-muted-foreground/60">
            Size
          </span>
          {(Object.keys(TEXT_CARD_SIZES) as TextCardSize[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setText(`${ctx.path}.data.size`, key);
              }}
              className={cn(
                'rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition',
                key === size
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border/70 text-muted-foreground hover:border-foreground/40 hover:text-foreground'
              )}
            >
              {TEXT_CARD_SIZES[key].label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Blank vertical space, with the height editable in admin.
 *
 * Invisible by definition, which makes it unreachable: a block with no height
 * and no ink cannot be clicked to edit, select or delete. So in admin it draws
 * itself as a dashed guide labelled with its height, and a visitor gets the
 * gap alone.
 */
function Spacer({ ctx }: { ctx: ElementCtx }) {
  const { isAdmin } = useContent();
  /* Clamped: the height is typed, and a stray keystroke should not push the
     rest of the page off the bottom of the screen. */
  const height = Math.min(400, Math.max(0, Number(ctx.data.height) || 0));

  if (!isAdmin) return <div style={{ height }} aria-hidden="true" />;

  return (
    <div
      className="relative flex items-center justify-center rounded border border-dashed border-primary/30 bg-primary/5"
      style={{ height: Math.max(height, 24) }}
    >
      <span className="text-[10px] tracking-wide text-muted-foreground/70">
        <span className="uppercase">Spacer</span>{' '}
        {ctx.path ? (
          <Editable
            as="span"
            path={`${ctx.path}.data.height`}
            className="mx-0.5 inline-block min-w-4 normal-case text-foreground/70"
          />
        ) : (
          <span className="mx-0.5">{height}</span>
        )}
        px
      </span>
    </div>
  );
}

/**
 * A grid of free cells, each taking any blocks -- a stat tile, a card, a
 * paragraph, a picture -- so a row of cards can break where the author wants
 * rather than where a spacer forces it.
 *
 * Rows and columns are two numbers in the element's data; each cell is a block
 * list at `cells.r<row>c<col>`, created on first insert. Lowering either number
 * hides the cells past it without deleting them, so raising it again brings
 * their content back. The columns are the desktop layout: below lg the grid
 * runs two across at most, and one on a phone.
 *
 * A visitor sees only the filled cells' content in their places; in admin an
 * empty cell draws as a dashed frame, since that frame is where a block goes.
 */
function GridElement({ ctx }: { ctx: ElementCtx }) {
  const { content, isAdmin, insertTool, moveMode, setText } = useContent();
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const rows = clamp(Number(ctx.data.rows) || 1, 1, 12);
  const cols = clamp(Number(ctx.data.cols) || 3, 1, 6);
  const armed = isAdmin && (!!insertTool || moveMode);

  /* A grid either sits in the column the rest of the page reads down, or
     breaks out to the width of the window. Wide suits a board of many
     columns; the column suits anything read as part of the prose. */
  const full = String(ctx.data.width ?? 'content') === 'full';

  const bleed = useFullBleed(full);

  const block = ctx.path ? (lookup(content, ctx.path) as ProseBlock | undefined) : undefined;
  const cells = block?.cells ?? {};

  return (
    <div
      ref={bleed.ref}
      style={bleed.style}
      data-wide
      className={full ? 'full-bleed pr-4 sm:pr-6 lg:pr-8' : undefined}
    >
      {/* In admin the grid gets a label strip of its own: its delete button
          sits top right, which is otherwise exactly where the last cell's card
          keeps its own. */}
      {ctx.path && isAdmin && (
        <div className="mb-2 flex h-6 items-center text-[10px] uppercase tracking-wide text-muted-foreground/70">
          Grid · {rows} × {cols}
        </div>
      )}
      <div
        className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(var(--grid-sm),minmax(0,1fr))] lg:grid-cols-[repeat(var(--grid-lg),minmax(0,1fr))]"
        style={{ '--grid-sm': Math.min(cols, 2), '--grid-lg': cols } as CSSProperties}
      >
        {Array.from({ length: rows * cols }, (_, n) => {
          const key = `r${Math.floor(n / cols) + 1}c${(n % cols) + 1}`;
          const filled = (cells[key] ?? []).length > 0;
          if (!ctx.path || (isAdmin && !filled && !armed)) {
            return (
              <div
                key={key}
                className="flex min-h-24 items-center justify-center rounded-xl border border-dashed border-primary/30 bg-primary/5 p-4 text-center text-[10px] uppercase tracking-wide text-muted-foreground/70"
              >
                {ctx.path ? `Cell ${key} — pick an element, then click + here` : `Cell ${key}`}
              </div>
            );
          }
          /* The last block in a cell grows to the cell's height, so cards side
             by side end level whatever their text; in admin that card sits
             inside a wrapper (`data-block`), which passes the height on. */
          return (
            <div
              key={key}
              /* Marked so a sequenced region can raise each cell on its own --
                 the hero does, once its copy has finished typing. The value is
                 the display the cell goes back to, since raising it means
                 taking it out of the page and putting it back. */
              data-rise="flex"
              className={`flex flex-col ${armed ? 'rounded-xl border border-dashed border-primary/30 p-2' : ''}`}
            >
              <BlockSlot
                prose={false}
                path={`${ctx.path}.cells.${key}`}
                className="my-0 flex flex-1 flex-col [&>*:last-child]:flex-1 [&>[data-block]]:flex [&>[data-block]]:flex-col [&>[data-block]>*:first-child]:flex-1"
              />
            </div>
          );
        })}
      </div>
      {ctx.path && isAdmin && (
        /* A div, not a p: the case study sets every paragraph in it at
           reading size, which would blow this hint up to body text. */
        <div className="mt-3 text-xs text-muted-foreground/70">
          <span className="font-medium">Rows:</span>{' '}
          <Editable as="span" path={`${ctx.path}.data.rows`} className="inline-block min-w-3" />
          <span className="ml-3 font-medium">Columns:</span>{' '}
          <Editable as="span" path={`${ctx.path}.data.cols`} className="inline-block min-w-3" />
          <span className="ml-3 font-medium">Width:</span>{' '}
          <button
            type="button"
            onClick={() => setText(`${ctx.path}.data.width`, full ? 'content' : 'full')}
            className="rounded border border-border/70 px-1.5 py-0.5 text-[11px] font-medium transition hover:border-primary/60 hover:text-foreground"
          >
            {full ? 'Full page' : 'Content column'}
          </button>
          <span className="ml-2 opacity-60">
            — up to 12 rows and 6 columns; to fill a cell, pick an element and click + inside it, or
            select blocks in Move mode and move them in
          </span>
        </div>
      )}
    </div>
  );
}

/** Resolve a nested value out of the content store using a dot path. */
function lookup(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc == null || typeof acc !== 'object') return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

/**
 * A still of one Arcatext option screen with a caption under it.
 *
 * The screen itself is a fixed render keyed by name rather than an uploaded
 * image, so it stays in step with the app's colors and labels; only the
 * caption is content. An unrecognised name falls back to the first screen so
 * a typo in admin never blanks the card.
 */
function ScreenCard({ ctx }: { ctx: ElementCtx }) {
  const { isAdmin } = useContent();
  const name = (ctx.data.screen ?? '').trim().toLowerCase() as OptionScreen;
  const screen = OPTION_SCREENS.includes(name) ? name : OPTION_SCREENS[0];

  return (
    <figure className="flex h-full flex-col items-center gap-5">
      <RewordOptionScreen screen={screen} scale={0.68} />
      {/* Rendered directly rather than through `makeField`: that builds a
          component during render, which drops the caret on every keystroke. */}
      <figcaption className="w-full">
        {/* Room for more than the one line this card defines: a heading over
            the text, a note under it, another element entirely. Both slots
            render nothing until something is put in them. */}
        {ctx.path && <BlockSlot prose={false} path={`${ctx.path}.above`} className="mb-4 mt-0" />}
        {ctx.path ? (
          <Editable
            as="p"
            path={`${ctx.path}.data.caption`}
            multiline
            className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground"
          />
        ) : (
          <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
            {ctx.data.caption ?? ''}
          </p>
        )}
        {ctx.path && <BlockSlot prose={false} path={`${ctx.path}.below`} className="mb-0 mt-4" />}
        {ctx.path && isAdmin && (
          <p className="mt-2 text-xs text-muted-foreground/70">
            <span className="font-medium">Screen:</span>{' '}
            <Editable as="span" path={`${ctx.path}.data.screen`} />
            <span className="ml-1 opacity-60">— one of {OPTION_SCREENS.join(', ')}</span>
          </p>
        )}
      </figcaption>
    </figure>
  );
}

/**
 * A grid of pictures shown one column at a time, with arrows between columns.
 *
 * The grid is addressed by cell -- `img_r2c1` is row 2 of column 1 -- so rows
 * and columns are just two numbers in the element's data: raise either and the
 * new empty cells appear as upload frames in admin, ready to fill. That keeps
 * a flat string map, which is all an element gets, able to describe a grid of
 * any size.
 *
 * A visitor pages only through columns that have something in them, so a
 * column added but not yet filled is not a blank slide in the sequence; in
 * admin every column is reachable, since an empty one is how a picture gets
 * added to it.
 */
function PagedGallery({ ctx }: { ctx: ElementCtx }) {
  const { isAdmin } = useContent();
  const [col, setCol] = useState(0);
  /* The picture opened full size, or null. Not open in admin: there a click
     on a picture is how it gets replaced. */
  const [zoom, setZoom] = useState<{ src: string; caption: string } | null>(null);

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const rows = clamp(Number(ctx.data.rows) || 2, 1, 8);
  const cols = clamp(Number(ctx.data.cols) || 2, 1, 12);
  const cell = (r: number, c: number) => `r${r + 1}c${c + 1}`;

  const filled = (c: number) =>
    Array.from({ length: rows }, (_, r) => ctx.data[`img_${cell(r, c)}`]).some(Boolean);
  const pages = Array.from({ length: cols }, (_, c) => c).filter((c) => isAdmin || filled(c));
  if (pages.length === 0) return null;

  /* Clamped rather than stored: lowering the column count while a later one is
     open would otherwise leave the view on a column that no longer exists. */
  const at = clamp(col, 0, pages.length - 1);
  const current = pages[at];
  const go = (d: 1 | -1) => setCol(clamp(at + d, 0, pages.length - 1));

  return (
    <figure className="relative">
      <div className="flex flex-col gap-5">
        {Array.from({ length: rows }, (_, r) => {
          const key = cell(r, current);
          const src = ctx.data[`img_${key}`] ?? '';
          const caption = ctx.data[`cap_${key}`] ?? '';
          if (!src && !isAdmin) return null;
          return (
            <div key={key}>
              {/* The frame keeps a height while empty so the shape of the
                  gallery reads before anything is in it -- in the palette
                  preview, and in a column just added. */}
              {/* The same glow the case study cards carry, so a picture that
                  opens looks like the other things on the site that do. */}
              <div
                className={`overflow-hidden rounded-xl border border-border/50 bg-muted/40 transition-shadow duration-300 ${
                  src ? '' : 'min-h-40'
                } ${src && !isAdmin ? 'hover:shadow-[0_0_18px_8px_rgba(13,95,254,0.25)]' : ''}`}
              >
                {ctx.path && isAdmin ? (
                  <EditableImage
                    path={`${ctx.path}.data.img_${key}`}
                    altPath={`${ctx.path}.data.alt_${key}`}
                    className="block h-auto w-full"
                    wrapperClassName="block w-full min-h-40"
                  />
                ) : (
                  src && (
                    <button
                      type="button"
                      onClick={() => setZoom({ src, caption })}
                      aria-label="Open this picture full size"
                      className="block w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <img src={src} alt={ctx.data[`alt_${key}`] ?? ''} className="block h-auto w-full" />
                    </button>
                  )
                )}
              </div>
              {(caption || (ctx.path && isAdmin)) &&
                (ctx.path ? (
                  <Editable
                    as="figcaption"
                    path={`${ctx.path}.data.cap_${key}`}
                    multiline
                    className={`mt-3 text-sm leading-relaxed text-muted-foreground ${
                      isAdmin ? 'min-h-5' : ''
                    }`}
                  />
                ) : (
                  <figcaption className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {caption}
                  </figcaption>
                ))}
            </div>
          );
        })}
      </div>

      {pages.length > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <GalleryArrow side="left" onClick={() => go(-1)} disabled={at === 0} />
          <span className="font-mono text-xs text-muted-foreground">
            {at + 1} / {pages.length}
          </span>
          <GalleryArrow side="right" onClick={() => go(1)} disabled={at === pages.length - 1} />
        </div>
      )}

      {zoom && <Lightbox {...zoom} onClose={() => setZoom(null)} />}

      {ctx.path && isAdmin && (
        <p className="mt-3 text-xs text-muted-foreground/70">
          <span className="font-medium">Rows:</span>{' '}
          <Editable as="span" path={`${ctx.path}.data.rows`} className="inline-block min-w-3" />
          <span className="ml-3 font-medium">Columns:</span>{' '}
          <Editable as="span" path={`${ctx.path}.data.cols`} className="inline-block min-w-3" />
          <span className="ml-2 opacity-60">— raise either to add empty cells to fill</span>
        </p>
      )}
    </figure>
  );
}

/**
 * One picture, opened over the page.
 *
 * Rendered into `document.body` rather than in place: the gallery can sit in a
 * sticky column, and an overlay inside one inherits its stacking order -- the
 * page's own sticky header would cover it.
 */
function Lightbox({
  src,
  caption,
  onClose,
}: {
  src: string;
  caption: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    /* The page behind must not scroll under the overlay. */
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={caption || 'Picture'}
      onClick={onClose}
      className="fixed inset-0 z-[80] flex cursor-zoom-out flex-col items-center justify-center gap-4 bg-background/90 p-6 backdrop-blur-sm sm:p-10"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full border border-border/60 bg-background/80 text-foreground transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-5 w-5" />
      </button>
      {/* The picture keeps its own click, so only the surround closes. */}
      <img
        src={src}
        alt={caption}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[82vh] max-w-full cursor-default rounded-xl object-contain shadow-2xl"
      />
      {caption && (
        <p
          onClick={(e) => e.stopPropagation()}
          className="max-w-2xl cursor-default text-center text-sm leading-relaxed text-muted-foreground"
        >
          {caption}
        </p>
      )}
    </div>,
    document.body,
  );
}

function GalleryArrow({
  side,
  onClick,
  disabled,
}: {
  side: 'left' | 'right';
  onClick: () => void;
  disabled: boolean;
}) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === 'left' ? 'Previous column' : 'Next column'}
      className="flex h-9 w-9 items-center justify-center rounded-full border border-border/60 bg-background/90 text-foreground shadow-sm transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30"
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}

export const ELEMENTS: ElementDef[] = [
  {
    id: 'card-logo',
    label: 'Card — logos & text',
    group: 'Cards',
    defaultData: {
      icons: 'google, apple',
      markText: '',
      title: '',
      image: '',
      imageAlt: '',
      body: 'What this product does, and why it falls short.',
    },
    body: (ctx) => <LogoCard ctx={ctx} />,
  },
  {
    id: 'screen-reword',
    label: 'Screen — Reword option',
    group: 'Cards',
    media: true,
    defaultData: {
      screen: 'gender',
      caption: 'What this screen shows, and why it sits here.',
    },
    body: (ctx) => <ScreenCard ctx={ctx} />,
  },
  {
    id: 'card-basic',
    label: 'Card — title & text',
    group: 'Cards',
    defaultData: { title: 'Card title', desc: 'Supporting detail for this card.' },
    body: (ctx) => {
      const F = makeField(ctx);
      return (
        <div className="rounded-2xl bg-muted/40 p-6 lg:p-8">
          <F field="title" as="h4" className="font-semibold mb-2 text-balance" />
          <F field="desc" as="p" multiline className="text-sm text-muted-foreground leading-relaxed" />
          <ElementSlot ctx={ctx} />
        </div>
      );
    },
  },
  {
    id: 'card-text',
    label: 'Card — text only',
    group: 'Cards',
    defaultData: {
      body: 'A short note that stands on its own, with no heading above it.',
      size: 'sm',
    },
    body: (ctx) => <TextCard ctx={ctx} />,
  },
  {
    id: 'card-numbered',
    label: 'Card — numbered',
    group: 'Cards',
    defaultData: { num: '01', title: 'Numbered card', desc: 'Supporting detail for this card.' },
    body: (ctx) => {
      const F = makeField(ctx);
      return (
        <div className="rounded-2xl bg-muted/40 p-6 lg:p-8">
          {/* The card's own controls sit on the number's line, in the corner,
              rather than in the body between the finding and the response. */}
          <div className="flex items-start justify-between gap-3">
            <F field="num" as="span" className="text-sm font-mono text-primary/70" />
            <CardQuotesButton path={ctx.path} />
          </div>
          <F field="title" as="h3" className="text-lg lg:text-xl font-semibold mt-2 mb-3" />
          <F field="desc" as="p" multiline className="text-sm text-muted-foreground leading-relaxed" />
          <ElementSlot ctx={ctx} />
        </div>
      );
    },
  },
  {
    id: 'card-highlight',
    label: 'Card — highlight',
    group: 'Cards',
    defaultData: { title: 'Highlight card', desc: 'An idea worth emphasizing.' },
    body: (ctx) => {
      const F = makeField(ctx);
      return (
        <div className="rounded-2xl bg-gradient-to-br from-primary/10 to-primary/[0.03] p-6 lg:p-8">
          <F field="title" as="h4" className="font-semibold mb-2 text-balance" />
          <F field="desc" as="p" multiline className="text-sm text-muted-foreground leading-relaxed" />
          <ElementSlot ctx={ctx} />
        </div>
      );
    },
  },
  {
    id: 'card-flow',
    label: 'Card — flow',
    group: 'Cards',
    defaultData: { title: 'Flow name', num: '01', flow: 'Input → Process → Output', desc: 'How this flow works.' },
    body: (ctx) => {
      const F = makeField(ctx);
      return (
        <div className="rounded-2xl bg-muted/40 p-6 lg:p-8 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <F field="title" as="h3" className="text-lg font-semibold" />
            <F field="num" as="span" className="text-xs font-mono text-muted-foreground shrink-0" />
          </div>
          <F
            field="flow"
            as="p"
            className="inline-block self-start px-3 py-1.5 rounded-lg bg-primary/10 text-primary border border-primary/20 text-sm font-medium font-mono"
          />
          <F field="desc" as="p" multiline className="text-sm text-muted-foreground leading-relaxed" />
          <ElementSlot ctx={ctx} className="mt-0" />
        </div>
      );
    },
  },
  {
    id: 'stat-tile',
    label: 'Stat tile',
    group: 'Cards',
    defaultData: { value: '100%', label: 'What this metric measures.' },
    body: (ctx) => {
      const F = makeField(ctx);
      return (
        <div className="rounded-2xl bg-gradient-to-br from-primary/10 to-primary/[0.03] p-6">
          <F field="value" as="div" className="text-3xl sm:text-4xl font-bold gradient-text mb-2" />
          <F field="label" as="div" multiline className="text-sm text-muted-foreground leading-relaxed" />
          <ElementSlot ctx={ctx} />
        </div>
      );
    },
  },
  {
    id: 'checklist-point',
    label: 'Checklist point',
    group: 'Cards',
    defaultData: { text: 'A concrete outcome or highlight.' },
    body: (ctx) => {
      const F = makeField(ctx);
      return (
        <div className="flex gap-4 rounded-2xl bg-muted/40 p-6">
          <div className="w-7 h-7 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
            <Check className="w-4 h-4 text-primary" />
          </div>
          <div className="flex-1">
            <F field="text" as="p" multiline className="text-sm sm:text-base text-foreground/85 leading-relaxed" />
            <ElementSlot ctx={ctx} />
          </div>
        </div>
      );
    },
  },
  {
    id: 'case-study',
    label: 'Case-study link',
    group: 'Cards',
    defaultData: { eyebrow: 'Case 01', title: 'Case study title', question: 'The question this study explores.' },
    body: (ctx) => {
      const F = makeField(ctx);
      return (
        <div className="rounded-2xl bg-muted/40 p-6 lg:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <F field="eyebrow" as="span" className="text-xs font-mono text-primary/70" />
              <F field="title" as="h4" className="text-lg lg:text-xl font-semibold mt-2 mb-3" />
              <F field="question" as="p" multiline className="text-sm text-muted-foreground leading-relaxed italic" />
              <ElementSlot ctx={ctx} />
            </div>
            <ArrowRight className="w-5 h-5 text-muted-foreground shrink-0 mt-1" />
          </div>
        </div>
      );
    },
  },
  {
    id: 'callout',
    label: 'Callout',
    group: 'Callouts',
    defaultData: { eyebrow: 'The opportunity', text: 'A bold statement that frames the work.' },
    body: (ctx) => {
      const F = makeField(ctx);
      return (
        <div className="rounded-2xl bg-primary/10 p-8">
          <F field="eyebrow" as="p" className="text-xs uppercase tracking-[0.2em] text-primary mb-3" />
          <F field="text" as="p" multiline className="text-xl sm:text-2xl font-semibold text-balance leading-snug" />
          <ElementSlot ctx={ctx} />
        </div>
      );
    },
  },
  {
    /* The rule the case study pages set between sections -- same token, same
       weight -- so one dropped inside a section matches the ones around it.
       Not in the "Cards" group, so a run of them is never gridded; a divider
       is always full width. */
    id: 'divider',
    label: 'Divider line',
    group: 'Layout',
    defaultData: {},
    body: () => <div className="my-2 border-t border-border/40" aria-hidden="true" />,
  },
  {
    /* A grid of pictures paged a column at a time. Not in "Cards", so a run
       of them is never gridded; it does its own paging. */
    id: 'gallery-paged',
    label: 'Gallery — paged columns',
    group: 'Layout',
    media: true,
    defaultData: { rows: '2', cols: '2' },
    body: (ctx) => <PagedGallery ctx={ctx} />,
  },
  {
    /* The Arcatext page's modular prompt diagram, insertable into a case
       study. It is interactive and two-column, so it carries `data-wide` to
       claim the same breakout past the reading measure that a row of cards
       gets -- a reading-width column would squeeze it to nothing. */
    id: 'prompt-system',
    label: 'Modular prompt diagram',
    group: 'Layout',
    media: true,
    defaultData: {},
    body: () => (
      <div data-wide>
        <PromptArchitecture />
      </div>
    ),
  },
  {
    /* Not in "Cards": a grid lays out its own cells, and a run of grids
       should stack, not be gridded again. */
    id: 'grid',
    label: 'Grid — rows & columns',
    group: 'Layout',
    defaultData: { cols: '3', rows: '1' },
    body: (ctx) => <GridElement ctx={ctx} />,
  },
  {
    /* Not in "Cards": it lays out its own five cards and a run of them would
       never be gridded. Its content lives at `arcatext.strategy.options`,
       which is too large and too nested to sit in a block's `data`. */
    id: 'strategy-options',
    label: 'Strategic options',
    group: 'Layout',
    defaultData: {},
    body: () => <ArcatextStrategicOptions />,
  },
  {
    id: 'spacer',
    label: 'Spacer',
    group: 'Layout',
    defaultData: { height: '32' },
    body: (ctx) => <Spacer ctx={ctx} />,
  },
  {
    /* Not in "Cards": it is a control that belongs inside a card, not a card
       of its own, so a run of them must never be gridded. Its one field is
       the cluster to open, left empty so it works the card out for itself. */
    id: 'quotes-link',
    label: 'Quotes button',
    group: 'Callouts',
    defaultData: { cluster: '' },
    body: (ctx) => <QuoteLinkElement path={ctx.path} data={ctx.data} />,
  },
  {
    /* Chosen notes from the board, on the card. Not in "Cards" for the same
       reason as the button: it belongs inside a card. */
    id: 'quotes-notes',
    label: 'Quotes — chosen notes',
    group: 'Callouts',
    defaultData: { cluster: '', notes: '' },
    body: (ctx) => <QuoteNotesElement path={ctx.path} data={ctx.data} />,
  },
  {
    id: 'quote',
    label: 'Quote',
    group: 'Callouts',
    defaultData: { text: 'A memorable quote that captures the insight.' },
    body: (ctx) => {
      const F = makeField(ctx);
      return (
        <figure className="max-w-3xl">
          <blockquote className="text-2xl sm:text-3xl font-semibold leading-snug text-balance">
            <F field="text" as="span" multiline />
          </blockquote>
          <ElementSlot ctx={ctx} />
        </figure>
      );
    },
  },
];

export function getElement(variant: string): ElementDef | undefined {
  return ELEMENTS.find((e) => e.id === variant);
}

/** True for a block that brings its own picture (see `ElementDef.media`). */
export function isMediaBlock(item: ProseItem): boolean {
  return (
    typeof item === 'object' &&
    item !== null &&
    item.type === 'element' &&
    !!getElement(item.variant ?? '')?.media
  );
}

/**
 * A fresh element block (with default sample data) for the given variant.
 *
 * Cards arrive stacked. A run of them is laid out as a row, which is right
 * for a set of short cards and wrong for everything else -- and the line you
 * click to place one runs the full width of the column and previews a
 * full-width card, so landing in a three-up row beside the last one is the
 * page doing something other than what it just showed you. The row is still
 * one click away, per card, from the control beside its delete cross.
 */
export function makeElementBlock(variant: string): ProseBlock {
  const def = getElement(variant);
  const block: ProseBlock = { type: 'element', variant, data: { ...(def?.defaultData ?? {}) } };
  if (def?.group === 'Cards') block.stack = true;
  return block;
}

/** Live (editable) render of an element block at its content path. */
export function ElementView({ path, block }: { path: string; block: ProseBlock }) {
  const def = block.variant ? getElement(block.variant) : undefined;
  if (!def) return null;
  return <>{def.body({ path, data: block.data ?? def.defaultData })}</>;
}

/** Static render of an element variant with its sample data (palette preview). */
export function ElementPreview({ variant }: { variant: string }) {
  const def = getElement(variant);
  if (!def) return null;
  return <>{def.body({ path: null, data: def.defaultData })}</>;
}
