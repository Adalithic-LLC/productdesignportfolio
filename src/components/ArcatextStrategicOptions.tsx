import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Editable } from '@/content/Editable';
import { ItemGroup } from '@/content/EditableBlocks';
import { useContent } from '@/content/ContentContext';
import { FullBleed } from '@/components/FullBleed';

/**
 * The five strategic options, as one card each.
 *
 * They were five narrow columns, which put the pros and cons of an option in
 * a measure of about four words and set them in the same grey bullets, so
 * nothing could be read across and nothing told the two apart. A card per
 * option gives each one the width of the page, splits it in two down the
 * middle, and colours the halves -- what the option gives on the left, what it
 * costs on the right -- so the shape of an option is legible before any of it
 * is read.
 *
 * All of the content is here and nothing is behind an interaction: a case
 * study is read once, usually scrolled, and anything folded away is not read
 * at all.
 */

const BASE = 'arcatext.strategy.options';

interface Option {
  n: string;
  title: string;
  desc: string;
  pros: string[];
  cons: string[];
}

/** One side of a card: the wins, or the costs. */
function Side({
  base,
  items,
  labelPath,
  kind,
}: {
  base: string;
  items: string[];
  labelPath: string;
  kind: 'pro' | 'con';
}) {
  const pro = kind === 'pro';
  return (
    <div
      className={cn(
        'rounded-xl border p-4 sm:p-5',
        pro
          ? 'border-accent/25 bg-accent/[0.05]'
          : 'border-[hsl(var(--mark-yellow)/0.3)] bg-[hsl(var(--mark-yellow)/0.06)]'
      )}
    >
      <div className="mb-3 flex items-center gap-2">
        <span
          className={cn(
            'flex h-5 w-5 items-center justify-center rounded-full',
            pro ? 'bg-accent/15 text-accent' : 'bg-[hsl(var(--mark-yellow)/0.18)]'
          )}
          style={pro ? undefined : { color: 'hsl(var(--mark-yellow))' }}
        >
          {pro ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
        </span>
        <Editable
          as="span"
          path={labelPath}
          className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
        />
        <span className="ml-auto text-[11px] tabular-nums text-muted-foreground/60">
          {items.length}
        </span>
      </div>
      <ItemGroup as="ul" path={base} className="space-y-2">
        {items.map((_, i) => (
          <li key={i} className="flex gap-2.5 text-sm leading-snug">
            <span
              aria-hidden
              className={cn('mt-[0.45rem] h-1 w-1 shrink-0 rounded-full', pro && 'bg-accent/70')}
              style={pro ? undefined : { background: 'hsl(var(--mark-yellow) / 0.75)' }}
            />
            <Editable as="span" multiline path={`${base}.${i}`} className="text-foreground/85" />
          </li>
        ))}
      </ItemGroup>
    </div>
  );
}

export function ArcatextStrategicOptions() {
  const { content } = useContent();
  const data = (
    content as { arcatext?: { strategy?: { options?: { items?: Option[] } } } }
  ).arcatext?.strategy?.options;
  const items = data?.items ?? [];
  if (!items.length) return null;

  /* Two options to a row, and inside each the gives and the costs stacked.
     One option per row across the page left each half a short, wide column
     that ran a one-line bullet across two thirds of the screen; stacking them
     gives both a sane measure, and halving the card's width puts two options
     in view at once, which is how a set of options is read -- against each
     other. */
  return (
    <FullBleed className="not-prose grid gap-4 lg:grid-cols-2">
      {items.map((opt, i) => (
        <article
          key={i}
          className="flex h-full flex-col rounded-2xl border border-border/60 bg-card/40 p-5 sm:p-6"
        >
          {/* The option itself: the number keeps the five in order at a
              glance, and the one-line description says what it is before the
              trade-off below says what it is like. */}
          <header className="mb-4 flex items-start gap-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-sm font-semibold tabular-nums text-primary">
              <Editable as="span" path={`${BASE}.items.${i}.n`} />
            </span>
            <div className="min-w-0 flex-1">
              <Editable
                as="h4"
                path={`${BASE}.items.${i}.title`}
                className="text-base font-semibold tracking-tight sm:text-lg"
              />
              <Editable
                as="p"
                multiline
                path={`${BASE}.items.${i}.desc`}
                className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground"
              />
            </div>
          </header>

          <div className="grid items-start gap-3">
            <Side
              base={`${BASE}.items.${i}.pros`}
              items={opt.pros ?? []}
              labelPath={`${BASE}.prosLabel`}
              kind="pro"
            />
            <Side
              base={`${BASE}.items.${i}.cons`}
              items={opt.cons ?? []}
              labelPath={`${BASE}.consLabel`}
              kind="con"
            />
          </div>
        </article>
      ))}
    </FullBleed>
  );
}
