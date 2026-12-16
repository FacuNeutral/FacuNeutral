---
name: sync-github-to-agents
description: Synchronize project skills, scripts, resources, and shared instructions from .github to .agents after creating, editing, renaming, or deleting files in .github/skills or other established mirrored paths. Also mirror .github/copilot-instructions.md changes to root AGENTS.md. Excludes GitHub-only workflows and administration files.
---

# Sync .github to .agents

Keep the project's GitHub and Codex agent guidance aligned as part of the same edit. This is an agent workflow, not a filesystem watcher. Synchronization is already authorized by the project rules; no additional confirmation is needed for an unambiguous matching edit.

## Mapping

- Map `.github/skills/<relative-path>` to `.agents/skills/<relative-path>`, including scripts, references, assets, and skill UI metadata. Map other authored `.github/<relative-path>` files only when an established `.agents/<relative-path>` counterpart exists or the task explicitly requests one.
- Map `.github/copilot-instructions.md` to repository-root `AGENTS.md` for shared project instructions. Retain any documented host-specific sections.
- Resolve all paths against the current repository root. Never install into global agent directories or another checkout.
- Exclude GitHub-only workflows, issue and pull-request templates, CODEOWNERS, release configuration, Git internals, generated caches, bytecode, virtual environments, dependencies, secrets, and local machine configuration.

## Workflow

1. Before the intended edit, inspect the source and its counterpart and record their current contents or hashes. Check the working-tree changes with Git when available; existing edits belong to the user and must be preserved.
2. Complete the requested source change, then mirror only the affected files or instruction sections. Create missing parent directories and counterparts for skills. Do not copy the entire .github tree.
3. Adapt only what Codex needs: replace unavailable host tool names with supported tools or ordinary agent actions, keep local skill paths correct, and use supported skill frontmatter. Preserve name, description, license, and existing metadata. For example, move a top-level img2threejs `version` into `metadata.version`, retain Codex canvas file-reading/question phrasing, and point its checklist to `.agents/skills/canvas/resources/README.md`. Keep relative resource links valid and retain the original workflow and authorization boundaries.
4. For a rename, mirror both the move and any references changed by the task. Delete a counterpart only when the source deletion is deliberate and its destination has no independent edits. If baseline evidence is unavailable or both sides changed independently, merge clear non-overlapping changes and ask about unresolved conflicts before overwriting or deleting anything. Continue syncing unaffected files.
5. Re-read affected pairs. Compare ordinary resources byte-for-byte and adapted instructions by meaning. Check local links and validate changed Codex skill frontmatter with the available skill validator. Report the synchronized paths and any unresolved conflicts briefly.

A mirrored write is part of this operation and must not trigger a reverse synchronization. If the task deliberately edits both trees, reconcile the combined result once. A newly authored skill may be copied directly when no counterpart exists; do not infer permission to overwrite an existing divergent counterpart.
