---
name: poultry-track-save
description: "Trigger: guardar cambios, guardar en Git, commit local, save changes. Save portfolio work on dev and publish to main only on explicit request."
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "1.0"
---

## Activation Contract

Use for explicit requests to save or commit portfolio changes or publish the portfolio. Leave the exact `gitsave` and `gitpush` shortcuts to the personal `git-save` skill.

## Portfolio branches and publication

- Work on `dev` tracking `origin/dev` in FacuNeutral/FacuNeutral. Before editing or saving, check the branch and switch to `dev` without discarding local work.
- A normal save commits locally on `dev`. An ordinary push targets `origin dev` only. Never push to the previous poultry-tracker remote.
- Only when Facundo explicitly asks to update the live website or publish to main, fetch origin, review the changes since origin/main, and verify the client build with `npm --prefix client run build -- --base /FacuNeutral/`. Publish only the intended, committed revision from dev via a fast-forward to main. Resolve any divergence without force-pushing or rewriting history.
- Each push to main deploys GitHub Pages. Verify the workflow and https://facuneutral.github.io/FacuNeutral/ after publication. Keep dev checked out and synchronized with the published revision.

## Hard Rules

- Preserve existing staging and unrelated work. Never use `git add .`, amend, rewrite history, or bypass hooks or review gates.
- Use a short, imperative English subject such as `feat: add terrain caching`, followed by a blank line and a required English body with `- ` bullets, matching the repository's descriptive commits.
- Exclude secrets, personal files, and disposable output. Include project assets only when they belong to the requested change.

## Decision Gates

- No changes in scope: report that there is nothing to commit.
- Unrelated staged changes or unclear ownership: stop before changing the index and ask which changes belong in the save.
- Independent changes in scope: save in separate commits; keep tests, docs, and assets with the behavior they support.

## Execution Steps

1. Inspect the current branch, `git status --short`, staged and unstaged diffs, and recent commit subjects and bodies. Use dev for work and follow the publication rules above.
2. Verify the intended change with the relevant project checks. Follow `AGENTS.md` for Canvas UI and model verification. Report failures or unavailable required checks; do not present them as passes.
3. Stage explicit paths or hunks. Inspect the complete staged diff and run `git diff --cached --check`. Follow any required review before committing; stop on a blocking check or hook.
4. Write the commit body from the staged diff: one bullet per meaningful change, explaining what changed and why when the reason is known. Mention tests added or updated only if staged. Pass the subject and the entire bullet list as separate `git commit -m` arguments.
5. After committing, confirm the hash, subject, and body with `git log -1 --format=%B` for the message, and check remaining working-tree/index changes.

## Output Contract

Report the branch, short hash, subject, and body per commit, check results, and anything left out. Report whether anything was pushed and to which branch.

## References

- [Project instructions](../../../AGENTS.md)
- [Canvas scripts](../../../client/package.json)
