// Draws every image the board is built from: one SVG per square look
// (colour × piece × highlight), the frame around the board and the buttons.
// They never change between moves, so GitHub can cache them; each move only
// rewrites which file each square points at.
//
//   node src/tiles.mjs

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SQ, TILES_DIR } from "./config.mjs";

const PIECES = JSON.parse(readFileSync(path.join(import.meta.dirname, "pieces.json"), "utf8"));

export const theme = {
  light: "#ede4d1",
  dark: "#b89c78",
  frame: "#1a1917",
  frameInk: "#ece6d9",
  ink: "#171614",
  last: "rgba(222, 178, 52, 0.48)",
  selected: "rgba(217, 58, 38, 0.38)",
  check: "#e0381f",
  target: "rgba(23, 22, 20, 0.26)",
};

const MONO = `ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace`;
const SANS = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif`;

/** Highlight states a square can be drawn in. */
export const STATES = ["base", "last", "check", "sel", "dot", "lastdot", "cap", "lastcap"];

/** File name for a square look. piece: "wK" … or "e" for empty. */
export const tileName = (light, piece, state) => `${light ? "l" : "d"}-${piece}-${state}.svg`;

const svg = (w, h, body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
  (defs ? `<defs>${defs}</defs>` : "") +
  body +
  `</svg>\n`;

function pieceGroup(code, size, x = 0, y = 0) {
  const inner = PIECES[code].replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const s = (size / 45) * 0.96;
  const off = (size - 45 * s) / 2;
  return `<g transform="translate(${x + off} ${y + off}) scale(${s})">${inner}</g>`;
}

// A faint paper grain, the same on every square so the board reads as one sheet.
const GRAIN_DEFS =
  `<filter id="g" x="0" y="0" width="100%" height="100%">` +
  `<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" stitchTiles="stitch"/>` +
  `<feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.07 0"/></filter>`;

function tile(light, piece, state) {
  const n = SQ;
  let defs = GRAIN_DEFS;
  let body = `<rect width="${n}" height="${n}" fill="${light ? theme.light : theme.dark}"/>`;
  body += `<rect width="${n}" height="${n}" filter="url(#g)"/>`;

  if (state.startsWith("last")) body += `<rect width="${n}" height="${n}" fill="${theme.last}"/>`;
  if (state === "sel") body += `<rect width="${n}" height="${n}" fill="${theme.selected}"/>`;
  if (state === "check") {
    defs +=
      `<radialGradient id="c" cx="50%" cy="50%" r="50%">` +
      `<stop offset="0" stop-color="${theme.check}" stop-opacity="1"/>` +
      `<stop offset="0.3" stop-color="${theme.check}" stop-opacity="0.9"/>` +
      `<stop offset="1" stop-color="${theme.check}" stop-opacity="0"/></radialGradient>`;
    body += `<rect width="${n}" height="${n}" fill="url(#c)"/>`;
  }
  if (state.endsWith("dot")) body += `<circle cx="${n / 2}" cy="${n / 2}" r="${n * 0.15}" fill="${theme.target}"/>`;
  if (state.endsWith("cap")) {
    // Four corner wedges, so the piece under attack stays readable.
    const c = n * 0.28;
    body +=
      `<path fill="${theme.target}" d="M0 0h${c}L0 ${c}z M${n} 0v${c}L${n - c} 0z ` +
      `M0 ${n}v${-c}L${c} ${n}z M${n} ${n}h${-c}L${n} ${n - c}z"/>`;
  }
  if (piece !== "e") body += pieceGroup(piece, n);
  return svg(n, n, body, defs);
}

// Frame: rank numbers on the left, a thin edge on the right, file letters
// above and below. Bars are at least as tall as a line of README text, so
// the rows stack without gaps.
export const FRAME = { rank: 14, edge: 6, bar: 26, title: 52 };
export const BOARD_W = FRAME.rank + SQ * 8 + FRAME.edge;

