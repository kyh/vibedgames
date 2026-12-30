import { cn } from "cn";
import { CompassIcon, RefreshCwIcon } from "lucide-react";
import { useState } from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";

import { FadeInBlur } from "#/components/ui/fade-in-blur.tsx";
import { gameUrl } from "#/components/game/data.ts";

export const gameFrame = () => document.querySelector<HTMLIFrameElement>("iframe[title='Game']");

const reloadGame = () => {
  const frame = gameFrame();

  if (frame) {
    const src = new URL(frame.src);
    src.searchParams.set("t", Date.now().toString());
    frame.src = src.toString();
  }
};

interface UrlFaceProps {
  slug: string;
  on: boolean;
  slotted: boolean;
}

/** The dock over a game: its address, once the cartridge is in. */
export const UrlFace = ({ slug, on, slotted }: UrlFaceProps) => {
  const [reloads, setReloads] = useState(0);
  const url = gameUrl(slug);

  return (
    <InputGroup variant="bare" className="h-11 gap-0.5 md:h-9">
      {slotted && (
        <span
          aria-hidden
          className={cn(
            "absolute top-0 left-1/2 h-1.25 w-39.5 -translate-x-1/2 rounded-b-xs bg-black/80 shadow-row transition-[clip-path] duration-200 ease-out",
            on ? "[clip-path:inset(0_0_0_13px)]" : "[clip-path:inset(0)]",
          )}
        />
      )}
      <InputGroupAddon flush>
        <InputGroupButton
          size="icon-xs"
          nativeButton={false}
          variant="quiet"
          className="size-9 md:size-7"
          render={
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open game in new tab"
            />
          }
        >
          <CompassIcon />
        </InputGroupButton>
      </InputGroupAddon>
      <div className="min-w-0 flex-1">
        {on && (
          <FadeInBlur key={slug} className="flex">
            <InputGroupInput
              type="text"
              aria-label="Game URL"
              variant="title"
              onClick={(event) => {
                event.currentTarget.select();
              }}
              value={url}
              readOnly
            />
          </FadeInBlur>
        )}
      </div>
      <InputGroupAddon align="inline-end" flush>
        <InputGroupButton
          onClick={() => {
            reloadGame();
            setReloads((count) => count + 1);
          }}
          size="icon-xs"
          disabled={!on}
          aria-label="Refresh game"
          variant="quiet"
          className="size-9 md:size-7"
        >
          <RefreshCwIcon
            key={reloads}
            className={cn(reloads > 0 && "animate-spin [animation-iteration-count:2]")}
          />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
};
