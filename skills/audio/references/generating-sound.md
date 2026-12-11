# Generating a sound bank

Every sound below goes through `vg generate`, so it is billed to the Vibedgames
account and needs no other key. Check the schema and price before the first
call of a batch: `vg generate schema <id> --json`, `vg generate pricing <id> --json`.

Sound effects, music and speech: `vg generate sound|music|speech` (the
defaults). Foley synced to a clip, dialogue between speakers, voice design,
voice changing, stems, isolation, IR reverb and compression: model-catalog →
`references/text-to-audio.md`.

| Need                                    | Tool                    |
| --------------------------------------- | ----------------------- |
| Trim, fade, normalise and encode a take | `vg asset audio-master` |
| Measure loudness, silences (EBU R128)   | `vg asset video-probe`  |

## Write the spec before buying

Keep `audio/bank.json` in the game: one row per sound, with the event that
plays it, the family, the prompt, the endpoint, the duration, the number of
takes and the loudness target. Generate from that file, never from ad-hoc
prompts, so any take can be regenerated exactly.

```json
{
  "id": "pistol_fire",
  "family": "weapons",
  "event": "player.fire",
  "endpoint": "elevenlabs/sound-effects/v3",
  "prompt": "single compact pistol shot, sharp transient, short indoor tail, no music",
  "duration_seconds": 1.2,
  "takes": 4,
  "lufs": -14
}
```

## Prompts that work

- **Name the source, the attack and the tail.** "heavy wooden door slam, hard
  attack, short room reverb" beats "door sound".
- **Say what it is not.** "no music, no voice, no ambience" stops extra
  material leaking into a one-shot.
- **One event per file.** A "combo" file with three hits cannot be timed to
  animation. Generate the hit, then sequence it in code.
- **Beds: ask for a loop, then test it.** Use the endpoint's loop option where
  the schema has one, and still play it twice back to back in the game.

## Batch discipline

1. **Prove one row end to end first.** Generate one take, master it, load it
   in the game, trigger it from its event, record the master tap, measure it.
   Only then buy the rest of its family.
2. **Download at once.** `--download ./public/audio/<family>/` on every call.
   Results expire upstream; a timed-out request is recovered with
   `vg generate status <id> <request_id> --download …`, never re-bought.
3. **Master every take.** `vg asset audio-master` trims silence below
   `--trim_db` (-60 dB), fades the tail 10 ms against a click, normalises to
   the family's target in two passes and encodes Opus. It runs on this
   machine when ffmpeg is installed, else hosted. Keep `result.output` (LUFS,
   true peak, LRA) in the bank file:

   ```bash
   vg asset audio-master --audio_url ./raw/jump-2.wav --lufs -14 --true_peak -1.5 \
     --mono --name jump --out ./public/audio/sfx --json
   ```

   Trim any remaining attack offset where the sound is decoded: find the
   first sample above -50 dBFS in the `AudioBuffer` and pass that offset to
   `source.start(when, offset)`, with a 20 ms gain ramp on the way in and out.

4. **Screen by measurement, then by a person.** Reject takes that clip, carry
   the wrong event or run long, and say why in the bank file. Never patch a
   bad take; regenerate it. Keep the raw masters.
5. **Voices are cast, not defaulted.** Generate the same two lines with three
   candidate voices and let the person pick by listening. Never clone a voice
   from another game's character or a real person without their consent.
