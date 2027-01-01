import { useId, useRef } from "react";
import type { ManagedReference } from "@repo/contract/references/references-schema";
import { Button } from "@repo/ui/components/button";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Textarea } from "@repo/ui/components/textarea";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ReferenceRow } from "#/components/admin/reference-row.tsx";
import { captureToText, textToCapture } from "#/lib/capture-text.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useRefreshReferences } from "#/lib/use-refresh-references.ts";

const POLL_MS = 5000;

type Capture = Extract<NonNullable<ManagedReference["reference"]>, { kind: "capture" }>;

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
    <Field className="gap-1.5">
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
    ...textToCapture({
      creator: text("creator"),
      creatorUrl: text("creatorUrl"),
      license: text("license"),
      prefabs: text("prefabs"),
      tags: text("tags"),
      take: text("take"),
      timings: text("timings"),
    }),
  };
};

const CaptureFields = ({ capture }: { capture: Capture }) => {
  const text = captureToText(capture);

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField name="name" label="Name" defaultValue={capture.name} />
        <TextField name="game" label="Game" defaultValue={capture.game ?? ""} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField name="creator" label="Creator" defaultValue={text.creator} />
        <TextField name="creatorUrl" label="Link to the creator" defaultValue={text.creatorUrl} />
        <TextField name="license" label="License, if any" defaultValue={text.license} />
      </div>
      <TextField
        name="description"
        label="Description"
        defaultValue={capture.description}
        rows={3}
      />
      {capture.recording !== null && (
        <TextField
          name="timings"
          label="Timings"
          hint="One on each line, milliseconds first: 120 Hit lands"
          defaultValue={text.timings}
          rows={5}
        />
      )}
      <TextField
        name="take"
        label="What to take from it"
        hint="One on each line"
        defaultValue={text.take}
        rows={4}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField name="tags" label="Tags" defaultValue={text.tags} />
        <TextField name="prefabs" label="Prefabs that do this" defaultValue={text.prefabs} />
      </div>
    </>
  );
};

type Moment = NonNullable<Capture["recording"]>["moment"];

const Recording = ({
  id,
  imageUrl,
  moment,
  videoUrl,
}: {
  id: string;
  imageUrl: string;
  moment: Moment;
  videoUrl: string;
}) => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const refresh = useRefreshReferences();
  const video = useRef<HTMLVideoElement>(null);

  const recut = useMutation(
    orpc.references.recut.mutationOptions({
      onSuccess: async () => {
        qc.removeQueries({ queryKey: orpc.references.process.key({ input: { id } }) });
        await refresh();
      },
    }),
  );

  return (
    <>
      <video
        ref={video}
        src={videoUrl}
        poster={imageUrl}
        controls
        muted
        playsInline
        loop
        preload="metadata"
        className="w-full rounded-lg bg-black"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-xs">
          The close-up frames start at {(moment.start_ms / 1000).toFixed(2)} s. Pause the video
          where the action starts to move them.
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={recut.isPending}
          onClick={() => {
            recut.mutate({ id, moment_seconds: video.current?.currentTime ?? 0 });
          }}
        >
          Start here
        </Button>
      </div>
      <a href={moment.url} target="_blank" rel="noreferrer" className="block">
        <img
          src={moment.url}
          alt="Frames of the key moment, labelled in milliseconds"
          className="w-full rounded-lg"
          loading="lazy"
        />
      </a>
    </>
  );
};

const CaptureForm = ({ capture, row }: { capture: Capture; row: ManagedReference }) => {
  const orpc = useORPC();
  const form = useRef<HTMLFormElement>(null);

  const refresh = useRefreshReferences();
  const update = useMutation(orpc.references.update.mutationOptions({ onSuccess: refresh }));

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
      {capture.recording === null || capture.video_url === null ? (
        <img src={capture.image_url} alt={capture.name} className="w-full rounded-lg" />
      ) : (
        <Recording
          id={row.id}
          imageUrl={capture.image_url}
          moment={capture.recording.moment}
          videoUrl={capture.video_url}
        />
      )}
      <CaptureFields capture={capture} />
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

/** One capture in the admin list: follows it while its frames are cut, then edits and publishes it. */
export const CaptureEditor = ({ listed }: { listed: ManagedReference }) => {
  const orpc = useORPC();

  const progress = useQuery(
    orpc.references.process.queryOptions({
      enabled: listed.status === "processing",
      input: { id: listed.id },
      refetchInterval: ({ state }) => (state.data?.status === "processing" ? POLL_MS : false),
    }),
  );

  const row = listed.status === "processing" ? (progress.data ?? listed) : listed;
  const capture = row.reference?.kind === "capture" ? row.reference : null;

  return (
    <ReferenceRow reference={row}>
      {row.error !== null && <p className="text-destructive text-sm">{row.error}</p>}
      {capture === null && row.status === "processing" && (
        <p className="text-muted-foreground text-sm">
          Cutting frames and drafting the text. Keep this page open; it takes about a minute.
        </p>
      )}
      {capture !== null && (
        <CaptureForm key={`${capture.image_url}-${row.status}`} capture={capture} row={row} />
      )}
    </ReferenceRow>
  );
};
