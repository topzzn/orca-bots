# Orca Native Bot Adapter

orca-bots is portable at its core and provides a first-class adapter for native
Orca bots. The adapter behavior was studied against local **Orca CLI 1.4.313**
and verified by seeding tests on temporary bot homes.

## Native Orca bot facts

A native Orca bot home under `~/.orca/bots/<folder>/` typically contains:

```text
bot.json           Orca-owned manifest (id, name, agent, avatar*, members)
AGENTS.md          Orca-written and replaced; do not edit
CLAUDE.md          Orca-written, contains @AGENTS.md
SOUL.md            Editable identity and working style; Orca reads its first paragraph as description
MEMORY.md          Bot memory; Orca manages; never store secrets
memory/            Longer memory notes
skills/<name>/SKILL.md   Own skills; real directories required
.claude/skills/, .agents/skills/ Orca-managed links to the bot's skills directory (1.4.313 links the whole skills directory)
```

Important constraints verified from Orca documentation and local source:

- **Only the owner creates a bot** in Orca (GUI or accepting an offer card).
  The CLI cannot register a new bot from a folder. Copying a folder into
  `~/.orca/bots` does not register it in Orca's profile store and does not make
  it reachable with `orca bot list`.
- `bot.json`, `AGENTS.md` and `CLAUDE.md` are written/replaced by Orca. The
  adapter never modifies them.
- A bot's own skills must be real directories under `skills/<name>/` containing
  `SKILL.md` with non-empty `name` and `description` YAML frontmatter. Orca
  links the bot's `skills/` directory into `.claude/skills` and `.agents/skills`
  on session launch; on tested Orca 1.4.313 both entries are directory
  symlinks (`skills -> <bot home>/skills`). Symlinked skill directories are
  not recognized as own skills. The adapter writes real directories and does
  not create those symlinks.
- Orca's full bot registry lives in its profile store (including folder
  workspaces), not by directory scanning. The adapter never edits the profile
  database or fakes registration.

## What the adapter generates

For each bot, from `bots/<id>/manifest.json` and the generated skill:

1. **`SOUL.md`**: concise identity (summary as first paragraph so `orca bot
   list` shows a useful specialty), watches/does/reports, boundaries, permission
   summary and Orca runtime coordination notes. It tells the bot to load
   `skills/<id>/SKILL.md`.
2. **`skills/<id>/SKILL.md`**: the same portable skill generated from the
   manifest, as a real directory inside the Orca bot home. It includes the
   workflow template index and points to the bundled references.
3. **`skills/<id>/references/`**: a self-contained protocol pack copied from
   the repository: `docs/artifacts-and-handoffs.md`, every `schemas/*.schema.json`,
   `config/artifact-types.json`, `config/permissions.json`,
   `config/profiles.json` and every `workflows/*.json`. A seeded bot can follow
   the task contract and workflow templates without access to this repository.
4. **`.orca-bots-install.json`**: adapter ownership marker recording bot id,
   managed file paths and bot version. It is not used by Orca for bot operation
   and is restored from the same backup/rollback path as other replaced files.

For each bot, the full role charter (`ROLE.md`), `manifest.json` and
`evals.json` stay in this repository.

## Installation workflow

### 1. Plan and match

```bash
node bin/orca-bots.mjs orca plan
```

`orca plan` scans `~/.orca/bots` for folders containing `bot.json` and matches
by exact manifest role name (or folder equal to the bot id). It prints planned
file changes, conflicts and seed commands, and exits 0 whenever a plan is
produced (conflicts are reported in the output; a per-bot mismatch is reported
as an `error` entry without hiding other matches). `orca seed` exits non-zero on
conflicts unless `--force` is passed. For unmatched roles it prints an
`orca bot create --offer ...` command that can be run from an existing Orca bot
chat to ask the owner to create that bot; the owner can also create bots
directly in Orca's GUI. Creation always requires owner acceptance.

### 2. Create any missing bot in Orca

Use Orca's GUI or run the printed offer command from inside an existing bot
chat. Orca creates the bot home and registers its folder workspace. You can
create only the roles you need; the core minimum for composed delivery is
product manager, delivery manager, and the specialists for your workflow.

In Orca's GUI creation dialog, select an installed and authenticated agent
(for example **OpenCode**) instead of leaving an unconfigured chat default; a
bot whose agent is not installed or signed in shows `Failed` in its first chat
and cannot run. Offer commands printed by `orca plan` include `--agent opencode`
by default. Orca derives the bot home folder from the display name (for example
`Project & Delivery Manager` becomes `project-delivery-manager`, which differs
from the role id `delivery-manager`); `orca plan` matches by exact manifest role
name and prints the actual target folder. Use the `--bot-home` path that
`orca plan` prints.

To list offer commands for all unmatched roles:

```bash
node bin/orca-bots.mjs orca plan --json | jq -r '.unmatched[].offerHint'
```

