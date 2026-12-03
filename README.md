# Git: The Biggest Project in History

An interactive, visual, story-driven Git videogame built with Svelte 5, TypeScript, Tailwind CSS, and `@ui-sdk/svelte`.

You are **AI Alignment Infrastructure Intern #4,091** at **Heavig Corp.**, dropped into Sub-Basement B with push access to `heavig/providence-365`, an AI ultraproject promised to Wall Street by Q4. Start with Day 1 staging and branching basics, then escalate across 16 launch-week incidents into the rare, career-saving Git commands and flags most tutorials skip.

## What You Play and Learn

- **Visual Novel + Retro CRT Corporate OS:** Full-screen videogame Title Screen (`New Game`, `Continue`, `Chapter Select`, `Sandbox Lab`, `Field Manual`, `Settings`), 8 animated CRT-lit office backdrops, expressive reactive character silhouettes (`Maren Vance`, `Trevor Sterling`, `Gavin`, `PROVIDENCE-GATE`, `Senate Oversight`), branching dialogue decisions tracking `Sanity`, `Cynicism`, and `Corporate` stats across 3 campaign endings, dialogue transcript history, and toggleable CRT scanlines.
- **Real Typed Git Commands Inside Story Crises:** Narrative investigations explain why each command and flag solves the incident, then drop you into a live **HEAVIG-OS CRT Workstation** where you type the real Git commands yourself against a pure in-browser Git engine (zero backend, zero multiple-choice Git shortcuts).
- **35+ Commands and 200+ Real Flags:** Full POSIX/GNU flag parsing (`-am`, `-sb`, `--force-with-lease`, `--force-if-includes`, `-S` pickaxe, `--onto`, `--autosquash`, `--autostash`, `--cached`, `-m 1` merge revert, `--invert-paths`), revision expressions (`HEAD~2`, `HEAD^2`, `HEAD@{1}`, `A..B`, `A...B`, `<rev>:<path>`, `-`), a **Live Command & Flag Dissector** bar, in-terminal `git <cmd> --help`, and a searchable **Field Manual**.
- **Live Animated Commit DAG:** Topological swimlane SVG graph with zoom, pan, ghost/orphaned commit toggle, bisect suspect brackets, and click-to-inspect commit details.
- **Interactive Overlays + CLI Shortcuts:** Built-in terminal-styled dialogs for hunk-level `git add -p`, 3-way Merge Conflict Resolution, and Interactive `git rebase -i` planning, alongside CLI helpers (`resolve <file> --ours|--theirs|--both`).
- **16-Chapter Campaign + Sandbox Mode:** Four acts from _Onboarding Into the Singularity_ to _Forbidden Magic_, with state-based graph validation (any valid Git workflow wins), Par scoring, progressive 3-step hints, Senior Mode jump-to-any-chapter toggle, LocalStorage persistence, Dark War-Room and High-Contrast Light Blueprint themes, and Free-Play Sandbox presets.

## Security Architecture

- Exact pinned dependency versions with lockfile verification and `npm audit --audit-level=high` in CI.
- Strict Content Security Policy (`default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `form-action 'none'`) and security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`).
- Zero `{@html}` rendering, prototype-pollution-safe null-prototype maps, virtual path traversal guards, bounded ReDoS-safe regex compilation, and schema-validated LocalStorage deserialization.

## Development

```bash
npm ci
npm run dev
```

### Verification Commands

```bash
npm run lint
npm run check
npm run test
npm run build
npm run test:e2e
npm run audit
```

## License

MIT. See [LICENSE](./LICENSE).
