<!-- README.md is generated from chess/README.template.md on every move. Edit the template, not README.md. -->

<table>
<tr>
<td valign="top" width="420">
<h3>♟️ Play chess on my profile</h3>
<p><sub>ONE BOARD · EVERY VISITOR · PICK A SIDE, MAKE YOUR MOVE</sub></p>
{{board}}
{{status}}
<h4>Latest moves</h4>
{{recent}}
<h4>Leaderboard</h4>
{{leaderboard}}
</td>
<td valign="top">
<a href="https://natnael.cc"><img src="assets/record.webp" width="400" alt="Natnael Tadele — Software Engineer, Addis Ababa. Works in TypeScript and Go. Open to work."></a>
<p>I build the software behind <b>Ethiopian banks, shipping lines and classrooms</b> — and the interfaces people use to reach it.</p>
<p>Full-stack engineer working in TypeScript and Go. I like the whole path: designing the interface in Figma, building it, and wiring it to the APIs and servers it depends on.</p>
<p>
<b>6 + 1</b> <sub>CBE SMART BRANCHES LIVE, PLUS HEAD OFFICE</sub><br>
<b>39</b> <sub>BANKS ON THE ATM VOICE-GUIDANCE ROLLOUT</sub><br>
<b>3 yrs</b> <sub>SHIPPING PRODUCTION SOFTWARE</sub>
</p>
<p><sub>NOW</sub> Software Engineer, <b>Moti Engineering</b><br>
<sub>BEFORE</sub> Koket Investment · Alpha ICT Tech<br>
<sub>STACK</sub> <code>TypeScript</code> <code>Go</code> <code>React</code> <code>Next.js</code> <code>Vue</code> <code>NestJS</code> <code>Gin</code> <code>PostgreSQL</code> <code>Docker</code></p>
<p><b>Open to full-time roles, remote or relocation.</b><br>
<a href="mailto:nathanaeltadelez@gmail.com">Email</a> · <a href="https://www.linkedin.com/in/natnael-tadele7/">LinkedIn</a> · <a href="https://t.me/NATHENAEAL7">Telegram</a> · <a href="https://natnael.cc/Natnael_Tadele_CV.pdf">Download CV</a></p>
<p><sub>TWO PORTFOLIOS, SAME WORK</sub></p>
<a href="https://natnael.cc"><img src="assets/preview-natnael-cc.webp" width="400" alt="Preview of natnael.cc"></a>
<p><a href="https://natnael.cc"><b>natnael.cc</b></a> — <i>On File.</i> Every project starts as the paper it replaced and ends as the system I built.</p>
<a href="https://duo.natnael.cc"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/preview-duo-dark.webp"><img src="assets/preview-duo-light.webp" width="400" alt="Preview of duo.natnael.cc"></picture></a>
<p><a href="https://duo.natnael.cc"><b>duo.natnael.cc</b></a> — <i>Hello, hello.</i> The same portfolio on a foldable phone you can unlock, open and use.</p>
</td>
</tr>
</table>

## How to play

1. **Pick a side.** Press **Join White** or **Join Black** under the board, then **Create** on the issue that opens. You stay on that side until the game ends.
2. **Make your move.** When it's your side's turn, click one of its pieces, click a highlighted square, and press **Create** again.
3. **Wait a minute.** A GitHub Action checks the move, plays it, redraws this page and replies on your issue.

**One move per player per game.** Each person gets one move, so the game is played by as many people as possible. If a side hasn't moved for {{stall_hours}} hours, anyone already on that side can move again, so the game never gets stuck.

<details>
<summary><b>How it works</b></summary>
<br>

A README can't run code, so everything here is images and links. Each square is a separate SVG wrapped in a link. Clicking a piece opens a page in this repo with the possible squares highlighted, and each of those squares links to a pre-filled GitHub issue. When you submit the issue, [a workflow](.github/workflows/chess.yml) checks you've joined, that it's your side's turn and that you haven't used your move, plays it with [chess.js](https://github.com/jhlywa/chess.js), saves the game in [`chess/state.json`](chess/state.json) and rewrites this README. Accounts younger than 30 days can't play, to keep out throwaway accounts.

Pieces: Colin M.L. Burnett's set ([GPL v2+](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces)), as used on lichess.

</details>
