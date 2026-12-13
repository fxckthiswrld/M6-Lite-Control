import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  Crosshair,
  FileDown,
  FileUp,
  Keyboard,
  ListChecks,
  MousePointerClick,
  Triangle,
  Unplug,
  X
} from 'lucide-react';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { ButtonGroup } from './components/ui/button-group';
import { Card, CardContent, CardFooter } from './components/ui/card';
import { Field, FieldGroup, FieldLabel } from './components/ui/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText
} from './components/ui/input-group';
import { Separator } from './components/ui/separator';
import { Slider } from './components/ui/slider';
import { Switch } from './components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from './components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './components/ui/tooltip';
import { Notice, StudioColumn, StudioStatus } from './studio-kit';
import { cn } from './lib/utils';

// Key Range page, built from shadcn/ui components. It follows the reference
// layout: the board with its selection tools, then one card that holds the
// travel demo, the fixed trigger points and Rapid Trigger side by side.
//
// The page is a view. renderer.js owns the selection and every device write:
// the studio edits the same six travel inputs and submits them through the
// same Apply handler (ui-bridge.js wires the two together).

const TRAVEL = ['head', 'bottom', 'trigger', 'release', 'fixedDown', 'fixedUp'];
const MAX_TRAVEL = 3.3;
const STEPS_PER_MM = 500; // the device resolution is 0.002 mm
const FINE = 0.01; // one press of a stepper, Shift makes it a coarse step
const COARSE = 0.1;

const snap = value => Math.round(value * STEPS_PER_MM) / STEPS_PER_MM;
const mm = value => (value == null ? '—' : value.toFixed(3));

// Three columns side by side on a wide window, demo and settings on a medium
// one (the two setting cards then stack), one column below that. The 1px
// tracks carry the vertical separators.
const RANGE_GRID =
  'grid grid-cols-1 min-[1180px]:grid-cols-[minmax(0,1fr)_1px_minmax(0,1.4fr)] min-[1460px]:grid-cols-[minmax(0,0.9fr)_1px_minmax(0,1.1fr)_1px_minmax(0,1.3fr)]';

/* ------------------------------------------------------------------- model -- */

// The record Apply will write: the mode and the six travel values. It starts
// from what the keyboard stores for the selection and follows every change
// that did not come from this editor (a failed write, an import, another
// profile).
function useTravelRecord(model, actions) {
  const [record, setRecord] = useState(() => model.record || model.stored);
  const current = useRef(record);
  current.current = record;
  const written = useRef(JSON.stringify(record));
  const selection = `${model.anchor}:${model.selected.join(',')}`;
  const lastSelection = useRef(selection);

  useEffect(() => {
    if (lastSelection.current !== selection) {
      // A new selection starts again from the values the keyboard stores.
      lastSelection.current = selection;
      actions.reload();
      current.current = model.stored;
      written.current = JSON.stringify(model.stored);
      setRecord(model.stored);
      return;
    }
    const next = model.stored ? model.record : null;
    const incoming = JSON.stringify(next);
    if (incoming !== written.current) {
      current.current = next;
      written.current = incoming;
      setRecord(next);
    }
  }, [selection, model.record, model.stored, actions]);

  const edit = useCallback(
    patch => {
      const next = { ...(current.current || {}), ...patch };
      current.current = next;
      written.current = JSON.stringify(next);
      setRecord(next);
      actions.edit(patch);
    },
    [actions]
  );
  return [record, edit];
}

/* ------------------------------------------------------------------ fields -- */

// Accepts what a person types for a travel in mm and snaps it to the device
// resolution. Anything else (letters, more than one digit before the point)
// is not a travel.
function readTravel(text) {
  const match = /^\s*(\d?)(?:([.,])(\d{0,4}))?\s*$/.exec(String(text));
  if (!match || (!match[1] && !match[3])) return null;
  return snap(Math.min(MAX_TRAVEL, Number(`${match[1] || '0'}.${match[3] || '0'}`)));
}

