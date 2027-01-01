import { lazy, Suspense, useCallback, useRef, useState } from "react";
import type {
  ListedReference,
  ReferenceDetail as Detail,
} from "@repo/contract/references/references-schema";
import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { createFileRoute, useMatch, useRouter } from "@tanstack/react-router";
import { AnimatePresence, motion, useMotionValue, useTransform } from "motion/react";
import { z } from "zod";

import { useDock } from "#/components/dock/dock-provider.tsx";
import { ReferenceDetail } from "#/components/references/reference-detail.tsx";
import { ReferenceGrid } from "#/components/references/reference-grid.tsx";
import { cardOf } from "#/components/references/use-flight.ts";
import { useLibrary } from "#/components/references/use-library.ts";
import { useManagesLibrary } from "#/components/references/use-manages-library.ts";
import { useOpenReference } from "#/components/references/use-open-reference.ts";
import { referencesDoc } from "#/content/references.ts";
import { signInHref } from "#/lib/leave-for.ts";
import { useAccount } from "#/lib/use-account.ts";

const ManageReferences = lazy(async () => {
  const module = await import("#/components/admin/manage-references.tsx");

  return { default: module.ManageReferences };
});

const useLifted = (opened: string | undefined, references: ListedReference[] | undefined) => {
  const known = references?.find(({ id }) => id === opened);

  const [lifted, setLifted] = useState({
    fromGrid: false,
    id: opened,
    open: opened !== undefined,
    outline: known,
  });

  const open = opened !== undefined;

  if (open !== lifted.open || (open && opened !== lifted.id)) {
    setLifted({
      fromGrid: lifted.fromGrid || (open && !lifted.open),
      id: opened ?? lifted.id,
      open,
      outline: known,
    });
  }

  const drop = useCallback(() => {
    setLifted((now) => (now.open ? now : { ...now, id: undefined }));
  }, []);

  return { ...lifted, drop };
};

const around = (
  references: ListedReference[],
  id: string | undefined,
  outline: Detail | ListedReference | undefined,
) => {
  const at = references.findIndex((reference) => reference.id === id);

  return at === -1
    ? { next: undefined, outline, previous: undefined }
    : { next: references[at + 1]?.id, outline: references[at], previous: references[at - 1]?.id };
};

const SignInToManage = () => (
  <p className="text-muted-foreground pb-4 text-sm md:px-4">
    <a
      href={signInHref("/references?manage=true")}
      className="text-foreground underline underline-offset-4"
    >
      Sign in
    </a>{" "}
    as an admin to manage the library.
  </p>
);

const NothingAdded = ({ failed }: { failed: boolean }) => (
  <Empty className="min-h-[50svh] md:-ml-11 md:w-auto">
    <EmptyHeader>
      <EmptyTitle>{failed ? "Couldn’t load the references" : "Nothing here yet"}</EmptyTitle>
      <EmptyDescription>
        {failed ? "Try reloading the page." : "New references show up here as they are added."}
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
);

const NoMatches = ({ onClear }: { onClear: () => void }) => (
  <Empty className="min-h-[60svh] md:-ml-11 md:w-auto">
    <EmptyHeader>
      <EmptyTitle>No references match</EmptyTitle>
      <EmptyDescription>Try another word for how it looks or feels.</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <Button variant="secondary" onClick={onClear}>
        Show all references
      </Button>
    </EmptyContent>
  </Empty>
);

interface NothingToShowProps {
  isError: boolean;
  isSearching: boolean;
  onClear: () => void;
  query: string;
}

const NothingToShow = ({ isError, isSearching, onClear, query }: NothingToShowProps) => {
  if (query.trim() !== "" && !isError) {
    return <NoMatches onClear={onClear} />;
  }

  return isSearching ? null : <NothingAdded failed={isError} />;
};

const ReferencesPage = () => {
  const { manage, q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { restartSearch } = useDock();
  const router = useRouter();
  const account = useAccount();
  const managing = useManagesLibrary(manage);

  const { isError, isSearching, references } = useLibrary(q);
  const [aspects, setAspects] = useState<ReadonlyMap<string, number>>(new Map());
  const feedRef = useRef<HTMLElement>(null);

  const opened = useOpenReference();
  const { drop, fromGrid, id: lifted, outline: remembered } = useLifted(opened, references);
  const match = useMatch({ from: "/_site/references/$id", shouldThrow: false });
  const detail = match?.loaderData?.id === opened ? match?.loaderData : undefined;

  const progress = useMotionValue(opened === undefined ? 0 : 1);
  const aside = useTransform(() => `calc(var(--panel) * ${progress.get()})`);

  const { next, outline, previous } = around(
    references ?? [],
    opened,
    detail ?? (remembered?.id === opened ? remembered : undefined),
  );

  const learnAspect = useCallback((id: string, aspect: number) => {
    setAspects((known) => (known.get(id) === aspect ? known : new Map(known).set(id, aspect)));
  }, []);

  const close = useCallback(() => {
    if (fromGrid) {
      router.history.back();
    } else {
      void navigate({ replace: true, resetScroll: false, search: true, to: "/references" });
    }
  }, [fromGrid, navigate, router]);

  const step = useCallback(
    (id: string) => {
      void navigate({
        params: { id },
        replace: true,
        resetScroll: false,
        search: true,
        to: "/references/$id",
      });
    },
    [navigate],
  );

  const showAll = () => {
    void navigate({
      replace: true,
      search: (prev) => ({ ...prev, q: undefined }),
      to: "/references",
    });
    restartSearch();
  };

  return (
    <div className="relative overflow-x-clip [--panel:0rem] lg:[--panel:21rem]">
      <motion.main
        ref={feedRef}
        inert={opened !== undefined}
        style={{ x: aside }}
        className="pt-rail-text md:pt-rail md:pl-rail flex min-h-svh flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+6rem)]"
      >
        {opened === undefined && <h1 className="sr-only">{referencesDoc.title}</h1>}
        {manage === true && account.status === "signed-out" && <SignInToManage />}
        {managing ? (
          <Suspense>
            <ManageReferences />
          </Suspense>
        ) : (
          <>
            <ReferenceGrid
              references={references}
              aspects={aspects}
              lifted={lifted}
              paused={opened !== undefined}
              onAspect={learnAspect}
            />
            {references?.length === 0 && (
              <NothingToShow
                isError={isError}
                isSearching={isSearching}
                query={q}
                onClear={showAll}
              />
            )}
          </>
        )}
      </motion.main>
      <AnimatePresence
        initial={false}
        onExitComplete={() => {
          if (lifted !== undefined) {
            cardOf(feedRef.current, lifted)?.querySelector("a")?.focus({ preventScroll: true });
          }

          drop();
        }}
      >
        {opened !== undefined && outline && (
          <ReferenceDetail
            key="detail"
            outline={outline}
            detail={detail}
            failed={match?.status === "error"}
            aspect={aspects.get(opened)}
            previous={previous}
            next={next}
            feedRef={feedRef}
            progress={progress}
            onAspect={learnAspect}
            onClose={close}
            onStep={step}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export const Route = createFileRoute("/_site/references")({
  component: ReferencesPage,
  validateSearch: z.object({
    manage: z.literal(true).optional().catch(undefined),
    q: z.string().max(200).optional().catch(undefined),
  }),
});
