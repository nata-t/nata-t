import path from "node:path";

export const REPO = process.env.GITHUB_REPOSITORY ?? "nata-t/nata-t";
export const OWNER = REPO.split("/")[0];
export const BRANCH = "main";

/** Repo root and the folders the game writes to. */
export const ROOT = path.resolve(import.meta.dirname, "../..");
export const CHESS = path.join(ROOT, "chess");
export const STATE_FILE = path.join(CHESS, "state.json");
export const TILES_DIR = path.join(CHESS, "assets/tiles");
export const PAGES_DIR = path.join(CHESS, "moves");
export const TEMPLATE = path.join(CHESS, "README.template.md");
export const README = path.join(ROOT, "README.md");
/** Scratch output between the process and reply steps of the workflow. */
export const OUT_DIR = path.join(CHESS, ".out");

/** One move per player per game, unless their team has been stuck this long. */
export const STALL_MS = 24 * 60 * 60 * 1000;
/** Accounts younger than this can't play (keeps out throwaway accounts). */
export const MIN_ACCOUNT_AGE_DAYS = 30;

/** Rendered size of one square in the README, in CSS pixels. Small enough
 * that the whole board (276px) fits the README on a 360px-wide phone (278px); GitHub strips srcset, so one
 * size has to serve every screen. */
export const SQ = 32;
