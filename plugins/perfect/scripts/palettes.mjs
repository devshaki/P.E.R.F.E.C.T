// One palette per theme, shared by the status line, the World view and the tutorial.
export const PALETTES = {
  launch: { accent: '#ff5a00', text: '#ece9e2', muted: '#928e85', ok: '#3fbf6f', warn: '#f0b429', bad: '#e5484d', info: '#6fb3ff' },
  panther: { accent: '#2dd4bf', text: '#dde6e4', muted: '#7d8f8c', ok: '#4ade80', warn: '#facc15', bad: '#f87171', info: '#60a5fa' },
  neon: { accent: '#c084fc', text: '#e9e4ff', muted: '#8b84a8', ok: '#34f5c5', warn: '#ffd166', bad: '#ff4d8d', info: '#22d3ee' },
  desert: { accent: '#b4532a', text: '#3b2f25', muted: '#8a7560', ok: '#4d7c32', warn: '#b7791f', bad: '#b42318', info: '#2c6e8f' },
  paper: { accent: '#1d4ed8', text: '#1f2328', muted: '#6e7781', ok: '#1a7f37', warn: '#9a6700', bad: '#cf222e', info: '#0969da' },
  mono: { accent: '#f5f5f5', text: '#d4d4d4', muted: '#737373', ok: '#d4d4d4', warn: '#a3a3a3', bad: '#ffffff', info: '#a3a3a3' },
};

export function paint(hex, text) {
  if (process.env.NO_COLOR) return text;
  const n = parseInt(hex.slice(1), 16);
  return `\x1b[38;2;${(n >> 16) & 255};${(n >> 8) & 255};${n & 255}m${text}\x1b[0m`;
}
