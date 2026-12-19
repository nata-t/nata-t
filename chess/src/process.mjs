// Plays every open "chess|…" issue, oldest first, then redraws the README.
// Handling all open issues (not just the one that triggered the run) means a
// run that GitHub cancels while queued loses nothing: the next run picks its
// issue up.
//
//   GITHUB_TOKEN=… node src/process.mjs
//   node src/process.mjs --local requests.json   # [{ number, login, title }]

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { MIN_ACCOUNT_AGE_DAYS, OUT_DIR, OWNER, REPO } from "./config.mjs";
import { apply, COLOR_NAME, load, parseTitle, save } from "./game.mjs";
import { joinUrl, render } from "./render.mjs";

const TOKEN = process.env.GITHUB_TOKEN;
const BOARD = `https://github.com/${OWNER}`;

async function gh(route) {
  const res = await fetch(`https://api.github.com${route}`, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/vnd.github+json" },
  });
  if (!res.ok) throw new Error(`GET ${route}: ${res.status}`);
  return res.json();
}

async function openRequests() {
  const issues = await gh(`/repos/${REPO}/issues?state=open&sort=created&direction=asc&per_page=100`);
  return issues
    .filter((i) => !i.pull_request && i.title.trim().toLowerCase().startsWith("chess|"))
    .map((i) => ({ number: i.number, login: i.user.login, title: i.title, bot: i.user.type === "Bot" }));
}

async function accountAgeDays(login) {
  try {
    const u = await gh(`/users/${encodeURIComponent(login)}`);
    return (Date.now() - new Date(u.created_at)) / 86400000;
  } catch {
    return Infinity; // Don't turn players away because the API hiccuped.
  }
}

const side = (c) => `**${COLOR_NAME[c]}**`;

/** The comment left on the issue for each outcome. */
function message(res, login, state) {
  const g = state.game;
  const back = `[Back to the board →](${BOARD})`;
  switch (res.code) {
    case "joined":
      return `Welcome to ${side(res.color)}, @${login}! ♟️\n\nYou're on ${COLOR_NAME[res.color]} until game #${res.gameId} ends. When it's ${COLOR_NAME[res.color]}'s turn, click one of its pieces on the board to make your move.\n\n${back}`;
    case "already-joined":
      return `You're already on ${side(res.color)} for this game, @${login}. Click one of its pieces when it's ${COLOR_NAME[res.color]}'s turn.\n\n${back}`;
    case "team-locked":
      return `You're on ${side(res.color)} for this game, @${login}, and sides are fixed until the game ends. You can pick again in the next game.\n\n${back}`;
    case "moved": {
      let text = `Played **${res.san}** for ${COLOR_NAME[res.color]}. Thanks, @${login}! ✅`;
      if (res.check) text += "\n\nThat's check. 👀";
      text += res.waiting
        ? `\n\nIt's ${COLOR_NAME[res.next]}'s turn, but nobody has joined ${COLOR_NAME[res.next]} yet. Know someone who plays? [Send them this link](${joinUrl(res.next, g.id)}).`
        : `\n\nNow it's ${COLOR_NAME[res.next]}'s turn.`;
      return `${text}\n\n${back}`;
    }
    case "game-over": {
      const l = res.last;
      const head =
        l.result === "draw"
          ? `**${res.san}** — and that's a draw by ${l.reason}! 🤝`
          : `**${res.san}** — checkmate! **${COLOR_NAME[l.result]} wins** game #${l.id}. 🏆`;
      return `${head}\n\n${l.moves} moves by ${l.players} players. Thanks for the finishing move, @${login}. A new game has started; pick a side for game #${g.id}.\n\n${back}`;
    }
    case "not-joined":
      return `You need to pick a side before you can move, @${login}. [Join White](${joinUrl("w", g.id)}) or [join Black](${joinUrl("b", g.id)}), then make your move.`;
    case "not-your-turn":
      return `You're on ${side(res.color)}, @${login}, but it's ${COLOR_NAME[res.turn]}'s turn right now. Come back once ${COLOR_NAME[res.turn]} has moved.\n\n${back}`;
    case "already-moved":
      return `You've already played your move in this game, @${login}. One move per player keeps it fair. If ${COLOR_NAME[res.turn]} goes a day without moving, you can move again. Join the next game for another turn!\n\n${back}`;
    case "board-changed":
      return `Someone moved just before you, @${login}, so the board has changed. Have another look and pick again.\n\n${back}`;
    case "old-game":
      return `That move was for a game that has already finished, @${login}. A new one is on: ${back}`;
    case "illegal":
      return `\`${res.uci}\` isn't a legal move in this position, @${login}. Click a piece on the board to see where it can go.\n\n${back}`;
    case "new-game":
      return `Started game #${res.gameId}. ${back}`;
    case "owner-only":
      return `Only @${OWNER} can start a new game early.`;
    case "too-new":
      return `Sorry, @${login}: accounts need to be at least ${MIN_ACCOUNT_AGE_DAYS} days old to play. That keeps throwaway accounts out of the game.`;
    case "bad-title":
      return `I couldn't read that title, @${login}. Use the links on the board; they fill it in for you.\n\n${back}`;
    default:
      return `Something went wrong (${res.code}).`;
  }
}

export async function processRequests(requests, { now = () => new Date(), ageOf = accountAgeDays } = {}) {
  const state = load();
  const replies = [];
  const played = [];
  for (const r of requests) {
    const req = parseTitle(r.title);
    let res;
    if (!req || r.bot) res = { ok: false, code: "bad-title" };
    else if (r.login !== OWNER && (await ageOf(r.login)) < MIN_ACCOUNT_AGE_DAYS) res = { ok: false, code: "too-new" };
    else res = apply(state, req, r.login, now());
    if (res.code === "moved" || res.code === "game-over") played.push(`${res.san} by @${r.login}`);
    replies.push({ number: r.number, ok: res.ok, code: res.code, body: message(res, r.login, state) });
  }
  save(state);
  render(state);

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(path.join(OUT_DIR, "replies.json"), JSON.stringify(replies, null, 2));
  const summary = played.length ? `Chess: ${played.join(", ")}` : "Chess: update the board";
  writeFileSync(path.join(OUT_DIR, "commit-message.txt"), summary + "\n");
  return { state, replies };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf("--local");
  const requests =
    i > 0 ? JSON.parse(readFileSync(process.argv[i + 1], "utf8")) : TOKEN ? await openRequests() : [];
  const { replies } = await processRequests(requests, i > 0 ? { ageOf: async () => Infinity } : {});
  for (const r of replies) console.log(`#${r.number} ${r.code}`);
}
