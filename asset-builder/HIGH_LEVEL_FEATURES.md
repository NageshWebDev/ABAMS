# Asset Builder — High-Level Features

## What it is

Asset Builder is a frontend-first marketing asset creation and management app — a lightweight alternative to enterprise tools like AEM. Users create, organize, edit, preview, and (planned) export localized creatives such as emails, flyers, banners, and infographics.

## High-level features

### Dashboard
Overview of the workspace: summary stats and recent assets.

### Asset library
Browse, search, and filter media by region, language, and type. Includes an upload entry point in the UI.

### Visual Builder
Core editor experience:

- Choose an asset type: Email, Flyer, Banner, or Infographic
- Edit on a canvas with layers and a properties panel
- Supported layer types: text, image, and button
- Theme controls, undo/redo, and preview

### Email structure flow (Stripo-like)

Email Design uses **predefined structure rows**, then flexible cell content:

1. **Pick a layout** — 1 / 2 / 3 / 4 columns, or 2/3+1/3 and 1/3+2/3  
2. **Fill cells** — add text, image, button, or spacer inside each column  
3. **Resize** — drag column dividers on the canvas to expand/compress widths  
4. **Reorder content** — move items up/down or across columns in the inspector  

This reduces the need for many fixed multi-column block types; legacy card rows remain available.

### Localization
Documents support region × language variants (for example US, UK, DE, IN) so the same creative can be adapted for different markets.

### Templates
Starter template gallery (8 branded starters across email, flyer, banner, and infographic). “Use template” loads into the builder.

### Exports
Export PNG, JPG, or HTML from the builder. Exports page shows recent download history (browser-local).

## Domain concepts

| Concept | Meaning |
| --- | --- |
| **Library asset** | Stored media (image / video / document) with region, language, status, and tags |
| **Builder asset type** | Creative format with a fixed canvas size: email, flyer, banner, or infographic |
| **Builder document** | A named creative with theme, components (layers), region, and language |
| **Layers** | Independent elements (text, image, button) with layout (position, size, z-order, rotation) |
| **Theme** | Background and content dimensions for the canvas |
| **Variant** | A region × language combination for localization |

## Current state

- Frontend-only app (Next.js, React, TypeScript, Tailwind, Zustand)
- Documents persist in the browser (`localStorage`)
- Starter template gallery loads into the builder
- PNG / JPG / HTML export from the canvas; export history on Exports
- Library images can be inserted into the builder (card action + properties picker)
- Variant bar switches region/language with per-variant snapshots and a “what changed” diff vs US/English
- Asset library still uses mock media; no backend API yet
