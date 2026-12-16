# tiny-notes fixture

Synthetic small Node.js library used only by orca-bots end-to-end benchmark
definitions. It contains a deliberate stale-tag-count bug in `NoteStore.remove`
for the bugfix benchmark and intentionally does not yet implement archiving for
the feature-iteration benchmark. No real user data or external services are
involved.

Run tests with:

```bash
node --test
```
