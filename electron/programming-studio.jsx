import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Ban,
  Calculator,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsDown,
  ChevronsUp,
  CircleOff,
  ClipboardPaste,
  Copy,
  House,
  Keyboard,
  Layers,
  Monitor,
  Music,
  Play,
  Power,
  Redo2,
  Repeat,
  RotateCcw,
  Save,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  Timer,
  Undo2,
  Volume1,
  Volume2,
  VolumeX,
  Zap
} from 'lucide-react';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Card } from './components/ui/card';
import { Input } from './components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText
} from './components/ui/input-group';
import { Separator } from './components/ui/separator';
import { Switch } from './components/ui/switch';
import { Notice, StudioStatus } from './studio-kit';
import { cn } from './lib/utils';

// Programming page, built from shadcn/ui components and laid out like the
// reference editors: a header with Back, Cancel and Confirm, a card for the
// keys picked on the board, and a card with the choices of the action. The home
// level lists the actions; each one opens the same kind of editor.
//
// The page is a view. renderer.js owns the selection and every device write:
// Confirm fills the selects the legacy buttons read and presses one of them
// (ui-bridge.js wires the two together), so nothing reaches the keyboard by a
// second path.

const MODE = { 0: 'Standard', 1: 'Macro', 2: 'Media', 3: 'FN / Layer', 4: 'DKS', 5: 'Snap Tap', 6: 'SOCD / AD Cancel' };

// Device id, label, and the part of the mouse glyph the action lights.
const MOUSE_ACTIONS = [
  ['left-button', 'Left click', 'left'],
  ['right-button', 'Right click', 'right'],
  ['middle-button', 'Middle click', 'middle'],
  ['wheel-up', 'Scroll up', 'wheel-up'],
  ['wheel-down', 'Scroll down', 'wheel-down'],
  ['up', 'Move up', 'up'],
  ['down', 'Move down', 'down'],
  ['left', 'Move left', 'left'],
  ['right', 'Move right', 'right']
];
// The button byte of a mouse remap.
const MOUSE_BUTTON = { 'left-button': 1, 'right-button': 2, 'middle-button': 4 };
const HOTKEY_INTERVAL = 23; // the interval the keyboard stores for HotKey
const DKS_INTERVAL = [10, 100];

const SECTIONS = [
  ['remap', 'Remap', 'Make a key send another key or a mouse button', ArrowLeftRight],
  ['layer', 'FN / Layer', 'Hold a key to reach FN1, FN2 or FN3', Layers],
  ['media', 'Media', 'Volume, playback and system actions', Music],
  ['dks', 'Dynamic Keystroke', 'Repeat a target while the key is held', Repeat],
  ['release', 'Instant Release', 'Two keys pressed together keep the deeper or the latest press', Zap],
  ['hotkey', 'HotKey', 'Repeat a Standard key every 23 ms while it is held', Timer],
  ['enabled', 'Key on / off', 'Disable a key, or reset it to Standard', Power]
];

const MEDIA_ICONS = {
  VOL_MUTE: VolumeX,
  VOL_UP: Volume2,
  VOL_DOWN: Volume1,
  PLAY: Play,
  PLAY_PREVIOUS: SkipBack,
  PLAY_NEXT: SkipForward,
  COMPUTER: Monitor,
  CALC: Calculator,
  MAIN_PAGE: House,
  WWW_BACK: Undo2,
  WWW_FORWARD: Redo2,
  SAVE: Save,
  COPY: Copy,
  PASTE: ClipboardPaste,
  CUT: Scissors,
  REDO: Redo2,
  CANCEL: Ban,
  NULL: CircleOff
};

/* ------------------------------------------------------------------- model -- */

const keyOf = (model, id) => model.keys.find(key => key.id === id) || null;
// A keyboard target is a cell of the full-size key table, which the bridge lists.
const targetOf = (model, id) => model.targets?.find(target => target.id === id) || null;
const nameOf = (model, id) => keyOf(model, id)?.label ?? targetOf(model, id)?.name ?? String(id);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The cell of the key table a remapped key sends, or null when it sends itself.
// A switch of this board at (r, c) stores the cell (r + 1, c).
function remapTarget(key) {
  const m = key?.modify;
  if (!m || m.type !== 0) return null;
  const [row, col] = key.id.split(':').map(Number);
  return m.row === row + 1 && m.col === col ? null : `key:${m.row}:${m.col}`;
}

// The other key of an Instant Release pair.
function partnerOf(key) {
  return key?.partner && key.partner.row > 0 ? `${key.partner.row - 1}:${key.partner.col}` : null;
}

function mediaIdOf(model, key) {
  if (!key?.media) return null;
  return model.mediaActions.find(action => action.index === key.media.index && action.data === key.media.data)?.id ?? null;
}

// A DKS target as the device names it: a key, "mouse:" plus an action, or off.
function dksTargetOf(key) {
  if (key?.mode !== 4 || !key.dks) return 'off';
  if (key.dks.type === 1) return key.dks.mouse ? `mouse:${key.dks.mouse}` : 'unknown';
  return key.dks.row > 0 ? `${key.dks.row - 1}:${key.dks.col}` : 'unknown';
}

function mouseActionOf(button) {
  return Object.keys(MOUSE_BUTTON).find(id => MOUSE_BUTTON[id] === button) ?? null;
}

function targetName(model, target) {
  if (!target || target === 'off') return 'nothing';
  if (target === 'unknown') return 'an unknown action';
  if (target.startsWith('mouse:')) {
    return (MOUSE_ACTIONS.find(([id]) => id === target.slice(6))?.[1] ?? 'A mouse action').toLowerCase();
  }
  return nameOf(model, target);
}

function currentRemap(key) {
  if (key?.modify?.type === 1) return { kind: 'mouse', action: mouseActionOf(key.modify.button) };
  const target = remapTarget(key);
  return target ? { kind: 'key', id: target } : { kind: 'standard' };
}

function currentLayer(key) {
  return key?.mode === 3 && [0, 1, 2].includes(key.layer) ? key.layer : 'standard';
}

function currentMedia(model, key) {
  return key?.mode === 2 ? mediaIdOf(model, key) ?? 'unknown' : 'standard';
}

function currentDks(key) {
  return { target: dksTargetOf(key), interval: key?.dks?.interval ?? 20 };
}

function currentRelease(key) {
  const partner = key && (key.mode === 5 || key.mode === 6) ? partnerOf(key) : null;
  return partner ? { second: partner, mode: key.mode } : null;
}

