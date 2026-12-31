import { useId, useRef } from "react";
import type { ManagedReference } from "@repo/contract/references/references-schema";
import { Button } from "@repo/ui/components/button";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Textarea } from "@repo/ui/components/textarea";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ReferenceRow } from "#/components/admin/reference-row.tsx";
import { clipToText, textToClip } from "#/lib/clip-text.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useRefreshReferences } from "#/lib/use-refresh-references.ts";

const POLL_MS = 5000;

type Clip = Extract<NonNullable<ManagedReference["reference"]>, { kind: "clip" }>;

const TextField = ({
  defaultValue,
  hint,
  label,
  name,
  rows,
}: {
  defaultValue: string;
  hint?: string;
  label: string;
  name: string;
  rows?: number;
}) => {
  const id = useId();

  return (
    <Field className="gap-1">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <FieldContent>
        {rows === undefined ? (
          <Input id={id} name={name} defaultValue={defaultValue} />
        ) : (
          <Textarea id={id} name={name} defaultValue={defaultValue} rows={rows} />
        )}
        {hint !== undefined && <FieldDescription>{hint}</FieldDescription>}
      </FieldContent>
    </Field>
  );
};

const readForm = (form: HTMLFormElement) => {
  const data = new FormData(form);

  const text = (field: string) => {
    const value = data.get(field);

    return value === null || value instanceof File ? "" : value;
  };

  return {
    description: text("description"),
    game: text("game"),
    name: text("name"),
    ...textToClip({
      effects: text("effects"),
      tags: text("tags"),
      take: text("take"),
      timings: text("timings"),
    }),
  };
};

const ClipFields = ({ clip }: { clip: Clip }) => {
  const text = clipToText(clip);

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField name="name" label="Name" defaultValue={clip.name} />
        <TextField name="game" label="Game" defaultValue={clip.game ?? ""} />
      </div>
      <TextField name="description" label="Description" defaultValue={clip.description} rows={3} />
      <TextField
        name="timings"
        label="Timings"
        hint="One a line, milliseconds first: 120 Hit lands"
        defaultValue={text.timings}
        rows={5}
      />
      <TextField
        name="take"
        label="What to take from it"
        hint="One a line"
        defaultValue={text.take}
        rows={4}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField name="tags" label="Tags" defaultValue={text.tags} />
        <TextField name="effects" label="Effects that do this" defaultValue={text.effects} />
      </div>
    </>
  );
};

const ClipForm = ({ clip, row }: { clip: Clip; row: ManagedReference }) => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const video = useRef<HTMLVideoElement>(null);
  const form = useRef<HTMLFormElement>(null);

  const refresh = useRefreshReferences();
  const update = useMutation(orpc.references.update.mutationOptions({ onSuccess: refresh }));

  const recut = useMutation(
    orpc.references.recut.mutationOptions({
      onSuccess: async (_, { id }) => {
        qc.removeQueries({ queryKey: orpc.references.process.key({ input: { id } }) });
        await refresh();
      },
    }),
  );

  const save = (visibility: ManagedReference["visibility"]) => {
    if (!form.current) {
      return;
    }

    try {
      const text = readForm(form.current);
      update.mutate(
        { ...text, id: row.id, visibility },
        {
          onSuccess: () => {
            toast.success(visibility === "public" ? "Live for every agent" : "Saved as a draft");
          },
        },
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Check the form");
    }
  };

  return (
    <form
      ref={form}
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        save(row.visibility);
      }}
    >
      <video
        ref={video}
        src={clip.video_url}
        poster={clip.image_url}
        controls
        muted
        playsInline
        loop
        preload="metadata"
        className="w-full rounded-lg bg-black"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-xs">
          The close-up frames start at {(clip.moment.start_ms / 1000).toFixed(2)} s. Pause the video
          where the action starts to move them.
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={recut.isPending}
          onClick={() => {
            recut.mutate({ id: row.id, moment_seconds: video.current?.currentTime ?? 0 });
          }}
        >
          Start here
        </Button>
      </div>
      <a href={clip.moment.url} target="_blank" rel="noreferrer" className="block">
        <img
          src={clip.moment.url}
          alt="Frames of the key moment, labelled in milliseconds"
          className="w-full rounded-lg"
          loading="lazy"
        />
      </a>
      <ClipFields clip={clip} />
      <div className="flex flex-wrap justify-end gap-2">
        {row.visibility === "public" && (
          <Button
            type="button"
            variant="secondary"
            disabled={update.isPending}
            onClick={() => {
              save("private");
            }}
          >
            Unpublish
          </Button>
        )}
        {row.visibility === "private" && (
          <Button type="submit" variant="secondary" disabled={update.isPending}>
            Save draft
          </Button>
        )}
        <Button
          type="button"
          loading={update.isPending}
          onClick={() => {
            save("public");
          }}
        >
          {row.visibility === "public" ? "Save" : "Publish"}
        </Button>
      </div>
    </form>
  );
};

/** One clip in the admin list: follows it while its frames are cut, then edits and publishes it. */
export const ClipEditor = ({ listed }: { listed: ManagedReference }) => {
  const orpc = useORPC();

  const progress = useQuery(
    orpc.references.process.queryOptions({
      enabled: listed.status === "processing",
      input: { id: listed.id },
      refetchInterval: ({ state }) => (state.data?.status === "processing" ? POLL_MS : false),
    }),
  );

  const row = listed.status === "processing" ? (progress.data ?? listed) : listed;
  const clip = row.reference?.kind === "clip" ? row.reference : null;

  return (
    <ReferenceRow reference={row}>
      {row.error !== null && <p className="text-destructive text-sm">{row.error}</p>}
      {clip === null && row.status === "processing" && (
        <p className="text-muted-foreground text-sm">
          Cutting frames and drafting the text. Keep this page open; it takes about a minute.
        </p>
      )}
      {clip !== null && <ClipForm key={`${clip.moment.url}-${row.status}`} clip={clip} row={row} />}
    </ReferenceRow>
  );
};
