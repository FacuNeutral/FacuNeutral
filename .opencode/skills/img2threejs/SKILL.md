---
name: img2threejs
description: "Image-to-3D and procedural Three.js reconstruction: use when turning an object or character reference image into a quality-gated, animation-ready model built in code, or creating reconstruction plans, sculpt specs and staged code generation."
license: Apache-2.0
metadata:
  source: .github/skills/img2threejs/SKILL.md
  source-version: "2.0.0"
---

# img2threejs for OpenCode

This entrypoint uses the existing img2threejs checkout at `.github/skills/img2threejs/` as its canonical implementation. Keep its scripts, contracts and reference material shared.
All project paths below are relative to the repository root.

## Required Loading Procedure

1. Before any analysis, plan, reconstruction or correction, read the entire canonical skill:
   [.github/skills/img2threejs/SKILL.md](../../../.github/skills/img2threejs/SKILL.md).
   If the read is truncated, continue until the complete file has been read.
2. Read the shared checkout instructions in
   [.github/skills/img2threejs/CLAUDE.md](../../../.github/skills/img2threejs/CLAUDE.md).
3. Follow the canonical skill's complete workflow, gates, required inputs, output contract and correction limits. This entrypoint is an adapter, not a replacement for those instructions.
4. Resolve every skill-relative reference (`forge/`, `grimoire/`, `docs/`, `scripts/`, `runtime/`, integrations and plugins) against `.github/skills/img2threejs/`, not against this OpenCode entrypoint.
5. Load each routed contract in full when its stage requires it. Do not pre-load the entire reference library.

## OpenCode Tool and Path Adaptation

- Use OpenCode's file-reading tool for Markdown, specs and saved images. Use native image reading, a configured browser MCP, the project preview or user-supplied screenshots for agent vision as the canonical skill allows.
- Use OpenCode's `question` tool when the workflow requires user input.
- Run pipeline commands with the terminal tool's `workdir` set to the absolute path of `.github/skills/img2threejs/`; do not change directories inside the command.
- Use an available Python 3.10+ interpreter. On Windows, `python` may replace `python3` after confirming its version.
- Keep reconstruction state, specs, generated code and captured evidence in the active project workspace. Because commands run from the shared checkout, pass absolute paths to project artifacts, including `--state`, `--reference`, `--spec` and `--out`, wherever the command accepts them. Keep the same state path for the whole reconstruction.
- Preserve shell-appropriate quoting and environment-variable syntax. `IMG2THREEJS_SHOWCASE_ROOT` remains the way to identify a companion showcase checkout.
- If a required tool, script, profile or evidence source is unavailable, follow the canonical stop/input rules; never invent evidence or bypass a gate.

## Contracts to Preserve

- Code-only procedural Three.js construction, with explicitly selected export targets treated as terminal transforms.
- Mandatory local-state gating at start, resume and every correction, with evidence for completed steps.
- Image analysis and quality assessment before spec authoring, followed by strict validation and ordered build passes.
- Deterministic gates before AI visual review, fresh saved screenshots read back with image-capable tooling, reference comparisons and required orbit views.
- Bounded self-correction and honest reporting of approximation, limitations and remaining defects.
- Typecheck/build and screenshot verification for implementation output, as required by the canonical skill.
