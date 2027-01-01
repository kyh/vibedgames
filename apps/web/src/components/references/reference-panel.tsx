import type {
  ListedReference,
  ReferenceDetail as Detail,
} from "@repo/contract/references/references-schema";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon, ArrowRightIcon, XIcon } from "lucide-react";

import { CreatorAvatar } from "#/components/references/creator-avatar.tsx";
import { ReferenceFacts } from "#/components/references/reference-facts.tsx";
import { KIND_NAMES } from "#/components/references/reference-source.ts";
import { CopyButton } from "#/components/ui/copy-button.tsx";
import { PASTE_IN_AGENT_TOAST } from "#/lib/use-copy-to-clipboard.ts";

/** What the grid already knows of a reference: enough to show it before the rest has loaded. */
export type Outline = Pick<
  ListedReference,
  "description" | "id" | "image_url" | "kind" | "name" | "tags" | "video_url"
> &
  Partial<Pick<ListedReference, "credit" | "game">>;

const promptFor = ({ id, kind, name, video_url: videoUrl }: Outline) =>
  ({
    capture: `Study the Vibedgames capture "${name}" ${videoUrl === null ? "and give my game the same look" : "and give my game the same feel"}. Open it with \`vg references get ${id}\` (or the references_get tool)${videoUrl === null ? "." : " and read the timing off its frames."}`,
    prefab: `Add the Vibedgames prefab "${name}" to my game. Get it with \`vg references get ${id}\` (or the references_get tool), then fit its colour, size and timing to the game.`,
    model: `Use the Vibedgames model "${name}" in my game. Get it with \`vg references get ${id}\` (or the references_get tool), then play its animations by name and colour it to fit the game.`,
  })[kind];

const StepButton = ({
  children,
  id,
  label,
}: {
  children: React.ReactNode;
  id: string | undefined;
  label: string;
}) =>
  id === undefined ? (
    <Button size="icon-sm" variant="secondary" aria-label={label} disabled>
      {children}
    </Button>
  ) : (
    <Button
      size="icon-sm"
      variant="secondary"
      nativeButton={false}
      aria-label={label}
      render={
        <Link
          to="/references/$id"
          params={{ id }}
          search
          replace
          resetScroll={false}
          preload="render"
        />
      }
    >
      {children}
    </Button>
  );

/** The references either side of this one in the grid. */
export interface Steps {
  next: string | undefined;
  previous: string | undefined;
}

interface ReferencePanelProps extends Steps {
  /** Undefined until it has loaded. */
  detail: Detail | undefined;
  failed: boolean;
  onClose: () => void;
  onSeek: (seconds: number) => void;
  outline: Outline;
}

/** What there is to know of an open reference, under the buttons that close it or step to the next. */
export const ReferencePanel = ({
  detail,
  failed,
  next,
  onClose,
  onSeek,
  outline,
  previous,
}: ReferencePanelProps) => {
  const { description, id, kind, name, tags } = outline;

  return (
    <>
      <div className="flex h-rail shrink-0 items-center justify-between px-4 lg:pr-6 max-lg:sticky max-lg:top-0 max-lg:z-10 max-lg:bg-black max-lg:after:absolute max-lg:after:inset-x-0 max-lg:after:top-full max-lg:after:h-4 max-lg:after:bg-linear-to-b max-lg:after:from-black max-lg:after:to-transparent">
        <Button size="icon-sm" variant="secondary" aria-label="Close" onClick={onClose}>
          <XIcon />
        </Button>
        <div className="flex gap-2">
          <StepButton id={previous} label="Previous reference">
            <ArrowLeftIcon />
          </StepButton>
          <StepButton id={next} label="Next reference">
            <ArrowRightIcon />
          </StepButton>
        </div>
      </div>
      <div
        key={id}
        className="space-y-8 px-4 pt-4 pb-10 lg:pr-6 select-text lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain"
      >
        <header className="flex flex-col items-center text-center text-sm">
          <CreatorAvatar reference={outline} className="mb-4 size-12" />
          <p className="text-muted-foreground font-medium">{KIND_NAMES[kind]}</p>
          <h1 className="mt-0.5 text-base font-medium">{name}</h1>
          <p className="mt-3 text-(length:--text-ui) leading-relaxed text-balance">{description}</p>
          {tags.length > 0 && (
            <ul aria-label="Tags" className="mt-4 flex flex-wrap justify-center gap-1.5">
              {tags.map((tag) => (
                <li key={tag} className="flex">
                  <Badge>{tag}</Badge>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5">
            <CopyButton text={promptFor(outline)} toast={PASTE_IN_AGENT_TOAST}>
              Copy prompt
            </CopyButton>
          </div>
        </header>
        {detail && <ReferenceFacts reference={detail} onSeek={onSeek} />}
        {failed && (
          <p className="text-muted-foreground text-center text-(length:--text-ui)">
            Couldn’t load the rest of it. Try reloading.
          </p>
        )}
      </div>
    </>
  );
};
