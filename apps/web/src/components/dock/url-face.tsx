import { cn } from "cn";
import { Link } from "@tanstack/react-router";
import { CompassIcon, GitForkIcon, RefreshCwIcon } from "lucide-react";
import { useState } from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";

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

/** The dock over a game: its address, once the cartridge is in. */
export const UrlFace = ({ slug }: { slug: string }) => {
  const [reloads, setReloads] = useState(0);
  const url = gameUrl(slug);

  return (
    <InputGroup variant="bare" className="h-11 gap-0.5 md:h-9">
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
      <div className="flex min-w-0 flex-1">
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
      </div>
      <InputGroupAddon align="inline-end" flush>
        <InputGroupButton
          size="icon-xs"
          nativeButton={false}
          variant="quiet"
          aria-label="View source and remix"
          className="size-9 md:size-7"
          render={<Link to="/source/$slug" params={{ slug }} />}
        >
          <GitForkIcon />
        </InputGroupButton>
        <InputGroupButton
          onClick={() => {
            reloadGame();
            setReloads((count) => count + 1);
          }}
          size="icon-xs"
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
