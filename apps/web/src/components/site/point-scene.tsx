import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BoxIcon, BrushIcon, CheckIcon, MusicIcon, SparklesIcon, Volume2Icon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

import { cn } from "cn";

import { LoopVideo } from "#/components/references/loop-video.tsx";
import type { Point } from "#/lib/doc.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useTurn } from "#/lib/use-turn.ts";

const WORDS = [
  ["Hitstop", "Parallax", "Attack tokens", "Smear frames", "Telegraph"],
  ["Coyote time", "Rim light", "Squash and stretch", "Wind-up", "Bloom"],
  ["Input buffering", "Value planes", "Screen shake", "Anticipation"],
];

const VocabularyScene = () => (
  <div className="mask-radial-from-10% mask-radial-to-75% flex size-full flex-col justify-center gap-2">
    {WORDS.map((row, i) => (
      <div
        key={row[0]}
        className={cn(
          "animate-drift flex w-max motion-reduce:animate-none",
          i % 2 === 1 && "direction-reverse",
        )}
      >
        {[...row, ...row, ...row, ...row].map((word, j) => (
          <span
            key={j}
            className="bg-popover shadow-rim mr-2 flex h-9 items-center rounded-full px-3.5 text-(length:--text-ui) font-medium whitespace-nowrap"
          >
            {word}
          </span>
        ))}
      </div>
    ))}
  </div>
);

const MADE = [
  { icon: BoxIcon, kind: "3D model", name: "Knight" },
  { icon: MusicIcon, kind: "Music", name: "Boss theme" },
  { icon: Volume2Icon, kind: "Sound effect", name: "Sword hit" },
  { icon: BrushIcon, kind: "Pixel art", name: "Forest tiles" },
  { icon: CheckIcon, kind: "Playtest", name: "Level 1 passed" },
];

const MADE_MS = 2000;

const TILE = "bg-popover shadow-rim rounded-2xl";

const ToolsScene = () => {
  const { ref, turn } = useTurn<HTMLDivElement>(MADE.length, MADE_MS);
  const made = MADE[turn];

  return (
    <div ref={ref} className="grid size-full place-items-center">
      <div className="relative h-16 w-56">
        <span className={cn(TILE, "absolute inset-0 -translate-y-4 scale-90 opacity-30")} />
        <span className={cn(TILE, "absolute inset-0 -translate-y-2 scale-95 opacity-60")} />
        <AnimatePresence initial={false}>
          {made && (
            <motion.div
              key={made.name}
              className={cn(TILE, "absolute inset-0 flex items-center gap-3 px-3")}
              initial={{ opacity: 0, scale: 0.96, y: 22 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -22 }}
              transition={{ bounce: 0.15, duration: 0.6, type: "spring" }}
            >
              <span className="bg-secondary-active flex size-10 shrink-0 items-center justify-center rounded-xl">
                <made.icon className="size-4.5" />
              </span>
              <span className="text-sm/5 font-medium">
                {made.name}
                <span className="text-muted-foreground block text-xs/4 font-normal">
                  {made.kind}
                </span>
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

const SPARKS = Array.from({ length: 12 }, (_, i) => i * 30);

const DrawnReference = () => (
  <div className="relative grid size-full place-items-center">
    {[0, 0.25, 0.5].map((delay) => (
      <span
        key={delay}
        style={{ animationDelay: `${delay}s` }}
        className="animate-shockwave border-warning/70 absolute size-40 rounded-full border-2 motion-reduce:animate-none motion-reduce:opacity-30"
      />
    ))}
    {SPARKS.map((degrees) => (
      <span key={degrees} style={{ rotate: `${degrees}deg` }} className="absolute h-36 w-1">
        <span className="animate-spark bg-warning absolute bottom-1/2 h-3 w-0.5 rounded-full motion-reduce:animate-none motion-reduce:opacity-0" />
      </span>
    ))}
    <span className="bg-popover shadow-rim relative flex h-9 items-center gap-2 rounded-full px-3.5 text-(length:--text-ui) font-medium">
      <SparklesIcon className="text-warning size-3.5" />
      Shockwave
    </span>
  </div>
);

const CLIP_MS = 5000;
const CLIPS = 3;

const ReferencesScene = () => {
  const orpc = useORPC();
  const { ref, turn } = useTurn<HTMLDivElement>(CLIPS, CLIP_MS);

  const { data } = useQuery(
    orpc.references.search.queryOptions({ input: { kind: "prefab", limit: CLIPS } }),
  );

  const [loaded, setLoaded] = useState<ReadonlySet<string>>(new Set());
  const clips = data?.references ?? [];
  const clip = clips[turn % Math.max(clips.length, 1)];

  return (
    <div ref={ref} className="relative size-full">
      {loaded.size === 0 && <DrawnReference />}
      <AnimatePresence initial={false}>
        {clip !== undefined && clip.video_url !== null && (
          <motion.div
            key={clip.id}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: loaded.has(clip.id) ? 1 : 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6 }}
          >
            <LoopVideo
              src={clip.video_url}
              label={clip.name}
              className="size-full"
              onAspect={() => {
                setLoaded((known) => new Set(known).add(clip.id));
              }}
            />
            <span className="absolute bottom-3 left-3 flex h-7 items-center rounded-full bg-black/60 px-3 text-xs font-medium backdrop-blur-sm">
              {clip.name}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const SCENES = {
  references: ReferencesScene,
  tools: ToolsScene,
  vocabulary: VocabularyScene,
} satisfies Record<Point["scene"], React.ComponentType>;

/** The moving picture over a point, drawn from the site's own parts. Decoration: the point's words say it all. */
export const PointScene = ({ scene }: { scene: Point["scene"] }) => {
  const Scene = SCENES[scene];

  return (
    <div aria-hidden className="h-48 overflow-hidden border-b">
      <Scene />
    </div>
  );
};
