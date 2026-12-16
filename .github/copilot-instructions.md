# General Rules

- Write code, comments and skills in English. The exception is the application's user-facing writing (UI copy), which is not forced to English unless the user says so.
- Avoid long responses when the session request is finished. Always end with a short summary of bullet points of what was done and, if an action is needed, a question.

## Project skill synchronization

- After creating, editing, renaming, or deleting authored files in `.agents`, use `.agents/skills/sync-agents-to-github/SKILL.md` and synchronize the affected guidance and resources to `.github` as part of the same task.
- After changing `.github/skills` or another established mirrored path, use `.github/skills/sync-github-to-agents/SKILL.md` and synchronize the affected guidance and resources to `.agents` as part of the same task. GitHub-only workflows and administration files are excluded.
- Keep shared root `AGENTS.md` and `.github/copilot-instructions.md` instructions aligned using the corresponding direction. Preserve host-specific adaptations and independent edits. Synchronize mirrored writes once; do not bounce them between directions.
- These rules apply only to this repository. They instruct agents during their tasks and do not run a background filesystem watcher.

## Model testing

- Whenever a 3D model is created or modified, test it live with the `model-lab-testing` skill (the canvas Model Test Lab). Do not create other tests for models.
