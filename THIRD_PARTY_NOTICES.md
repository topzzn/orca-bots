# Third-Party Notices

orca-bots is original work released under Apache-2.0. We studied the projects
below for methodology and interoperability patterns. **No third-party source
code, prompts, templates, skill content, fonts, images or datasets are copied
into this repository.** Pinned commits, license findings, adopted mechanisms
and cautions are recorded in [`sources/ledger.json`](sources/ledger.json) and
narrated in [`docs/sources.md`](docs/sources.md).

Study snapshot date: 2026-12-15 (UTC). License findings come from the actual
`LICENSE`, `NOTICE` and skill-directory license files at the pinned commits,
not only from GitHub's license detector.

## Studied projects (listed in the brief)

| Project | Pinned commit | License finding |
| --- | --- | --- |
| [obra/superpowers](https://github.com/obra/superpowers) | `522986dabe61efd8bee711a6ffe30df679cf6195` | MIT |
| [backnotprop/pstack](https://github.com/backnotprop/pstack) | `cc58f4ecda4c3206af0026671521da066ff549f8` | MIT |
| [michael-denyer/pstack-claude](https://github.com/michael-denyer/pstack-claude) | `843f044e93e711ab78a4dbbf617570ca0873f676` | MIT plus additional MIT notices (`LICENSE-cursor-team-kit`, `LICENSE-thermos`, `NOTICE*`) |
| [mattpocock/skills](https://github.com/mattpocock/skills) | `4cf254eb8ad1036500595515332f8b3030c25cce` | MIT |
| [affaan-m/ECC](https://github.com/affaan-m/ECC) | `98f77d1ca4f7c0a4bbfa6272f980d4cedf9804c5` | MIT |
| [elementalsouls/Claude-BugHunter](https://github.com/elementalsouls/Claude-BugHunter) | `6f1e36341f9f128590e80987aa9460eef85476bd` | MIT for code; documentation and skill content under CC BY 4.0 with `NOTICE` attribution |
| [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill) | `8304034de403082b389a20eeef0e19ad4bc2078c` | MIT |
| [ayghri/i-have-adhd](https://github.com/ayghri/i-have-adhd) | `658a9d0ff51e087300d864d8fa3569426337f997` | MIT |
| [Tracer-Cloud/opensre](https://github.com/Tracer-Cloud/opensre) | `4263a99f0d92444e9ca8e550bdf0e4613b80f4ba` | Apache-2.0 |
| [tt-a1i/archify](https://github.com/tt-a1i/archify) | `3383334ae2d443457af080e4f611e94c26cf12a6` | Apache-2.0; historical MIT and independent component/asset licenses in `NOTICE` and `THIRD_PARTY_NOTICES.md` |
| [alibaba/open-code-review](https://github.com/alibaba/open-code-review) | `9cb5ae13aa2a842e0f03e5638e5ac2f00df56931` | Apache-2.0 |
| [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | `c01848810e995f356b91dfcf5d1d24fa8c5dda67` | MIT |
| [vitali87/code-graph-rag](https://github.com/vitali87/code-graph-rag) | `495a82743e0565170e738ab5d7e163e957fb36d6` | MIT; native extension and third-party texts listed separately in its tree |
| [ibelick/ui-skills](https://github.com/ibelick/ui-skills) | `6cd5a3c855eebd4d140afa1815dd0f5bf1b1419b` | MIT for site code; third-party skill texts and design-md files do not carry uniform license metadata |
| [Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec) | `3a369962f6b0345c59a553a38c7d1fe4ffe85aa0` | MIT |
| [anthropics/skills](https://github.com/anthropics/skills) | `c82f95bc9d46711013adb11f692bcd915f559ce0` | No root LICENSE; each of 18 skill directories has Apache-2.0 `LICENSE.txt`; `THIRD_PARTY_NOTICES.md` includes GPL-3.0 FFmpeg and SIL OFL fonts |
| [github/spec-kit](https://github.com/github/spec-kit) | `88a1d6ca2c67abb2b0069bd3e77b1d869582a76d` | MIT |
| [bmad-code-org/BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD) | `466d3822ba28eeff215d08a52500b2aa4df06cf3` | MIT plus trademark notice; BMad names and logo are not granted by MIT |
| [NVIDIA/auto-ontology](https://github.com/NVIDIA/auto-ontology) | `fbde128dde0bed919276aae07a35a0e556f2b948` | Apache-2.0; subpackage notices in its tree |

## Community supplements

| Project | Pinned commit | License finding |
| --- | --- | --- |
| [phuryn/pm-skills](https://github.com/phuryn/pm-skills) | `9af7bfd0bc47fdad43c2eaa7a43cd13918e7aaef` | MIT |
| [alirezarezvani/claude-skills](https://github.com/alirezarezvani/claude-skills) | `40b19f35dbeb989f87fae219f700cbc7af635a61` | MIT |
| [wshobson/agents](https://github.com/wshobson/agents) | `ec7a90c03fcb6a453bf79e14de611b23d04c1c53` | MIT |
| [45ck/business-analysis-skills](https://github.com/45ck/business-analysis-skills) | `056f8cb47b0ed9c7375d997b5bdc5b06feebaf71` | MIT |
| [NEU-ZHA/legal-ai-skills](https://github.com/NEU-ZHA/legal-ai-skills) | `d98457fa60da03cf96f4a01c543f79c011512baf` | MIT plus `NOTICE.md` exceptions for cited manual and third-party content |

## Optional external dependencies

Three bots declare optional external skill/dependency references in their
manifests, pinned to the commits above. They are **not installed, vendored or
automatically fetched by this repository**:

- `product-manager`: `phuryn/pm-skills` (MIT)
- `business-analyst`: `45ck/business-analysis-skills` (MIT)
- `security-engineer`: `cloudflare/security-audit-skill` (MIT)

Each dependency lists its use and a standalone fallback. Users who choose to
install them must review the upstream license and notices themselves. No
third-party tool is required to run core orca-bots workflows, validation or
evaluation harnesses.

## Orca references

Orca CLI skill guides and local bot layout were consulted as runtime
documentation for the adapter. No Orca source code is redistributed here.
