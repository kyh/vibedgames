import type { ListedReference } from "@repo/contract/references/references-schema";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";

import { CreatorAvatar } from "#/components/references/creator-avatar.tsx";
import { LoopVideo } from "#/components/references/loop-video.tsx";
import { sourceOf } from "#/components/references/reference-source.ts";
import { StillImage } from "#/components/references/still-image.tsx";

export type Place = Record<"height" | "left" | "top" | "width", number>;

interface ReferenceCardProps {
  /** Its recording is out on the stage, so its place in the grid is kept empty. */
  lifted: boolean;
  onAspect: (id: string, aspect: number) => void;
  paused: boolean;
  place: Place;
  reference: ListedReference;
}

/** One reference in the grid: its recording and nothing else until it is pointed at. */
export const ReferenceCard = ({
  lifted,
  onAspect,
  paused,
  place,
  reference,
}: ReferenceCardProps) => {
  const { id, image_url: imageUrl, name, video_url: videoUrl } = reference;

  const learnAspect = (aspect: number) => {
    onAspect(id, aspect);
  };

  return (
    <li
      data-reference={id}
      style={place}
      className={cn("absolute scroll-mt-20 scroll-mb-4", lifted && "opacity-0")}
    >
      <Link
        to="/references/$id"
        params={{ id }}
        resetScroll={false}
        className="group bg-card relative block size-full overflow-hidden rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        {videoUrl === null ? (
          <StillImage src={imageUrl} label={name} onAspect={learnAspect} className="size-full" />
        ) : (
          <LoopVideo
            src={videoUrl}
            label={name}
            paused={paused}
            onAspect={learnAspect}
            className="size-full"
          />
        )}
        <span className="absolute inset-x-0 bottom-0 flex h-20 items-end gap-3 bg-linear-to-t from-black/75 to-transparent pr-3 pb-3 pl-12 text-(length:--text-ui) leading-7 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-100">
          <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
          <span className="shrink-0 text-xs leading-7 text-white/70">{sourceOf(reference)}</span>
        </span>
        <CreatorAvatar reference={reference} className="absolute bottom-3 left-3 size-7" />
        <span aria-hidden className="shadow-rim absolute inset-0 rounded-[inherit]" />
      </Link>
    </li>
  );
};
