# Playwright MCP with Codex

This project configures the official Playwright MCP server for Codex in
`.codex/config.toml`. It is project-scoped and does not change your global
Codex settings.

## Start it

Open this project as a trusted folder in Codex. Restart Codex (or reload its
MCP servers) after adding the config. On the first launch, `npx` downloads
`@playwright/mcp` from npm and starts it. Check the connection with:

```powershell
codex mcp list
```

The MCP server currently uses `@playwright/mcp@latest`, so it resolves the
current published package when `npx` starts it. No separate app dependency is
needed. Internet access to the npm registry is required for the first run.

Official setup reference: https://playwright.dev/mcp/clients/other-clients
