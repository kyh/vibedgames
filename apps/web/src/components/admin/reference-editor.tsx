import { useId, useRef } from "react";
import type { ManagedReference } from "@repo/contract/references/references-schema";
import { Button } from "@repo/ui/components/button";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Textarea } from "@repo/ui/components/textarea";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";

import { AccountPage } from "#/components/account/account-page.tsx";
import { ReferenceStatus } from "#/components/admin/reference-status.tsx";
import {
  referenceName,
  useLatestReference,
  useManageReference,
} from "#/components/admin/use-manage-reference.ts";
import { KIND_NAMES } from "#/components/references/reference-source.ts";
import { aboutToText, captureToText, textToAbout, textToCapture } from "#/lib/capture-text.ts";
import { formatDate } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { useRefreshReferences } from "#/lib/use-refresh-references.ts";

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

type Reference = NonNullable<ManagedReference["reference"]>;

const readForm = (form: HTMLFormElement, kind: Reference["kind"]) => {
  const data = new FormData(form);

  const text = (field: string) => {
    const value = data.get(field);

    return value === null || value instanceof File ? "" : value;
  };

  const about = {
    description: text("description"),
    name: text("name"),
    ...textToAbout({ tags: text("tags"), timings: text("timings") }),
  };

  return kind === "capture"
    ? {
        ...about,
        game: text("game"),
        ...textToCapture({
          creator: text("creator"),
          creatorUrl: text("creatorUrl"),
          license: text("license"),
          prefabs: text("prefabs"),
          take: text("take"),
        }),
      }
    : about;
};

const CaptureFields = ({ capture }: { capture: Capture }) => {
  const text = captureToText(capture);

  return (
    <>
      <TextField
        name="take"
        label="What to take from it"
        hint="One on each line"
        defaultValue={text.take}
        rows={4}
      />
      <TextField name="prefabs" label="Prefabs that do this" defaultValue={text.prefabs} />
      <div className="grid grid-cols-1 gap-x-3 gap-y-5 sm:grid-cols-2">
        <TextField name="game" label="Game" defaultValue={capture.game ?? ""} />
        <TextField name="creator" label="Creator" defaultValue={text.creator} />
        <TextField name="creatorUrl" label="Link to the creator" defaultValue={text.creatorUrl} />
        <TextField name="license" label="License, if any" defaultValue={text.license} />
      </div>
    </>
  );
};

const Fields = ({ reference }: { reference: Reference }) => {
  const text = aboutToText(reference);

  return (
    <>
      <TextField name="name" label="Name" defaultValue={reference.name} />
      <TextField
        name="description"
        label="Description"
        defaultValue={reference.description}
        rows={3}
      />
      <TextField name="tags" label="Tags" defaultValue={text.tags} />
      {reference.video_url !== null && (
        <TextField
          name="timings"
          label="Timings"
          hint="One on each line, milliseconds first: 120 Hit lands"
          defaultValue={text.timings}
          rows={5}
        />
      )}
      {reference.kind === "capture" && <CaptureFields capture={reference} />}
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

const Pictures = ({ id, reference }: { id: string; reference: Reference }) => {
  const { image_url: imageUrl, name, video_url: videoUrl } = reference;

  if (reference.kind === "capture" && reference.recording !== null && videoUrl !== null) {
    return (
      <Recording
        id={id}
        imageUrl={imageUrl}
        moment={reference.recording.moment}
        videoUrl={videoUrl}
      />
    );
  }

  return (
    <div className={cn("grid items-start gap-3", videoUrl !== null && "sm:grid-cols-2")}>
      {videoUrl !== null && (
        <video
          src={videoUrl}
          aria-label={name}
          controls
          muted
          playsInline
          loop
          preload="metadata"
          className="aspect-video w-full rounded-lg bg-black"
        />
      )}
      <img
        src={imageUrl}
        alt={videoUrl === null ? name : `Frames of ${name}, labelled in milliseconds`}
        className="w-full rounded-lg"
      />
    </div>
  );
};

const DeleteButton = ({ className, row }: { className?: string; row: ManagedReference }) => {
  const navigate = useNavigate();
  const { confirmDelete } = useManageReference(row);

  return (
    <Button
      type="button"
      variant="destructive"
      className={className}
      onClick={() => {
        confirmDelete(() => {
          void navigate({ to: "/admin/references" });
        });
      }}
    >
      Delete
    </Button>
  );
};

const EditForm = ({ reference, row }: { reference: Reference; row: ManagedReference }) => {
  const form = useRef<HTMLFormElement>(null);
  const { update } = useManageReference(row);
  const isPublic = row.visibility === "public";

  const save = (visibility: ManagedReference["visibility"]) => {
    if (!form.current) {
      return;
    }

    try {
      update.mutate({ ...readForm(form.current, reference.kind), id: row.id, visibility });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Check the form");
    }
  };

  return (
    <form
      ref={form}
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        save(row.visibility);
      }}
    >
      <Fields reference={reference} />
      {reference.kind !== "capture" && (
        <p className="text-muted-foreground text-xs">
          Adding its folder again replaces this text with the folder’s own.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t pt-5">
        <DeleteButton row={row} className="mr-auto" />
        <Button
          type="button"
          variant="secondary"
          disabled={update.isPending}
          onClick={() => {
            save("private");
          }}
        >
          {isPublic ? "Unpublish" : "Save draft"}
        </Button>
        <Button
          type="button"
          loading={update.isPending}
          onClick={() => {
            save("public");
          }}
        >
          {isPublic ? "Save" : "Publish"}
        </Button>
      </div>
    </form>
  );
};

/** One reference of any kind on its own page: its pictures, its text, and whether agents see it. */
export const ReferenceEditor = ({ listed }: { listed: ManagedReference }) => {
  const row = useLatestReference(listed);
  const { reference } = row;

  return (
    <AccountPage
      title={referenceName(row)}
      badges={<ReferenceStatus reference={row} />}
      description={`${KIND_NAMES[row.kind]} · Added ${formatDate(row.created_at)}`}
      action={
        <Button variant="ghost" nativeButton={false} render={<Link to="/admin/references" />}>
          All references
        </Button>
      }
    >
      {row.error !== null && <p className="text-destructive mb-6 text-sm">{row.error}</p>}
      {reference === null && row.status === "processing" && (
        <p className="text-muted-foreground text-sm">
          Cutting frames and drafting the text. Keep this page open; it takes about a minute.
        </p>
      )}
      {reference === null && row.status === "failed" && <DeleteButton row={row} />}
      {reference !== null && (
        <div className="space-y-8">
          <div className="space-y-3">
            <Pictures id={row.id} reference={reference} />
          </div>
          <EditForm key={`${reference.image_url}-${row.status}`} reference={reference} row={row} />
        </div>
      )}
    </AccountPage>
  );
};
