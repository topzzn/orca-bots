# Examples

## sample-task

`examples/sample-task/` is a complete, valid task workspace used by tests and
documentation. It contains:

- `task.json` with an active strict task awaiting a human scope approval;
- `artifacts/brief-001/` (`product-brief` metadata and required sections);
- `handoffs/handoff-001.json` from product manager to UX designer; and
- `approvals/approval-001.json` requesting the human-only
  `product-scope-priority` decision.

Validate it with:

```bash
node bin/orca-bots.mjs task check examples/sample-task
```

It is illustrative and uses only synthetic content.
