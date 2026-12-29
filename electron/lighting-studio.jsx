import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Check,
  LightbulbOff,
  ListChecks,
  LoaderCircle,
  MousePointerClick,
  Unplug,
  X
} from 'lucide-react';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from './components/ui/card';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { Slider } from './components/ui/slider';
import { Switch } from './components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from './components/ui/toggle-group';
import { ColumnGap, Notice, StudioColumn, StudioStatus } from './studio-kit';
import { cn } from './lib/utils';

// Lighting Effect page, built from shadcn/ui components. It follows the
// three-column layout of the reference: effect picker, lamp settings and color
// settings sit side by side under the keyboard preview.
//
// The page is a view. window.m6UI.lighting (ui-bridge.js) owns every device
// write, and the model it hands over is the state the keyboard reported.

const EQ = { mode: 1, label: 'EQ', hint: 'Reacts to system audio while this app is running, including from the tray' };

const BACK_EFFECTS = [
  { mode: 2, label: 'Normal', hint: 'Steady light' },
  { mode: 5, label: 'Stream', hint: 'Light travels across the board' },
  { mode: 3, label: 'Breath', hint: 'Slow fade in and out' },
  { mode: 4, label: 'Gradient', hint: 'Shifting color blend' },
  { mode: 6, label: 'Star', hint: 'Keys twinkle at random' },
  { mode: 7, label: 'Roll', hint: 'A band of light rolls over the board' }
];

const UNDER_EFFECTS = [
  { mode: 5, label: 'Stream', hint: 'Light travels under the board' },
  { mode: 3, label: 'Breath', hint: 'Slow fade in and out' },
  { mode: 6, label: 'Star', hint: 'Twinkling points' },
  { mode: 4, label: 'Gradient', hint: 'Shifting color blend' },
  { mode: 7, label: 'Normal', hint: 'Steady light' }
];

const PRESETS = [
  ['#FFFFFF', 'White'],
  ['#FF3B30', 'Red'],
  ['#FF9500', 'Orange'],
  ['#FFD400', 'Yellow'],
  ['#8CE99A', 'Lime'],
  ['#00E676', 'Green'],
  ['#00FFD1', 'Mint'],
  ['#00C2FF', 'Sky'],
  ['#0A6CFF', 'Blue'],
  ['#5B5BFF', 'Indigo'],
  ['#9B51E0', 'Violet'],
  ['#D400FF', 'Magenta'],
  ['#FF2D95', 'Pink'],
  ['#FF5C7A', 'Coral']
];

const LAYERS = [
  ['back', 'Back Light'],
  ['under', 'Under Light'],
  ['single', 'Single Light']
];

// Three columns side by side on a wide window, effect and lamp settings in two
// columns on a medium one, one column below that. The 1px tracks carry the
// vertical separators.
const STUDIO_GRID =
  'grid grid-cols-1 min-[760px]:grid-cols-[minmax(0,1.2fr)_1px_minmax(0,1fr)] min-[1100px]:grid-cols-[minmax(0,1.3fr)_1px_minmax(0,1fr)_1px_minmax(0,1.35fr)]';

const TILE =
  'studio-tile h-auto w-full min-w-0 flex-col gap-2 rounded-lg border-border bg-background/50 px-2 py-3 text-xs font-medium text-foreground transition-none hover:bg-accent hover:text-foreground data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground';