// What a key does now, for the line under its caps.
function nowText(model, key) {
  if (!key) return '';
  let text = MODE[key.mode];
  if (key.mode === 0) {
    const target = remapTarget(key);
    if (key.modify?.type === 1) text += ` · sends ${targetName(model, key.modify.button ? `mouse:${mouseActionOf(key.modify.button)}` : 'mouse:unknown')}`;
    else if (target) text += ` · sends ${nameOf(model, target)}`;
  } else if (key.mode === 2) {
    const action = model.mediaActions.find(item => item.id === mediaIdOf(model, key));
    text += ` · ${action?.label ?? 'an unknown action'}`;
  } else if (key.mode === 3) text += ` · FN${key.layer + 1}`;
  else if (key.mode === 4) text += ` · ${targetName(model, dksTargetOf(key))} · ${key.dks?.interval ?? 20} ms`;
  else if (key.mode === 5 || key.mode === 6) text += ` · with ${partnerOf(key) ? nameOf(model, partnerOf(key)) : 'no key'}`;
  if (key.hotKey) text += ' · HotKey on';
  if (key.locked) text += ' · key disabled';
  return text;
}

// The state of one section for a key, as the home tiles sum it up.
function sectionState(model, id, key) {
  if (!key) return { text: 'Select a key', on: false };
  const other = { text: MODE[key.mode], on: false };
  const foreign =
    key.mode !== 0 &&
    !((id === 'layer' && key.mode === 3) ||
      (id === 'media' && key.mode === 2) ||
      (id === 'dks' && key.mode === 4) ||
      (id === 'release' && (key.mode === 5 || key.mode === 6)));
  switch (id) {
    case 'remap': {
      if (foreign) return other;
      const target = remapTarget(key);
      if (target) return { text: `→ ${nameOf(model, target)}`, on: true };
      return key.modify?.type === 1 ? { text: 'Mouse', on: true } : { text: 'Standard', on: false };
    }
    case 'layer':
      if (foreign) return other;
      return key.mode === 3 ? { text: `FN${key.layer + 1}`, on: true } : { text: 'Standard', on: false };
    case 'media': {
      if (foreign) return other;
      const action = model.mediaActions.find(item => item.id === mediaIdOf(model, key));
      return key.mode === 2 ? { text: action?.label ?? 'Unknown action', on: true } : { text: 'Standard', on: false };
    }
    case 'dks':
      if (foreign) return other;
      return key.mode === 4 ? { text: `→ ${targetName(model, dksTargetOf(key))}`, on: true } : { text: 'Off', on: false };
    case 'release':
      if (foreign) return other;
      return key.mode === 5 || key.mode === 6
        ? { text: `${MODE[key.mode]} · ${partnerOf(key) ? nameOf(model, partnerOf(key)) : 'no key'}`, on: true }
        : { text: 'Off', on: false };
    case 'hotkey':
      if (foreign) return other;
      return { text: key.hotKey ? 'On' : 'Off', on: !!key.hotKey };
    default:
      return { text: key.locked ? 'Disabled' : 'Enabled', on: !!key.locked };
  }
}

// The keys of the grid in the order of the board. A label that is on the board
// twice gets the side it sits on.
function keyTiles(model, query) {
  const seen = new Map();
  for (const key of model.keys) seen.set(key.label, (seen.get(key.label) || 0) + 1);
  const wanted = query.trim().toLowerCase();
  return model.keys
    .filter(key => !wanted || key.label.toLowerCase().includes(wanted))
    .map(key => {
      const side = seen.get(key.label) > 1 ? (Number(key.id.split(':')[1]) < 7 ? 'L' : 'R') : '';
      return { ...key, side, title: side ? `${side === 'L' ? 'Left' : 'Right'} ${key.label}` : key.label };
    });
}

// The two WASD and the two A / D keys of the quick presets.
function presetOn(model, kind) {
  const pairs = kind === 'wasd' ? [['1:2', '2:2'], ['2:2', '1:2'], ['2:1', '2:3'], ['2:3', '2:1']] : [['2:1', '2:3'], ['2:3', '2:1']];
  return pairs.every(([id, target]) => {
    const key = keyOf(model, id);
    if (kind === 'wasd') return key?.mode === 4 && key.dks?.type === 0 && key.dks.row === Number(target.split(':')[0]) + 1 && key.dks.col === Number(target.split(':')[1]);
    return key?.mode === 5 && partnerOf(key) === target;
  });
}

/* ------------------------------------------------------------------ hooks -- */

// A key pressed on the board while an editor is open.
function useBoardPick(onPick) {
  const latest = useRef(onPick);
  latest.current = onPick;
  useEffect(() => {
    const handler = event => latest.current(event.detail);
    window.addEventListener('m6-pick', handler);
    return () => window.removeEventListener('m6-pick', handler);
  }, []);
}

// A device message belongs to the key that was selected when it arrived. It
// is not repeated for another key, and one from before the editor opened
// is not repeated at all.
function useKeyStatus(status, keyId) {
  const seen = useRef({ at: status.at, key: null, fresh: false });
  if (seen.current.at !== status.at) seen.current = { at: status.at, key: keyId, fresh: true };
  return seen.current.fresh && seen.current.key === keyId ? status.text : '';
}

/* ---------------------------------------------------------------- pieces -- */

// "1. Select key": the numbered step of a card.
function Step({ n, children }) {
  return (
    <h4 className="text-sm font-medium leading-5 text-foreground">
      <span className="text-muted-foreground">{n}.</span> {children}
    </h4>
  );
}

function GroupLabel({ children }) {
  return <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{children}</p>;
}

function SearchField({ value, onChange, placeholder }) {
  return (
    <div className="relative min-w-0">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 rounded-md bg-background/60 pl-8 text-[13px]"
      />
    </div>
  );
}

