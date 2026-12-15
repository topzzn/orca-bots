# Orca Adapter

This directory holds adapter-specific notes for running orca-bots as native
Orca bots. The implementation lives in:

- `tools/lib/orca-render.mjs` (SOUL.md and offer hint generator)
- `tools/lib/orca-install.mjs` (matching, planning, seeding and backups)
- `bin/orca-bots.mjs` (`orca scan`, `orca plan`, `orca seed`)

Quick reference:

```bash
node bin/orca-bots.mjs orca scan
node bin/orca-bots.mjs orca plan
node bin/orca-bots.mjs orca seed --bot product-manager \
  --bot-home ~/.orca/bots/product-manager --dry-run
node bin/orca-bots.mjs orca seed --bot product-manager \
  --bot-home ~/.orca/bots/product-manager --force
```

Read the complete guide in [docs/orca-adapter.md](../../docs/orca-adapter.md),
including the owner-only bot creation constraint, file ownership, backups,
verification with `orca bot list` and Orca coordination commands.

The adapter does not register bots, edit the Orca profile database or write
`bot.json`, `AGENTS.md` or `CLAUDE.md`. It only seeds an existing bot home
created by the owner.
