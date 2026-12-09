# AGENTS.md

This project uses the `openloops` package. Before writing code that uses it, read
`node_modules/openloops/docs/integration-guide.md`. Its full documentation is in
`node_modules/openloops/docs` and its examples are in
`node_modules/openloops/examples`.

The package has no controllers: the authorization of every endpoint is the responsibility of this backend.

Verified against openloops 0.27.0 (do not trust older notes):

- `configure({ appName: 'openloops' })` once per process; constructing an
  `Agent` works without MongoDB, but `agent.run()` persists chats/tasks to
  MongoDB and needs `OPENLOOPS_DB_URI`.
- Models resolve through pi-ai's builtin providers only. pi-ai 1.8.0 has
  **no Ollama provider**, so there is no `ollama:…` model to choose.
  Default model is Anthropic `claude-haiku-5-5` (`ANTHROPIC_API_KEY`).
- `fetchUrlTool` refuses private/loopback addresses and caps text at
  50,000 chars — that is why `build_daily_briefing` fetches pages
  itself instead of calling it, and why the tests use a local server.
