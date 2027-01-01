# Workflow recipes

## Style exploration

Input: a reference asset from the game and the target style family.

```text
1. Build a variation matrix with one changed axis per row.
2. Run image edit or generation nodes in parallel.
3. Download all variants.
4. Return a selection table with style axis, endpoint, output path, and notes.
```

Use systematic variation before random shotgun variation unless the user asks
for broad ideation.

## Store and social batch

Input: the game's key art (or a captured frame), the store or social targets (`distribute` → each portal's listing sizes).

```text
1. Generate or choose master asset.
2. Resize or crop for each platform.
3. Add platform-safe text externally or through text utility.
4. Compress for web delivery.
5. Return outputs grouped by platform and aspect ratio.
```

Do not rely on generated in-image text for the title or copy: set it in the
game's own typeface.
