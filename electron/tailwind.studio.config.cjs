const animate = require('tailwindcss-animate');

// Tailwind entry for the shadcn studios (components/ui, lighting-studio.jsx,
// range-studio.jsx, programming-studio.jsx and the blocks they share in
// studio-kit.jsx).
// It is compiled by build-ui.cjs without cascade layers and loaded after the
// hand-written stylesheets, so its utilities outrank the element rules that
// predate Tailwind in this project. The app-wide styles keep using
// tailwind.config.cjs.

// ui-theme.css stores every color as a complete OKLCH value, so an alpha
// modifier is produced with color-mix instead of an RGB channel split. Tailwind
// probes function colors with the --tw-bg-opacity variable itself, which the
// calc() form turns into a valid percentage.
const token = name => ({ opacityValue }) =>
  opacityValue === undefined
    ? `var(${name})`
    : `color-mix(in oklch, var(${name}) calc(${opacityValue} * 100%), transparent)`;
const pair = name => ({ DEFAULT: token(name), foreground: token(`${name}-foreground`) });

module.exports = {
  darkMode: 'class',
  content: ['./components/ui/**/*.{js,jsx}', './lighting-studio.jsx', './range-studio.jsx', './programming-studio.jsx', './studio-kit.jsx'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Figtree', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace']
      },
      colors: {
        border: token('--border'),
        input: token('--input'),
        ring: token('--ring'),
        background: token('--background'),
        foreground: token('--foreground'),
        primary: pair('--primary'),
        secondary: pair('--secondary'),
        destructive: pair('--destructive'),
        muted: pair('--muted'),
        accent: pair('--accent'),
        popover: pair('--popover'),
        card: pair('--card')
      },
      borderRadius: {
        sm: 'calc(var(--radius) - 4px)',
        md: 'calc(var(--radius) - 2px)',
        lg: 'var(--radius)',
        xl: 'calc(var(--radius) * 1.4)',
        '2xl': 'calc(var(--radius) * 1.8)'
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' }
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' }
        }
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out'
      }
    }
  },
  corePlugins: { preflight: false },
  plugins: [animate]
};
