---
name: sync-agents-to-github
description: Synchronize project instructions, skills, scripts, and resources from .agents to .github after creating, editing, renaming, or deleting authored files in .agents. Also mirror root AGENTS.md instruction changes to .github/copilot-instructions.md. Use only within this repository.
---

# Sync .agents to .github

Keep the project's Codex and GitHub agent guidance aligned as part of the same edit. This is an agent workflow, not a filesystem watcher. Synchronization is already authorized by the project rules; no additional confirmation is needed for an unambiguous matching edit.

## Mapping

- Map authored `.agents/<relative-path>` files to `.github/<relative-path>`, including skills, scripts, references, assets, and skill UI metadata.
- Map repository-root `AGENTS.md` to `.github/copilot-instructions.md` for shared project instructions. Retain any documented host-specific sections.
- Resolve all paths against the current repository root. Never write to global agent directories or another checkout.
- Exclude generated caches, `__pycache__`, bytecode, virtual environments, dependencies, Git internals, secrets, and local machine configuration. GitHub-only workflows and repository administration files are outside this synchronization.

## Workflow

1. Before the intended edit, inspect the source and its counterpart and record their current contents or hashes. Check the working-tree changes with Git when available; existing edits belong to the user and must be preserved.
2. Complete the requested source change, then mirror only the affected files or instruction sections. Create missing parent directories and counterparts. Do not copy the entire tree over the destination.
3. Preserve semantic equivalence and host-specific adaptations: tool names, local skill paths, and supported frontmatter may differ. Keep relative resource links valid. For example, retain the destination canvas checklist path and file-reading/question phrasing; Codex stores the img2threejs version inside `metadata` while its GitHub copy may use top-level `version`.
4. For a rename, mirror both the move and any references changed by the task. Delete a counterpart only when the source deletion is deliberate and its destination has no independent edits. If baseline evidence is unavailable or both sides changed independently, merge clear non-overlapping changes and ask about unresolved conflicts before overwriting or deleting anything. Continue syncing unaffected files.
5. Re-read affected pairs. Compare ordinary resources byte-for-byte and adapted instructions by meaning. Check local links and validate changed skill frontmatter with the available skill validator. Report the synchronized paths and any unresolved conflicts briefly.

A mirrored write is part of this operation and must not trigger a reverse synchronization. If the task deliberately edits both trees, reconcile the combined result once. A newly authored file may be copied directly when no counterpart exists; do not infer permission to overwrite an existing divergent counterpart.
