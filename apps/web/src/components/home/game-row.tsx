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
import { CreatureLabel } from "#/components/home/creature-label.tsx";
import type { OwnedGame } from "#/components/home/owned-game.ts";
import { cartridgeOf } from "#/components/home/owned-game.ts";
import { formatDateCompact } from "#/lib/format.ts";
import { useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

/** The widths the row, its heading and its skeleton line up on. */
export const GAME_COLUMNS = {
  cartridge: "w-20 shrink-0 sm:w-24",
  menu: "w-9 shrink-0",
  row: "flex items-center gap-4",
  updated: "hidden w-24 shrink-0 text-right sm:block",
};

interface GameRowProps {
  game: OwnedGame;
  eager: boolean;
  /** Stands in for hover on a touch screen. */
  resting: boolean;
  onDelete: () => void;
}

/** One of a person's own games as a table row: its cartridge, name, address, date and menu. The whole row opens it in a new tab once it is live. */
export const GameRow = ({ eager, game, onDelete, resting }: GameRowProps) => {
  const { accent, clip, cover, live, name } = cartridgeOf(game);
  const [missingCover, setMissingCover] = useState<string | null>(null);
  const { held, holdProps } = useHeld();
  const { copy } = useCopyToClipboard({ successToast: "Link copied" });
  const updated = formatDateCompact(game.updatedAt);

  return (
    <div
      data-cartridge={live ? game.slug : undefined}
      className={cn(
        "relative -mx-3 rounded-xl px-3 py-2 transition-[background-color,backdrop-filter] duration-150",
        GAME_COLUMNS.row,
        live &&
          "group/cartridge hover:bg-white/10 hover:shadow-row hover:backdrop-blur-sm has-[a:focus-visible]:bg-white/10 has-[a:focus-visible]:backdrop-blur-sm has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-white",
      )}
    >
      <div className={cn(GAME_COLUMNS.cartridge, !live && "brightness-50 grayscale")}>
        <Cartridge
          accent={accent}
          lit={live && (held || resting)}
          label={
            cover === null || cover === missingCover ? (
              <CreatureLabel slug={game.slug} />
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
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-sm font-medium">
          {live ? (
            <a
              {...holdProps}
              href={gameUrl(game.slug)}
              target="_blank"
              rel="noreferrer"
              aria-label={`Play ${name}`}
              className="outline-none after:absolute after:inset-0"
            >
              {name}
            </a>
          ) : (
            name
          )}
        </h2>
        <p className="text-muted-foreground mt-0.5 truncate text-xs">
          {live ? `${game.slug}.vibedgames.com` : "Not deployed yet"}
        </p>
        <p className="text-muted-foreground mt-0.5 text-xs sm:hidden">{updated}</p>
      </div>
      <span className={cn("text-muted-foreground text-xs tabular-nums", GAME_COLUMNS.updated)}>
        {updated}
      </span>
      <div className={cn("relative z-10 flex justify-end", GAME_COLUMNS.menu)}>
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
    </div>
  );
};
