import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { CheckIcon, CopyIcon, Gamepad2Icon } from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useRef } from "react";

import { alertDialog } from "@repo/ui/lib/alert-dialog";
import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import { toast } from "@repo/ui/components/toast-queue";

import { Cartridge, CartridgeShell } from "#/components/cartridge/cartridge.tsx";
import { useRestingCartridge } from "#/components/cartridge/use-resting-cartridge.ts";
import { GAME_COLUMNS, GameRow } from "#/components/home/game-row.tsx";
import type { OwnedGame } from "#/components/home/owned-game.ts";
import { SkeletonReveal } from "#/components/ui/skeleton-reveal.tsx";
import { INSTALL_PROMPT } from "#/lib/install-prompt.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const EAGER_CARTRIDGES = 6;

const CENTRED = "min-h-[calc(100svh-14rem)]";

const NoGamesYet = () => {
  const { copied, copy } = useCopyToClipboard({ successToast: PASTE_IN_AGENT_TOAST });

  return (
    <Empty className={CENTRED}>
      <div aria-hidden className="mb-2 w-40">
        <Cartridge
          accent="var(--color-neutral-400)"
          marking="Blank"
          label={
            <span className="absolute inset-0 flex items-center justify-center bg-linear-to-b from-neutral-800 to-neutral-950">
              <Gamepad2Icon className="size-60 text-white/70" />
            </span>
          }
        />
      </div>
      <EmptyHeader>
        <EmptyTitle>No games yet</EmptyTitle>
        <EmptyDescription>
          Paste the install prompt into your coding agent, tell it what to build, then ask it to
          ship it.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          onClick={() => {
            copy(INSTALL_PROMPT);
          }}
        >
          Copy install prompt
          {copied === null ? <CopyIcon /> : <CheckIcon />}
        </Button>
      </EmptyContent>
    </Empty>
  );
};

const GamesHeading = () => (
  <div
    className={cn(
      "text-muted-foreground mb-1 border-b border-white/10 pb-2 text-xs",
      GAME_COLUMNS.row,
    )}
  >
    <span className="flex-1">Game</span>
    <span className={GAME_COLUMNS.updated}>Last updated</span>
    <span className={GAME_COLUMNS.menu} />
  </div>
);

const GamesSkeleton = () => (
  <div>
    <GamesHeading />
    {Array.from({ length: 4 }, (_, i) => (
      <div key={i} className={cn("py-3", GAME_COLUMNS.row)}>
        <div className={cn("animate-pulse brightness-50", GAME_COLUMNS.cartridge)}>
          <CartridgeShell />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-3.5 w-28 max-w-full" />
          <Skeleton className="h-3 w-44 max-w-full" />
        </div>
      </div>
    ))}
  </div>
);

interface GamesTableProps {
  games: OwnedGame[];
  onDelete: (game: OwnedGame) => void;
}

const GamesTable = ({ games, onDelete }: GamesTableProps) => {
  const listRef = useRef<HTMLUListElement>(null);
  const resting = useRestingCartridge(listRef);

  return (
    <div>
      <GamesHeading />
      <ul ref={listRef} className="relative">
        <AnimatePresence initial={false} mode="popLayout">
          {games.map((game, index) => (
            <motion.li
              key={game.id}
              layout="position"
              exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.2, ease: "easeOut" } }}
              transition={{ duration: 0.4, ease: [0.32, 0.72, 0, 1] }}
            >
              <GameRow
                game={game}
                eager={index < EAGER_CARTRIDGES}
                resting={resting === game.slug}
                onDelete={() => {
                  onDelete(game);
                }}
              />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
};

const GamesPage = () => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const list = useQuery(orpc.games.list.queryOptions());

  const remove = useMutation(
    orpc.games.delete.mutationOptions({
      onSuccess: async () => {
        toast.success("Game deleted");

        await qc.invalidateQueries({ queryKey: orpc.games.list.key() });
      },
    }),
  );

  const confirmDelete = ({ name, slug }: OwnedGame) => {
    alertDialog.open(`Delete ${name ?? slug}?`, {
      action: {
        label: "Delete",
        onClick: async () => {
          await remove.mutateAsync({ slug });
        },
      },
      description:
        "This takes the game offline and permanently deletes its files and source. There is no undo.",
    });
  };

  return (
    <MotionConfig reducedMotion="user">
      <section className="mx-auto max-w-3xl">
        <h1 className="sr-only">My games</h1>

        {list.isError && list.data === undefined ? (
          <Empty className={CENTRED}>
            <EmptyHeader>
              <EmptyTitle>Couldn’t load your games</EmptyTitle>
              <EmptyDescription>Check your connection, then try again.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                variant="secondary"
                loading={list.isFetching}
                onClick={() => {
                  void list.refetch();
                }}
              >
                Try again
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <SkeletonReveal ready={list.data !== undefined} skeleton={<GamesSkeleton />}>
            {list.data?.games.length === 0 ? (
              <NoGamesYet />
            ) : (
              <GamesTable games={list.data?.games ?? []} onDelete={confirmDelete} />
            )}
          </SkeletonReveal>
        )}
      </section>
    </MotionConfig>
  );
};

export const Route = createFileRoute("/_account/home")({
  component: GamesPage,
  head: () => ({ meta: [{ title: "My games — Vibedgames" }] }),
});
