# References

Finished work an agent starts from or studies, instead of a description of it. The library has two types:

| Type       | What it is                                                                    | Where it lives                                                                                                          |
| ---------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Effect** | Code an agent copies into a game: a hit, an explosion, a portal, a shield     | Here, in `effects/<id>/`. It ships in games, so it goes through a PR                                                    |
| **Clip**   | A recording of one moment in a game, cut into frames labelled in milliseconds | A `reference_clip` row in D1 with its media in R2. Added at `/admin/references` or with `vg references add`, with no PR |

Agents reach both with `vg references search|get` and the `references_search` and `references_get` tools; people browse them at [/references](https://www.vibedgames.com/references). Web interfaces have their own library, [UICapsule](https://github.com/kyh/uicapsule). The files in a skill's own `references/` folder are something else: call those skill references.

## An effect

```
effects/<id>/
  <id>.ts       # the source: imports only its engine, warm.ts and the shared files beside it
  effect.json   # title, summary, tags, controls, timings, cost, notes, credit
  sheet.jpg     # frames labelled in milliseconds; what an agent looks at first
  preview.mp4   # what the site plays
```

`get` hands out the effect with every shared file it imports, and `warm.ts` with each three.js one. To add or change one:

1. Write `effects/<id>/<id>.ts`. Take every number a game will want to change as an option, with its doc comment on the interface.
2. Watch it: `pnpm -F @repo/references lab`, then `/?effect=<id>` with `&scene=day`, `dark` or `busy`. It has to read in daylight and against a busy scene, not only on black.
3. Write `effect.json`. `controls` lists every option; the tests compare the two.
4. Film it: `pnpm -F @repo/references capture <id>`. Look at the sheet before you commit it.
5. `pnpm -F @repo/references test`.

Take in other people's effects only under a licence that lets a game ship them, and put the source and licence in `credit`.

## A clip

Record one moment per file: 60 fps, the HUD on, a second either side, under 50 MB. Turn slow motion off, because an agent reads the timing off the frames. The server cuts the frames and drafts the text; an admin corrects it and publishes. Record games yourself rather than taking another site's recordings, credit the game, and keep other studios' footage out of our marketing.
