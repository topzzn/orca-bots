# Evaluations and Fixtures

- **Per-bot scenarios** live next to each role: `bots/<id>/evals.json`. They are
  validated by the repository CI and executed by `node bin/orca-bots.mjs eval run`.
- **End-to-end benchmarks** live in `benchmarks/benchmarks.json` and cover the
  new-product, feature-iteration, bugfix, security-audit, compliance-review and
  presales-solution workflows against a single-agent baseline.
- **Fixtures** under `fixtures/` are synthetic projects used by benchmarks
  (`tiny-notes` contains a deliberate stale-tag-count bug). Never put real
  customer data or secrets in fixtures.

Read [docs/evaluation.md](../docs/evaluation.md) for the three-layer model, the
external agent runner contract, metric definitions and honest reporting rules.
