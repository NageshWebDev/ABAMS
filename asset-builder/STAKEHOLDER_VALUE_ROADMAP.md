# Stakeholder value roadmap for Asset Builder

## Why this matters

Today Asset Builder is a **strong editor prototype** (canvas + layers + properties) with **shell pages** for templates/exports and **mock-only** data. Stakeholders care about: time-to-asset, reuse, localization at scale, and shippable outputs. The roadmap below prioritizes features that turn the demo into a **credible AEM-lite story**.

Use this as a **stakeholder table**: Phase | Capability | Business value | Demo impact.

---

## Phase 1 — Make the demo “real” (highest ROI)

Close the loop: **create → preview → export → reuse**.

| Capability | What to build | Stakeholder value |
| --- | --- | --- |
| **Working exports** | PNG/JPG from canvas; HTML for email | “We can ship creatives,” not just edit them |
| **Starter templates** | 4–8 branded starters per type (email/flyer/banner/infographic) | Faster first create; looks production-ready in a walkthrough |
| **Persist documents** | Save/load builder docs (localStorage first, then API) | Continuity between sessions; not a throwaway canvas |
| **Library → Builder bridge** | Drag/pick library images into layers | One coherent product story, not two disconnected screens |
| **Polish localization switch** | Side-by-side or instant variant swap with clear “what changed” | Differentiator vs generic design tools |

**Demo script for stakeholders:** pick template → edit layers → switch region/language → export PNG + HTML.

---

## Phase 2 — Enterprise-sounding value

| Capability | What to build | Stakeholder value |
| --- | --- | --- |
| **Brand kit / theme tokens** | Locked colors, fonts, logos | Brand compliance without designer babysitting |
| **Approval workflow** | Draft → In review → Approved statuses on assets/docs | Fits marketing ops; governance story |
| **Version history** | Snapshot + restore | Risk reduction; audit-friendly |
| **Collaboration lite** | Comments on layers or share preview link | Cross-team review without exporting PDFs |
| **Bulk variant generation** | Duplicate layout across regions; flag missing translations | Scale localization (core AEM-lite pitch) |

---

## Phase 3 — Differentiation / AI + platform

| Capability | What to build | Stakeholder value |
| --- | --- | --- |
| **AI assist** | Generate headline variants, resize layout to another format, auto-translate layer text | Speed + “modern platform” narrative |
| **Smart resize** | One design → email + banner + social sizes | Multi-channel from one source of truth |
| **Asset intelligence** | Usage, expiry, duplicate detection in library | DAM value beyond the canvas |
| **Integrations** | Push HTML to ESP (e.g. email platform), CMS, or DAM | Fits existing stack; reduces handoff friction |
| **Real backend + roles** | Auth, teams, permissions | Production readiness |

---

## Optimizations (not “features,” but raise perceived quality)

These make Phase 1 demos look expensive without large scope:

- **Canvas UX:** snap-to-grid, align/distribute, keyboard shortcuts, zoom/pan reliability
- **Performance:** virtualize asset library grid; defer heavy preview renders
- **Empty states & onboarding:** first-run guided create (type → template → edit)
- **Accessibility & responsive shell:** stakeholder demos on laptop + projector
- **Telemetry (privacy-safe):** which templates/types are used — feeds the next roadmap with data

---

## Recommended “table row” for the next presentation (pick these 5)

Present only what you can show or commit to in ~1–2 sprints:

1. **Export (PNG + HTML)** — closes the value loop
2. **Template gallery (real, not “coming soon”)** — instant credibility
3. **Save/load documents** — product, not prototype
4. **Library image insert into builder** — unified workflow
5. **Variant switch with visible localization** — unique selling point vs Canva-like tools

**Positioning line for stakeholders:** *“A lightweight, brand-safe creative studio for multi-region marketing assets — from template to export — without heavy AEM overhead.”*

---

## Next implementation step

When ready to build, start with Phase 1 **Working exports** + **Starter templates** in this app, against the existing Builder store/UI under `features/builder/` and the placeholder routes for templates/exports.
