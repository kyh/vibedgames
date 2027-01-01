import { useState } from "react";
import { MAX_REFERENCE_SECONDS } from "@repo/contract/asset/recipe-schema";
import {
  MAX_ARCHIVE_BYTES,
  MAX_SCREENSHOT_BYTES,
} from "@repo/contract/references/references-schema";
import { MAX_UPLOAD_BODY } from "@repo/contract/games/games-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/dialog";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation } from "@tanstack/react-query";

import { useORPC } from "#/lib/orpc.tsx";
import { useRefreshReferences } from "#/lib/use-refresh-references.ts";

const MEGABYTE = 1024 * 1024;

const SORTS = {
  archive: {
    contentType: () => "application/gzip",
    field: "archive_url",
    most: MAX_ARCHIVE_BYTES,
    tooBig: "Make its preview or model smaller.",
  },
  recording: {
    contentType: ({ type }: File) => (type === "" ? "video/mp4" : type),
    field: "video_url",
    most: MAX_UPLOAD_BODY,
    tooBig: "Trim it to the one moment.",
  },
  screenshot: {
    contentType: ({ type }: File) => type,
    field: "image_url",
    most: MAX_SCREENSHOT_BYTES,
    tooBig: "Save it as a JPEG.",
  },
} as const;

const sortOf = ({ name, type }: File) => {
  if (/\.(?:tgz|tar\.gz)$/iu.test(name)) {
    return SORTS.archive;
  }

  return type.startsWith("image/") ? SORTS.screenshot : SORTS.recording;
};

const checkSize = (file: File) => {
  const { most, tooBig } = sortOf(file);

  if (file.size > most) {
    throw new Error(
      `${file.name} is ${Math.ceil(file.size / MEGABYTE)} MB; the most is ${most / MEGABYTE} MB. ${tooBig}`,
    );
  }
};

const ACCEPTED = [
  {
    text: `One moment at 60 fps, up to ${MAX_REFERENCE_SECONDS} seconds and ${MAX_UPLOAD_BODY / MEGABYTE} MB.`,
    title: "Recording",
  },
  {
    text: `PNG, JPEG or WebP, up to ${MAX_SCREENSHOT_BYTES / MEGABYTE} MB.`,
    title: "Screenshot",
  },
  {
    text: `Its folder packed as .tgz, up to ${MAX_ARCHIVE_BYTES / MEGABYTE} MB. One with the same id is replaced.`,
    title: "Prefab or 3D model",
  },
];

/** Takes files of every kind of reference, uploads them and adds each as a draft. */
export const AddReferences = () => {
  const orpc = useORPC();
  const [open, setOpen] = useState(false);
  const refresh = useRefreshReferences();

  const add = useMutation({
    mutationFn: async (files: readonly File[]) => {
      for (const file of files) {
        checkSize(file);
      }

      await runInOrder(files, async (file) => {
        const { contentType, field } = sortOf(file);

        const slot = await orpc.generate.upload.call({
          contentType: contentType(file),
          fileName: file.name,
        });

        const sent = await fetch(slot.uploadUrl, {
          body: file,
          headers: slot.headers,
          method: "PUT",
        });

        if (!sent.ok) {
          throw new Error(`${file.name} did not upload (${sent.status}). Try it again.`);
        }

        await orpc.references.add.call({ [field]: slot.fileUrl });
      });
    },
    onSettled: refresh,
    onSuccess: (_added, files) => {
      setOpen(false);
      toast.success(files.length === 1 ? "Reference added" : `${files.length} references added`);
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Add references</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add references</DialogTitle>
          <DialogDescription>Each new one starts as a draft only admins see.</DialogDescription>
        </DialogHeader>
        <dl className="space-y-4">
          {ACCEPTED.map(({ text, title }) => (
            <div key={title}>
              <dt className="font-medium">{title}</dt>
              <dd className="text-muted-foreground mt-0.5">{text}</dd>
            </div>
          ))}
        </dl>
        <Button
          loading={add.isPending}
          nativeButton={false}
          render={
            // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- the file input is a child Button renders into this label
            <label />
          }
        >
          Choose files
          <input
            type="file"
            accept="video/*,image/jpeg,image/png,image/webp,.tgz,.tar.gz,application/gzip"
            multiple
            className="sr-only"
            disabled={add.isPending}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";

              if (files.length > 0) {
                add.mutate(files);
              }
            }}
          />
        </Button>
      </DialogContent>
    </Dialog>
  );
};
