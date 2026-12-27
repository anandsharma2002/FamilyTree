# Family Tree

A browser-based family tree builder. Tree data is saved locally in the browser.

## Run locally

```sh
npm ci
npm run dev
```

## Build

```sh
npm run build
```

## GitHub Pages

The `main` branch deploys automatically through GitHub Actions. The workflow builds Vite with the `/family-tree-studio/` base path and publishes the `dist` directory.

## GitHub MCP for Codex

The project Codex config points to GitHub's hosted MCP server. Set `GITHUB_PAT_TOKEN` in the environment before starting Codex. Keep the token out of this repository and use the smallest GitHub permissions needed.
