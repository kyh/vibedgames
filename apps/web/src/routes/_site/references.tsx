import { useCallback, useReducer, useRef, useState } from "react";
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
import { createFileRoute, Link, useMatch, useRouter } from "@tanstack/react-router";
import { AnimatePresence, useMotionValue, useTransform } from "motion/react";
import { z } from "zod";

import { useDock } from "#/components/dock/dock-provider.tsx";
import { ReferenceDetail } from "#/components/references/reference-detail.tsx";
import { ReferenceGrid } from "#/components/references/reference-grid.tsx";
import { liftedOf, stageAt, stageReducer } from "#/components/references/stage.ts";
import { cardOf } from "#/components/references/use-flight.ts";
import { useLibrary } from "#/components/references/use-library.ts";
import { useOpenReference } from "#/components/references/use-open-reference.ts";
import { BrowsePage } from "#/components/site/site-page.tsx";
import { referencesDoc } from "#/content/references.ts";

const useStage = (opened: string | undefined, references: ListedReference[] | undefined) => {
  const [stage, dispatch] = useReducer(stageReducer, opened, stageAt);

  if (opened === undefined && stage.at === "open") {
    dispatch({ type: "closed" });
  }

  if (opened !== undefined && (stage.at !== "open" || stage.id !== opened)) {
    dispatch({ id: opened, outline: references?.find(({ id }) => id === opened), type: "opened" });
  }

  return [stage, dispatch] as const;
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

const NothingAdded = ({ failed }: { failed: boolean }) => (
  <Empty className="min-h-[50svh]">
    <EmptyHeader>
      <EmptyTitle>{failed ? "Couldn’t load the references" : "Nothing here yet"}</EmptyTitle>
      <EmptyDescription>
        {failed ? "Try reloading the page." : "New references show up here as they are added."}
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
);

const CouldNotOpen = () => (
  <BrowsePage>
    <Empty className="min-h-[60svh]">
      <EmptyHeader>
        <EmptyTitle>Couldn’t open this reference</EmptyTitle>
        <EmptyDescription>Try reloading the page.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="secondary" nativeButton={false} render={<Link to="/references" search />}>
          Show all references
        </Button>
      </EmptyContent>
    </Empty>
  </BrowsePage>
);

const NoMatches = ({ onClear }: { onClear: () => void }) => (
  <Empty className="min-h-[60svh]">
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
  const { q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { restartSearch } = useDock();
  const router = useRouter();

  const { isError, isSearching, references } = useLibrary(q);
  const [aspects, setAspects] = useState<ReadonlyMap<string, number>>(new Map());
  const feedRef = useRef<HTMLElement>(null);

  const opened = useOpenReference();
  const [stage, dispatch] = useStage(opened, references);
  const lifted = liftedOf(stage);
  const match = useMatch({ from: "/_site/references/$id", shouldThrow: false });
  const detail = match?.loaderData?.id === opened ? match?.loaderData : undefined;

  const progress = useMotionValue(opened === undefined ? 0 : 1);
  const aside = useTransform(() => `calc(var(--panel) * ${progress.get()})`);

  const { next, outline, previous } = around(
    references ?? [],
    opened,
    detail ?? (stage.at === "open" ? stage.outline : undefined),
  );

  const learnAspect = useCallback((id: string, aspect: number) => {
    setAspects((known) => (known.get(id) === aspect ? known : new Map(known).set(id, aspect)));
  }, []);

  const close = () => {
    if (stage.at === "open" && stage.fromGrid) {
      router.history.back();
    } else {
      void navigate({ replace: true, resetScroll: false, search: true, to: "/references" });
    }
  };

  const step = (id: string) => {
    void navigate({
      params: { id },
      replace: true,
      resetScroll: false,
      search: true,
      to: "/references/$id",
    });
  };

  const showAll = () => {
    void navigate({
      replace: true,
      search: (prev) => ({ ...prev, q: undefined }),
      to: "/references",
    });
    restartSearch();
  };

  if (opened !== undefined && !outline && match?.status === "error") {
    return <CouldNotOpen />;
  }

  return (
    <div className="relative overflow-x-clip [--panel:0rem] lg:[--panel:21rem]">
      <BrowsePage ref={feedRef} inert={opened !== undefined} style={{ x: aside }}>
        {opened === undefined && <h1 className="sr-only">{referencesDoc.title}</h1>}
        <ReferenceGrid
          references={references}
          aspects={aspects}
          lifted={lifted}
          paused={opened !== undefined}
          onAspect={learnAspect}
        />
        {references?.length === 0 && (
          <NothingToShow isError={isError} isSearching={isSearching} query={q} onClear={showAll} />
        )}
      </BrowsePage>
      <AnimatePresence
        initial={false}
        onExitComplete={() => {
          if (lifted !== undefined) {
            cardOf(feedRef.current, lifted)?.querySelector("a")?.focus({ preventScroll: true });
          }

          dispatch({ type: "landed" });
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
    q: z.string().max(200).optional().catch(undefined),
  }),
});
