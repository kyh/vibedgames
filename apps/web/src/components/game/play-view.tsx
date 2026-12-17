import { useCallback, useEffect, useRef, useState } from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { cn } from "cn";
import { CompassIcon, GitForkIcon, RefreshCwIcon } from "lucide-react";
import { getRouteApi, Link } from "@tanstack/react-router";

import { FadeInBlur } from "#/components/ui/fade-in-blur.tsx";
import { gameUrl } from "./data.ts";

const route = getRouteApi("/_site/");

export const PlayView = () => {
  const { game } = route.useSearch();
  const url = gameUrl(game);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [loading, setLoading] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout>>(null);

  const refresh = useCallback(() => {
    const iframe =
      iframeRef.current ?? document.querySelector<HTMLIFrameElement>("iframe[title='Game']");

    if (!iframe) {
      return;
    }

    setLoading(true);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(() => {
      setLoading(false);
    }, 1500);
    const src = new URL(iframe.src);
    src.searchParams.set("t", Date.now().toString());
    iframe.src = src.toString();
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    },
    [],
  );

  return (
    <div className="relative">
      <div className="nav-surface absolute inset-0 rounded-xl" />
      <FadeInBlur>
        <InputGroup className="text-foreground h-11 gap-0.5 rounded-xl border-none bg-transparent pr-1.5 pl-1 shadow-none md:h-9 dark:bg-transparent">
          <InputGroupAddon className="p-0">
            <InputGroupButton
              size="icon-xs"
              nativeButton={false}
              className="opacity-60 hover:opacity-100"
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
          {game && (
            <InputGroupInput
              type="text"
              aria-label="Game URL"
              className="truncate px-1 py-2.5 text-sm font-medium md:text-sm"
              onClick={(event) => {
                event.currentTarget.select();
              }}
              value={url}
              readOnly
            />
          )}
          <InputGroupAddon align="inline-end" className="p-0">
            {game && (
              <InputGroupButton
                size="icon-xs"
                nativeButton={false}
                aria-label="View source and remix"
                className="text-muted-foreground hover:text-foreground"
                render={<Link to="/source/$slug" params={{ slug: game }} />}
              >
                <GitForkIcon />
              </InputGroupButton>
            )}
            <InputGroupButton
              onClick={refresh}
              size="icon-xs"
              aria-label="Refresh game"
              className="text-muted-foreground hover:text-foreground"
            >
              <RefreshCwIcon className={cn(loading && "animate-spin")} />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </FadeInBlur>
    </div>
  );
};
