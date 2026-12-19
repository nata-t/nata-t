// Writes the README (from README.template.md) and one page per piece that
// can move, chess/moves/<square>.md, where the visitor picks the target.
//
//   node src/render.mjs

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { BOARD_W, BUTTON, FRAME, tileName } from "./tiles.mjs";
import { COLOR_NAME, load, replay } from "./game.mjs";
import { OWNER, PAGES_DIR, README, REPO, SQ, STALL_MS, TEMPLATE } from "./config.mjs";

const PROFILE = `https://github.com/${OWNER}`;
const PIECE_NAME = { p: "Pawn", n: "Knight", b: "Bishop", r: "Rook", q: "Queen", k: "King" };
const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 };

// ---------------------------------------------------------------- issue links

const ISSUE_BODY =
  "**Just press “Create”** — you don't need to write anything.\n\n" +
  "A bot checks the request, updates the board and replies here within a minute or two. " +
  `Then head back to the board: ${PROFILE}\n\n` +
  "<sub>Please don't edit the title; it tells the bot what to do.</sub>";

const issueUrl = (title) =>
  `https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(ISSUE_BODY)}`;

export const joinUrl = (color, gameId) => issueUrl(`chess|join|${color === "w" ? "white" : "black"}|g${gameId}`);
export const moveUrl = (uci, gameId, ply) => issueUrl(`chess|move|${uci}|g${gameId}.${ply}`);

// ---------------------------------------------------------------- board

const img = (src, w, h, alt) => `<img src="${src}" width="${w}" height="${h}" align="top" alt="${alt}">`;
const a = (href, inner) => `<a href="${href}">${inner}</a>`;

/**
 * The board as rows of linked images. Every image is top-aligned and every
 * row is at least a line of text tall, so the squares meet without gaps.
 *
 * look(square) → { state, href }
 */
function boardHtml(chess, { tiles, look, idle }) {
  const rows = [];
  rows.push(a(idle, img(`${tiles}bar-top.svg`, BOARD_W, FRAME.title, "Play chess on my profile")) + "<br>");
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    const rank = 8 - r;
    let row = a(idle, img(`${tiles}rank-${rank}.svg`, FRAME.rank, SQ, ""));
    for (let f = 0; f < 8; f++) {
      const sq = "abcdefgh"[f] + rank;
      const cell = board[r][f];
      const piece = cell ? cell.color + cell.type.toUpperCase() : "e";
      const light = (r + f) % 2 === 0;
      const { state, href } = look(sq, cell);
      const alt = cell ? `${sq} ${COLOR_NAME[cell.color]} ${PIECE_NAME[cell.type]}` : sq;
      row += a(href ?? idle, img(`${tiles}${tileName(light, piece, state)}`, SQ, SQ, alt));
    }
    row += a(idle, img(`${tiles}edge.svg`, FRAME.edge, SQ, ""));
    rows.push(row + "<br>");
  }
  rows.push(a(idle, img(`${tiles}bar-bottom.svg`, BOARD_W, FRAME.bar, "")));
  return rows.join("\n");
}

function kingSquare(chess, color) {
  for (const row of chess.board()) for (const c of row) if (c && c.type === "k" && c.color === color) return c.square;
  return null;
}

/** The highlight a square gets from the last move and a check. */
function baseState(chess, game, sq) {
  const last = game.moves.at(-1);
  if (last && (last.uci.slice(0, 2) === sq || last.uci.slice(2, 4) === sq)) return "last";
  if (chess.inCheck() && kingSquare(chess, chess.turn()) === sq) return "check";
  return "base";
}

function movablePieces(chess) {
  const bySquare = new Map();
  for (const m of chess.moves({ verbose: true })) {
    if (!bySquare.has(m.from)) bySquare.set(m.from, []);
    bySquare.get(m.from).push(m);
  }
  return bySquare;
}

// ---------------------------------------------------------------- bits of the page

const avatar = (login, size = 22) =>
  a(`https://github.com/${login}`, `<img src="https://github.com/${login}.png?size=${size * 2}" width="${size}" height="${size}" alt="@${login}" title="@${login}">`);

const when = (iso) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";

const icon = (tiles, code, size = 20) => `<img src="${tiles}icon-${code}.svg" width="${size}" height="${size}" align="absmiddle" alt="">`;

