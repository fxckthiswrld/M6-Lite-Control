import React from 'react';
import { Check, CircleAlert, Info, LoaderCircle } from 'lucide-react';

import { Separator } from './components/ui/separator';
import { cn } from './lib/utils';

// Building blocks shared by the shadcn studios (Lighting Effect, Key Range):
// the column shell, the dividers that follow the studio grid, notices and the
// status line of the card footer.

// A device message is read by its wording: the renderer reports failures and
// confirmations as plain sentences.
const FAILED =
  /error|failed|not connected|cannot|can't|could not|unable|timed out|timeout|unavailable|did not|invalid|mismatch|differs|blocked|unknown|must|absent|in development|not supported|select one or more|select a switch|enter a whole number|choose a speed|restoration/i;
const DONE = /applied|verified|running|turned off|is on\b|read from keyboard|exported|imported/i;

function statusTone(text) {
  if (!text) return 'idle';
  if (FAILED.test(text)) return 'error';
  if (DONE.test(text)) return 'ok';
  return 'info';
}

function StudioColumn({ title, actions, className, children }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-4 px-4 py-5 min-[1100px]:px-5', className)}>
      <div className="flex min-h-5 items-center justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{title}</span>
        {actions}
      </div>
      {children}
    </div>
  );
}

// A divider that follows the studio grid: vertical while the columns sit side
// by side, horizontal once they stack. className places both halves.
function ColumnGap({ at, className }) {
  return (
    <div className="contents">
      <Separator
        orientation="vertical"
        className={cn('hidden', at === 'wide' ? 'min-[1100px]:block' : 'min-[760px]:block', className)}
      />
      <Separator
        className={cn('col-span-full', at === 'wide' ? 'min-[1100px]:hidden' : 'min-[760px]:hidden', className)}
      />
    </div>
  );
}

function Notice({ children }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-background/50 px-3 py-2 text-xs leading-5 text-muted-foreground">
      <Info className="mt-px h-3.5 w-3.5 flex-none" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function StudioStatus({ busy, status }) {
  const tone = busy ? 'busy' : statusTone(status);
  return (
    <div role="status" aria-live="polite" className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted-foreground">
      {tone === 'busy' && <LoaderCircle className="h-3.5 w-3.5 flex-none animate-spin" aria-hidden="true" />}
      {tone === 'ok' && <Check className="h-3.5 w-3.5 flex-none text-foreground" aria-hidden="true" />}
      {tone === 'error' && <CircleAlert className="h-3.5 w-3.5 flex-none text-foreground" aria-hidden="true" />}
      {tone === 'info' && <Info className="h-3.5 w-3.5 flex-none" aria-hidden="true" />}
      <span
        className={cn(
          'truncate',
          tone === 'error' && 'text-foreground underline decoration-foreground/40 underline-offset-4'
        )}
      >
        {busy ? 'Writing to the keyboard…' : status}
      </span>
    </div>
  );
}

export { ColumnGap, Notice, StudioColumn, StudioStatus, statusTone };
