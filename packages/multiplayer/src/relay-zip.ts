/** The longest packet `unzip` will open. */
export const MAX_UNZIPPED_CHARS = 32_768;

const cap = () => {
  let size = 0;

  return new TransformStream<Uint8Array, Uint8Array>({
    transform: (chunk, controller) => {
      size += chunk.byteLength;

      if (size > MAX_UNZIPPED_CHARS) {
        controller.error(new RangeError("a relay packet unzips past its cap"));
      } else {
        controller.enqueue(chunk);
      }
    },
  });
};

/** A packet as it goes on the wire, deflated. */
export const zip = async (packet: string) => {
  const stream = new Blob([packet]).stream().pipeThrough(new CompressionStream("deflate-raw"));

  return await new Response(stream).arrayBuffer();
};

/** The packet `zip` made, or null for one that isn't whole or unzips past the cap. */
export const unzip = async (wire: ArrayBuffer) => {
  try {
    const stream = new Blob([wire])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"))
      .pipeThrough(cap());

    return await new Response(stream).text();
  } catch {
    return null;
  }
};