// A key as it sits on the board. The active cap is the one the next press on
// the board fills. A cap without onActivate only shows the key.
function KeyCap({ role = 'Key', active, disabled, onActivate, children }) {
  const body = (
    <>
      <span
        translate="no"
        className={cn(
          'flex h-12 w-12 items-center justify-center rounded-lg border text-sm font-semibold text-foreground transition-colors',
          active ? 'border-dashed border-primary bg-foreground/[0.09]' : 'border-border bg-foreground/[0.07]',
          onActivate && 'group-hover:bg-foreground/[0.13] group-focus-visible:ring-2 group-focus-visible:ring-ring'
        )}
      >
        {children}
      </span>
      <span className={cn('text-xs', active ? 'text-foreground' : 'text-muted-foreground')}>{role}</span>
    </>
  );
  if (!onActivate) {
    return (
      <div className="flex flex-col items-center gap-2" title={role}>
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-label={role}
      aria-pressed={active}
      disabled={disabled}
      onClick={onActivate}
      className="group flex flex-col items-center gap-2 focus-visible:outline-none disabled:opacity-50"
    >
      {body}
    </button>
  );
}

// A small square tile of the key grid.
function KeyTile({ title, on, disabled, onClick, children }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      translate="no"
      className={cn(
        'flex h-8 min-w-0 items-center justify-center rounded-md border px-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30',
        on
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-transparent bg-foreground/[0.07] text-foreground hover:bg-foreground/[0.14]'
      )}
    >
      {children}
    </button>
  );
}

// A tile of one choice with an icon or glyph and a label. Without a label the
// icon stands alone and ariaLabel names it.
function Choice({ icon, label, note, on, disabled, onClick, className, title, ariaLabel }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={ariaLabel}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex min-w-0 items-center gap-2.5 rounded-lg border px-3 text-left text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:flex-none',
        on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-foreground/[0.04] text-foreground hover:bg-foreground/[0.09]',
        className
      )}
    >
      {icon}
      {label && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {note && <span className={cn('text-xs font-normal', on ? 'text-primary-foreground/70' : 'text-muted-foreground')}>{note}</span>}
    </button>
  );
}

// A choice with a title and a line under it.
function BigChoice({ title, note, on, disabled, onClick }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex min-w-0 flex-col gap-1 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40',
        on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-foreground/[0.04] hover:bg-foreground/[0.09]'
      )}
    >
      <span className="text-sm font-semibold">{title}</span>
      <span className={cn('text-xs', on ? 'text-primary-foreground/75' : 'text-muted-foreground')}>{note}</span>
    </button>
  );
}

// A mouse outline with the button, wheel or direction of an action filled in.
function MouseGlyph({ zone, className }) {
  const fill = {
    left: 'left-0 top-0 h-[52%] w-1/2 rounded-tl-[9px]',
    right: 'right-0 top-0 h-[52%] w-1/2 rounded-tr-[9px]',
    middle: 'left-1/2 top-0 h-[36%] w-[24%] -translate-x-1/2'
  }[zone];
  const Arrow = { 'wheel-up': ChevronsUp, 'wheel-down': ChevronsDown, up: ArrowUp, down: ArrowDown, left: ArrowLeft, right: ArrowRight }[zone];
  return (
    <span className={cn('relative block h-6 w-[18px] flex-none rounded-[9px] border border-current', className)} aria-hidden="true">
      {fill && <span className={cn('absolute bg-current', fill)} />}
      {Arrow && <Arrow className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2" />}
    </span>
  );
}

// A number with its unit and a stepper. A typed value is rounded and kept
// inside its range when it is submitted.
function NumberField({ value, onCommit, min, max, step = 1, unit, label, disabled }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const within = next => Math.min(max, Math.max(min, next));
  const commit = () => {
    const typed = Math.round(Number(text));
    if (!Number.isFinite(typed)) {
      setText(String(value));
      return;
    }
    const next = within(typed);
    setText(String(next));
    if (next !== value) onCommit(next);
  };
  const move = amount => {
    const typed = Number(text);
    const next = within((Number.isFinite(typed) ? typed : value) + amount);
    setText(String(next));
    onCommit(next);
  };
  return (
    <InputGroup className="h-8 w-[124px] flex-none rounded-md bg-background/60" data-disabled={disabled || undefined}>
      <InputGroupInput
        type="text"
        inputMode="numeric"
        value={text}
        disabled={disabled}
        aria-label={label}
        className="px-2 text-[13px] font-medium tabular-nums"
        onChange={event => setText(event.target.value)}
        onFocus={event => event.currentTarget.select()}
        onBlur={commit}
        onKeyDown={event => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          commit();
        }}
      />
      {unit && <InputGroupText className="text-xs">{unit}</InputGroupText>}
      <InputGroupAddon align="inline-end" className="flex-col gap-0 py-0.5 pr-0.5">
        <InputGroupButton size="icon-xs" aria-label={`Increase ${label}`} className="h-3.5 w-5" disabled={disabled || value >= max} onClick={() => move(step)}>
          <ChevronUp className="h-3.5 w-3.5" />
        </InputGroupButton>
        <InputGroupButton size="icon-xs" aria-label={`Decrease ${label}`} className="h-3.5 w-5" disabled={disabled || value <= min} onClick={() => move(-step)}>
          <ChevronDown className="h-3.5 w-3.5" />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}

// Why an editor cannot change a key, with the way out.
function BlockedNotice({ text, onReset }) {
  return (
    <Notice>
      <span>{text} </span>
      {onReset && (
        <button type="button" className="text-foreground underline underline-offset-4 hover:text-primary" onClick={onReset}>
          Reset it to Standard
        </button>
      )}
    </Notice>
  );
}

// "1. Select key": the caps picked on the board, then what the key does now.
function SelectCard({ hint, caps, now, notice }) {
  return (
    <>
      <Step n={1}>Select key</Step>
      <p className="text-xs leading-4 text-muted-foreground">{hint}</p>
      <div className="flex flex-1 flex-wrap items-center justify-center gap-5 py-8">{caps}</div>
      {notice}
      {now && (
        <p className="mt-3 text-xs leading-4 text-muted-foreground">
          Now: <span className="text-foreground">{now}</span>
        </p>
      )}
    </>
  );
}

// The shell every editor shares: Back, Cancel and Confirm over two cards and
// the device message under them.
function Editor({ title, text, select, set, status, busy, dirty, onCancel, onConfirm, confirmDisabled, confirmLabel = 'Confirm' }) {
  return (
    <Card className="overflow-hidden rounded-2xl shadow-none">
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <Button variant="ghost" size="icon" className="h-9 w-9 flex-none" aria-label="Back to the key actions" disabled={busy} onClick={onCancel}>
          <ChevronLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold leading-5 text-foreground">{title}</h3>
          <p className="truncate text-xs leading-4 text-muted-foreground">{text}</p>
        </div>
        <Button variant="outline" size="sm" className="h-9 flex-none" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" className="h-9 min-w-[104px] flex-none" disabled={busy || confirmDisabled} onClick={onConfirm}>
          <Check />
          {confirmLabel}
        </Button>
      </div>
      <div className="grid grid-cols-1 min-[1100px]:grid-cols-[minmax(0,2fr)_1px_minmax(0,3fr)]">
        <section className="flex min-w-0 flex-col p-5">{select}</section>
        <div className="contents">
          <Separator orientation="vertical" className="hidden min-[1100px]:block" />
          <Separator className="min-[1100px]:hidden" />
        </div>
        <section className="flex min-w-0 flex-col gap-3 p-5">{set}</section>
      </div>
      <div className="flex items-center gap-3 border-t px-4 py-2.5">
        <StudioStatus busy={busy} status={status} />
        {dirty && <span className="flex-none text-xs text-muted-foreground">Not applied yet</span>}
      </div>
    </Card>
  );
}

/* ---------------------------------------------------------------- remap ---- */

// The cells of the full-size key table, split the way the picker shows them:
// the printable characters first, then the function row, edit keys, navigation
// and numpad. Each cell belongs to exactly one group.
function targetGroups(model, query) {
  const wanted = query.trim().toLowerCase();
  const matches = target =>
    !wanted ||
    target.label.toLowerCase().includes(wanted) ||
    target.name.toLowerCase().includes(wanted) ||
    target.zone.includes(wanted);
  const all = (model.targets ?? []).filter(matches);
  const extended = all.filter(target => target.group === 'extended');
  // The numpad keeps its shape: four columns, the empty cells as gaps.
  const numpad = [];
  for (let row = 1; row <= 5; row += 1) {
    for (let col = 17; col <= 20; col += 1) {
      numpad.push(all.find(target => target.row === row && target.col === col) ?? null);
    }
  }
  return {
    basic: all.filter(target => target.group === 'basic'),
    functionRow: extended.filter(target => target.zone === 'function'),
    edit: extended.filter(target => target.zone === 'main' || target.zone === 'bottom'),
    navigation: extended.filter(target => target.zone === 'navigation'),
    numpad,
    numpadCount: numpad.filter(Boolean).length,
    count: all.length
  };
}

// One group of target cells. The side tag keeps the two Shifts and the two
// Alts apart; the place of the cell is in its tooltip.
function TargetGroup({ label, items, target, off, onPick, fixed }) {
  if (!items.some(Boolean)) return null;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <GroupLabel>{label}</GroupLabel>
      <div
        className={cn('grid gap-1', fixed ? 'grid-cols-4' : 'grid-cols-[repeat(auto-fill,minmax(42px,1fr))]')}
        role="group"
        aria-label={label}
      >
        {items.map((item, index) =>
          item ? (
            <KeyTile
              key={item.id}
              title={`${item.name} (${item.row + 1}:${item.col + 1})`}
              on={target.kind === 'key' && target.id === item.id}
              disabled={off}
              onClick={() => onPick({ kind: 'key', id: item.id })}
            >
              {item.side ? (
                <span className="flex flex-col items-center leading-none">
                  <span className="mb-0.5 text-[9px] font-normal opacity-70">{item.side}</span>
                  {item.label}
                </span>
              ) : (
                item.label
              )}
            </KeyTile>
          ) : (
            <span key={`gap-${index}`} aria-hidden="true" />
          )
        )}
      </div>
    </div>
  );
}