function captured(chess, tiles) {
  const left = { w: {}, b: {} };
  for (const row of chess.board()) for (const c of row) if (c) left[c.color][c.type] = (left[c.color][c.type] ?? 0) + 1;
  // Pieces each side has taken, drawn in the colour of the piece taken.
  const taken = (victim) =>
    ["q", "r", "b", "n", "p"]
      .flatMap((t) => Array(Math.max(0, START_COUNT[t] - (left[victim][t] ?? 0))).fill(icon(tiles, victim + t.toUpperCase(), 18)))
      .join("");
  return { byWhite: taken("b"), byBlack: taken("w") };
}

function status(state, chess, tiles) {
  const g = state.game;
  const turn = chess.turn();
  const teamOf = (c) => Object.entries(g.teams).filter(([, t]) => t === c).map(([l]) => l);
  const lines = [];

  const moveNo = Math.floor(g.moves.length / 2) + 1;
  let headline = `${icon(tiles, turn + "K", 22)} <b>${COLOR_NAME[turn]} to move</b>`;
  if (chess.inCheck()) headline += ` — <b>check!</b>`;
  lines.push(`<p>${headline}<br><sub>GAME ${g.id} · MOVE ${moveNo} · ${g.moves.length ? `${g.moved.length} PLAYERS SO FAR` : "FRESH BOARD"}</sub></p>`);

  const last = g.moves.at(-1);
  if (last) {
    lines.push(`<p><sub>Last move</sub> <code>${last.san}</code> <sub>by</sub> ${avatar(last.by, 18)} <a href="https://github.com/${last.by}">@${last.by}</a> <sub>· ${when(last.at)}</sub></p>`);
  } else if (state.last) {
    const l = state.last;
    const verdict = l.result === "draw" ? `ended in a draw (${l.reason})` : `was won by <b>${COLOR_NAME[l.result]}</b> by ${l.reason}`;
    lines.push(`<p><sub>Game ${l.id} ${verdict} after ${l.moves} moves and ${l.players} players.</sub></p>`);
  }

  const turnTeam = teamOf(turn);
  if (!turnTeam.length) {
    lines.push(`<p>⏳ <b>Nobody has joined ${COLOR_NAME[turn]} yet</b> — be the first, then make the move.</p>`);
  } else if (Date.now() - new Date(g.turnSince) >= STALL_MS) {
    lines.push(`<p>⏰ ${COLOR_NAME[turn]} has been stuck for a day, so its players can move again.</p>`);
  } else {
    lines.push(`<p>👆 On ${COLOR_NAME[turn]}'s team? <b>Click one of its pieces</b> to move it.</p>`);
  }

  lines.push(`<p>${a(joinUrl("w", g.id), `<img src="${tiles}join-w.svg" width="${BUTTON.w}" height="${BUTTON.h}" alt="Join White">`)}&nbsp;${a(joinUrl("b", g.id), `<img src="${tiles}join-b.svg" width="${BUTTON.w}" height="${BUTTON.h}" alt="Join Black">`)}</p>`);

  const { byWhite, byBlack } = captured(chess, tiles);
  for (const c of ["w", "b"]) {
    const members = teamOf(c);
    const faces = members.slice(-10).reverse().map((l) => avatar(l)).join(" ");
    const caps = c === "w" ? byWhite : byBlack;
    lines.push(
      `<p>${icon(tiles, c + "K")} <b>${COLOR_NAME[c]}</b> <sub>${members.length} ${members.length === 1 ? "PLAYER" : "PLAYERS"}</sub>` +
        (faces ? `<br>${faces}` : "") +
        (caps ? `<br>${caps}` : "") +
        `</p>`,
    );
  }
  return lines.join("\n");
}

function recentMoves(state) {
  const moves = state.game.moves.slice(-6).reverse();
  if (!moves.length) return "<p><sub>No moves yet — the first one could be yours.</sub></p>";
  const rows = moves.map((m, i) => {
    const n = state.game.moves.length - i;
    const num = `${Math.ceil(n / 2)}${m.color === "w" ? "." : "…"}`;
    return `<tr><td>${num}</td><td><code title="${when(m.at)}">${m.san}</code></td><td>${avatar(m.by, 20)} <a href="https://github.com/${m.by}">@${m.by}</a></td></tr>`;
  });
  return `<table><thead><tr><th>#</th><th>Move</th><th>Player</th></tr></thead><tbody>\n${rows.join("\n")}\n</tbody></table>`;
}