/* ------------------------------------------------------------------- color -- */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function hexToRgb(hex) {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!match) return null;
  const value = parseInt(match[1], 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function rgbToHex({ r, g, b }) {
  return (
    '#' +
    [r, g, b]
      .map(part => clamp(Math.round(part), 0, 255).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function rgbToHsv({ r, g, b }) {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const delta = max - Math.min(red, green, blue);
  let hue = 0;
  if (delta) {
    if (max === red) hue = ((green - blue) / delta) % 6;
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue = Math.round(hue * 60);
    if (hue < 0) hue += 360;
  }
  return { h: hue, s: max ? delta / max : 0, v: max };
}

function hsvToRgb({ h, s, v }) {
  const chroma = v * s;
  const secondary = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const [red, green, blue] =
    h < 60 ? [chroma, secondary, 0]
    : h < 120 ? [secondary, chroma, 0]
    : h < 180 ? [0, chroma, secondary]
    : h < 240 ? [0, secondary, chroma]
    : h < 300 ? [secondary, 0, chroma]
    : [chroma, 0, secondary];
  const match = v - chroma;
  return {
    r: Math.round((red + match) * 255),
    g: Math.round((green + match) * 255),
    b: Math.round((blue + match) * 255)
  };
}

/* ------------------------------------------------------------------- hooks -- */

// An optimistic value. The edit shows at once, the device readback replaces
// it, and a write the keyboard did not confirm is dropped when the round trip
// (busy -> idle) ends without reporting it. The timeout drops an edit whose
// write never started, so an unsaved value never stays on screen.
function useTransient(modelValue, busy) {
  const [draft, setDraftState] = useState(null);
  const inFlight = useRef(false);
  const timer = useRef(0);
  const busyNow = useRef(busy);
  busyNow.current = busy;

  useEffect(() => {
    if (busy) {
      inFlight.current = true;
      return;
    }
    if (inFlight.current) {
      inFlight.current = false;
      setDraftState(null);
    }
  }, [busy]);

  useEffect(() => {
    setDraftState(null);
  }, [modelValue]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const setDraft = useCallback(
    value => {
      setDraftState(value);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (!busyNow.current) setDraftState(current => (current === value ? null : current));
      }, 2500);
    },
    []
  );

  return [draft === null ? modelValue : draft, setDraft, draft !== null];
}

// Mirrors a color that is being picked onto the keyboard preview.
function usePreview(actions, color) {
  const none = color == null;
  useEffect(() => {
    actions.preview(none ? null : color);
  }, [actions, none, color]);
  useEffect(() => () => actions.preview(null), [actions]);
}

// A text field that keeps what is being typed and submits a complete value.
// parse() returns the color the text stands for, or null when it is not one.
function useColorField(value, parse, onCommit) {
  const [text, setText] = useState(value);
  useEffect(() => {
    setText(value);
  }, [value]);
  return {
    value: text,
    onChange: event => setText(event.target.value),
    onBlur: () => {
      if (text === value) return;
      const hex = parse(text);
      if (hex) onCommit(hex);
      else setText(value);
    },
    onKeyDown: event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (text === value) return;
      const hex = parse(text);
      if (hex) onCommit(hex);
      else setText(value);
    }
  };
}

/* -------------------------------------------------------------- primitives -- */

function EffectGlyph({ effect, pending }) {
  if (pending) return <LoaderCircle className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />;
  return (
    <span className="effect-glyph" data-effect={effect} aria-hidden="true">
      {[0, 1, 2, 3, 4].map(index => (
        <i key={index} style={{ '--i': index }} />
      ))}
    </span>
  );
}

function EffectTiles({ name, effects, value, pending, disabled, onSelect, showEq = false }) {
  return (
    <ToggleGroup
      type="single"
      aria-label={`${name} effect`}
      value={value == null ? '' : String(value)}
      disabled={disabled}
      onValueChange={next => {
        if (next) onSelect(Number(next));
      }}
      className="grid w-full grid-cols-3 gap-2"
    >
      {effects.map(effect => (
        <ToggleGroupItem
          key={effect.mode}
          value={String(effect.mode)}
          title={effect.hint}
          aria-busy={pending === effect.mode || undefined}
          className={TILE}
        >
          <EffectGlyph effect={effect.mode} pending={pending === effect.mode} />
          <span>{effect.label}</span>
        </ToggleGroupItem>
      ))}
      {showEq && (
        <ToggleGroupItem
          value="1"
          title={EQ.hint}
          aria-busy={pending === 1 || undefined}
          className={cn(TILE, 'col-span-3 flex-row justify-start gap-3 px-3 py-2.5')}
        >
          <EffectGlyph effect={1} pending={pending === 1} />
          <span>{EQ.label}</span>
          <span className="text-[11px] font-normal text-muted-foreground data-[state=on]:text-primary-foreground/70">
            System audio
          </span>
        </ToggleGroupItem>
      )}
    </ToggleGroup>
  );
}

function RangeRow({ label, value, disabled, hint, onValueChange, onValueCommit }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <Label className="text-[13px] text-foreground">{label}</Label>
        <output className="text-[13px] font-semibold tabular-nums text-foreground">
          {value == null ? '—' : `${value}%`}
        </output>
      </div>
      <Slider
        aria-label={label}
        value={[value ?? 0]}
        min={0}
        max={100}
        step={1}
        disabled={disabled}
        className="h-5"
        trackClassName="h-1.5"
        thumbClassName="h-4 w-4"
        onValueChange={([next]) => onValueChange?.(next)}
        onValueCommit={([next]) => onValueCommit?.(next)}
      />
      {hint && <p className="text-xs leading-5 text-muted-foreground">{hint}</p>}
    </div>
  );
}

function SwitchRow({ id, label, description, checked, disabled, onCheckedChange }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Label htmlFor={id} className="text-[13px] leading-4 text-foreground">
          {label}
        </Label>
        {description && (
          <span id={`${id}-hint`} className="text-xs leading-5 text-muted-foreground">
            {description}
          </span>
        )}
      </div>
      <Switch
        id={id}
        size="sm"
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        aria-describedby={description ? `${id}-hint` : undefined}
      />
    </div>
  );
}

