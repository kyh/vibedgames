import { CopyIcon, EllipsisIcon, Trash2Icon } from "lucide-react";
import { cn } from "cn";
import { AnimatePresence } from "motion/react";
import { useState } from "react";

import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";

import { Cartridge, LabelImage } from "#/components/cartridge/cartridge.tsx";
import { LabelClip } from "#/components/cartridge/label-clip.tsx";
import { useHeld } from "#/components/cartridge/use-held.ts";
import { gameUrl } from "#/components/game/data.ts";
import { NameLabel } from "#/components/home/name-label.tsx";
import type { OwnedGame } from "#/components/home/owned-game.ts";
import { cartridgeOf } from "#/components/home/owned-game.ts";
import { formatDateCompact } from "#/lib/format.ts";
import { useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

interface OwnedCartridgeProps {
  game: OwnedGame;
  eager: boolean;
  /** Stands in for hover on a touch screen. */
  resting: boolean;
  onDelete: () => void;
}

/** One of a person's own games: its cartridge, which opens it in a new tab once it is live, over its name, address and menu. */
export const OwnedCartridge = ({ eager, game, onDelete, resting }: OwnedCartridgeProps) => {
  const { accent, clip, cover, live, name } = cartridgeOf(game);
  const [missingCover, setMissingCover] = useState<string | null>(null);
  const { held, holdProps } = useHeld();
  const { copy } = useCopyToClipboard({ successToast: "Link copied" });

  const cartridge = (
    <Cartridge
      accent={accent}
      marking={live ? "Live" : "Not live"}
      lit={live && resting}
      label={
        cover === null || cover === missingCover ? (
          <NameLabel name={name} slug={game.slug} />
        ) : (
          <LabelImage
            src={cover}
            eager={eager}
            onError={() => {
              setMissingCover(cover);
            }}
          />
        )
      }
    >
      <AnimatePresence>
        {(held || resting) && clip !== undefined && <LabelClip key={clip} src={clip} />}
      </AnimatePresence>
    </Cartridge>
  );

  return (
    <article aria-label={name}>
      {live ? (
        <a
          {...holdProps}
          href={gameUrl(game.slug)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Play ${name}`}
          data-cartridge={game.slug}
          className="group/cartridge focus-visible:ring-offset-background block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4"
        >
          <span className="ease-smooth-out pointer-events-none block transition-transform duration-300 group-active/cartridge:scale-98 motion-safe:group-hover/cartridge:-translate-y-1.5">
            {cartridge}
          </span>
        </a>
      ) : (
        <div className="brightness-50 grayscale">{cartridge}</div>
      )}
      <div className="mt-3 flex items-center gap-3 pl-1">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-medium">{name}</h2>
          <p className="text-muted-foreground flex gap-1.5 text-xs">
            <span className={cn("truncate", live && "select-text")}>
              {live ? `${game.slug}.vibedgames.com` : "Not deployed yet"}
            </span>
            <span aria-hidden>·</span>
            <span className="shrink-0">{formatDateCompact(game.updatedAt)}</span>
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Options for ${name}`}
            render={<Button variant="quiet" size="icon" />}
          >
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-40">
            {live && (
              <DropdownMenuItem
                onClick={() => {
                  copy(gameUrl(game.slug));
                }}
              >
                <CopyIcon />
                Copy link
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  );
};