Paste one command at a time into an existing Orca bot chat and accept the
resulting card in Orca. This is an Orca owner-only creation flow; orca-bots
cannot accept the card for you.

### 3. Seed an existing bot home

```bash
# Preview only
node bin/orca-bots.mjs orca seed --bot product-manager \
  --bot-home ~/.orca/bots/product-manager --dry-run

# Write files (replace a differing SOUL.md/skill after backup)
node bin/orca-bots.mjs orca seed --bot product-manager \
  --bot-home ~/.orca/bots/product-manager --force

# Seed every matched bot idempotently, then inspect completeness
node bin/orca-bots.mjs orca seed --all --force
node bin/orca-bots.mjs orca verify --json
```

`orca verify` is read-only. Without `--live` it checks file completeness,
outdated markers and conflicts from `~/.orca/bots`; `--live` additionally checks
Orca registration and reachability through `orca bot list --json`, treats a
failed `orca bot chats --json` as a clear verification issue, and reports a
best-effort `chat-may-need-new-chat` warning when a Home Chat predates the
install marker. A missing or unsupported `orca` command with `--live` fails
clearly; the offline result stays deterministic for CI. `orca seed --all`
skips unmatched roles and exits non-zero if any matched bot fails.

Behavior:

- Requires `bot.json` with non-empty `id` and `name`; refuses arbitrary folders.
- Refuses to seed a bot home whose Orca bot display name and prior adapter
  marker do not match the requested role (for example, seeding
  `product-manager` into an unrelated `bug-investigation` bot). A matching
  folder name alone is not enough. The `bot.json` id must be a safe identifier
  (letters, digits, `.`, `_`, `-`, starting alphanumeric) so backup paths stay
  inside the backup root. If you deliberately renamed or repurposed a
  dedicated bot home, pass `--allow-role-mismatch` after verifying that the
  target is safe to overwrite.
- `--dry-run` returns the complete plan (including conflicts) and writes
  nothing; conflicts are reported in the output. A real seed still refuses to
  write while conflicts exist.
- Writes `SOUL.md`, `skills/<id>/SKILL.md`, `skills/<id>/references/` and
  `.orca-bots-install.json` only if changed.
- If a target file exists and differs, without `--force` the command reports a
  conflict and writes nothing; with `--force`, every replaced file (including
  the adapter marker) is first copied to
  `~/.orca/orca-bots-backups/<orca-bot-id>/<timestamp>/<relative-path>`, where
  `<orca-bot-id>` is the UUID from the target's `bot.json` (for example
  `a42d7737-81d0-4da9-b7f1-998574020c89`), not the role id. Backups finish
  before writes begin; if a write fails, files or partially written targets
  from this run are removed or restored from backup, and newly created empty
  directories are cleaned up.
- Never modifies `bot.json`, `AGENTS.md`, `CLAUDE.md`, `MEMORY.md`, `memory/`,
  `import/` or existing symlinks, including dangling symlinks. Symlinks are
  detected with `lstat`, and any symlink or non-directory on a target path or
  its ancestor chain below the bot home is treated as a conflict even with
  `--force`. It does not delete user skills.
- Re-running with unchanged content is a no-op. If `skills/`, `skills/<id>/`,
  `skills/<id>/references/`, any managed file or the marker is a symlink or
  non-directory, it reports a conflict instead of writing through it.
- Seeding updates files on disk. Orca starts a Home Chat automatically when
  the owner creates a bot, so that already-running Home Chat keeps the
  instructions and skill links from its session start. Reset it (or start a
  new chat) after seeding so the seeded `SOUL.md` and `skills/<id>/SKILL.md`
  are loaded:

  ```bash
  orca bot new-chat --bot "<Orca bot name>"
  ```

  The old chat stays in history. Orca links the bot's `skills/` directory into
  `.agents/skills` and `.claude/skills` when the new session starts (on tested
  1.4.313 both are directory symlinks to `skills/`); existing chats keep the
  instructions captured when they started.

### 4. Verify

```bash
orca bot list
```

Because Orca reads the first non-heading paragraph of `SOUL.md` live, the bot
description should update without restart. Actual skill loading by an agent
happens when a new chat session starts; verify by starting a new chat with the
bot and asking it to confirm it can read `skills/<id>/SKILL.md` and state its
role constraints (for example its maximum permission tier and primary output
artifact). Existing chats started before seeding will not show the new
instructions. This session-loading check is manual; CI tests cover file layout,
frontmatter, conflict/backup behavior and preservation of Orca-owned files.

### 5. Clearing bot memory safely

Do not overwrite or hand-edit `MEMORY.md` to reset a bot. Orca records bot
memory history (under its user data folder, for example
`bot-memory-history/<bot-id>.json`) and restores kept lines that were removed
from `MEMORY.md` by any other means when a turn ends. Use Orca's memory API via
the adapter CLI:

