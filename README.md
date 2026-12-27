# FRACTURE — Twin-stick prototype

Playable top-down driving/combat prototype and a transparent integration-contract dashboard for the nine \`@tiny-aster/*\` packages.

## Current implementation boundary

The browser prototype uses a standalone, deterministic 60 Hz simulation in \`src/game/simulation.ts\`, a Canvas presentation adapter, and procedural Web Audio. It does **not** import, copy, or claim to implement Tiny Aster APIs. The nine packages remain declared as required dependencies because they are part of the target integration contract; the dashboard distinguishes their audited \`planned\` status from the current environment's \`blocked\` package-install state.

## Install requirements

- Node.js >=20.19
- pnpm 10.30.3
- Access to the private registry hosting the \`@tiny-aster/*\` packages, or local tarballs provided by the ArcadeGames build pipeline.

The package versions are intentionally kept as exact semver entries from ArcadeGames. They are not changed to \`optionalDependencies\` and are not replaced with local compatibility shims.

### Private registry

Copy \`.npmrc.example\` to \`.npmrc\`, then replace the example host with the registry that actually contains the packages. Provide \`NPM_TOKEN\` through the environment or your secret manager. Do not commit \`.npmrc\` or credentials.

The current public npm endpoint returns HTTP 404 for the package names listed here, so a plain \`pnpm install\` against public npm cannot complete until the packages are published or a private registry is configured.

### Local tarballs

Alternatively, obtain the nine built \`.tgz\` files from the ArcadeGames package pipeline and place them under \`vendor/tiny-aster/\`. For a fully local install, change each dependency entry to its matching \`file:vendor/tiny-aster/<tarball>.tgz\` path. Keep the exact semver mapping in this README and restore it before returning to registry-based installation.

## Commands

\`\`\`bash
pnpm install
pnpm test:simulation
pnpm lint
pnpm build
pnpm preview
\`\`\`

\`pnpm test:simulation\` exercises seeded replay equivalence and numeric-state stability without importing the unavailable Tiny Aster packages.

## Controls

- WASD / arrow keys: drive
- Space: drift
- Shift: turbo
- Pointer: aim the turret
- Hold left mouse button: fire
- P / Escape: pause
- M: mute/unmute

## Prototype scope

Three chassis, three weapons, four enemy archetypes, telegraphed attacks, reactive barrels, chain detonations, scrap pickups, local record/preferences storage, and a nine-package Tiny Aster contract dashboard with ECE-001 through ECE-006.

The prototype Canvas renderer and Web Audio synthesizer are temporary host-side presentation code. The target production integration remains documented in \`specs/\` and must use the actual APIs from \`xavirodriguez/ArcadeGames\`.
