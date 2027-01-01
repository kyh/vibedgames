import { isGamePausedMessage, isGameStartedMessage, requestGamePause } from "@repo/embed/host";
import type { MessageData } from "@repo/embed/host";
import { AnimatePresence, motion } from "motion/react";
import { createContext, use, useEffect, useEffectEvent, useState } from "react";

import { gameFrame } from "#/components/canvas/game-frame.ts";
import { featuredGames, gameUrl } from "#/components/game/data.ts";
import { useGameParam, usePathname } from "#/lib/use-game-param.ts";

const GameChromeHiddenContext = createContext(false);

/** Whether the wrapper chrome is tucked away because a game is being played. */
export const useGameChromeHidden = () => use(GameChromeHiddenContext);

const DEFAULT_HIDDEN_AT = { y: 96 };

export const gameChromeMotion = (hidden: boolean, hiddenAt?: { x?: number; y?: number }) => ({
  animate: hidden ? { ...(hiddenAt ?? DEFAULT_HIDDEN_AT), opacity: 0 } : { opacity: 1, x: 0, y: 0 },
  inert: hidden,
  initial: false as const,
  transition: { bounce: 0, duration: 0.6, type: "spring" as const },
});

const GAME_ORIGINS = new Set(featuredGames.map(({ slug }) => new URL(gameUrl(slug)).origin));

const LOCAL_ORIGINS = ["http://localhost:", "http://127.0.0.1:"];

const isGame = (origin: string) =>
  GAME_ORIGINS.has(origin) || LOCAL_ORIGINS.some((local) => origin.startsWith(local));

interface GameChromeProps {
  children: React.ReactNode;
}

/**
 * Owns the played-game ↔ wrapper handshake: hides the chrome when the embedded
 * game announces it started, and shows a small pause button that asks the game
 * to pause and brings the chrome back.
 */
export const GameChrome = ({ children }: GameChromeProps) => {
  const pathname = usePathname();
  const game = useGameParam();
  const playing = pathname === "/";
  const screen = `${pathname}:${game}`;
  const [hidden, setHidden] = useState(false);
  const [shownFor, setShownFor] = useState(screen);

  if (shownFor !== screen) {
    setShownFor(screen);
    setHidden(false);
  }

  useEffect(() => {
    const listening = new AbortController();

    const handleMessage = (event: MessageEvent<MessageData>) => {
      if (!isGame(event.origin)) {
        return;
      }

      if (isGameStartedMessage(event.data)) {
        setHidden(true);
      }

      if (isGamePausedMessage(event.data)) {
        setHidden(false);
      }
    };

    if (playing) {
      window.addEventListener("message", handleMessage, { signal: listening.signal });
    }

    return () => {
      listening.abort();
    };
  }, [playing]);

  const pause = () => {
    const frame = gameFrame()?.contentWindow;

    if (frame) {
      requestGamePause(frame);
    }

    setHidden(false);
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape") {
      pause();
    }
  });

  useEffect(() => {
    const listening = new AbortController();

    if (hidden) {
      window.addEventListener(
        "keydown",
        (event) => {
          onKeyDown(event);
        },
        { signal: listening.signal },
      );
    }

    return () => {
      listening.abort();
    };
  }, [hidden]);

  return (
    <GameChromeHiddenContext value={hidden}>
      {children}
      <AnimatePresence>
        {hidden && (
          <motion.button
            type="button"
            onClick={pause}
            aria-label="Pause game and show menu"
            className="text-muted-foreground hover:text-foreground fixed bottom-0 left-0 z-10 cursor-pointer px-4 py-6 font-mono text-xs transition-colors before:content-['['] after:content-[']']"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, transition: { delay: 0.35 }, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
          >
            <span className="px-3 py-1.5">Pause</span>
          </motion.button>
        )}
      </AnimatePresence>
    </GameChromeHiddenContext>
  );
};
