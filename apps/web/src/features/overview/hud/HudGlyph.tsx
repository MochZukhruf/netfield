import type { HudIconName } from "@/components/security/HudIcons";

type GlyphName = HudIconName | "settings" | "mail" | "warning" | "layers" | "power" | "activity";

const glyphs: Record<GlyphName, React.ReactNode> = {
  settings: <path fillRule="evenodd" d="m14 1 4 .1.8 3.2 2 .9 2.9-1.6 2.9 2.9-1.6 2.9.9 2 3.2.8v4.1l-3.2.9-.9 2 1.6 2.9-2.9 2.9-2.9-1.6-2 .9-.8 3.2H14l-.9-3.2-2-.9-2.9 1.6-2.9-2.9 1.6-2.9-.9-2-3.2-.9v-4.1l3.2-.8.9-2-1.6-2.9 2.9-2.9 2.9 1.6 2-.9L14 1Zm2 8a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z"/>,
  mail: <path d="M2 9 16 3l14 6-14 7L2 9Zm0 3 11 5-11 7Zm28 0v14H4l13-8Z"/>,
  warning: <path fillRule="evenodd" d="M16 2 31 28H1L16 2Zm-2 9 .7 9h2.6l.7-9Zm.4 12v3h3.2v-3Z"/>,
  radar: <path d="m16 1 7 7-7 7-7-7 7-7Zm-9 10 5 5-6 6-5-5Zm18 0 6 6-5 5-6-6ZM8 21l8-6 8 6-3 9H11Z"/>,
  terminal: <path fillRule="evenodd" d="M3 4h26v22H3V4Zm4 5v4l4 3-4 3v4l9-7-9-7Zm10 10v3h8v-3ZM1 28h30v3H1Z"/>,
  shield: <path fillRule="evenodd" d="m16 1 14 5-3 14-11 11L5 20 2 6l14-5Zm0 5L8 9l2 9 6 6 6-6 2-9-8-3Zm-2 4h4l-.7 7h-2.6Zm.3 9h3.4v3h-3.4Z"/>,
  nodes: <path d="m16 1 6 5-6 5-6-5 6-5ZM1 13l7-6 6 6-7 6Zm17 0 6-6 7 6-6 6ZM7 22l8-8 10 8-3 8H11Z"/>,
  network: <path d="m15 1 3 2-1 21h4L20 8l4 3 4 16h3v3H1v-3h4l5-16 3-4-2 17h3Z"/>,
  casefile: <path fillRule="evenodd" d="M4 5h8l4 3h13v19H3V5h1Zm8 10v4h9v-4Z"/>,
  graph: <path d="m16 1 4 4-4 4-4-4Zm-9 8 5 4-2 3 4 5h4l4-5-2-3 5-4 5 4-4 6h-2l-6 8-2 4-2-4-6-8H6l-4-6Z"/>,
  vault: <path fillRule="evenodd" d="M3 5h26v23H3V5Zm13 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4 4 4-4 4-4-4Z"/>,
  intel: <path fillRule="evenodd" d="M2 5h22v3H2Zm0 5h24v3H2Zm0 5h12a9 9 0 0 0 1 11H2Zm20-2a7 7 0 1 1-3.4 13.1A7 7 0 0 1 22 13Zm0 3.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2Zm4 8 5 5-2 2-5-5Z"/>,
  workflow: <path d="M11 2h10v8H11ZM2 21h9v8H2Zm19 0h9v8h-9ZM6 14h8v-3h4v3h9v6h-3v-3h-6v5h-4v-5H9v3H6Z"/>,
  scan: <path d="M2 3h9v4H6v5H2Zm19 0h9v9h-4V7h-5ZM2 20h4v5h5v4H2Zm24 0h4v9h-9v-4h5ZM16 8l8 8-8 8-8-8Z"/>,
  sliders: <path d="M2 6h11V3h4v3h13v4H17v3h-4v-3H2Zm0 15h5v-3h4v3h19v4H11v3H7v-3H2Z"/>,
  layers: <path d="M16 2 31 11l-15 9L1 11Zm-12 14 12 7 12-7 3 2-15 9L1 18Zm0 7 12 7 12-7 2 2-14 7L2 25Z"/>,
  power: <path d="M14 2h4v15h-4ZM9 6l2 4a9 9 0 1 0 10 0l2-4a13 13 0 1 1-14 0Z"/>,
  activity: <path d="M2 22h5v8H2Zm8-5h5v13h-5Zm8 2h5v11h-5Zm8-8h5v19h-5ZM2 15l9-8 6 4 8-8h-5V0h11v11h-3V6l-10 10-7-4-7 7Z"/>
};

export function HudGlyph({ name }: { name: GlyphName }) {
  return <svg className="hud-glyph" aria-hidden="true" viewBox="0 0 32 32" fill="currentColor">{glyphs[name]}</svg>;
}