function RemapEditor({ model, actions, onClose }) {
  const live = model.ready && !model.busy;
  const [source, setSource] = useState(model.anchor);
  const [target, setTarget] = useState(() => currentRemap(keyOf(model, model.anchor)));
  const [active, setActive] = useState('source');
  const [query, setQuery] = useState('');
  const key = keyOf(model, source);
  const current = currentRemap(key);
  const blocked = key && key.mode !== 0 ? `${key.label} uses ${MODE[key.mode]}. Remap needs a Standard key.` : '';
  const [sourceRow, sourceCol] = source.split(':').map(Number);
  const self = target.kind === 'key' && target.id === `key:${sourceRow + 1}:${sourceCol}`;
  const dirty = !!key && !blocked && !self && !same(target, current) && (target.kind !== 'mouse' || !!target.action);
  const status = useKeyStatus(model.status.remap, source);

  // The first press on the board names the key, the next one the cell it sends.
  useBoardPick(id => {
    if (active !== 'source') {
      const cell = keyOf(model, id)?.cell;
      if (cell) setTarget({ kind: 'key', id: cell });
      return;
    }
    setSource(id);
    setTarget(currentRemap(keyOf(model, id)));
    setActive('target');
  });

  const groups = useMemo(() => targetGroups(model, query), [model, query]);
  const wanted = query.trim().toLowerCase();
  const mice = MOUSE_ACTIONS.slice(0, 3).filter(([, label]) => !wanted || label.toLowerCase().includes(wanted));
  const choose = next => {
    setTarget(next);
    setActive('target');
  };
  const off = !live || !!blocked;
  const noMatch = groups.count === 0 && mice.length === 0;

  return (
    <Editor
      title="Remap"
      text="Choose what the key sends instead of itself."
      status={status}
      busy={model.busy}
      dirty={dirty}
      onCancel={onClose}
      onConfirm={() => {
        if (target.kind === 'standard') actions.resetKey(source);
        else if (target.kind === 'key') actions.remapKey(source, target.id);
        else actions.remapMouse(source, MOUSE_BUTTON[target.action]);
      }}
      confirmDisabled={!dirty}
      select={
        <SelectCard
          hint={
            active === 'source'
              ? 'Press the key to remap on the board.'
              : 'Press another key on the board, or pick one on the right.'
          }
          caps={
            <>
              <KeyCap role="Key" active={active === 'source'} disabled={!live} onActivate={() => setActive('source')}>
                {key?.label ?? '—'}
              </KeyCap>
              <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <KeyCap role="Replace with" active={active === 'target'} disabled={!live} onActivate={() => setActive('target')}>
                {target.kind === 'mouse' ? (
                  <MouseGlyph zone={MOUSE_ACTIONS.find(([id]) => id === target.action)?.[2]} />
                ) : target.kind === 'key' ? (
                  nameOf(model, target.id)
                ) : (
                  key?.label ?? '—'
                )}
              </KeyCap>
            </>
          }
          now={nowText(model, key)}
          notice={blocked && <BlockedNotice text={blocked} onReset={live ? () => actions.resetKey(source) : null} />}
        />
      }
      set={
        <>
          <Step n={2}>Replace with</Step>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <SearchField value={query} onChange={setQuery} placeholder="Search for a key" />
            </div>
            <Choice
              className="h-9 flex-none"
              icon={<Keyboard />}
              label="Standard"
              on={target.kind === 'standard'}
              disabled={off}
              onClick={() => choose({ kind: 'standard' })}
            />
          </div>
          <TargetGroup label="Basic characters" items={groups.basic} target={target} off={off} onPick={choose} />
          {!!(groups.functionRow.length || groups.edit.length || groups.navigation.length || groups.numpadCount) && (
            <div className="flex flex-col gap-2">
              <GroupLabel>Extended characters</GroupLabel>
              <div className="grid gap-x-3 gap-y-2 min-[900px]:grid-cols-2">
                <TargetGroup label="Function row" items={groups.functionRow} target={target} off={off} onPick={choose} />
                <TargetGroup label="Edit keys" items={groups.edit} target={target} off={off} onPick={choose} />
                <TargetGroup label="Navigation" items={groups.navigation} target={target} off={off} onPick={choose} />
                <TargetGroup label="Numpad" items={groups.numpad} target={target} off={off} onPick={choose} fixed />
              </div>
            </div>
          )}
          {mice.length > 0 && (
            <div className="flex items-center gap-3">
              <GroupLabel>Mouse</GroupLabel>
              <div className="flex min-w-0 flex-1 flex-wrap gap-1.5" role="group" aria-label="Mouse">
                {mice.map(([id, label, zone]) => (
                  <Choice
                    key={id}
                    className="h-8 flex-1"
                    icon={<MouseGlyph zone={zone} />}
                    label={label}
                    on={target.kind === 'mouse' && target.action === id}
                    disabled={off}
                    onClick={() => choose({ kind: 'mouse', action: id })}
                  />
                ))}
              </div>
            </div>
          )}
          {noMatch && <p className="py-2 text-center text-xs text-muted-foreground">No key matches.</p>}
          {self && <Notice>A key cannot replace itself. Choose another key.</Notice>}
        </>
      }
    />
  );
}