/* ------------------------------------------------------------- color picker -- */

function ColorPicker({ id, value, disabled, onChange, onCommit }) {
  const rgb = hexToRgb(value) || { r: 255, g: 255, b: 255 };
  const hsv = rgbToHsv(rgb);
  // A gray has no hue; the slider keeps the last one so it does not jump to red.
  const lastHue = useRef(hsv.h);
  const hue = hsv.s > 0.02 ? hsv.h : lastHue.current;
  if (hsv.s > 0.02) lastHue.current = hsv.h;
  const area = useRef(null);

  const emit = (next, commit) => {
    const hex = rgbToHex(next);
    onChange(hex);
    if (commit) onCommit(hex);
  };

  const pick = event => {
    const box = area.current.getBoundingClientRect();
    const saturation = clamp((event.clientX - box.left) / box.width, 0, 1);
    const brightness = 1 - clamp((event.clientY - box.top) / box.height, 0, 1);
    emit(hsvToRgb({ h: hue, s: saturation, v: brightness }), false);
  };

  const onKeyDown = event => {
    if (disabled) return;
    const step = event.shiftKey ? 10 : 2;
    let saturation = hsv.s * 100;
    let brightness = hsv.v * 100;
    switch (event.key) {
      case 'ArrowLeft':
        saturation -= step;
        break;
      case 'ArrowRight':
        saturation += step;
        break;
      case 'ArrowUp':
        brightness += step;
        break;
      case 'ArrowDown':
        brightness -= step;
        break;
      case 'Home':
        saturation = 0;
        break;
      case 'End':
        saturation = 100;
        break;
      case 'PageUp':
        brightness = 100;
        break;
      case 'PageDown':
        brightness = 0;
        break;
      default:
      return;
    }
    event.preventDefault();
    emit(
      hsvToRgb({ h: hue, s: clamp(saturation, 0, 100) / 100, v: clamp(brightness, 0, 100) / 100 }),
      true
    );
  };

  // Moving the hue of a gray gives it a tint, so the drag shows a change.
  const fromHue = (next, commit) =>
    emit(hsvToRgb({ h: next, s: Math.max(hsv.s, 0.02), v: Math.max(hsv.v, 0.02) }), commit);

  return (
    <>
      <div
        ref={area}
        id={`${id}-area`}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="Saturation and brightness. Left and right change saturation, up and down change brightness."
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv.s * 100)}
        aria-valuetext={`Saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%`}
        aria-disabled={disabled || undefined}
        data-disabled={disabled || undefined}
        className="color-area aspect-square w-full"
        style={{ backgroundColor: `hsl(${hue} 100% 50%)` }}
        onPointerDown={event => {
          if (disabled) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pick(event);
        }}
        onPointerMove={event => {
          if (disabled || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          pick(event);
        }}
        onPointerUp={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          event.currentTarget.releasePointerCapture(event.pointerId);
          onCommit(value);
        }}
        onKeyDown={onKeyDown}
      >
        <span
          className="color-area-thumb"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
        />
      </div>
      <Slider
        aria-label="Hue"
        value={[hue]}
        min={0}
        max={359}
        step={1}
        disabled={disabled}
        className="h-4"
        trackClassName="hue-track h-3"
        rangeClassName="hue-range"
        thumbClassName="h-4 w-4 border-background shadow-[0_0_0_1px_rgb(0_0_0/0.45)]"
        thumbStyle={{ backgroundColor: `hsl(${hue} 100% 50%)` }}
        onValueChange={([next]) => fromHue(next, false)}
        onValueCommit={([next]) => fromHue(next, true)}
      />
    </>
  );
}