```bash
# 1. Inspect the exact facts and capture the plan hash (no writes)
node bin/orca-bots.mjs orca clear-memory --bot product-manager --dry-run --json

# 2. Apply only after reviewing, using that exact planHash
node bin/orca-bots.mjs orca clear-memory --bot product-manager \
  --expect-plan <planHash>

# Bulk forms
node bin/orca-bots.mjs orca clear-memory --all --dry-run --json
node bin/orca-bots.mjs orca clear-memory --all --expect-plan <planHash>
```

Applying without `--expect-plan` exits 2, and a stale or mismatched hash
exits 1 without forgetting anything; re-run `--dry-run` if facts changed.
`orca clear-memory` only reads fact lines from `MEMORY.md` and calls
`orca bot memory forget --bot "<display name>" --fact "<line>" --json` for each
one; it never edits `MEMORY.md` itself, so the action is visible in Orca's
memory history. Applying without `--expect-plan` exits 2, a stale hash exits 1,
and a plan containing unmatched roles or unreadable `MEMORY.md` is blocked
without forgetting anything. It honors `ORCA_CLI_COMMAND` and requires
`--bot <role-id>` (repeatable) or `--all`. Longer notes under `memory/*.md` are not covered by
`orca bot memory forget`; archive or remove them separately if needed. Archive
memory before clearing if you may need the old facts. For automation, run
`--dry-run --json`, present the facts and `planHash` for approval, then pass
that hash to `--expect-plan`; never silently apply an unreviewed plan.

## Runtime coordination in Orca

Native bots run in their own home folder and coordinate through Orca's
orchestration commands. See [orchestration.md](orchestration.md) for details;
key commands:

```bash
orca bot list
orca orchestration send --to bot:"Product Manager" --type handoff \
  --subject "<task>" --body-file <file> --json
orca orchestration send --to bot:"Security Engineer" --type question \
  --subject "<question>" --body-file <file>
orca orchestration reply --id <message_id> --body-file <answer>
orca bot item list --all
```

- `status` never wakes a bot; it is recorded on an item. Use `handoff` or
  `question` to make a bot act or answer.
- A `question`/`handoff` waits up to 24 hours or until the item closes; do not
  poll, end the turn and let Orca wake the bot on reply.
- Use `needs_you` items for owner decisions; owner replies wake the bot.
- Code work should use Orca workers/worktrees, for example
  `orca orchestration worker-start --worktree new-child --repo <project> --agent <agent> --spec <task>`.
- Connectors and automations are optional runtime capabilities; the core
  protocol does not require GitHub/Linear/Slack connectors.

## Mapping portable roles to native bots

| Portable artifact | Orca native location |
| --- | --- |
| `bots/<id>/manifest.json` | Source for generated `SOUL.md` and skill; not copied verbatim into bot home |
| `bots/<id>/skills/<id>/SKILL.md` | `${botHome}/skills/<id>/SKILL.md` (real directory) |
| `docs/`, `schemas/`, `config/`, `workflows/` protocol pack | `${botHome}/skills/<id>/references/` |
| Task workspace | `.orca-bots/tasks/<task-id>/` in the project workspace or a worker worktree |
| Handoff | `handoffs/<id>.json` + `orca orchestration send --type handoff|question` |
| Approval | `approvals/<id>.json` + human confirmation; Orca permission rules where enforceable |
| Bot identity and settings | Orca `bot.json` and profile store; never modified by adapter |

## Troubleshooting

- **`Unknown flag --force-device-scale-factor` from the local `orca` launcher.**
  On some Linux Orca 1.4.313 launches, the launcher shim forwards an Electron
  switch into the CLI argument parser for commands other than `--help` and
  `--version`. This is an Orca launcher issue, not an orca-bots seed problem.
  If it affects a bot's shell, invoke the bundled CLI entrypoint through system
  Node as a workaround, for example
  `node <orca-install>/resources/app.asar.unpacked/out/cli/index.js bot list`,
  or update/fix the Orca launcher. During local smoke testing this caused some
  bots to fail their first `orca orchestration reply` until they used the Node
  entrypoint.

## Limitations

- Native bot creation cannot be automated: Orca rejects agent-created bots and
  requires owner creation.
- **Permission tiers are not a runtime sandbox in tested Orca 1.4.313.** Orca has no
  per-bot permission profile for seeded role bots; `bot.json` carries agent,
  avatar and identity fields, not permission rules. Role permissions in
  `SOUL.md`/`SKILL.md` are instructions enforced only by the agent's compliance
  and by Orca permission rules or worktree isolation where you configure them.
  Treat each bot as running with your configured `opencode` agent's host
  access; do not rely on a prompt-declared `read_only` tier as an OS or tool
  boundary.
- Seeding does not call Orca's internal write APIs for skills or profile state;
  it writes files Orca reads at session launch. Do not edit Orca's database.
- Orca runtime versions may change the folder layout or CLI capabilities;
  behavior is documented as tested on 1.4.313 rather than hardcoded by version,
  and `orca verify --live` reports readable degradation when a command is
  unavailable. Re-run `orca plan`, `orca verify --live` and this guide check
  after upgrading Orca.
