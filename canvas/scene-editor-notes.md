# Scenario editor

Run `npm run dev` in `canvas` and open the sandbox. **Editar escenario** opens four main scenes and one testing scene. Main 1 preserves the original enclosure and houses; the other four start empty. The regular scene reads Main 1 from the same database.

Ctrl + click selects an object directly. Drag a selected object with the left mouse button or drag its red X and blue Z arrows to constrain movement to one axis. Select a catalog card to place a new object, then click the ground to confirm. R, the mouse wheel, and the rotation buttons above the selection rotate objects by 45 degrees; structures rotate by 90 degrees. Shift + R or scrolling in the opposite direction reverses the turn. While a selection exists, the wheel rotates it instead of zooming. Escape, clicking the ground or sky, or selecting a scenario clears the selection and cancels drafts. Delete removes the selection. Grid placement rejects occupied locations; free placement permits overlap. Houses and enclosure pieces always use the grid and quarter turns. Structures have their own editing layer; isolation hides the other layer without excluding it from collision checks.

Ctrl + Z undoes an edit. Ctrl + Alt + X redoes it. Sidebar buttons expose both actions. History keeps up to 100 deep-cloned `EditorSnapshot` prototypes across the five scenarios. Creation, committed drags, rotation, property changes, deletion and backup restoration enter history; canceled drafts, selection and blocked placements do not. A new edit after undo clears the redo branch. Undo and redo trigger autosave just like regular edits. History is session-only; saved scenes and JSON backups survive reloads.

Editor state lives in `src/zustand/editor`: shared types, UI/document/persistence slices, the snapshot prototype, repository adapter and composed store. Keyboard/wheel bindings and scene gizmos remain presentation components.

The database is `src/application/canvas/data/scenarios.json`. Vite development and preview servers expose the local persistence API. Static deployments render the bundled JSON but cannot write project files; editing is disabled when the API is unavailable. Saves are debounced and serialized. Previews and canceled drags never persist. Each write saves the previous database in `data/scenario-backups`. Manual backups and restoration apply to all five scenes. Restoration first preserves the current database. Backups remain until manually removed from that directory.

Use one editor client at a time. Back up the JSON and backup directory together when moving the project.