// A text field that keeps what is being typed and submits a complete value.
// Text that is not a travel is marked invalid and dropped on blur.
function useTravelText(value, onCommit) {
  const [text, setText] = useState(() => mm(value));
  const [focused, setFocused] = useState(false);
  const [edited, setEdited] = useState(false);
  useEffect(() => {
    if (focused) return;
    setText(mm(value));
    setEdited(false);
  }, [value, focused]);
  const commit = () => {
    setFocused(false);
    const parsed = readTravel(text);
    if (parsed === null) {
      setText(mm(value));
      setEdited(false);
      return;
    }
    setText(mm(parsed));
    if (parsed !== value) onCommit(parsed);
  };
  return {
    text,
    invalid: edited && readTravel(text) === null,
    focus: () => setFocused(true),
    change: event => {
      setText(event.target.value);
      setEdited(true);
    },
    blur: commit,
    keyDown: event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      commit();
    }
  };
}

// Press and hold repeats a stepper button: one step at once, a slow first
// repeat, then a fast run. action returns false at a limit, which stops it.
function useHold(action) {
  const timers = useRef([]);
  const pointer = useRef(false);
  const stop = useCallback(() => {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
  }, []);
  useEffect(() => stop, [stop]);
  const step = event => {
    if (!action(event)) stop();
  };
  return {
    onPointerDown: event => {
      if (event.button !== 0 || !action(event)) return;
      pointer.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      timers.current.push(
        setTimeout(() => {
          timers.current.push(setInterval(() => step(event), 70));
        }, 450)
      );
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onClick: event => {
      // A pointer press already stepped; this is the keyboard activation.
      if (pointer.current) {
        pointer.current = false;
        return;
      }
      step(event);
    }
  };
}

// shadcn Input Group with the value, its unit and a two-button stepper.
function TravelStepper({ id, label, value, disabled, onCommit }) {
  const field = useTravelText(value, onCommit);
  const { text, invalid, focus, change, blur, keyDown } = field;
  const move = (direction, coarse) => {
    if (value == null) return false;
    const next = snap(Math.min(MAX_TRAVEL, Math.max(0, value + direction * (coarse ? COARSE : FINE))));
    if (next === value) return false;
    onCommit(next);
    return true;
  };
  const up = useHold(event => move(1, event.shiftKey));
  const down = useHold(event => move(-1, event.shiftKey));
  const blocked = disabled || value == null;
  return (
    <InputGroup className="h-8 w-[104px] flex-none rounded-md bg-background/60" data-disabled={disabled || undefined}>
      <InputGroupInput
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className="px-2 text-[13px] font-medium tabular-nums"
        value={text}
        onChange={change}
        onFocus={event => {
          focus();
          event.currentTarget.select();
        }}
        onBlur={blur}
        onKeyDown={keyDown}
      />
      <InputGroupText className="text-xs">mm</InputGroupText>
      <InputGroupAddon align="inline-end" className="flex-col gap-0 py-0.5 pr-0.5">
        <InputGroupButton
          size="icon-xs"
          aria-label={`Increase ${label}`}
          className="h-3.5 w-5"
          disabled={blocked || value >= MAX_TRAVEL}
          {...up}
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </InputGroupButton>
        <InputGroupButton
          size="icon-xs"
          aria-label={`Decrease ${label}`}
          className="h-3.5 w-5"
          disabled={blocked || value <= 0}
          {...down}
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}

// One travel value: its label, the exact value with a stepper, and a slider
// over the whole travel of the switch.
function TravelField({ id, label, value, disabled, onCommit }) {
  return (
    <Field>
      <div className="flex items-center justify-between gap-3">
        <FieldLabel htmlFor={id} className="min-w-0 text-[13px] leading-4 text-foreground">
          {label}
        </FieldLabel>
        <TravelStepper id={id} label={label} value={value} disabled={disabled} onCommit={onCommit} />
      </div>
      <Slider
        aria-label={label}
        value={[value ?? 0]}
        min={0}
        max={MAX_TRAVEL}
        step={0.002}
        disabled={disabled}
        className="h-5"
        trackClassName="h-1.5"
        thumbClassName="h-4 w-4"
        onValueChange={([next]) => onCommit(snap(next))}
      />
    </Field>
  );
}

/* ------------------------------------------------------------- travel demo -- */

// The travel of the switch drawn as the reference does: a vertical bar with a
// scale in millimetres and a line at each value. Nothing here moves by itself.
// The scale on the left counts the travel from the rest position at the top.
// Rapid Trigger also has a value that is counted from the end of the travel,
// so that mode adds a second scale on the right that counts upward from the
// bottom. The number of every value is printed on the scale it is counted on,
// level with its line, so each label can be checked against the scale.
const TICK_STEP = 0.3;
const TICKS = Array.from({ length: Math.round(MAX_TRAVEL / TICK_STEP) + 1 }, (_, index) => index * TICK_STEP);
const SCALE_WIDTH = 52; // the left scale sits left of the bar
const BAR_WIDTH = 16;
const RIGHT_TICK_X = SCALE_WIDTH + BAR_WIDTH + 6; // ticks of the right scale
const RIGHT_TEXT_X = RIGHT_TICK_X + 10;
const RIGHT_WIDTH = 44; // from its ticks to the names of the values
const RIGHT_LIMIT = 1; // its fixed numbers cover the end of the travel only
const RIGHT_TICKS = TICKS.filter(value => value <= RIGHT_LIMIT + 1e-9);
const SCALE_PAD = 22; // room above and below the scale for a label on an end line
const LABEL_HEIGHT = 16;
const LABEL_GAP = Math.round((SCALE_PAD - LABEL_HEIGHT) / 2);
const NUMBER_HEIGHT = 10;
const NUMBER_CLEAR = NUMBER_HEIGHT + 2; // a fixed number whose centre is this close to the number of a value gives way to it
const NUMBER_SHIFT = NUMBER_HEIGHT / 2 + LABEL_GAP; // how far a number moves above or below its line
// Where a travel value sits on the scale, as a share of its height.
const at = value => `${(Math.max(0, Math.min(MAX_TRAVEL, value || 0)) / MAX_TRAVEL) * 100}%`;
const SIDES = {
  center: 'translateY(-50%)',
  above: `translateY(calc(-100% - ${LABEL_GAP}px))`,
  below: `translateY(${LABEL_GAP}px)`
};

// A number of a scale, level with its line. The number of a value is printed
// in the foreground, the fixed numbers of the scale are dim. position is where
// the line sits when it differs from the number (the right scale counts up).
function ScaleNumber({ value, position, right, dim, side }) {
  return (
    <span
      className={cn(
        'absolute whitespace-nowrap font-mono text-[10px] leading-none tabular-nums',
        dim ? 'text-muted-foreground' : 'font-semibold text-foreground',
        right ? '' : 'w-10 text-right'
      )}
      style={{ left: right ? RIGHT_TEXT_X : 0, top: at(position ?? value), transform: SIDES[side] }}
    >
      {value.toFixed(3)}
    </span>
  );
}

// One value on the scale: a line across the bar, its number on the scale it is
// counted on and, to the right, its name with the value. A thin leader joins the
// line to the name wherever nothing is printed between them. A label sits
// level with its line; when the two lines are close, side keeps the labels
// apart by putting one above and one below.
function ScaleMark({ mark, side, numberSide, labelX, leader }) {
  const fromEnd = mark.from === 'bottom';
  return (
    <>
      <div
        className={cn(
          'absolute -translate-y-1/2',
          mark.dashed ? 'border-t border-dashed border-foreground/60' : 'h-0.5 rounded-full bg-foreground'
        )}
        style={{
          left: fromEnd ? SCALE_WIDTH - 2 : SCALE_WIDTH - 8,
          width: fromEnd ? RIGHT_TICK_X + 6 - SCALE_WIDTH + 2 : BAR_WIDTH + 10,
          top: at(mark.value)
        }}
      />
      {leader && (
        <div
          className="absolute h-px -translate-y-1/2 bg-foreground/40"
          style={{ left: SCALE_WIDTH + BAR_WIDTH, width: labelX - 4 - (SCALE_WIDTH + BAR_WIDTH), top: at(mark.value) }}
        />
      )}
      <ScaleNumber value={mark.shown} position={mark.value} right={fromEnd} side={numberSide} />
      <span
        data-slot="scale-mark"
        data-side={side}
        className={cn(
          'absolute whitespace-nowrap font-mono text-[11px] leading-4 tabular-nums',
          mark.dashed ? 'text-muted-foreground' : 'text-foreground'
        )}
        style={{ left: labelX, top: at(mark.value), transform: SIDES[side] }}
      >
        {mark.name} {mm(mark.shown)} mm
      </span>
    </>
  );
}

// In Rapid Trigger, Head is the stretch at the top of the travel where it does
// not act and Bottom the one at the end of the travel, counted from there.
// Trig and Release are then a movement rather than a place, so they get no line
// and are stated below. In a fixed mode both lines are counted from the top.
function TravelDemo({ record }) {
  const scale = useRef(null);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const box = scale.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const update = () => setHeight(box.clientHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const rtOn = !!record?.rtOn;
  const marks = [];
  if (record) {
    if (rtOn) {
      marks.push({ name: 'Head', value: record.head, shown: record.head, from: 'top' });
      marks.push({ name: 'Bottom', value: MAX_TRAVEL - record.bottom, shown: record.bottom, from: 'bottom' });
    } else {
      marks.push({ name: 'Trig', value: record.fixedDown, shown: record.fixedDown, from: 'top' });
      marks.push({ name: 'Release', value: record.fixedUp, shown: record.fixedUp, dashed: true, from: 'top' });
    }
  }
  const placed = marks.filter(mark => Number.isFinite(mark.value) && Number.isFinite(mark.shown));
  const [upper, lower] = [...placed].sort((a, b) => a.value - b.value);
  // The height of a distance in millimetres, in pixels.
  const pixels = distance => (distance / MAX_TRAVEL) * height;
  // Until the scale is measured the labels are kept apart.
  const close = distance => height === 0 || pixels(distance) < 20;
  const crowded = placed.length === 2 && close(lower.value - upper.value);
  const sideOf = mark => (crowded ? (mark === upper ? 'above' : 'below') : 'center');
  // Two numbers on the same scale are kept apart the same way.
  const numberSideOf = mark => {
    const other = placed.find(item => item !== mark && item.from === mark.from);
    if (!other) return 'center';
    const distance = Math.abs(other.value - mark.value);
    const tight = height === 0 || pixels(distance) < NUMBER_HEIGHT + 1;
    return tight ? (mark.value < other.value ? 'above' : 'below') : 'center';
  };
  const numberCenter = mark => {
    const side = numberSideOf(mark);
    return pixels(mark.value) + (side === 'above' ? -NUMBER_SHIFT : side === 'below' ? NUMBER_SHIFT : 0);
  };
  const near = (ruler, value) => {
    // The numbers of the right scale are counted from the bottom, so their
    // place on the scale is the rest of the travel.
    const place = pixels(ruler === 'bottom' ? MAX_TRAVEL - value : value);
    return placed.some(mark => mark.from === ruler && Math.abs(numberCenter(mark) - place) < NUMBER_CLEAR);
  };
  const labelX = rtOn ? RIGHT_TEXT_X + RIGHT_WIDTH : SCALE_WIDTH + BAR_WIDTH + 12;
  // The numbers of the right scale end this far from the end of the travel; a
  // line below them reaches its name through them.
  const leaderTo = mark => !rtOn || mark.value < MAX_TRAVEL - RIGHT_LIMIT - TICK_STEP / 2;
  // The lighter part of the bar is the travel a press needs in a fixed mode,
  // and the stretch Rapid Trigger works in when it is on.
  const fill = !record
    ? null
    : rtOn
      ? Number.isFinite(record.head) && Number.isFinite(record.bottom)
        ? { top: at(record.head), bottom: at(record.bottom) }
        : null
      : Number.isFinite(record.fixedDown)
        ? { top: '0%', height: at(record.fixedDown) }
        : null;
  return (
    <div className="flex min-w-0 flex-1 flex-col justify-center gap-3">
      <div
        aria-hidden="true"
        className="relative h-[220px] max-h-[420px] min-h-[220px] w-full max-w-[260px] flex-1 select-none"
      >
        <div ref={scale} className="absolute inset-x-0" style={{ top: SCALE_PAD, bottom: SCALE_PAD }}>
          {TICKS.map(value => (
            <div key={value.toFixed(3)} className="absolute inset-x-0 -translate-y-1/2" style={{ top: at(value) }}>
              {!near('top', value) && (
                <span className="absolute left-0 w-10 -translate-y-1/2 text-right font-mono text-[10px] leading-none text-muted-foreground tabular-nums">
                  {value.toFixed(3)}
                </span>
              )}
              <span className="absolute h-px w-1.5 -translate-y-1/2 bg-border" style={{ left: SCALE_WIDTH - 8 }} />
            </div>
          ))}
          {rtOn &&
            RIGHT_TICKS.map(value => (
              <React.Fragment key={`end${value.toFixed(3)}`}>
                <span
                  className="absolute h-px w-1.5 -translate-y-1/2 bg-border"
                  style={{ left: RIGHT_TICK_X, top: at(MAX_TRAVEL - value) }}
                />
                {!near('bottom', value) && (
                  <ScaleNumber value={value} position={MAX_TRAVEL - value} right dim side="center" />
                )}
              </React.Fragment>
            ))}
          <div
            className="absolute overflow-hidden rounded-full bg-foreground/10"
            style={{ left: SCALE_WIDTH, width: BAR_WIDTH, top: 0, bottom: 0 }}
          >
            {fill && <div className="absolute inset-x-0 bg-foreground/35" style={fill} />}
          </div>
          {placed.map(mark => (
            <ScaleMark
              key={mark.name}
              mark={mark}
              side={sideOf(mark)}
              numberSide={numberSideOf(mark)}
              labelX={labelX}
              leader={mark.from !== 'bottom' && leaderTo(mark)}
            />
          ))}
        </div>
      </div>
      {record && (
        <p className="text-xs leading-4 text-muted-foreground">
          {rtOn
            ? `Head counts from the top of the travel and Bottom from its end. Rapid Trigger fires after ${mm(record.trigger)} mm of movement and resets after ${mm(record.release)} mm.`
            : `The key fires once it has travelled ${mm(record.fixedDown)} mm and resets below ${mm(record.fixedUp)} mm.`}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ pieces -- */

// A divider of the range grid: a vertical line from the width at which its
// two sides sit side by side, a horizontal one below it. The classes say
// where each half goes.
function RangeGap({ horizontal, vertical }) {
  return (
    <div className="contents">
      <Separator orientation="vertical" className={cn('hidden', vertical)} />
      <Separator className={horizontal} />
    </div>
  );
}

function ProfileRow({ model, actions }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <ToggleGroup
        type="single"
        aria-label="Device profile"
        value={String(model.layer)}
        disabled={model.busy || !model.connected}
        onValueChange={value => {
          if (value) actions.setProfile(Number(value));
        }}
        className="h-9 items-center rounded-lg bg-background/60 p-1"
      >
        {['M1', 'M2'].map((name, index) => (
          <ToggleGroupItem
            key={name}
            value={String(index)}
            className="h-7 rounded-md px-3 text-[13px] text-muted-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            {name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p className="flex items-center gap-5 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Triangle className="h-2 w-2 fill-current" aria-hidden="true" />
          Release · top
        </span>
        <span className="flex items-center gap-1.5">
          <Triangle className="h-2 w-2 rotate-180 fill-current" aria-hidden="true" />
          Trig · bottom
        </span>
      </p>
    </div>
  );
}

const SELECTION_TOOLS = [
  ['selectAll', ListChecks, 'Select all keys'],
  ['invert', ArrowLeftRight, 'Invert selection'],
  ['wasd', Keyboard, 'Select WASD'],
  ['keepOne', Crosshair, 'Keep one key'],
  ['clear', X, 'Clear selection']
];

function SelectionRail({ model, actions }) {
  return (
    <div
      role="group"
      aria-label="Selection tools"
      className="flex flex-wrap items-center gap-2 min-[1440px]:flex-col min-[1440px]:items-stretch"
    >
      {SELECTION_TOOLS.map(([action, Icon, label]) => (
        <Button
          key={action}
          variant="outline"
          size="sm"
          className="h-9 justify-start gap-2.5 px-3 text-[13px] font-normal min-[1440px]:w-full"
          disabled={model.busy || !model.connected}
          onClick={actions[action]}
        >
          <Icon aria-hidden="true" />
          {label}
        </Button>
      ))}
      {/* The card already says so when nothing is selected: the rail only counts a selection. */}
      {model.count > 0 && (
        <Badge variant="secondary" className="h-6 min-[1440px]:mt-1 min-[1440px]:self-start tabular-nums">
          {model.count} key{model.count === 1 ? '' : 's'} selected
        </Badge>
      )}
    </div>
  );
}

function MixedBadge() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" className="cursor-help font-normal">
          Mixed
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        The selected keys store different values. Apply writes the values shown here to all of them.
      </TooltipContent>
    </Tooltip>
  );
}

const DESCRIPTION = 'text-[13px] leading-5 text-muted-foreground';

/* ------------------------------------------------------------------- card -- */

function RangeCard({ model, actions }) {
  const [record, edit] = useTravelRecord(model, actions);
  const prefix = useId();
  const live = model.connected && !model.busy;
  const selected = live && model.count > 0;
  const rtOn = !!record?.rtOn;
  // Values that differ from what the keyboard stores are not written yet.
  const dirty =
    !!record && !!model.stored && (record.rtOn !== model.stored.rtOn || TRAVEL.some(key => record[key] !== model.stored[key]));

  const notice = !model.connected ? (
    <>
      <Unplug className="h-4 w-4 flex-none text-muted-foreground" aria-hidden="true" />
      <span className="font-medium text-foreground">Keyboard not connected.</span>
      <span className="text-muted-foreground">Key settings unlock when the device is read.</span>
    </>
  ) : model.count === 0 ? (
    <>
      <MousePointerClick className="h-4 w-4 flex-none text-muted-foreground" aria-hidden="true" />
      <span className="font-medium text-foreground">No keys selected.</span>
      <span className="text-muted-foreground">Click keys on the board or use the selection tools.</span>
    </>
  ) : null;

  return (
    <Card className="overflow-hidden rounded-2xl shadow-none">
      {notice && (
        <p role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-5 py-3 text-[13px]">
          {notice}
        </p>
      )}
      <CardContent className="p-0">
        <div className={RANGE_GRID}>
          <StudioColumn title="Trigger effect demo" className="min-[1180px]:row-span-3 min-[1460px]:row-span-1">
            <TravelDemo record={record} />
          </StudioColumn>
          <RangeGap
            horizontal="col-span-full min-[1180px]:hidden"
            vertical="min-[1180px]:block min-[1180px]:row-span-3 min-[1460px]:row-span-1"
          />
          <StudioColumn title="Trigger travel" actions={model.mixed ? <MixedBadge /> : null}>
            <p className={DESCRIPTION}>
              Fixed actuation and release points. The factory default for both is 1.000 mm.
            </p>
            <FieldGroup className="gap-5">
              <TravelField
                id={`${prefix}-down`}
                label="Press Down (Trigger)"
                value={record?.fixedDown}
                disabled={!selected || rtOn}
                onCommit={value => edit({ fixedDown: value })}
              />
              <TravelField
                id={`${prefix}-up`}
                label="Lift Up (Reset)"
                value={record?.fixedUp}
                disabled={!selected || rtOn}
                onCommit={value => edit({ fixedUp: value })}
              />
            </FieldGroup>
            {selected && rtOn && <Notice>Rapid Trigger is on, so the fixed points are stored but not active.</Notice>}
          </StudioColumn>
          <RangeGap
            horizontal="col-span-full min-[1180px]:col-span-1 min-[1180px]:col-start-3 min-[1460px]:hidden"
            vertical="min-[1460px]:block"
          />
          <StudioColumn
            title="Rapid Trigger (RT)"
            className="min-[1180px]:col-start-3 min-[1460px]:col-start-auto"
            actions={
              <Switch
                id={`${prefix}-rt`}
                aria-label="Rapid Trigger (RT)"
                size="sm"
                checked={rtOn}
                disabled={!selected}
                onCheckedChange={on => edit({ rtOn: on })}
              />
            }
          >
            <p className={DESCRIPTION}>
              Triggers and resets while the key is still moving, so a short counter-motion is enough for the next press.
            </p>
            <FieldGroup className="grid grid-cols-2 gap-x-4 gap-y-4 min-[1460px]:[&_[data-slot=field-label]]:min-h-8">
              <TravelField
                id={`${prefix}-trigger`}
                label="Press Down (Trigger)"
                value={record?.trigger}
                disabled={!selected || !rtOn}
                onCommit={value => edit({ trigger: value })}
              />
              <TravelField
                id={`${prefix}-release`}
                label="Lift Up (Release)"
                value={record?.release}
                disabled={!selected || !rtOn}
                onCommit={value => edit({ release: value })}
              />
              <TravelField
                id={`${prefix}-head`}
                label="Head"
                value={record?.head}
                disabled={!selected || !rtOn}
                onCommit={value => edit({ head: value })}
              />
              <TravelField
                id={`${prefix}-bottom`}
                label="Bottom"
                value={record?.bottom}
                disabled={!selected || !rtOn}
                onCommit={value => edit({ bottom: value })}
              />
            </FieldGroup>
            {selected && !rtOn && <Notice>Rapid Trigger is off. Turn it on to edit these values.</Notice>}
          </StudioColumn>
        </div>
      </CardContent>
      <CardFooter className="border-t px-4 py-2.5">
        <StudioStatus busy={model.busy} status={model.status} />
        {dirty && selected && <span className="flex-none text-xs text-muted-foreground">Not applied yet</span>}
        <ButtonGroup aria-label="HE profile file" className="ml-2 flex-none">
          <Button variant="outline" size="sm" className="h-9" disabled={!live} onClick={actions.export}>
            <FileDown />
            Export HE JSON
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="sm" className="h-9" disabled={!live} onClick={actions.import}>
                <FileUp />
                Import HE JSON
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">Import replaces the HE settings of the selected profile</TooltipContent>
          </Tooltip>
        </ButtonGroup>
        <Button size="sm" className="h-9 min-w-[124px] flex-none" disabled={!selected} onClick={actions.apply}>
          <Check />
          {model.count > 1 ? `Apply to ${model.count} keys` : 'Apply'}
        </Button>
      </CardFooter>
    </Card>
  );
}

/* ----------------------------------------------------------------- studio -- */

// The page renders into three mounts that ui-bridge.js places around the
// board: the profile row above it, the selection tools beside it and the
// settings card under it.
function RangeStudio({ model, actions }) {
  const top = document.getElementById('range-top');
  const rail = document.getElementById('range-rail');
  const card = document.getElementById('range-studio');
  return (
    <TooltipProvider delayDuration={400}>
      {top && createPortal(<ProfileRow model={model} actions={actions} />, top)}
      {rail && createPortal(<SelectionRail model={model} actions={actions} />, rail)}
      {card && createPortal(<RangeCard model={model} actions={actions} />, card)}
    </TooltipProvider>
  );
}

export default React.memo(RangeStudio);
