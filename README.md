# Zyrion

A small PixiJS game scaffold built with Vite, React, and TypeScript.

## Development

- `npm install` installs dependencies.
- `npm run dev` starts the development server.
- `npm run build` type-checks and builds the production app.
- `npm run lint` lints the project.

React only mounts and unmounts the game. PixiJS setup, ticker updates, and
pooled projectiles and explosions live in `src/game/`; typed weapon, enemy,
and game-state definitions live in `src/types/`.
