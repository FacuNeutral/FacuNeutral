# Scenario editor: bottom dock proposal

Status: proposed for review; no application changes authorized or implemented.

## Intent

Move all selective terrain editing to a black, bottom-centered dock with circular action buttons. Keep camera navigation available in every editing mode. Replace only the contextual tool group when switching between Terrain, Objects and Global settings. UI labels remain Spanish.

The dock is centered within the 3D viewport, excluding the right inspector. The inspector remains available for the catalog, detailed properties and explanations. It must not duplicate selective terrain actions. Scenario selection, saving, exit and backup management remain project-level controls outside the editing tool group.

## Visual and interaction rules

- Container: near-black `#101010`, subtle neutral border, soft shadow, rounded pill shape.
- Buttons: 48 px circles; 44 px minimum interaction target; 8 px gaps; white line icons. Short captions below buttons and explanatory tooltips.
- Active tool: amber ring, slightly lighter black fill and `aria-pressed`. Disabled tools: reduced contrast plus a tooltip explaining why.
- Keep fixed camera and history groups in stable positions. Separate camera, contextual tools and history with narrow dividers.
- Position the dock 24 px above the viewport bottom. Place the mode selector directly above it: `Terreno`, `Objetos`, `Global`.
- Reserve clear space above the dock for upward-opening menus and a compact contextual settings chip.
- Detailed numeric sliders live in an anchored black settings card. Discrete choices use a narrow vertical stack of circular buttons.
- Only one dock submenu can be open. Opening another replaces it; clicking the trigger again or clicking outside closes it. Choosing an option closes it and updates the trigger's icon, swatch or caption.
- A submenu opens directly above its trigger with a 160–200 ms upward translation and fade. Respect reduced-motion preferences. Do not change the camera or scene when clicking UI.
- `Escape` first closes a submenu, then cancels a placement or current gesture, then clears selection. Canceling a gesture restores its previous state.
- Arrow keys navigate menu choices, Enter/Space selects, Escape returns focus to the trigger. Every icon has a Spanish accessible name. Selection is indicated by a checkmark as well as color.
- On narrow viewports, reduce caption density and move infrequent contextual actions into `Más`; keep camera navigation visible. Long vertical menus scroll rather than overlap the viewport edge.

## Tools that persist in every mode

| Tool / Spanish label | Behavior | Optional upward submenu |
| --- | --- | --- |
| Restore camera / `Restaurar cámara` | Return to the initial isometric framing; clear camera focus without altering scene data. | None; immediate action. |
| Orbit / `Orbitar` | Drag to rotate the camera around its target. Never paints or transforms an object. | Optional front/top/isometric views in a later iteration. |
| Pan / `Mover cámara` | Drag to translate the camera target in the scene plane. Temporarily suspend editing gestures. | None. |
| Zoom / `Zoom` | Wheel or pinch zooms; when this tool is active, dragging adjusts zoom. | `Acercar`, `Alejar`, `Ajustar escena`. |
| Undo / `Deshacer` | Undo the last scene edit using the existing history. Camera changes are outside scene history. | None. |
| Redo / `Rehacer` | Redo an undone scene edit. | None. |

Navigation is an explicit interaction tool, not a second simultaneous editing mode. When a navigation tool is active, primary dragging navigates only. Selecting a contextual editing tool returns primary input to that operation. Remember the last editing tool for each mode, but keep an active navigation tool when changing modes.

## Terrain mode: selective operations

Default tool: `Pintar`. Main group: `Pintar`, `Elevar`, `Bajar`, `Nivelar`, `Restaurar`.

| Tool | Upward submenu / contextual control | Scene behavior |
| --- | --- | --- |
| `Pintar` | Circular material previews: `Pasto`, `Tierra`, `Piedra`, `Cultivo`. Selected preview appears on the trigger. | Change the material of affected tiles; preserve height. |
| `Elevar` | Compact readout `Paso +0,5`; shared brush control. | Increase affected tile heights by 0.5, respecting the existing maximum of 20. |
| `Bajar` | Compact readout `Paso −0,5`; shared brush control. | Decrease affected tile heights by 0.5, respecting the existing minimum of 0. |
| `Nivelar` | Current option `A cero`. Future option `Altura objetivo` requires a new numeric target. | Set affected tile heights to zero; preserve material. |
| `Restaurar` | Tooltip `Restaurar baldosas al terreno base`; shared brush control. | Remove affected per-tile overrides, restoring both material and height from the scenario base. |
| Shared `Pincel` chip | Circular size choices `1 × 1`, `3 × 3`, `5 × 5`, `7 × 7`, opening upward from the chip's circular trigger. | Use the existing square brush radii 0–3, clipped to terrain bounds. |

Material selection flow: click `Pintar` to activate painting and open its vertical material menu; choose a material; menu closes; hover previews the affected tiles; click applies. Clicking active `Pintar` opens or closes the menu. Choosing a material alone never edits a tile. Other action tools activate immediately.

The first implementation can preserve current click-to-apply behavior. Continuous drag painting is an optional extension: visit each tile once per stroke and record the entire stroke as one undo entry; never repeatedly increase height on a stationary pointer. Brush overlay must match the affected tiles. Objects continue following their terrain tile's height.

The inspector explains the active operation and affected area. Terrain dimensions, base material, procedural relief, seed, gap, decorative stones and `Restaurar todo el terreno` move into Global settings; they are not selective brush actions.

## Objects mode

Default tool: `Seleccionar`. Main group: `Seleccionar`, `Mover`, `Girar`, `Escalar`, `Más`. Objects and structures remain sublayers of this same mode.

