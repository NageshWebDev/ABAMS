# Presentation build

## Output

`../../tool_solution_overview.pptx` (AssetBuilder repo root)

## Regenerate

```bash
# Dev server on 3000 or 3001
npm run dev

# Optional: recapture screenshots
AB_BASE_URL=http://localhost:3001 node presentation/capture-screenshots.mjs

# Build deck
node presentation/build-pptx.mjs
```

Requires `pptxgenjs` and `playwright` (devDependencies).