// The top bar doubles as the game's title, so the board is the first thing in
// its column and drops below the about section when the column is too narrow.
function bar(top) {
  const r = 10;
  const w = BOARD_W;
  const h = top ? FRAME.title : FRAME.bar;
  const shape = top
    ? `M0 ${h}V${r}a${r} ${r} 0 0 1 ${r}-${r}H${w - r}a${r} ${r} 0 0 1 ${r} ${r}V${h}z`
    : `M0 0H${w}V${h - r}a${r} ${r} 0 0 1-${r} ${r}H${r}a${r} ${r} 0 0 1-${r}-${r}z`;
  let body = `<path d="${shape}" fill="${theme.frame}"/>`;
  if (top) {
    body +=
      pieceGroup("wN", 20, 11, 6) +
      `<text x="36" y="21" font-family="${SANS}" font-size="12" font-weight="700" letter-spacing="0.9" fill="${theme.frameInk}">PLAY CHESS ON MY PROFILE</text>`;
  }
  const y = top ? h - 8 : 16;
  "abcdefgh".split("").forEach((f, i) => {
    const x = FRAME.rank + SQ * i + SQ / 2;
    body += `<text x="${x}" y="${y}" text-anchor="middle" font-family="${MONO}" font-size="10" letter-spacing="0.5" fill="${theme.frameInk}" fill-opacity="0.62">${f.toUpperCase()}</text>`;
  });
  return svg(w, h, body);
}

function rankLabel(rank) {
  const body =
    `<rect width="${FRAME.rank}" height="${SQ}" fill="${theme.frame}"/>` +
    `<text x="${FRAME.rank / 2 + 1}" y="${SQ / 2 + 3.5}" text-anchor="middle" font-family="${MONO}" font-size="10" fill="${theme.frameInk}" fill-opacity="0.62">${rank}</text>`;
  return svg(FRAME.rank, SQ, body);
}

const edge = () => svg(FRAME.edge, SQ, `<rect width="${FRAME.edge}" height="${SQ}" fill="${theme.frame}"/>`);

/** A pill button with a piece on it: "Join White" / "Join Black". Two fit
 * side by side under the board. */
export const BUTTON = { w: 136, h: 40 };

function button(color) {
  const { w, h } = BUTTON;
  const white = color === "w";
  const bg = white ? "#f4efe4" : theme.frame;
  const fg = white ? theme.ink : theme.frameInk;
  const stroke = white ? "rgba(23,22,20,0.22)" : "rgba(236,230,217,0.18)";
  const body =
    `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="${h / 2}" fill="${bg}" stroke="${stroke}"/>` +
    pieceGroup(white ? "wK" : "bK", 24, 9, 8) +
    `<text x="38" y="25" font-family="${SANS}" font-size="13.5" font-weight="600" fill="${fg}">Join ${white ? "White" : "Black"}</text>`;
  return svg(w, h, body);
}

function icon(code, size = 22) {
  return svg(size, size, pieceGroup(code, size));
}

export function writeTiles() {
  rmSync(TILES_DIR, { recursive: true, force: true });
  mkdirSync(TILES_DIR, { recursive: true });
  const write = (name, data) => writeFileSync(path.join(TILES_DIR, name), data);
  const pieces = Object.keys(PIECES);
  for (const light of [true, false]) {
    for (const state of ["base", "last", "dot", "lastdot"]) write(tileName(light, "e", state), tile(light, "e", state));
    for (const p of pieces)
      for (const state of ["base", "last", "check", "sel", "cap", "lastcap"]) write(tileName(light, p, state), tile(light, p, state));
  }
  write("bar-top.svg", bar(true));
  write("bar-bottom.svg", bar(false));
  for (let r = 1; r <= 8; r++) write(`rank-${r}.svg`, rankLabel(r));
  write("edge.svg", edge());
  write("join-w.svg", button("w"));
  write("join-b.svg", button("b"));
  for (const p of pieces) write(`icon-${p}.svg`, icon(p));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeTiles();
  console.log("tiles written to", TILES_DIR);
}
