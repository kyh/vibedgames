import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { CheckIcon, CopyIcon } from "lucide-react";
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
import { NameLabel } from "#/components/home/name-label.tsx";
import { OwnedCartridge } from "#/components/home/owned-cartridge.tsx";
import type { OwnedGame } from "#/components/home/owned-game.ts";
import { SkeletonReveal } from "#/components/ui/skeleton-reveal.tsx";
import { INSTALL_PROMPT } from "#/lib/install-prompt.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const EAGER_CARTRIDGES = 6;

const SHELF = "grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3";

const CENTRED = "min-h-[calc(100svh-14rem)]";

const NoGamesYet = () => {
  const { copied, copy } = useCopyToClipboard({ successToast: PASTE_IN_AGENT_TOAST });

  return (
    <Empty className={CENTRED}>
      <div aria-hidden className="mb-4 w-72 max-w-full">
        <Cartridge
          accent="var(--brand)"
          marking="Blank"
          label={<NameLabel name="Your game here" slug="your-game-here" />}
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

const GamesSkeleton = () => (
  <div className={SHELF}>
    {Array.from({ length: 6 }, (_, i) => (
      <div key={i}>
        <div className="animate-pulse brightness-50">
          <CartridgeShell />
        </div>
        <div className="mt-3 flex h-9 flex-col justify-center gap-2 pl-1">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3 w-48" />
        </div>
      </div>
    ))}
  </div>
);

interface ShelfProps {
  games: OwnedGame[];
  onDelete: (game: OwnedGame) => void;
}

const Shelf = ({ games, onDelete }: ShelfProps) => {
  const listRef = useRef<HTMLUListElement>(null);
  const resting = useRestingCartridge(listRef);

  return (
    <ul ref={listRef} className={cn("relative", SHELF)}>
      <AnimatePresence initial={false} mode="popLayout">
        {games.map((game, index) => (
          <motion.li
            key={game.id}
            layout="position"
            exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.2, ease: "easeOut" } }}
            transition={{ duration: 0.4, ease: [0.32, 0.72, 0, 1] }}
          >
            <OwnedCartridge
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
      <section className="mx-auto max-w-7xl">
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
              <Shelf games={list.data?.games ?? []} onDelete={confirmDelete} />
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
