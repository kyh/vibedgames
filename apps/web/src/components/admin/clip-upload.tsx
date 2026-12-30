import { useState } from "react";
import { MAX_REFERENCE_SECONDS } from "@repo/contract/asset/recipe-schema";
import { MAX_FORWARD_UPLOAD_BYTES } from "@repo/contract/games/games-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { Button } from "@repo/ui/components/button";
import { Field, FieldContent, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useORPC } from "#/lib/orpc.tsx";

const MEGABYTE = 1024 * 1024;
const MAX_MEGABYTES = MAX_FORWARD_UPLOAD_BYTES / MEGABYTE;

const checkSize = (file: File) => {
  if (file.size > MAX_FORWARD_UPLOAD_BYTES) {
    throw new Error(
      `${file.name} is ${Math.ceil(file.size / MEGABYTE)} MB; the most is ${MAX_MEGABYTES} MB. Trim it to the one moment.`,
    );
  }
};

/** Picks recordings, uploads them and adds each as an unpublished clip. */
export const ClipUpload = () => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const [game, setGame] = useState("");

  const add = useMutation({
    mutationFn: async (files: readonly File[]) => {
      for (const file of files) {
        checkSize(file);
      }

      await runInOrder(files, async (file) => {
        const slot = await orpc.generate.upload.call({
          contentType: file.type === "" ? "video/mp4" : file.type,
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

        await orpc.references.add.call({ game: game.trim(), video_url: slot.fileUrl });
      });
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSettled: async () => {
      await qc.invalidateQueries({ queryKey: orpc.references.list.key() });
    },
  });

  return (
    <form
      className="bg-card shadow-surface space-y-4 rounded-2xl p-5"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <Field className="gap-1">
        <FieldLabel htmlFor="clip-game">Game</FieldLabel>
        <FieldContent>
          <Input
            id="clip-game"
            placeholder="Shown as the credit"
            value={game}
            onChange={(event) => {
              setGame(event.target.value);
            }}
          />
        </FieldContent>
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-xs">
          One moment per video, 60 fps, up to {MAX_REFERENCE_SECONDS} seconds and {MAX_MEGABYTES}{" "}
          MB.
        </p>
        <Button
          loading={add.isPending}
          nativeButton={false}
          render={
            // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- the file input is a child Button renders into this label
            <label />
          }
        >
          Add videos
          <input
            type="file"
            accept="video/*"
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
      </div>
    </form>
  );
};