/* ----------------------------------------------------------- fn / layer ---- */

function LayerEditor({ model, actions, onClose }) {
  const live = model.ready && !model.busy;
  const [source, setSource] = useState(model.anchor);
  const key = keyOf(model, source);
  const current = currentLayer(key);
  const [target, setTarget] = useState(current);
  const blocked = key && ![0, 3].includes(key.mode) ? `${key.label} uses ${MODE[key.mode]}. FN / Layer needs a Standard key.` : '';
  // The keyboard only returns a key whose saved Standard action is a known default.
  const canReturn = key?.mode === 3 && key.standard === true;
  const dirty = !!key && !blocked && target !== current;
  const status = useKeyStatus(model.status.layer, source);
  // A new key starts from the layer the keyboard stores for it.
  useBoardPick(id => {
    setSource(id);
    setTarget(currentLayer(keyOf(model, id)));
  });
  const off = !live || !!blocked;

  return (
    <Editor
      title="FN / Layer"
      text="Hold the key to type on another FN layer."
      status={status}
      busy={model.busy}
      dirty={dirty}
      onCancel={onClose}
      onConfirm={() => (target === 'standard' ? actions.layerStandard(source) : actions.layer(source, target))}
      confirmDisabled={!dirty || (target === 'standard' && !canReturn)}
      select={
        <SelectCard
          hint="Press the key on the board."
          caps={
            <KeyCap active disabled={!live} onActivate={undefined}>
              {key?.label ?? '—'}
            </KeyCap>
          }
          now={nowText(model, key)}
          notice={blocked && <BlockedNotice text={blocked} onReset={live ? () => actions.resetKey(source) : null} />}
        />
      }
      set={
        <>
          <Step n={2}>Layer</Step>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="FN layer">
            {[0, 1, 2].map(n => (
              <BigChoice key={n} title={`FN${n + 1}`} note={`Layer ${n + 1}`} on={target === n} disabled={off} onClick={() => setTarget(n)} />
            ))}
          </div>
          <Choice
            icon={<RotateCcw />}
            label="Standard"
            note="Send its own key again"
            on={target === 'standard'}
            disabled={off || !canReturn}
            title={canReturn ? undefined : 'The keyboard can return this key only from a default FN assignment'}
            onClick={() => setTarget('standard')}
          />
        </>
      }
    />
  );
}

/* ----------------------------------------------------------------- media --- */

function MediaEditor({ model, actions, onClose }) {
  const live = model.ready && !model.busy;
  const [source, setSource] = useState(model.anchor);
  const key = keyOf(model, source);
  const current = currentMedia(model, key);
  const [target, setTarget] = useState(current);
  const [query, setQuery] = useState('');
  const blocked = key && ![0, 2].includes(key.mode) ? `${key.label} uses ${MODE[key.mode]}. Media needs a Standard key.` : '';
  const canReturn = key?.mode === 2 && key.standard === true;
  const dirty = !!key && !blocked && target !== current && target !== 'unknown';
  const status = useKeyStatus(model.status.media, source);
  useBoardPick(id => {
    setSource(id);
    setTarget(currentMedia(model, keyOf(model, id)));
  });
  const off = !live || !!blocked;
  const wanted = query.trim().toLowerCase();
  const list = model.mediaActions.filter(action => !wanted || action.label.toLowerCase().includes(wanted));

  return (
    <Editor
      title="Media"
      text="Choose the media action the key sends."
      status={status}
      busy={model.busy}
      dirty={dirty}
      onCancel={onClose}
      onConfirm={() => (target === 'standard' ? actions.mediaStandard(source) : actions.media(source, target))}
      confirmDisabled={!dirty || (target === 'standard' && !canReturn)}
      select={
        <SelectCard
          hint="Press the key on the board."
          caps={<KeyCap active>{key?.label ?? '—'}</KeyCap>}
          now={nowText(model, key)}
          notice={
            (blocked && <BlockedNotice text={blocked} onReset={live ? () => actions.resetKey(source) : null} />) ||
            (current === 'unknown' && <Notice>This key saves an action the app cannot name. Choose one to replace it.</Notice>)
          }
        />
      }
      set={
        <>
          <Step n={2}>Action</Step>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <SearchField value={query} onChange={setQuery} placeholder="Search for an action" />
            </div>
            <Choice
              className="h-9 flex-none"
              icon={<RotateCcw />}
              label="Standard"
              on={target === 'standard'}
              disabled={off || !canReturn}
              title={canReturn ? undefined : 'The keyboard can return this key only from a default media assignment'}
              onClick={() => setTarget('standard')}
            />
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-1.5" role="group" aria-label="Media actions">
            {list.map(action => {
              const Icon = MEDIA_ICONS[action.id];
              return (
                <Choice
                  key={action.id}
                  className="h-9"
                  icon={Icon ? <Icon className="h-4 w-4 flex-none" /> : null}
                  label={action.label}
                  on={target === action.id}
                  disabled={off}
                  onClick={() => setTarget(action.id)}
                />
              );
            })}
            {!list.length && <p className="col-span-full py-2 text-center text-xs text-muted-foreground">No action matches.</p>}
          </div>
        </>
      }
    />
  );
}

