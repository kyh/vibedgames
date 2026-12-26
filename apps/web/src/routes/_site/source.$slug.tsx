import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileIcon,
  GitForkIcon,
  GlobeIcon,
  LockIcon,
} from "lucide-react";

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

import { useORPC } from "#/lib/orpc.tsx";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";
import {
  forkCommand,
  forkPrompt,
  formatSize,
  isImagePath,
  MAX_PREVIEW_BYTES,
} from "#/components/game/source-view.ts";

interface SourceFile {
  path: string;
  size: number;
  url: string;
}

const FileView = ({ file }: { file: SourceFile }) => {
  const image = isImagePath(file.path);
  const tooBig = !image && file.size > MAX_PREVIEW_BYTES;

  const text = useQuery({
    enabled: !image && !tooBig,
    queryFn: async () => {
      const res = await fetch(file.url);

      if (!res.ok) {
        throw new Error(`${res.status}`);
      }

      const bytes = new Uint8Array(await res.arrayBuffer());

      return bytes.includes(0) ? null : new TextDecoder().decode(bytes);
    },
    queryKey: ["source-file", file.url],
    staleTime: Number.POSITIVE_INFINITY,
  });

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-white/5">
      <div className="text-muted-foreground flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2 text-xs">
        <span className="truncate font-mono">{file.path}</span>
        <a href={file.url} download className="hover:text-foreground shrink-0">
          {formatSize(file.size)} · Download
        </a>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {image && <img src={file.url} alt={file.path} className="m-4 max-w-full" />}
        {tooBig && <p className="text-muted-foreground p-4 text-sm">Too large to preview here.</p>}
        {text.isPending && !image && !tooBig && <Skeleton className="m-4 h-40" />}
        {text.isError && (
          <p className="text-muted-foreground p-4 text-sm">Couldn&apos;t load this file.</p>
        )}
        {text.data === null && <p className="text-muted-foreground p-4 text-sm">Binary file.</p>}
        {text.isSuccess && text.data !== null && (
          <pre className="p-4 font-mono text-xs leading-relaxed select-text">
            <code>{text.data}</code>
          </pre>
        )}
      </div>
    </div>
  );
};

const ForkBox = ({ slug }: { slug: string }) => {
  const { copied, copy } = useCopyToClipboard();
  const prompt = useCopyToClipboard({ successToast: PASTE_IN_AGENT_TOAST });
  const command = forkCommand(slug);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        onClick={() => {
          prompt.copy(forkPrompt(slug));
        }}
      >
        <GitForkIcon />
        Remix with your agent
      </Button>
      <button
        type="button"
        onClick={() => {
          copy(command);
        }}
        aria-label={`Copy ${command}`}
        className="text-muted-foreground hover:text-foreground flex h-9 items-center gap-2 rounded-lg bg-white/5 px-3 font-mono text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/30"
      >
        {command}
        {copied === null ? <CopyIcon className="size-3.5" /> : <CheckIcon className="size-3.5" />}
      </button>
    </div>
  );
};

const SharingToggle = ({ remixable, slug }: { remixable: boolean; slug: string }) => {
  const orpc = useORPC();
  const qc = useQueryClient();

  const update = useMutation(
    orpc.games.update.mutationOptions({
      onSuccess: async (_, input) => {
        toast.success(
          input.remixable === true
            ? "Anyone can now read and remix this game"
            : "Only you can see this source now",
        );
        await Promise.all([
          qc.invalidateQueries({ queryKey: orpc.games.source.key({ input: { slug } }) }),
          qc.invalidateQueries({ queryKey: orpc.games.list.key() }),
        ]);
      },
    }),
  );

  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-sm">
      {remixable ? <GlobeIcon className="size-4" /> : <LockIcon className="size-4" />}
      <span>
        {remixable ? "Anyone can read and remix this source." : "Only you can see this source."}
      </span>
      <Button
        variant="secondary"
        size="sm"
        loading={update.isPending}
        onClick={() => {
          update.mutate({ remixable: !remixable, slug });
        }}
      >
        {remixable ? "Make private" : "Make remixable"}
      </Button>
    </div>
  );
};

const NotShared = ({ slug }: { slug: string }) => (
  <Empty className="min-h-[60dvh]">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <LockIcon />
      </EmptyMedia>
      <EmptyTitle>No source to show</EmptyTitle>
      <EmptyDescription>
        {slug} hasn&apos;t shared its source, or isn&apos;t a game here.{" "}
        <Link to="/discover">Find another to remix</Link>.
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
);

const SourcePage = () => {
  const { slug } = Route.useParams();
  const orpc = useORPC();
  const source = useQuery(orpc.games.source.queryOptions({ input: { slug }, retry: false }));
  const [selected, setSelected] = useState<string | null>(null);

  if (source.isError) {
    return (
      <main className="px-6 pt-28">
        <NotShared slug={slug} />
      </main>
    );
  }

  const { data } = source;
  const files = data?.files ?? [];

  const current =
    files.find((file) => file.path === selected) ??
    files.find((file) => file.path === "README.md") ??
    files.find((file) => file.path === "index.html") ??
    files[0];

  return (
    <main className="mx-auto flex h-dvh w-full max-w-6xl flex-col gap-6 px-6 pt-28 pb-24 md:px-rail-text">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-foreground text-xl font-medium">{data?.name ?? slug}</h1>
          <a
            href={`https://${slug}.vibedgames.com`}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground hover:text-foreground flex items-center gap-1 font-mono text-xs"
          >
            {slug}.vibedgames.com
            <ExternalLinkIcon className="size-3" />
          </a>
          {data?.forkedFrom !== null && data?.forkedFrom !== undefined && (
            <span className="text-muted-foreground text-xs">
              forked from{" "}
              <Link
                to="/source/$slug"
                params={{ slug: data.forkedFrom }}
                className="underline underline-offset-2"
              >
                {data.forkedFrom}
              </Link>
            </span>
          )}
        </div>
        {data?.remixable === true && <ForkBox slug={slug} />}
        {data?.owned === true && <SharingToggle remixable={data.remixable} slug={slug} />}
        {data && (
          <p className="text-muted-foreground font-mono text-xs">
            {files.length} files · {formatSize(data.totalBytes)} · commit {data.commit.slice(0, 12)}
          </p>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
        <nav
          aria-label="Files"
          className="max-h-56 shrink-0 overflow-auto rounded-xl bg-white/5 p-1 md:max-h-none md:w-64"
        >
          {source.isPending &&
            Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="m-2 h-4 w-40" />)}
          {files.map((file) => (
            <button
              key={file.path}
              type="button"
              onClick={() => {
                setSelected(file.path);
              }}
              className={cn(
                "text-muted-foreground hover:text-foreground flex w-full items-center gap-2 rounded-md px-2 py-1 text-left font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-white/30",
                current?.path === file.path && "text-foreground bg-white/10",
              )}
            >
              <FileIcon className="size-3 shrink-0" />
              <span className="truncate">{file.path}</span>
            </button>
          ))}
        </nav>
        {current && <FileView key={current.path} file={current} />}
      </div>
    </main>
  );
};

export const Route = createFileRoute("/_site/source/$slug")({
  component: SourcePage,
  head: ({ params }) => ({
    meta: [
      { title: `${params.slug} source — Vibedgames` },
      {
        content: `Read and remix the source of ${params.slug} on Vibedgames.`,
        name: "description",
      },
    ],
  }),
});