function ColorPresets({ value, disabled, onPick }) {
  return (
    <div role="group" aria-label="Preset colors" className="grid grid-cols-2 content-start gap-2">
      {PRESETS.map(([hex, name]) => (
        <button
          key={hex}
          type="button"
          className="color-swatch h-5 w-5 rounded-md transition-transform duration-150 hover:scale-110 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
          style={{ backgroundColor: hex }}
          aria-label={name}
          aria-pressed={value.toUpperCase() === hex}
          disabled={disabled}
          onClick={() => onPick(hex)}
        />
      ))}
    </div>
  );
}

function ColorField({ id, label, value, inputMode, className, disabled, parse, onCommit }) {
  const field = useColorField(value, parse, onCommit);
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <Label
        htmlFor={id}
        className="text-[10px] font-semibold uppercase leading-4 tracking-[0.1em] text-muted-foreground"
      >
        {label}
      </Label>
      <Input
        id={id}
        inputMode={inputMode}
        spellCheck={false}
        autoComplete="off"
        disabled={disabled}
        className="h-8 px-2 font-mono text-xs tabular-nums"
        {...field}
      />
    </div>
  );
}

function ColorFields({ id, value, disabled, onCommit }) {
  const rgb = hexToRgb(value) || { r: 255, g: 255, b: 255 };
  const channels = ['r', 'g', 'b'];
  return (
    <div className="grid min-w-[132px] flex-1 basis-[132px] grid-cols-3 gap-2">
      <ColorField
        id={`${id}-hex`}
        label="HEX"
        value={value.toUpperCase()}
        disabled={disabled}
        parse={text => {
          const parsed = hexToRgb(text);
          return parsed && rgbToHex(parsed);
        }}
        onCommit={onCommit}
        className="col-span-3"
      />
      {channels.map((channel, index) => (
        <ColorField
          key={channel}
          id={`${id}-${channel}`}
          label={channel.toUpperCase()}
          value={String(rgb[channel])}
          inputMode="numeric"
          disabled={disabled}
          parse={text =>
            /^\d{1,3}$/.test(text.trim())
              ? rgbToHex({ ...rgb, [channel]: clamp(Number(text), 0, 255) })
              : null
          }
          onCommit={onCommit}
        />
      ))}
    </div>
  );
}

// The color settings of one layer: picker, presets and exact values. onCommit
// receives the color and whether the preset was picked (which also switches
// the layer from the effect palette to that color).
function ColorPanel({ id, value, disabled, hint, onChange, onCommit }) {
  const edit = hex => {
    onChange(hex);
    onCommit(hex, false);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex w-[46%] min-w-[132px] max-w-[176px] flex-col gap-3">
          <ColorPicker id={id} value={value} disabled={disabled} onChange={onChange} onCommit={hex => onCommit(hex, false)} />
        </div>
        <ColorPresets value={value} disabled={disabled} onPick={hex => onCommit(hex, true)} />
        <ColorFields id={id} value={value} disabled={disabled} onCommit={edit} />
      </div>
      {hint && <p className="text-xs leading-5 text-muted-foreground">{hint}</p>}
    </div>
  );
}

