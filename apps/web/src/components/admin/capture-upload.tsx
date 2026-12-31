import { useState } from "react";
import { MAX_REFERENCE_SECONDS } from "@repo/contract/asset/recipe-schema";
import { MAX_SCREENSHOT_BYTES } from "@repo/contract/references/references-schema";
import { MAX_UPLOAD_BODY } from "@repo/contract/games/games-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { Button } from "@repo/ui/components/button";
import { Field, FieldContent, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useORPC } from "#/lib/orpc.tsx";

const MEGABYTE = 1024 * 1024;
const IMAGES = "image/jpeg,image/png,image/webp";

const isScreenshot = (file: File) => file.type.startsWith("image/");

const checkSize = (file: File) => {
  const most = isScreenshot(file) ? MAX_SCREENSHOT_BYTES : MAX_UPLOAD_BODY;

  if (file.size > most) {
    throw new Error(
      `${file.name} is ${Math.ceil(file.size / MEGABYTE)} MB; the most is ${most / MEGABYTE} MB. ${isScreenshot(file) ? "Save it as a JPEG." : "Trim it to the one moment."}`,
    );
  }
};

/** Picks screenshots and recordings, uploads them and adds each as a private capture. */
export const CaptureUpload = () => {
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

        await orpc.references.addCapture.call({
          game: game.trim(),
          ...(isScreenshot(file) ? { image_url: slot.fileUrl } : { video_url: slot.fileUrl }),
        });
      });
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
        <FieldLabel htmlFor="capture-game">Game</FieldLabel>
        <FieldContent>
          <Input
            id="capture-game"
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
          Screenshots up to {MAX_SCREENSHOT_BYTES / MEGABYTE} MB. Videos of one moment each, 60 fps,
          up to {MAX_REFERENCE_SECONDS} seconds and {MAX_UPLOAD_BODY / MEGABYTE} MB.
        </p>
        <Button
          loading={add.isPending}
          nativeButton={false}
          render={
            // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- the file input is a child Button renders into this label
            <label />
          }
        >
          Add captures
          <input
            type="file"
            accept={`video/*,${IMAGES}`}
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
