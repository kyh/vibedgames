import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gamepad2Icon, Trash2Icon } from "lucide-react";
import { motion } from "motion/react";

import { alertDialog } from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import { toast } from "@repo/ui/lib/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";

import { SkeletonReveal } from "#/components/ui/skeleton-reveal.tsx";
import { formatDateCompact } from "#/lib/format.ts";
import { INSTALL_PROMPT } from "#/lib/install-prompt.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const gameUrl = (slug: string) => `https://${slug}.vibedgames.com`;

const GameTile = ({ slug, name, live }: { slug: string; name: string; live: boolean }) => {
  const [faviconFailed, setFaviconFailed] = useState(false);

  return (
    <Tooltip>
      <TooltipTrigger render={<span className="relative flex size-7 shrink-0 select-none" />}>
        {faviconFailed ? (
          <span className="bg-white/8 text-foreground flex size-full items-center justify-center rounded-md text-xs font-medium uppercase">
            {name.slice(0, 1)}
          </span>
        ) : (
          <img
            src={`${gameUrl(slug)}/favicon.png`}
            alt=""
            loading="lazy"
            onError={() => {
              setFaviconFailed(true);
            }}
            className="size-full rounded-md object-cover"
          />
        )}
        {!live && (
          <span className="ring-background bg-muted-foreground absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2" />
        )}
      </TooltipTrigger>
      <TooltipContent side="top">{live ? "live" : "not deployed"}</TooltipContent>
    </Tooltip>
  );
};

const NoGamesYet = () => {
  const { copy } = useCopyToClipboard({ successToast: PASTE_IN_AGENT_TOAST });

  return (
    <Empty className="min-h-[calc(100dvh-14rem)]">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Gamepad2Icon />
        </EmptyMedia>
        <EmptyTitle>No games yet</EmptyTitle>
        <EmptyDescription>
          <p>
            <Link to="/install/mcp" className="underline underline-offset-2">
              Connect the plugin or MCP
            </Link>
            , then{" "}
            <button
              type="button"
              onClick={() => {
                copy(INSTALL_PROMPT);
              }}
              className="hover:text-foreground cursor-pointer rounded-sm underline underline-offset-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/30"
            >
              copy a starter prompt
            </button>
            .
          </p>
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

const GamesSkeleton = () => (
  <div>
    <div className="text-muted-foreground flex items-center justify-between border-b border-white/10 pb-2 text-xs">
      <span>Game</span>
      <span>Last Updated</span>
    </div>
    <ul className="pt-1">
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i} className="flex items-center gap-3 py-2">
          <Skeleton className="size-7" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3 w-44" />
          <Skeleton className="ml-auto h-3 w-10" />
        </li>
      ))}
    </ul>
  </div>
);

const GamesPage = () => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);

  const list = useQuery(orpc.games.list.queryOptions());

  const remove = useMutation(
    orpc.games.delete.mutationOptions({
      onSuccess: async () => {
        toast.success("Game deleted");

        await qc.invalidateQueries({ queryKey: orpc.games.list.key() });
      },
    }),
  );

  const confirmDelete = (game: { id: string; slug: string }) => {
    alertDialog.open(`Delete ${game.slug}?`, {
      action: {
        label: "Delete",
        onClick: async () => {
          await remove.mutateAsync({ slug: game.slug });
        },
      },
      description:
        "This takes the game offline and permanently deletes its files and source. There is no undo.",
    });
  };

  return (
    <section>
      <h1 className="sr-only">My games</h1>

      {list.isError && (
        <p className="text-muted-foreground text-sm">
          Couldn&apos;t load your games. Try reloading.
        </p>
      )}

      {!list.isError && (
        <SkeletonReveal ready={list.data !== undefined} skeleton={<GamesSkeleton />}>
          {list.data && list.data.games.length === 0 && <NoGamesYet />}

          {list.data && list.data.games.length > 0 && (
            <div>
              <div className="text-muted-foreground flex items-center justify-between border-b border-white/10 pb-2 text-xs">
                <span>Game</span>
                <span>Last Updated</span>
              </div>
              {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- hover-only row highlight; the keyboard path is the CSS :focus-within styling on each row */}
              <ul
                className="pt-1 text-sm"
                onMouseLeave={() => {
                  setHoveredRow(null);
                }}
              >
                {list.data.games.map((g) => {
                  const name = g.name ?? g.slug;
                  const deployed = g.deployment !== null;

                  return (
                    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- hover-only row highlight; the keyboard path is the CSS :focus-within styling below
                    <li
                      key={g.id}
                      onMouseEnter={() => {
                        setHoveredRow(g.id);
                      }}
                      className="group relative -mx-3 flex items-center gap-3 rounded-lg px-3 py-2 focus-within:bg-white/10 focus-within:shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] focus-within:backdrop-blur-sm"
                    >
                      {hoveredRow === g.id && (
                        <motion.span
                          layoutId="row-highlight"
                          transition={{ bounce: 0.15, duration: 0.3, type: "spring" }}
                          className="absolute inset-0 -z-10 rounded-lg bg-white/10 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] backdrop-blur-sm"
                        />
                      )}
                      <GameTile slug={g.slug} name={name} live={deployed} />
                      <div className="flex min-w-0 items-baseline gap-2">
                        {deployed ? (
                          <a
                            href={gameUrl(g.slug)}
                            target="_blank"
                            rel="noreferrer"
                            className="truncate font-medium outline-none after:absolute after:inset-0 after:rounded-lg"
                          >
                            {name}
                          </a>
                        ) : (
                          <span className="truncate font-medium">{name}</span>
                        )}
                        <span className="text-muted-foreground relative z-10 truncate font-mono text-xs select-text">
                          {g.slug}.vibedgames.com
                        </span>
                      </div>
                      <div className="relative ml-auto flex shrink-0 items-center justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${name}`}
                          className="peer absolute top-1/2 right-0 z-10 -translate-y-1/2 opacity-0 transition-opacity duration-100 group-hover:opacity-100 focus-visible:opacity-100"
                          onClick={() => {
                            confirmDelete(g);
                          }}
                          loading={remove.isPending && remove.variables?.slug === g.slug}
                        >
                          <Trash2Icon className="size-3.5" />
                        </Button>
                        <span className="text-muted-foreground text-xs tabular-nums transition-opacity duration-100 group-hover:opacity-0 peer-focus-visible:opacity-0">
                          {formatDateCompact(g.updatedAt)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </SkeletonReveal>
      )}
    </section>
  );
};

export const Route = createFileRoute("/_account/home")({
  component: GamesPage,
  head: () => ({ meta: [{ title: "My games — Vibedgames" }] }),
});
