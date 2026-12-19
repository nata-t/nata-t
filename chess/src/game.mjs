// The rules of the README game: who may join, who may move, and what a move
// does to the saved state. No I/O here except load/save, so it can be tested
// by feeding it requests.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { OWNER, STALL_MS, STATE_FILE } from "./config.mjs";

export const COLOR_NAME = { w: "White", b: "Black" };
const other = (c) => (c === "w" ? "b" : "w");

export function newGame(id, now = new Date()) {
  return {
    id,
    startedAt: now.toISOString(),
    // When the side to move got the turn; drives the 24-hour exception.
    turnSince: now.toISOString(),
    teams: {}, // login -> "w" | "b"
    moved: [], // logins who have used their move this game
    moves: [], // { uci, san, color, by, at }
  };
}

export function emptyState() {
  return {
    game: newGame(1),
    last: null,
    stats: { games: 0, white: 0, black: 0, draws: 0, players: {} },
  };
}

export function load() {
  return existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : emptyState();
}

export function save(state) {
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + "\n");
}

/** Replays the game from the start, so repetition draws are detected. */
export function replay(game) {
  const chess = new Chess();
  for (const m of game.moves) chess.move(fromUci(m.uci));
  return chess;
}

export const fromUci = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/** "chess|move|g1f3|3.12" → request, or null if it isn't a well-formed game title. */
export function parseTitle(title) {
  const parts = title.trim().toLowerCase().split("|").map((s) => s.trim());
  if (parts[0] !== "chess") return null;
  const [, kind, arg, ref] = parts;
  if (kind === "new") return { kind };
  if (kind === "join" && (arg === "white" || arg === "black")) {
    return { kind, color: arg[0], gameId: Number(ref?.replace(/^g/, "")) || null };
  }
  if (kind === "move" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(arg ?? "")) {
    const m = /^g?(\d+)\.(\d+)$/.exec(ref ?? "");
    return { kind, uci: arg, gameId: m ? Number(m[1]) : null, ply: m ? Number(m[2]) : null };
  }
  return null;
}

/** Can `login` move right now? Returns null if yes, or the reason why not. */
export function moveBlocker(game, login, turn, now) {
  const team = game.teams[login];
  if (!team) return "not-joined";
  if (team !== turn) return "not-your-turn";
  const stalled = now - new Date(game.turnSince) >= STALL_MS;
  if (game.moved.includes(login) && !stalled) return "already-moved";
  return null;
}

function player(stats, login) {
  return (stats.players[login] ??= { moves: 0, wins: 0 });
}

function finish(state, chess, now) {
  const g = state.game;
  let result;
  let reason;
  if (chess.isCheckmate()) {
    result = chess.turn() === "w" ? "b" : "w";
    reason = "checkmate";
  } else {
    result = "draw";
    reason = chess.isStalemate()
      ? "stalemate"
      : chess.isInsufficientMaterial()
        ? "insufficient material"
        : chess.isThreefoldRepetition()
          ? "threefold repetition"
          : "the fifty-move rule";
  }
  const s = state.stats;
  s.games += 1;
  if (result === "draw") s.draws += 1;
  else {
    s[result === "w" ? "white" : "black"] += 1;
    // Everyone on the winning side who actually played gets the win.
    for (const login of g.moved) if (g.teams[login] === result) player(s, login).wins += 1;
  }
  state.last = {
    id: g.id,
    result,
    reason,
    moves: g.moves.length,
    players: g.moved.length,
    endedAt: now.toISOString(),
    finalMove: g.moves.at(-1),
  };
  state.game = newGame(g.id + 1, now);
}

/**
 * Applies one request to the state (mutating it).
 * Returns { ok, code, ...details } — the reply text is written elsewhere.
 */
export function apply(state, req, login, now = new Date()) {
  const g = state.game;

  if (req.kind === "new") {
    if (login !== OWNER) return { ok: false, code: "owner-only" };
    state.game = newGame(g.id + 1, now);
    return { ok: true, code: "new-game", gameId: state.game.id };
  }

  if (req.kind === "join") {
    const team = g.teams[login];
    if (team === req.color) return { ok: false, code: "already-joined", color: team };
    if (team) return { ok: false, code: "team-locked", color: team };
    g.teams[login] = req.color;
    return { ok: true, code: "joined", color: req.color, gameId: g.id };
  }

  // A move.
  if (req.gameId !== g.id) return { ok: false, code: "old-game", gameId: req.gameId };
  const chess = replay(g);
  const turn = chess.turn();
  const blocked = moveBlocker(g, login, turn, now);
  if (blocked) return { ok: false, code: blocked, color: g.teams[login], turn };
  if (req.ply !== g.moves.length) return { ok: false, code: "board-changed" };

  let move;
  try {
    move = chess.move(fromUci(req.uci));
  } catch {
    return { ok: false, code: "illegal", uci: req.uci };
  }

  g.moves.push({ uci: req.uci, san: move.san, color: turn, by: login, at: now.toISOString() });
  if (!g.moved.includes(login)) g.moved.push(login);
  g.turnSince = now.toISOString();
  player(state.stats, login).moves += 1;

  const res = { ok: true, code: "moved", san: move.san, color: turn, check: chess.inCheck(), gameId: g.id };
  if (chess.isGameOver()) {
    finish(state, chess, now);
    res.code = "game-over";
    res.last = state.last;
  } else {
    res.next = other(turn);
    res.waiting = !Object.values(g.teams).includes(other(turn));
  }
  return res;
}
