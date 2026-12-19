// Comments on and closes the issues process.mjs handled. Runs after the
// board is pushed, so a reply never points at a board that isn't live yet.
//
//   GITHUB_TOKEN=… node src/reply.mjs

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { OUT_DIR, REPO } from "./config.mjs";

const file = path.join(OUT_DIR, "replies.json");
const replies = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];

async function gh(method, route, body) {
  const res = await fetch(`https://api.github.com${route}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${route}: ${res.status} ${await res.text()}`);
}

let failed = 0;
for (const r of replies) {
  try {
    await gh("POST", `/repos/${REPO}/issues/${r.number}/comments`, { body: r.body });
    await gh("PATCH", `/repos/${REPO}/issues/${r.number}`, {
      state: "closed",
      state_reason: r.ok ? "completed" : "not_planned",
    });
    console.log(`#${r.number} replied (${r.code})`);
  } catch (e) {
    failed++;
    console.error(`#${r.number}: ${e.message}`);
  }
}
if (failed) process.exit(1);
