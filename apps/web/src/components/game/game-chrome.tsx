import {
  isGamePausedMessage,
  isGameStartedMessage,
  isSetSoundMessage,
  isSoundRequestMessage,
  requestGamePause,
  sendGameSound,
} from "@repo/embed/host";
import type { MessageData } from "@repo/embed/host";
import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { featuredGames, gameUrl } from "#/components/game/data.ts";
import { setSiteSound, useSiteSound } from "#/lib/site-sound.ts";
import { useGameParam, usePathname } from "#/lib/use-game-param.ts";

const GameChromeHiddenContext = createContext(false);

/** Whether the wrapper chrome is tucked away because a game is being played. */
export const useGameChromeHidden = () => useContext(GameChromeHiddenContext);

const gameFrame = () =>
  document.querySelector<HTMLIFrameElement>("iframe[title='Game']")?.contentWindow ?? null;

const DEFAULT_HIDDEN_AT = { y: 96 };

export const gameChromeMotion = (hidden: boolean, hiddenAt?: { x?: number; y?: number }) => ({
  animate: hidden ? { ...(hiddenAt ?? DEFAULT_HIDDEN_AT), opacity: 0 } : { opacity: 1, x: 0, y: 0 },
  inert: hidden,
  initial: false as const,
  transition: { bounce: 0, duration: 0.6, type: "spring" as const },
});

interface GameChromeProps {
  children: React.ReactNode;
}

/**
 * Owns the played-game ↔ wrapper handshake: hides the chrome when the embedded
 * game announces it started, shows a small pause button that asks the game to
 * pause and brings the chrome back, and keeps the game on the site's sound
 * switch (answering its request, following its own toggle, pushing changes).
 */
export const GameChrome = ({ children }: GameChromeProps) => {
  const pathname = usePathname();
  const game = useGameParam();
  const playing = pathname === "/";
  const [hidden, setHidden] = useState(false);
  const soundOn = useSiteSound();

  const gameOrigins = useMemo(
    () => new Set(featuredGames.map((item) => new URL(gameUrl(item.slug)).origin)),
    [],
  );

  const screen = `${pathname}:${game}`;
  const [shownFor, setShownFor] = useState(screen);

  if (shownFor !== screen) {
    setShownFor(screen);
    setHidden(false);
  }

  useEffect(() => {
    const listening = new AbortController();

    const handleMessage = (event: MessageEvent<MessageData>) => {
      const localDevGame =
        event.origin.startsWith("http://localhost:") ||
        event.origin.startsWith("http://127.0.0.1:");

      if (!localDevGame && !gameOrigins.has(event.origin)) {
        return;
      }

      if (isGameStartedMessage(event.data)) {
        setHidden(true);
      }

      if (isGamePausedMessage(event.data)) {
        setHidden(false);
      }

      if (isSetSoundMessage(event.data)) {
        setSiteSound(event.data.enabled);
      }
    };

    if (playing) {
      window.addEventListener("message", handleMessage, { signal: listening.signal });
    }

    return () => {
      listening.abort();
    };
  }, [gameOrigins, playing]);

  useEffect(() => {
    const listening = new AbortController();

    const answer = (event: MessageEvent<MessageData>) => {
      const frame = gameFrame();

      if (frame !== null && event.source === frame && isSoundRequestMessage(event.data)) {
        sendGameSound(frame, soundOn);
      }
    };

    const frame = gameFrame();

    if (playing) {
      window.addEventListener("message", answer, { signal: listening.signal });

      if (frame !== null) {
        sendGameSound(frame, soundOn);
      }
    }

    return () => {
      listening.abort();
    };
  }, [playing, soundOn]);

  const pause = useCallback(() => {
    const frame = gameFrame();

    if (frame !== null) {
      requestGamePause(frame);
    }

    setHidden(false);
  }, []);

  useEffect(() => {
    const listening = new AbortController();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        pause();
      }
    };

    if (hidden) {
      window.addEventListener("keydown", onKeyDown, { signal: listening.signal });
    }

    return () => {
      listening.abort();
    };
  }, [hidden, pause]);

  return (
    <GameChromeHiddenContext.Provider value={hidden}>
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
    </GameChromeHiddenContext.Provider>
  );
};
