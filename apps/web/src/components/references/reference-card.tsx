import { Link } from "@tanstack/react-router";

import { LoopVideo } from "#/components/references/loop-video.tsx";

export interface ReferenceCardProps {
  id: string;
  name: string;
  /** The engine an effect is for, or the game a clip is from. */
  source: string;
  videoUrl: string;
}

export const ReferenceCard = ({ id, name, source, videoUrl }: ReferenceCardProps) => (
  <li>
    <Link
      to="/references/$id"
      params={{ id }}
      className="group block space-y-2 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/30"
    >
      <LoopVideo src={videoUrl} label={name} className="aspect-video w-full" />
      <span className="flex items-baseline justify-between gap-3 px-1 text-sm">
        <span className="truncate font-medium">{name}</span>
        <span className="text-muted-foreground shrink-0 text-xs">{source}</span>
      </span>
    </Link>
  </li>
);