/* ------------------------------------------------------------------- dks --- */

function DksEditor({ model, actions, onClose }) {
  const live = model.ready && !model.busy;
  const [source, setSource] = useState(model.anchor);
  const [draft, setDraft] = useState(() => currentDks(keyOf(model, model.anchor)));
  const [query, setQuery] = useState('');
  const key = keyOf(model, source);
  const current = currentDks(key);
  const { target, interval } = draft;
  const blocked = key && ![0, 4].includes(key.mode) ? `${key.label} uses ${MODE[key.mode]}. DKS needs a Standard key.` : '';
  const chosen = !!target && target !== 'off' && target !== 'unknown';
  const self = chosen && !target.startsWith('mouse:') && target === source;
  const inRange = DKS_INTERVAL[0] <= interval && interval <= DKS_INTERVAL[1];
  const dirty = !!key && !blocked && chosen && !self && inRange && (target !== current.target || interval !== current.interval);
  const status = useKeyStatus(model.status.dks, source);

  // A new key starts from what the keyboard stores for it.
  useBoardPick(id => {
    setSource(id);
    setDraft(currentDks(keyOf(model, id)));
  });

  const tiles = useMemo(() => keyTiles(model, query), [model, query]);
  const wanted = query.trim().toLowerCase();
  const mice = MOUSE_ACTIONS.filter(([id, label]) => !wanted || id.includes(wanted) || label.toLowerCase().includes(wanted));
  const off = !live || !!blocked;
  const on = current.target !== 'off' && current.target !== 'unknown';

  return (
    <Editor
      title="Dynamic Keystroke"
      text="While the key is held it repeats its target at the interval you set."
      status={status}
      busy={model.busy}
      dirty={dirty}
      onCancel={onClose}
      onConfirm={() => actions.dks(source, target, interval)}
      confirmDisabled={!dirty}
      select={
        <SelectCard
          hint="Press the key on the board."
          caps={<KeyCap active>{key?.label ?? '—'}</KeyCap>}
          now={nowText(model, key)}
          notice={blocked && <BlockedNotice text={blocked} onReset={live ? () => actions.resetKey(source) : null} />}
        />
      }
      set={
        <>
          <Step n={2}>Set Dynamic Keys</Step>
          <SearchField value={query} onChange={setQuery} placeholder="Search for a key or a mouse action" />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1" role="group" aria-label="Keys">
            {tiles.map(tile => (
              <KeyTile
                key={tile.id}
                title={tile.title}
                on={target === tile.id}
                disabled={off || tile.id === source}
                onClick={() => setDraft({ ...draft, target: tile.id })}
              >
                {tile.side ? (
                  <span className="flex flex-col items-center leading-none">
                    <span className="mb-0.5 text-[9px] font-normal text-muted-foreground">{tile.side}</span>
                    {tile.label}
                  </span>
                ) : (
                  tile.label
                )}
              </KeyTile>
            ))}
            {!tiles.length && !mice.length && <p className="col-span-full py-2 text-center text-xs text-muted-foreground">Nothing matches.</p>}
          </div>
          <div className="flex items-center gap-3">
            <GroupLabel>Mouse</GroupLabel>
            <div className="grid min-w-0 flex-1 grid-cols-9 gap-1" role="group" aria-label="Mouse">
              {mice.map(([id, label, zone]) => (
                <Choice
                  key={id}
                  className="h-8 justify-center px-0"
                  title={label}
                  ariaLabel={label}
                  icon={<MouseGlyph zone={zone} />}
                  on={target === `mouse:${id}`}
                  disabled={off}
                  onClick={() => setDraft({ ...draft, target: `mouse:${id}` })}
                />
              ))}
            </div>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div>
              <p className="text-[13px] font-medium text-foreground">Interval</p>
              <p className="text-xs text-muted-foreground">
                {DKS_INTERVAL[0]} to {DKS_INTERVAL[1]} ms between repeats
              </p>
            </div>
            <NumberField
              value={interval}
              min={DKS_INTERVAL[0]}
              max={DKS_INTERVAL[1]}
              unit="ms"
              label="Interval"
              disabled={off || !chosen}
              onCommit={next => setDraft({ ...draft, interval: next })}
            />
          </div>
          {(self && <Notice>A key cannot repeat itself. Choose another target.</Notice>) ||
            (!inRange && chosen && <Notice>The interval is a whole number from 10 to 100 ms.</Notice>)}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="h-9" disabled={!live || !on} onClick={() => actions.dksDisable(source)}>
              Disable DKS
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              disabled={!live || !chosen || self}
              onClick={() => actions.dksAll(target, interval)}
            >
              Apply to all switches…
            </Button>
          </div>
        </>
      }
    />
  );
}

/* ------------------------------------------------------ instant release --- */