function FullColorSwitch({ id, checked, disabled, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        Full color
      </Label>
      <Switch id={id} size="sm" checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

/* ------------------------------------------------------------------- layers -- */

function BackLightPanel({ model, busy, connected, actions }) {
  const [mode, setMode, modePending] = useTransient(model.mode, busy);
  const [color, setColor, colorPending] = useTransient(model.color, busy);
  const [customRgb, setCustomRgb] = useTransient(model.customRgb, busy);
  const [brightness, setBrightness] = useTransient(model.brightness, busy);
  const [speed, setSpeed] = useTransient(model.speed, busy);
  const [reverse, setReverse] = useTransient(model.reverse, busy);
  usePreview(actions, colorPending ? color : null);

  const eq = model.mode === 1;
  const live = connected && !busy;
  // The other settings wait until the effect on the keyboard is the selected one.
  const settled = live && model.ready && mode === model.mode;
  const supportsCustom = model.supportsCustomRgb && !eq;
  const fullColor = supportsCustom && !customRgb;
  const canColor = settled && model.canEditColor && !eq;
  const canSpeed = settled && model.canEditSpeed && !eq;
  const canDirection = settled && model.canEditDirection && !eq;
  const colorHint =
    eq || !model.canEditColor
      ? 'This effect has no color control.'
      : fullColor
        ? 'Full color uses the palette of the effect. Turn it off to pick a color.'
        : null;

  return (
    <>
      <StudioColumn title="Lighting effect">
        <EffectTiles
          name="Back Light"
          effects={BACK_EFFECTS}
          value={mode}
          pending={modePending ? mode : null}
          disabled={!live || !model.ready || !model.canSwitch}
          showEq={model.eqSupported !== false}
          onSelect={next => {
            setMode(next);
            actions.back.setMode(next);
          }}
        />
        {model.ready && !model.canSwitch && <Notice>This saved effect cannot be switched from here yet.</Notice>}
      </StudioColumn>
      <ColumnGap at="medium" />
      <StudioColumn title="Lamp effect">
        <RangeRow
          label="Brightness"
          value={brightness}
          disabled={!live || !model.brightnessReady}
          onValueChange={setBrightness}
          onValueCommit={next => actions.back.setBrightness(next)}
        />
        <RangeRow
          label="Speed"
          value={speed}
          disabled={!canSpeed}
          hint={canSpeed ? null : 'This effect has no speed control.'}
          onValueChange={setSpeed}
          onValueCommit={next => actions.back.setSpeed(next)}
        />
        <SwitchRow
          id="studio-back-reverse"
          label="Reverse direction"
          description={canDirection ? 'Runs the effect the other way' : 'Stream and Roll only'}
          checked={reverse}
          disabled={!canDirection}
          onCheckedChange={on => {
            setReverse(on);
            actions.back.setReverse(on);
          }}
        />
      </StudioColumn>
      <ColumnGap at="wide" />
      <StudioColumn
        title="Color"
        className="col-span-full min-[1100px]:col-span-1"
        actions={
          supportsCustom && (
            <FullColorSwitch
              id="studio-back-full-color"
              checked={fullColor}
              disabled={!live || !model.ready}
              onChange={on => {
                setCustomRgb(!on);
                actions.back.setCustomRgb(!on);
              }}
            />
          )
        }
      >
        <ColorPanel
          id="studio-back-color"
          value={color}
          disabled={!canColor || fullColor}
          hint={colorHint}
          onChange={setColor}
          onCommit={actions.back.setColor}
        />
      </StudioColumn>
    </>
  );
}

function UnderLightPanel({ model, busy, connected, actions }) {
  const [mode, setMode, modePending] = useTransient(model.mode, busy);
  const [color, setColor, colorPending] = useTransient(model.color, busy);
  const [customRgb, setCustomRgb] = useTransient(model.customRgb, busy);
  const [brightness, setBrightness] = useTransient(model.brightness, busy);
  const [speed, setSpeed] = useTransient(model.speed, busy);
  const [sync, setSync] = useTransient(model.sync, busy);
  usePreview(actions, colorPending ? color : null);

  const live = connected && !busy;
  // Normal Sync locks the Under Light to the rest of the keyboard.
  const independent = live && model.ready && model.independent;
  const settled = independent && mode === model.mode;
  const supportsCustom = model.supportsCustomRgb;
  const fullColor = supportsCustom && !customRgb;
  const canColor = settled && model.canEditColor;
  const canSpeed = settled && model.canEditSpeed;
  const colorHint = !model.canEditColor
    ? 'This effect has no color control.'
    : fullColor
      ? 'Full color uses the palette of the effect. Turn it off to pick a color.'
      : null;

  return (
    <>
      <StudioColumn title="Lighting effect">
        <EffectTiles
          name="Under Light"
          effects={UNDER_EFFECTS}
          value={mode}
          pending={modePending ? mode : null}
          disabled={!independent || !model.canSwitch}
          onSelect={next => {
            setMode(next);
            actions.under.setMode(next);
          }}
        />
        {live && model.sync && (
          <Notice>Normal Sync is on. Turn it off under Lamp effect to edit the Under Light.</Notice>
        )}
        {model.ready && !model.canSwitch && <Notice>This saved effect cannot be switched from here yet.</Notice>}
      </StudioColumn>
      <ColumnGap at="medium" />
      <StudioColumn title="Lamp effect">
        <RangeRow
          label="Brightness"
          value={brightness}
          disabled={!live || !model.ready}
          onValueChange={setBrightness}
          onValueCommit={next => actions.under.setBrightness(next)}
        />
        <RangeRow
          label="Speed"
          value={speed}
          disabled={!canSpeed}
          hint={canSpeed ? null : 'This effect has no speed control.'}
          onValueChange={setSpeed}
          onValueCommit={next => actions.under.setSpeed(next)}
        />
        <SwitchRow
          id="studio-under-sync"
          label="Normal Sync"
          description={model.sync ? 'Independent Under Light effects are locked' : 'Locks the Under Light effect'}
          checked={sync}
          disabled={!live || !model.canEditSync}
          onCheckedChange={on => {
            setSync(on);
            actions.under.setSync(on);
          }}
        />
      </StudioColumn>
      <ColumnGap at="wide" />
      <StudioColumn
        title="Color"
        className="col-span-full min-[1100px]:col-span-1"
        actions={
          supportsCustom && (
            <FullColorSwitch
              id="studio-under-full-color"
              checked={fullColor}
              disabled={!independent}
              onChange={on => {
                setCustomRgb(!on);
                actions.under.setCustomRgb(!on);
              }}
            />
          )
        }
      >
        <ColorPanel
          id="studio-under-color"
          value={color}
          disabled={!canColor || fullColor}
          hint={colorHint}
          onChange={setColor}
          onCommit={actions.under.setColor}
        />
      </StudioColumn>
    </>
  );
}

function SingleLightPanel({ model, busy, connected, actions }) {
  const live = connected && !busy;
  const count = model.selected.length;
  const stored = model.first && model.first.enabled ? model.first.color : null;
  const lastPick = useRef('#FFFFFF');
  // The color to apply. A new selection starts from the color the keyboard stores.
  const [pick, setPick] = useState(null);
  useEffect(() => {
    setPick(null);
  }, [model.first ? model.first.id : null, count]);
  if (pick) lastPick.current = pick;
  const value = pick || stored || lastPick.current;
  usePreview(actions, pick);

  const [brightness, setBrightness] = useTransient(model.first ? model.first.brightness : null, busy);

  return (
    <>
      <StudioColumn
        title="Keys"
        actions={
          <Badge variant="secondary" className="tabular-nums">
            {count} selected
          </Badge>
        }
      >
        <div className="flex min-h-16 flex-wrap content-start gap-1.5 rounded-lg bg-background/50 px-3 py-2.5">
          {model.keys.length ? (
            model.keys.map(key => (
              <Badge key={key.id} variant="outline" translate="no" className="font-mono text-[11px] font-semibold">
                {key.label}
              </Badge>
            ))
          ) : (
            <p className="flex items-center gap-2 self-center text-xs text-muted-foreground">
              <MousePointerClick className="h-4 w-4 flex-none" aria-hidden="true" />
              Click keys on the keyboard to select them
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2.5"
            disabled={!live || !count}
            onClick={actions.single.selectAll}
          >
            <ListChecks />
            Select all
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2.5"
            disabled={!live || !count}
            onClick={actions.single.clear}
          >
            <X />
            Clear
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            className="h-9"
            disabled={!live || !model.ready || !count}
            onClick={() => actions.single.setColor(value)}
          >
            <Check />
            Apply color{count ? ` to ${count} ${count === 1 ? 'key' : 'keys'}` : ''}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-9"
            disabled={!live || !model.ready || !count}
            onClick={actions.single.turnOff}
          >
            <LightbulbOff />
            Turn off{count ? ' for selected keys' : ''}
          </Button>
        </div>
      </StudioColumn>
      <ColumnGap at="medium" />
      <StudioColumn title="Selected keys">
        <div className="flex items-center gap-3">
          <span
            className="h-9 w-9 flex-none rounded-md shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)]"
            style={{ backgroundColor: stored || '#000000' }}
            aria-hidden="true"
          />
          <div className="flex min-w-0 flex-col">
            <span className="text-[13px] font-semibold tabular-nums text-foreground">
              {model.first ? stored || 'Following Back Light' : 'No keys selected'}
            </span>
            <span className="text-xs text-muted-foreground">
              {model.mixed
                ? 'Mixed values'
                : model.first
                  ? `Single Light ${stored ? 'on' : 'off'}`
                  : 'Stored light shows here'}
            </span>
          </div>
        </div>
        <RangeRow
          label="Brightness"
          value={brightness}
          disabled={!live || !model.ready || !model.first}
          hint={model.first ? null : 'Select keys to set their brightness'}
          onValueChange={setBrightness}
          onValueCommit={next => actions.single.setBrightness(next)}
        />
      </StudioColumn>
      <ColumnGap at="wide" />
      <StudioColumn title="Color" className="col-span-full min-[1100px]:col-span-1">
        <ColorPanel
          id="studio-single-color"
          value={value}
          disabled={!live || !model.ready}
          onChange={setPick}
          onCommit={() => actions.single.setColor(value)}
        />
      </StudioColumn>
    </>
  );
}

function LayerTabs({ value, onValueChange, disabled }) {
  const listRef = useRef(null);
  const triggers = useRef({});
  const [box, setBox] = useState(null);
  // The pill travels only when the user picks another tab. It appears in
  // place when the page opens: the studio is measured while it is hidden and
  // would otherwise grow out of nothing, and it snaps when the labels change
  // width with the language. `ready` lets the transition start once the pill
  // has been placed without one.
  const [ready, setReady] = useState(false);
  const shown = useRef(false);
  const i18n = window.M6I18N;

  // The active layer is a real sliding pill: measure where the selected tab
  // sits and let the thumb travel there. Its labels are a second, aria-hidden
  // copy inside the thumb, so the dark label is clipped to the white pill and
  // the muted label stays on the list. The pill never mixes its two colours.
  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const listRect = list.getBoundingClientRect();
    // Not on screen: nothing to place, and the last placement is kept.
    if (listRect.width === 0) {
      shown.current = false;
      return;
    }
    const active = triggers.current[value];
    if (!active) return;
    if (!shown.current) {
      shown.current = true;
      setReady(false);
    }
    const rect = active.getBoundingClientRect();
    const widths = LAYERS.map(([id]) => {
      const el = triggers.current[id];
      return el ? el.getBoundingClientRect().width : 0;
    });
    const first = triggers.current[LAYERS[0][0]];
    const originX = first ? first.getBoundingClientRect().left - listRect.left : 0;
    const next = {
      x: rect.left - listRect.left,
      y: rect.top - listRect.top,
      w: rect.width,
      h: rect.height,
      listW: listRect.width,
      listH: listRect.height,
      widths,
      originX,
    };
    setBox(prev => {
      if (prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h &&
          prev.listW === next.listW && prev.listH === next.listH && prev.originX === next.originX &&
          prev.widths.every((w, i) => w === next.widths[i])) return prev;
      return next;
    });
  }, [value]);

  useLayoutEffect(() => {
    let alive = true;
    measure();
    const list = listRef.current;
    if (!list) return;
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    Object.values(triggers.current).forEach(el => {
      if (el) observer.observe(el);
    });
    window.addEventListener('resize', measure);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { if (alive) measure(); });
    }
    return () => {
      alive = false;
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  // New labels are wider or narrower: place the pill again before it may move.
  useEffect(() => {
    if (!i18n) return undefined;
    return i18n.onChange(() => {
      shown.current = false;
      setReady(false);
      measure();
    });
  }, [i18n, measure]);

  // The placement is painted first; the transition is switched on after it.
  useEffect(() => {
    if (ready || !box) return undefined;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [ready, box]);

  const style = box ? {
    '--tab-x': `${box.x}px`,
    '--tab-y': `${box.y}px`,
    '--tab-w': `${box.w}px`,
    '--tab-h': `${box.h}px`,
    '--list-w': `${box.listW}px`,
    '--list-h': `${box.listH}px`,
    '--labels-x': `${box.originX}px`,
  } : undefined;

  return (
    <TabsList ref={listRef} aria-label="Lighting layer" data-ready={ready ? 'true' : undefined} className="studio-layer-tabs h-9 bg-background/60" style={style}>
      {box && (
        <span className="studio-tab-thumb" aria-hidden="true">
          <span className="studio-tab-thumb-labels">
            {LAYERS.map(([id, title], i) => (
              <span key={id} style={{ width: `${box.widths[i]}px` }}>{title}</span>
            ))}
          </span>
        </span>
      )}
      {LAYERS.map(([id, title]) => (
        <TabsTrigger
          key={id}
          value={id}
          ref={el => { triggers.current[id] = el; }}
          disabled={disabled}
          className="studio-layer-tab rounded-lg px-3 text-[13px]"
        >
          {title}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

/* ------------------------------------------------------------------- studio -- */

function LightingStudio({ model, tab, onTabChange, actions }) {
  const layer = model[tab] || model.back;
  const [power, setPower] = useTransient(layer.enabled, model.busy);
  const canPower = model.connected && !model.busy && layer.canEditEnabled;
  // Every panel gets its own layer model: a panel can still be mounted for a
  // moment while another tab becomes active.
  const shared = { busy: model.busy, connected: model.connected, actions };

  return (
    <Tabs value={tab} onValueChange={onTabChange}>
      <Card className="overflow-hidden rounded-2xl shadow-none">
        <CardHeader className="flex-row items-center justify-between gap-4 space-y-0 border-b px-4 py-3">
          <LayerTabs value={tab} onValueChange={onTabChange} disabled={model.busy} />
          <div className="flex items-center gap-3">
            <Label htmlFor="studio-power" className="text-[13px] text-foreground">
              {LAYERS.find(([id]) => id === tab)[1]}
            </Label>
            <Switch
              id="studio-power"
              size="sm"
              checked={power}
              disabled={!canPower}
              onCheckedChange={on => {
                setPower(on);
                actions[tab].setPower(on);
              }}
            />
            <span className="w-6 text-xs tabular-nums text-muted-foreground">{power ? 'On' : 'Off'}</span>
          </div>
        </CardHeader>
        {!model.connected && (
          <p role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-5 py-3 text-[13px]">
            <Unplug className="h-4 w-4 flex-none text-muted-foreground" aria-hidden="true" />
            <span className="font-medium text-foreground">Keyboard not connected.</span>
            <span className="text-muted-foreground">Lighting controls unlock when the device is read.</span>
          </p>
        )}
        <CardContent className="p-0">
          <TabsContent value="back" className="mt-0">
            <div className={STUDIO_GRID}>
              <BackLightPanel {...shared} model={model.back} />
            </div>
          </TabsContent>
          <TabsContent value="under" className="mt-0">
            <div className={STUDIO_GRID}>
              <UnderLightPanel {...shared} model={model.under} />
            </div>
          </TabsContent>
          <TabsContent value="single" className="mt-0">
            <div className={STUDIO_GRID}>
              <SingleLightPanel {...shared} model={model.single} />
            </div>
          </TabsContent>
        </CardContent>
        <CardFooter className="border-t px-4 py-2.5">
          <StudioStatus busy={model.busy} status={layer.status} />
        </CardFooter>
      </Card>
    </Tabs>
  );
}

export default React.memo(LightingStudio);