| Tool | Possible submenu | Behavior / availability |
| --- | --- | --- |
| `Seleccionar` | Optional `Objetos` / `Estructuras` layer choices. | Plain click selects an eligible object; background click clears selection. Ctrl-click remains compatible where useful. |
| `Mover` | `Cuadrícula`, `Libre`, optional numeric `Paso`. | Drag the selected object's X/Z handle. Camera pan remains a separate persistent button. Requires selection or placement draft. |
| `Girar` | `Izquierda`, `Derecha`; visible current step. | Existing 45° rotation for ordinary objects and required 90° for structures. |
| `Escalar` | Numeric slider from 0.25× to 3×. | Adjust the selected object's size with the existing limits. |
| `Más` | Circular actions `Enfocar`, `Reemplazar`, `Eliminar`; optional future `Duplicar`. | Focus the camera; use the catalog to replace; delete the selected object. Disable selection-dependent actions when nothing is selected. |

The inspector retains catalog categories and variants, scene object list, layer isolation, position readouts, initial animation, farmer secondary animations and gate open/closed state. Conditional options only appear for supported types. Structures always snap to the grid and use 90° rotation; `Libre` is unavailable for them. Free movement currently permits collisions, which should be stated beside the setting.

Choosing a catalog item with nothing selected begins a placement draft. Show `Colocar` / `Cancelar` feedback; click places and Escape cancels. Choosing a replacement with a selection modifies that selection, preserving the existing workflow and exposing an explicit `Reemplazar` entry.

Wheel zoom must remain camera zoom. Rotation uses `R` / `Shift+R`, rotation buttons or rotation handles; remove the current interception that rotates a selected object on ordinary wheel input. Arrow-key movement must not run while a numeric field or menu is focused.

## Global settings mode

Default interaction: camera navigation; no scene brush or object transform. Main group: `Hora`, `Luz`, `Terreno base`, `Valores`, `Más`. Opening a settings category keeps navigation available outside its UI.

| Category | Possible submenu / detail card | Scope |
| --- | --- | --- |
| `Hora` | Circular `Amanecer`, `Mediodía`, `Atardecer`, `Noche` presets; hour slider 0–24 in 0.25-hour steps. | Entire scenario's time and lighting. Proposed presets: 06:00, 12:00, 18:00 and 00:00. |
| `Luz` | `Ambiente`, `Sol`, `Color`, `Sombras`; corresponding slider, color picker or toggle in inspector. | Existing ambient and sun intensity 0–4, sun color and shadows. |
| `Terreno base` | `Suelo`, `Relieve`, `Dimensiones`, `Detalles`. | Scenario base, with selective tile overrides retained unless explicitly reset. |
| `Valores` | Circular object-type choices and their initial properties. | Defaults for newly created or replaced objects; existing objects change only through `Aplicar a existentes`. |
| `Más` | `Restaurar todo el terreno`; optional future environment categories. | Clearly scoped bulk actions. |

Terrain base detail options: `Suelo` contains `Distribución de la granja`, `Pasto`, `Tierra`, `Piedra`, `Cultivo`; `Relieve` contains `Plano`, `Montañas`, `Sierras`; `Dimensiones` contains tiles per side, 4–40; `Detalles` contains seed, gap and decorative stone density. The context/distribution option belongs only to the scenario base and is never a paint material.

Bulk reset and applying defaults to existing objects show an inline scope confirmation with `Aplicar` / `Cancelar`, remain undoable and identify the number/type of affected objects or tile overrides. These are product interactions, not an approval flow for this proposal. Slider dragging previews live changes but commits a single history entry on release.

Weather, wind, smoothing brushes, rectangular region selection, object duplication and configurable height increments are optional future tools. They are not represented as existing capabilities or prerequisites for the dock migration.

## Mode transitions and state

- Keep the global camera/history controls in the same order and position. Use a consistent-width contextual slot across modes.
- Remember terrain tool, soil type and brush size separately from the last object tool.
- Close submenus, cancel incomplete gestures and clear incompatible selections on mode change. Never discard already committed edits.
- Terrain mode never selects or transforms objects; Objects mode never paints; Global mode never mutates a tile or object from a viewport click.
- Navigation and camera restore remain usable while scene writes are unavailable. Disable scene actions while loading, saving or otherwise busy, according to operation safety; never allow simultaneous gestures.
- Mode changes and menu selections are UI state changes and do not enter scene history.

## Existing capabilities versus proposed additions

Existing: three modes, terrain materials and five terrain tools, square brush sizes, height limits, scene history, camera restore, orbit controls, selection/placement, rotation, free movement, object scaling, catalog replacement, animation properties, illumination controls, terrain base controls, defaults and backup workflow.

New UX work: bottom dock, circular tool icons, upward menus, explicit camera interaction selection, ordinary click selection, remembered contextual tool state, fixed wheel zoom semantics, accessible keyboard menus, cohesive cancellation and slider history batching. Optional new domain capabilities are listed separately above.

## Review / acceptance criteria

1. All selective terrain operations and brush configuration are reachable from the bottom-centered dock.
2. Camera restore, orbit, pan, zoom, undo and redo are present in all three modes.
3. The paint material menu opens vertically above its circular trigger and contains exactly the four existing materials.
4. Pointer input has one owner: UI, camera navigation, terrain editing or object editing.
5. The scene receives no edit when opening menus, choosing a tool, changing mode or navigating.
6. Structure placement constraints, terrain height limits and current persistence/backup behavior remain supported.
7. Each preview shows the same dock shell with a different contextual tool group and one illustrative submenu open.
8. Review artifacts are conceptual; implementation follows only after the user reviews the proposal.
