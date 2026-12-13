# Project memory

## Product intent & audience

- App renamed **Biscuit Vanille Studio** (formerly « Cookie Cutter Designer »): a web configurator for designing 3D-printable cookie cutters.
- Owner wants a professional, elegant, artisanal brand image; end users are craft/baking-oriented.
- Iterative approach: visual rebranding first (done), UX/menu modernization planned as a second step, functional features untouched.
- User expects an analysis/plan before code changes and validation checkpoints.

## Brand personality & voice

- Elegant, soft, professional, artisanal — inspired by the « Biscuit Vanille » craft world.
- Tagline introduced: « L'atelier de vos emporte-pièces imprimables en 3D ».

## Visual design & UX direction

- Palette: cream/beige warm backgrounds, soft brown text, caramel-brown primary actions, dusty old-rose accent (AI tool buttons, focus borders, active elements). Replaced legacy hard-coded purple gradients in AI tools.
- Both light and dark themes restyled; theme CSS variables kept (same names, new values) so tests and components remain compatible.
- Typography: soft serif for headings, readable sans for body; fonts loaded via `index.html`.
- Goal: intuitive configurator feel; menu/layout modernization deferred until palette is validated.
- No technical redesign of the 3D engine or workflows.

## Decisions, constraints & rationale

- Never remove any existing tool, setting, import/export function; STL compatibility must be preserved.
- Do not modify the 3D generation engine.
- Kept invisible internal identifiers unchanged (save-file format identifier, local file-name prefix, deployment path) to guarantee backward compatibility with existing projects; visible export metadata text updated to the new name.
- Files touched for rebranding: `index.html` (title, fonts), `src/styles/theme.css` (full palette/typography, light + dark), `src/App.svelte` (header title only), `package.json` (internal name), welcome screen and Gemini config panel (display name).
- UI relies on theme variables (no hard-coded colors except AI-tool gradients, now fixed); theme tests check variable usage — keep variable names when changing values.
- Build/test tooling: project uses pnpm lockfile; npm install failed (internal bug) — use pnpm. Full suite: 1 249 tests, all passing after rebrand.

## Open questions & assumptions

- Awaiting user validation of the new palette before starting menu/layout modernization (phase 2).
- No `.bolt/prompt` global instructions present.
- Assumption: no authentication or secure storage involved in this project.