function ReleaseEditor({ model, actions, onClose }) {
  const live = model.ready && !model.busy;
  const start = keyOf(model, model.anchor);
  const paired = currentRelease(start);
  const [first, setFirst] = useState(model.anchor);
  const [second, setSecond] = useState(paired?.second ?? '');
  const [mode, setMode] = useState(paired?.mode ?? 5);
  const [active, setActive] = useState('first');
  const a = keyOf(model, first);
  const b = keyOf(model, second);
  const current = currentRelease(a);
  const status = useKeyStatus(model.status.pair, first);

  // Key 1 first, then Key 2; clicking a cap starts with that one again.
  useBoardPick(id => {
    if (active === 'second') {
      setSecond(id);
      return;
    }
    const key = keyOf(model, id);
    const pair = currentRelease(key);
    setFirst(id);
    setSecond(pair?.second ?? '');
    if (pair) setMode(pair.mode);
    setActive('second');
  });

  // What the keyboard would refuse, in the words of its own rules.
  let problem = '';
  if (!a) problem = 'Press the first key on the board.';
  else if (!b) problem = 'Press the second key on the board.';
  else if (first === second) problem = 'Choose two different keys.';
  for (const [key, other, otherId] of [
    [a, b, second],
    [b, a, first]
  ]) {
    if (problem || !key) continue;
    if (![0, 5, 6].includes(key.mode)) problem = `${key.label} uses ${MODE[key.mode]}. Return it to Standard first.`;
    else if (key.mode !== 0 && partnerOf(key) !== otherId) {
      problem = `${key.label} is paired with ${partnerOf(key) ? nameOf(model, partnerOf(key)) : 'no key'} now. Disable that pair first.`;
    }
  }
  if (!problem) {
    const outside = model.keys.find(
      key => ![first, second].includes(key.id) && (key.mode === 5 || key.mode === 6) && [partnerOf(key)].some(id => id === first || id === second)
    );
    if (outside) problem = `${outside.label} is paired with ${nameOf(model, partnerOf(outside))} in its own pair. Disable that pair first.`;
  }
  const dirty = !!a && !!b && !problem && !same({ second, mode }, { second: current?.second ?? '', mode: current?.mode ?? 0 });
  const travel = [a, b].filter(Boolean);

  return (
    <Editor
      title="Instant Release"
      text="When two keys are pressed together, one of them is released at once."
      status={status}
      busy={model.busy}
      dirty={dirty}
      onCancel={onClose}
      onConfirm={() => actions.pair(first, second, mode)}
      confirmDisabled={!dirty}
      select={
        <SelectCard
          hint={active === 'first' ? 'Press the first key on the board.' : 'Press the second key on the board.'}
          caps={
            <>
              <KeyCap role="Key 1" active={active === 'first'} disabled={!live} onActivate={() => setActive('first')}>
                {a?.label ?? '—'}
              </KeyCap>
              <KeyCap role="Key 2" active={active === 'second'} disabled={!live} onActivate={() => setActive('second')}>
                {b?.label ?? '—'}
              </KeyCap>
            </>
          }
          now={nowText(model, a)}
          notice={problem && <Notice>{problem}</Notice>}
        />
      }
      set={
        <>
          <Step n={2}>Mode</Step>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Mode">
            <BigChoice title="Snap Tap" note="The deeper press wins" on={mode === 5} disabled={!live} onClick={() => setMode(5)} />
            <BigChoice title="SOCD / AD Cancel" note="The latest press wins" on={mode === 6} disabled={!live} onClick={() => setMode(6)} />
          </div>
          <GroupLabel>Travel</GroupLabel>
          <div className="divide-y divide-border rounded-xl border border-border">
            {travel.length === 0 && <p className="p-3 text-xs text-muted-foreground">Press two keys on the board.</p>}
            {travel.map(key => (
              <div key={key.id} className="flex items-center gap-3 px-3 py-2.5">
                <span translate="no" className="flex h-8 w-8 flex-none items-center justify-center rounded-md bg-foreground/[0.08] text-xs font-semibold">{key.label}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {key.travel
                    ? `${key.travel.rtOn ? 'Rapid Trigger' : 'Mechanical'} · Trig ${(key.travel.rtOn ? key.travel.trigger : key.travel.fixedDown)?.toFixed?.(3)} mm · Release ${(
                        key.travel.rtOn ? key.travel.release : key.travel.fixedUp
                      )?.toFixed?.(3)} mm`
                    : 'Travel not read'}
                </span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="outline" size="sm" className="h-9" disabled={!live || !current} onClick={() => actions.pairDisable(first, current?.second ?? second)}>
              Disable pair
            </Button>
            <Button variant="outline" size="sm" className="h-9" disabled={!live || travel.length === 0} onClick={() => actions.editTravel(travel.map(key => key.id))}>
              Edit travel in Key Range
            </Button>
          </div>
        </>
      }
    />
  );
}

/* ---------------------------------------------------------------- hotkey --- */

function HotKeyEditor({ model, actions, onClose }) {
  const live = model.ready && !model.busy;
  const [source, setSource] = useState(model.anchor);
  const key = keyOf(model, source);
  const [on, setOn] = useState(key?.hotKey === true);
  const blocked = key && key.mode !== 0 ? `${key.label} uses ${MODE[key.mode]}. HotKey needs a Standard key.` : '';
  const dirty = !!key && !blocked && on !== (key.hotKey === true);
  const status = useKeyStatus(model.status.hotkey, source);
  useBoardPick(id => {
    setSource(id);
    setOn(keyOf(model, id)?.hotKey === true);
  });

  return (
    <Editor
      title="HotKey"
      text="The key repeats itself while it is held."
      status={status}
      busy={model.busy}
      dirty={dirty}
      onCancel={onClose}
      onConfirm={() => actions.hotkey(source, on)}
      confirmDisabled={!dirty}
      select={
        <SelectCard
          hint="Press the key on the board."
          caps={<KeyCap active>{key?.label ?? '—'}</KeyCap>}
          now={nowText(model, key)}
          notice={blocked && <BlockedNotice text={blocked} onReset={live ? () => actions.resetKey(source) : null} />}
        />
      }
      set={
        <>
          <Step n={2}>HotKey</Step>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-foreground">Repeat while held</p>
              <p className="text-xs leading-4 text-muted-foreground">The key sends itself again every {HOTKEY_INTERVAL} ms until it is released.</p>
            </div>
            <Switch checked={on} disabled={!live || !!blocked} onCheckedChange={setOn} aria-label="Repeat while held" />
          </div>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-foreground">Interval</p>
              <p className="text-xs leading-4 text-muted-foreground">Fixed by the keyboard</p>
            </div>
            <span className="font-mono text-[13px] font-medium tabular-nums text-foreground">{HOTKEY_INTERVAL} ms</span>
          </div>
        </>
      }
    />
  );
}

/* ----------------------------------------------------------- key on / off -- */

function EnabledEditor({ model, actions, onClose }) {
  const live = model.ready && !model.busy;
  const [source, setSource] = useState(model.anchor);
  const key = keyOf(model, source);
  const [enabled, setEnabled] = useState(key ? !key.locked : true);
  const blocked = key && ![0, 2, 3, 4, 5, 6].includes(key.mode) ? `${key.label} uses ${MODE[key.mode]}, which cannot be switched off.` : '';
  const dirty = !!key && !blocked && enabled !== !key.locked;
  const status = useKeyStatus(model.status.enabled, source);
  useBoardPick(id => {
    setSource(id);
    setEnabled(!keyOf(model, id)?.locked);
  });
  const reset = () => {
    setEnabled(true);
    actions.resetKey(source);
  };

  return (
    <Editor
      title="Key on / off"
      text="A disabled key keeps its assignment but sends nothing."
      status={status}
      busy={model.busy}
      dirty={dirty}
      onCancel={onClose}
      onConfirm={() => actions.keyEnabled(source, enabled)}
      confirmDisabled={!dirty}
      select={
        <SelectCard
          hint="Press the key on the board."
          caps={<KeyCap active>{key?.label ?? '—'}</KeyCap>}
          now={nowText(model, key)}
          notice={blocked && <Notice>{blocked}</Notice>}
        />
      }
      set={
        <>
          <Step n={2}>Key state</Step>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-foreground">Key enabled</p>
              <p className="text-xs leading-4 text-muted-foreground">{key?.label ?? 'The key'} {enabled ? 'sends its assignment.' : 'sends nothing until it is enabled again.'}</p>
            </div>
            <Switch checked={enabled} disabled={!live || !!blocked} onCheckedChange={setEnabled} aria-label="Key enabled" />
          </div>
          <GroupLabel>Reset</GroupLabel>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-foreground">Reset to Standard</p>
              <p className="text-xs leading-4 text-muted-foreground">Every assignment of the key is cleared and the key is enabled.</p>
            </div>
            <Button variant="outline" size="sm" className="h-9 flex-none" disabled={!live || !key} onClick={reset}>
              <RotateCcw />
              {`Reset ${key?.label ?? 'key'}`}
            </Button>
          </div>
        </>
      }
    />
  );
}

/* ------------------------------------------------------------------ home --- */

function PresetRow({ title, text, on, disabled, onEnable, onDisable }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-foreground">{title}</span>
        <Badge variant="secondary" className="h-5 text-[11px]">
          {on ? 'On' : 'Off'}
        </Badge>
      </div>
      <p className="text-xs leading-4 text-muted-foreground">{text}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button size="sm" className="h-8 text-xs" disabled={disabled || on} onClick={onEnable}>
          Enable
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs" disabled={disabled || !on} onClick={onDisable}>
          Disable
        </Button>
      </div>
    </div>
  );
}

function Home({ model, actions, onOpen }) {
  const live = model.ready && !model.busy;
  const key = keyOf(model, model.anchor);
  const resetStatus = useKeyStatus(model.status.reset, model.anchor);
  const presetStatus = model.status.preset.text;

  return (
    <Card className="overflow-hidden rounded-2xl shadow-none">
      <div className="grid grid-cols-1 min-[1100px]:grid-cols-[minmax(0,1fr)_1px_300px]">
        <section className="flex min-w-0 flex-col p-5">
          <h3 className="text-[15px] font-semibold leading-5 text-foreground">Program a key</h3>
          <p className="text-xs leading-4 text-muted-foreground">Select a key on the board, then choose what it should do.</p>
          <div className="mt-4 grid grid-cols-1 gap-1 sm:grid-cols-2">
            {SECTIONS.map(([id, title, text, Icon]) => {
              const state = sectionState(model, id, key);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onOpen(id)}
                  className="flex min-w-0 items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-foreground/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-border bg-foreground/[0.05] text-foreground">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-foreground">{title}</span>
                    <span className="block text-xs leading-4 text-muted-foreground">{text}</span>
                  </span>
                  <span className={cn('max-w-[140px] truncate text-xs', state.on ? 'text-foreground' : 'text-muted-foreground')}>{state.text}</span>
                  <ChevronRight className="h-4 w-4 flex-none text-muted-foreground" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </section>
        <div className="contents">
          <Separator orientation="vertical" className="hidden min-[1100px]:block" />
          <Separator className="min-[1100px]:hidden" />
        </div>
        <section className="flex min-w-0 flex-col gap-4 p-5">
          <div>
            <h3 className="text-[15px] font-semibold leading-5 text-foreground">Quick presets</h3>
            <p className="text-xs leading-4 text-muted-foreground">Ready-made assignments for W / A / S / D.</p>
          </div>
          <PresetRow
            title="DKS · WASD"
            text="W sends S, S sends W, A sends D, D sends A"
            on={presetOn(model, 'wasd')}
            disabled={!live}
            onEnable={() => actions.preset.wasd(true)}
            onDisable={() => actions.preset.wasd(false)}
          />
          <PresetRow
            title="SNAP · A / D"
            text="A and D as an Instant Release pair"
            on={presetOn(model, 'snap')}
            disabled={!live}
            onEnable={() => actions.preset.snap(true)}
            onDisable={() => actions.preset.snap(false)}
          />
          <Button variant="outline" size="sm" className="h-9 justify-start" disabled={!live} onClick={actions.preset.off}>
            <Power />
            Turn all presets off
          </Button>
          <Separator />
          <div>
            <p className="text-[13px] font-medium text-foreground">Reset selected key</p>
            <p className="text-xs leading-4 text-muted-foreground">
              {key ? `Returns ${key.label} to Standard and enables it.` : 'Select a key on the board.'}
            </p>
            <Button variant="outline" size="sm" className="mt-2 h-9" disabled={!live || !key} onClick={() => actions.resetKey(key.id)}>
              <RotateCcw />
              {`Reset ${key?.label ?? 'key'} to Standard`}
            </Button>
          </div>
        </section>
      </div>
      <div className="flex items-center gap-3 border-t px-4 py-2.5">
        <StudioStatus busy={model.busy} status={resetStatus || presetStatus} />
      </div>
    </Card>
  );
}

/* ---------------------------------------------------------------- studio --- */

const EDITORS = {
  remap: RemapEditor,
  layer: LayerEditor,
  media: MediaEditor,
  dks: DksEditor,
  release: ReleaseEditor,
  hotkey: HotKeyEditor,
  enabled: EnabledEditor
};

function ProgrammingStudio({ model, actions, active }) {
  const [view, setView] = useState('home');
  // Leaving the page closes the open editor.
  useEffect(() => {
    if (!active) setView('home');
  }, [active]);
  const mount = document.getElementById('programming-studio');
  if (!mount) return null;
  const EditorView = EDITORS[view];
  return createPortal(
    <>
      {!EditorView && <Home model={model} actions={actions} onOpen={setView} />}
      {EditorView && (
        <EditorView
          // Another profile or a fresh read starts every editor over.
          key={`${view}:${model.layer}:${model.ready}`}
          model={model}
          actions={actions}
          onClose={() => setView('home')}
        />
      )}
    </>,
    mount
  );
}

export default React.memo(ProgrammingStudio);
