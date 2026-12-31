import { lazy, Suspense, useCallback, useRef, useState } from "react";
import type {
  ListedReference,
  ReferenceDetail as Detail,
} from "@repo/contract/references/references-schema";
import { REFERENCE_KINDS } from "@repo/contract/references/references-schema";
import { Button } from "@repo/ui/components/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@repo/ui/components/empty";
import { useQueries } from "@tanstack/react-query";
import { createFileRoute, Link, useMatch, useRouter } from "@tanstack/react-router";
import { AnimatePresence, motion, useMotionValue, useTransform } from "motion/react";
import { z } from "zod";

import { ReferenceDetail } from "#/components/references/reference-detail.tsx";
import { ReferenceGrid } from "#/components/references/reference-grid.tsx";
import { cardOf } from "#/components/references/use-flight.ts";
import { SiteLinks, Text } from "#/components/site/prose.tsx";
import { referencesDoc } from "#/content/references.ts";
import { signInHref } from "#/lib/leave-for.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useAccount } from "#/lib/use-account.ts";
import { usePathname } from "#/lib/use-game-param.ts";

const ManageReferences = lazy(async () => {
  const module = await import("#/components/admin/manage-references.tsx");

  return { default: module.ManageReferences };
});

const MAX_LISTED = 50;

const FILTERS = [
  { kind: undefined, label: "All" },
  { kind: "prefab", label: "Prefabs" },
  { kind: "model", label: "Models" },
  { kind: "capture", label: "Captures" },
] as const;

type Kind = (typeof REFERENCE_KINDS)[number];

const useLibrary = (kind: Kind | undefined) => {
  const orpc = useORPC();

  return useQueries({
    combine: (results) => ({
      isError: results.some(({ isError }) => isError),
      references: results.some(({ isPending }) => isPending)
        ? undefined
        : results.flatMap(({ data }) => data?.references ?? []),
    }),
    queries: (kind === undefined ? REFERENCE_KINDS : [kind]).map((wanted) =>
      orpc.references.search.queryOptions({ input: { kind: wanted, limit: MAX_LISTED } }),
    ),
  });
};

const useIdInAddress = () => {
  const [, page, id] = usePathname().split("/");

  return page === "references" && id !== "" ? id : undefined;
};

const useLifted = (opened: string | undefined) => {
  const [lifted, setLifted] = useState({ fromGrid: false, id: opened, open: opened !== undefined });
  const open = opened !== undefined;

  if (open !== lifted.open || (open && opened !== lifted.id)) {
    setLifted({
      fromGrid: lifted.fromGrid || (open && !lifted.open),
      id: opened ?? lifted.id,
      open,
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
  detail: Detail | undefined,
) => {
  const at = references.findIndex((reference) => reference.id === id);

  return at === -1
    ? { next: undefined, outline: detail, previous: undefined }
    : { next: references[at + 1]?.id, outline: references[at], previous: references[at - 1]?.id };
};

const Toolbar = ({
  isAdmin,
  kind,
  managing,
}: {
  isAdmin: boolean;
  kind: Kind | undefined;
  managing: boolean;
}) => (
  <nav aria-label="Filter references" className="top-rail sticky z-1 flex gap-2 py-3 md:top-0">
    {FILTERS.map((filter) => {
      const active = !managing && filter.kind === kind;

      return (
        <Button
          key={filter.label}
          size="sm"
          variant={active ? "default" : "secondary"}
          nativeButton={false}
          aria-current={active ? "page" : undefined}
          render={<Link to="/references" search={{ kind: filter.kind }} replace />}
        >
          {filter.label}
        </Button>
      );
    })}
    {isAdmin && (
      <Button
        size="sm"
        variant={managing ? "default" : "secondary"}
        nativeButton={false}
        aria-current={managing ? "page" : undefined}
        render={<Link to="/references" search={{ manage: true }} replace />}
      >
        Manage
      </Button>
    )}
  </nav>
);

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

const NothingToShow = ({ failed }: { failed: boolean }) => (
  <Empty className="min-h-[50svh]">
    <EmptyHeader>
      <EmptyTitle>{failed ? "Couldn’t load the references" : "Nothing here yet"}</EmptyTitle>
      <EmptyDescription>
        {failed ? "Try reloading the page." : "New references show up here as they are added."}
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
);

const ReferencesPage = () => {
  const { kind, manage } = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const account = useAccount();
  const isAdmin = account.status === "signed-in" && account.user.isAdmin;
  const managing = isAdmin && manage === true;

  const { isError, references } = useLibrary(kind);
  const [aspects, setAspects] = useState<ReadonlyMap<string, number>>(new Map());
  const feedRef = useRef<HTMLElement>(null);

  const opened = useIdInAddress();
  const { drop, fromGrid, id: lifted } = useLifted(opened);
  const match = useMatch({ from: "/_site/references/$id", shouldThrow: false });
  const detail = match?.loaderData?.id === opened ? match?.loaderData : undefined;

  const progress = useMotionValue(opened === undefined ? 0 : 1);
  const aside = useTransform(() => `calc(var(--panel) * ${progress.get()})`);

  const { next, outline, previous } = around(references ?? [], opened, detail);

  const learnAspect = useCallback((id: string, aspect: number) => {
    setAspects((known) => (known.get(id) === aspect ? known : new Map(known).set(id, aspect)));
  }, []);

  const close = useCallback(() => {
    if (fromGrid) {
      router.history.back();
    } else {
      void navigate({ replace: true, resetScroll: false, search: { kind }, to: "/references" });
    }
  }, [fromGrid, kind, navigate, router]);

  const step = useCallback(
    (id: string) => {
      void navigate({
        params: { id },
        replace: true,
        resetScroll: false,
        search: { kind },
        to: "/references/$id",
      });
    },
    [kind, navigate],
  );

  return (
    <div className="relative overflow-x-clip [--panel:0rem] lg:[--panel:21rem]">
      <motion.main
        ref={feedRef}
        inert={opened !== undefined}
        style={{ x: aside }}
        className="pt-rail md:pl-rail flex min-h-svh flex-col px-4 pb-10"
      >
        {opened === undefined && <h1 className="sr-only">{referencesDoc.title}</h1>}
        <p className="text-muted-foreground max-w-5xl text-sm leading-relaxed max-md:pt-4 md:px-4">
          <Text text={referencesDoc.description} />
        </p>
        <Toolbar isAdmin={isAdmin} kind={kind} managing={managing} />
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
            {references?.length === 0 && <NothingToShow failed={isError} />}
          </>
        )}
        <footer className="text-muted-foreground mt-auto flex flex-wrap gap-x-4 gap-y-2 pt-16 font-mono text-xs md:px-4">
          <SiteLinks current={referencesDoc.path} />
        </footer>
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
    kind: z.enum(REFERENCE_KINDS).optional().catch(undefined),
    manage: z.literal(true).optional().catch(undefined),
  }),
});
