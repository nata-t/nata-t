import assert from "node:assert/strict";
import { test } from "node:test";
import { apply, emptyState, parseTitle } from "../src/game.mjs";
import { STALL_MS } from "../src/config.mjs";

const t0 = new Date("2026-12-19T10:00:00Z");
const at = (ms) => new Date(t0.getTime() + ms);
const join = (s, login, color, now = t0) => apply(s, parseTitle(`chess|join|${color}|g1`), login, now);
const move = (s, login, uci, now = t0) =>
  apply(s, parseTitle(`chess|move|${uci}|g${s.game.id}.${s.game.moves.length}`), login, now);

test("parses titles strictly", () => {
  assert.deepEqual(parseTitle("chess|move|e2e4|g1.0"), { kind: "move", uci: "e2e4", gameId: 1, ply: 0 });
  assert.deepEqual(parseTitle(" Chess|Join|White|g3 "), { kind: "join", color: "w", gameId: 3 });
  assert.equal(parseTitle("chess|move|e2e9|g1.0"), null);
  assert.equal(parseTitle("chess|join|red|g1"), null);
  assert.equal(parseTitle("hello"), null);
});

test("sides are picked once per game", () => {
  const s = emptyState();
  assert.equal(join(s, "ann", "white").code, "joined");
  assert.equal(join(s, "ann", "white").code, "already-joined");
  assert.equal(join(s, "ann", "black").code, "team-locked");
});

test("moves need a side, the turn and an unused move", () => {
  const s = emptyState();
  assert.equal(move(s, "ann", "e2e4").code, "not-joined");
  join(s, "ann", "white");
  join(s, "bob", "black");
  join(s, "cat", "white");
  assert.equal(move(s, "bob", "e7e5").code, "not-your-turn");
  assert.equal(move(s, "ann", "e2e5").code, "illegal");
  assert.equal(move(s, "ann", "e2e4").code, "moved");
  assert.equal(move(s, "bob", "e7e5").code, "moved");
  assert.equal(move(s, "ann", "g1f3").code, "already-moved");
  assert.equal(move(s, "cat", "g1f3").code, "moved");
  assert.equal(s.game.moves.length, 3);
});

test("a stale board is rejected", () => {
  const s = emptyState();
  join(s, "ann", "white");
  const r = apply(s, parseTitle("chess|move|e2e4|g1.4"), "ann", t0);
  assert.equal(r.code, "board-changed");
});

test("a side stuck for a day lets its players move again", () => {
  const s = emptyState();
  join(s, "ann", "white");
  join(s, "bob", "black");
  move(s, "ann", "e2e4", t0);
  move(s, "bob", "e7e5", at(1000));
  assert.equal(move(s, "ann", "d2d4", at(STALL_MS)).code, "already-moved");
  assert.equal(move(s, "ann", "d2d4", at(1000 + STALL_MS)).code, "moved");
});

test("checkmate ends the game, credits the winners and starts a new one", () => {
  const s = emptyState();
  for (const [l, c] of [["w1", "white"], ["w2", "white"], ["b1", "black"], ["b2", "black"]]) join(s, l, c);
  move(s, "w1", "f2f3");
  move(s, "b1", "e7e5");
  move(s, "w2", "g2g4");
  const r = move(s, "b2", "d8h4");
  assert.equal(r.code, "game-over");
  assert.equal(r.last.result, "b");
  assert.equal(s.game.id, 2);
  assert.deepEqual(s.game.teams, {});
  assert.equal(s.stats.black, 1);
  assert.equal(s.stats.players.b1.wins, 1);
  assert.equal(s.stats.players.w1.wins, 0);
  assert.equal(move(s, "b1", "e2e4").code, "not-joined");
  assert.equal(apply(s, parseTitle("chess|move|e2e4|g1.0"), "b1", t0).code, "old-game");
});

test("only the owner can restart", () => {
  const s = emptyState();
  assert.equal(apply(s, { kind: "new" }, "someone", t0).code, "owner-only");
  assert.equal(apply(s, { kind: "new" }, "nata-t", t0).code, "new-game");
  assert.equal(s.game.id, 2);
});
