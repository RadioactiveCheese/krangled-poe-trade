// Krangled presentation is shared by both games. Keep EE2's additional colors.
const krangled = require('../../renderer/tailwind.config.js')
// CSS custom properties can contain hex colors. color-mix also supports the
// opacity modifiers used by EE2 (for example bg-gray-300/30).
function withOpacity(colors) {
  return Object.fromEntries(Object.entries(colors).map(([name, value]) => [name,
    typeof value === 'object' ? withOpacity(value) :
    typeof value === 'string' && value.startsWith('var(') ?
      ({ opacityValue }) => opacityValue === undefined ? value :
        `color-mix(in srgb, ${value} calc(${opacityValue} * 100%), transparent)` : value
  ]))
}
module.exports = {
  ...krangled,
  content: ['./src/**/*.{ts,vue}', '../../renderer/src/web/**/*.{ts,vue}'],
  theme: { ...krangled.theme, colors: { ...withOpacity(krangled.theme.colors), ...{
  "fire": "#c80000",
  "cold": "#5aadff",
  "lightning": "#ffff00",
  "rose": {
    "100": "#ffe4e6",
    "200": "#fecdd3",
    "300": "#fda4af",
    "400": "#fb7185",
    "500": "#f43f5e",
    "600": "#e11d48",
    "700": "#be123c",
    "800": "#9f1239",
    "900": "#881337"
  },
  "fuchsia": {
    "100": "#fae8ff",
    "200": "#f5d0fe",
    "300": "#f0abfc",
    "400": "#e879f9",
    "500": "#d946ef",
    "600": "#c026d3",
    "700": "#a21caf",
    "800": "#86198f",
    "900": "#701a75"
  },
  "slate": {
    "100": "#f1f5f9",
    "200": "#e2e8f0",
    "300": "#cbd5e1",
    "400": "#94a3b8",
    "500": "#64748b",
    "600": "#475569",
    "700": "#334155",
    "800": "#1e293b",
    "900": "#0f172a"
  }
} } }
}
