# Email Tiles — Product, Interaction & Data-Model Specification

## 1. Product definition

**Email tiles** is a layout-first email builder for marketers who need precise table-based composition without learning HTML.

The mental model is:

> **Build a grid → split cells → resize them → put one piece of content in each cell → export email HTML.**

It is intentionally different from Classic Email:

* Classic Email remains the higher-level **Block → Section → Cell** composer.
* Email tiles is a **recursive split layout** composer.
* A tile is one content-bearing cell.
* Layout is represented by a tree, not free-positioned layers.
* Export is optimized for nested presentation tables and email-client compatibility.

### Recommended product name

**Email tiles** is preferable to **Email grid**.

* “Tiles” describes the visual unit users manipulate.
* “Grid” implies a spreadsheet/CSS-grid experience and can create expectations around arbitrary rows/columns.
* Keep the internal asset ID as **`email-tiles`**.

Do not rename the ID for terminology reasons.

---

## 2. Core UX principles

### Principle A — Layout first

The primary action is always:

**Select tile → split → resize → choose content.**

Do not introduce a general-purpose layer editor or arbitrary positioning.

### Principle B — One leaf = one content item

Keep the current constraint.

This makes the exported HTML deterministic and prevents the editor from turning into a second full email composer.

### Principle C — Selection must be visually distinct from layout

A selected tile gets a blue inset outline.

A resize divider is neutral by default and becomes visually prominent only on hover/drag.

Never use persistent blue lines for structural dividers.

### Principle D — Panels explain concepts in marketer language

Prefer:

* “Split left/right”
* “Split top/bottom”
* “Content”
* “Layers”
* “Layout”
* “Tile”

Avoid exposing:

* BSP
* recursive tree
* node
* branch
* weight
* `fr`

The data model can remain technical internally.

---

## 3. Information architecture

### Recommended left rail

Keep the three current tabs, but rename **Design → Layout** in the Email Tiles context.

#### Layout

Controls the email-level canvas/layout:

* Template width
* Width presets: 400 / 600 / 800
* Reset to 600
* Future: outer padding
* Future: page/background settings

#### Content

Controls the selected tile:

* Content type
* Split left / right / above / below

If no tile is selected, show a concise empty state:

> **Select a tile to edit it**

#### Layers

Shows the actual **layout hierarchy**, not merely flattened leaves.

Visually distinguish split containers with a subtle grid icon and content leaves with their content-type icon.

---

## 4. Canvas

### Keep

* Zoom/pan
* Fit controls
* White artboard
* Fixed template width
* CSS-grid rendering
* Overlay quick bar
* Click stage to deselect
* Selection-gated resize controls

### Change

Unselected tiles should have a very light boundary.

Avoid permanent blue dividers.

| State              | Visual                                  |
| ------------------ | --------------------------------------- |
| Normal             | Very subtle boundary                    |
| Hover              | Neutral divider + subtle tile highlight |
| Selected           | Blue inset outline                      |
| Resizing           | Strong divider + live measurement       |

---

## 5. First-run experience

Initial tile instructional state:

> **Start building your email layout**
> Split this tile to create columns or rows.

Actions: Split left/right, Split top/bottom.

Once the user edits the tile, replace this instructional state with the normal content preview.

---

## 6. Starter layouts

Optional prebuilt split trees (50/50, 60/40, hero + two-column, etc.) that serialize directly to `EmailTileNode`. Deferred beyond MVP polish if needed.

---

## 7. Selection model

* Click content → select content tile.
* Hover divider → resize.
* Layers panel can select content or (later) split.
* Content selection: blue inset ring.
* Split selection (when added): neutral structural outline.

---

## 8. Quick bar

Selected content tile:

```text
[ + Split ] [ Type ] [ Delete ]
```

“Split” opens a four-direction menu. Overlay only — no layout padding.

---

## 9. Content types

### MVP

Text, Image, Button, Spacer

### Next

Divider; richer text (bold/italic/link); no raw HTML in MVP.

---

## 10–16. Resize, mins, vertical splits, a11y, undo

* Live percentage feedback during drag
* Magnetic snap: 25/33/50/67/75
* Min ~80px width / ~40px height (clamped vs template)
* Rows stretch by weights in editor; export uses natural table height
* Keyboard: Escape deselect; arrows resize when split focused
* Undo: one history entry per drag transaction (checkpoint on pointerdown)

---

## 17–21. Data model & export

Keep recursive `EmailTileContent | EmailTileSplit`.

Invariant: sibling weights normalize to ~100 after structural changes and committed resizes.

Editor may use CSS Grid; export must use nested presentation tables only (`emailTilesToHtml`).

---

## 28–32. Store & utilities

Prefer semantic ops: `splitTile`, `resizeSplit`, `setTileType`, `updateTile`, `deleteTile`.

Keep delete + sibling absorb + unwrap single-child splits + root reset.

---

## 41. Behaviors to keep

Separate `email-tiles` type; split tree; one content per leaf; 600 default; 320–800 clamp; 400/600/800 presets; floating panels; inspector only on content selection; overlay quick bar; hover/selection resize handles; weight normalize; Code mode compiled/read-only.

---

## 42. Behaviors to change (Phase 1)

1. Layers → hierarchical split tree
2. Quick bar → one Split control
3. Resize → snap + live % + min sizes
4. First-run instructional placeholder
5. Clearer selected vs divider visuals
6. Tree validation helpers
7. Transactional resize undo (checkpoint on drag start — already partially present)

---

## 45. Phased roadmap

### Phase 1 — MVP polish (this implementation pass)

Hierarchical Layers, Split dropdown, first-run state, Choose content placeholder, selection vs divider distinction, live resize %, snap, min sizes, keyboard basics, tree validation, semantic-friendly UX.

### Phase 2 — v1.1

Divider tile, richer text, mobile stack setting, numeric split controls, spacing, starters.

### Phase 3 — Export hardening

Outlook/VML buttons, image attributes, responsive stacking, regression suite.

---

## Implementation notes (repo)

| Area | Path |
|------|------|
| Types | `features/builder/types.ts` |
| Tree utils | `features/builder/utils/emailTiles.ts` |
| Store | `features/builder/store/builderStore.ts` |
| Canvas | `features/builder/components/EmailTilesCanvas.tsx` |
| Left rail | `features/builder/components/EmailTilesSidebar.tsx` |
| Inspector | `features/builder/components/EmailTilesInspector.tsx` |
| Width UI | `features/builder/components/EmailDesignPanel.tsx` |
| Shell | `features/builder/components/Builder.tsx` |