function leaderboard(state) {
  const top = Object.entries(state.stats.players)
    .sort(([, x], [, y]) => y.wins - x.wins || y.moves - x.moves)
    .slice(0, 8);
  if (!top.length) return "<p><sub>Empty for now. Play a move to get on it.</sub></p>";
  const medal = ["🥇", "🥈", "🥉"];
  const rows = top.map(
    ([login, p], i) =>
      `<tr><td>${medal[i] ?? i + 1}</td><td>${avatar(login, 20)} <a href="https://github.com/${login}">@${login}</a></td><td>${p.moves}</td><td>${p.wins}</td></tr>`,
  );
  const s = state.stats;
  return (
    `<table><thead><tr><th></th><th>Player</th><th>Moves</th><th>Wins</th></tr></thead><tbody>\n${rows.join("\n")}\n</tbody></table>\n` +
    `<p><sub>${s.games} ${s.games === 1 ? "GAME" : "GAMES"} FINISHED · WHITE ${s.white} · BLACK ${s.black} · DRAWS ${s.draws}</sub></p>`
  );
}

// ---------------------------------------------------------------- pages

function readmeBoard(state, chess) {
  const tiles = "chess/assets/tiles/";
  const movable = movablePieces(chess);
  return boardHtml(chess, {
    tiles,
    idle: "#how-to-play",
    look: (sq) => ({
      state: baseState(chess, state.game, sq),
      href: movable.has(sq) ? `chess/moves/${sq}.md` : null,
    }),
  });
}

function movePage(state, chess, from, moves) {
  const g = state.game;
  const tiles = "../assets/tiles/";
  const ply = g.moves.length;
  const movable = movablePieces(chess);
  const piece = chess.get(from);
  const targets = new Map();
  // Promotions: the board square plays a queen; the list offers the rest.
  for (const m of moves) if (!targets.has(m.to) || m.promotion === "q") targets.set(m.to, m);

  const board = boardHtml(chess, {
    tiles,
    idle: "#pick-a-square",
    look: (sq, cell) => {
      const base = baseState(chess, g, sq);
      const isLast = base === "last";
      if (sq === from) return { state: "sel", href: PROFILE };
      const t = targets.get(sq);
      if (t) {
        return {
          state: cell ? (isLast ? "lastcap" : "cap") : isLast ? "lastdot" : "dot",
          href: moveUrl(t.from + t.to + (t.promotion ?? ""), g.id, ply),
        };
      }
      return { state: base, href: movable.has(sq) ? `${sq}.md` : null };
    },
  });

  const list = moves
    .map((m) => `<a href="${moveUrl(m.from + m.to + (m.promotion ?? ""), g.id, ply)}"><code>${m.san}</code></a>`)
    .join(" &nbsp; ");
  const name = `${COLOR_NAME[piece.color]} ${PIECE_NAME[piece.type].toLowerCase()}`;

  return `<!-- Generated by chess/src/render.mjs. Changes are overwritten on the next move. -->
<div align="center">

<h2>${icon(tiles, piece.color + piece.type.toUpperCase(), 36)}<br>Where should the ${name} on ${from} go?</h2>

<a id="pick-a-square"></a>
<p><b>Click a highlighted square</b>, then press <b>Create</b> on the page that opens.<br>
<sub>GAME ${g.id} · MOVE ${Math.floor(ply / 2) + 1} · ${COLOR_NAME[chess.turn()].toUpperCase()} TO PLAY · CLICK THE PIECE AGAIN TO GO BACK</sub></p>

<p>
${board}
</p>

<p><sub>OR PICK FROM THE LIST</sub><br>${list}</p>

<p><a href="${PROFILE}">← Back to the board</a></p>

<sub>You need to have joined ${COLOR_NAME[piece.color]} first: <a href="${joinUrl(piece.color, g.id)}">join ${COLOR_NAME[piece.color]}</a>. One move per player per game.</sub>

</div>
`;
}

// ---------------------------------------------------------------- main

export function render(state = load()) {
  const chess = replay(state.game);
  const slots = {
    board: readmeBoard(state, chess),
    status: status(state, chess, "chess/assets/tiles/"),
    recent: recentMoves(state),
    leaderboard: leaderboard(state),
    stall_hours: String(STALL_MS / 3600000),
  };
  const tpl = readFileSync(TEMPLATE, "utf8");
  const out = tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => {
    if (!(k in slots)) throw new Error(`Unknown slot ${m} in README.template.md`);
    return slots[k];
  });
  writeFileSync(README, out);

  rmSync(PAGES_DIR, { recursive: true, force: true });
  mkdirSync(PAGES_DIR, { recursive: true });
  for (const [from, moves] of movablePieces(chess)) {
    writeFileSync(path.join(PAGES_DIR, `${from}.md`), movePage(state, chess, from, moves));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  render();
  console.log("README and move pages written");
}
