/** Input this step cannot use: the API answers it as a 400, the CLI prints it. */
export class GltfInputError extends Error {
  override name = "GltfInputError";

  constructor({ cause, message }: { cause?: unknown; message: string }) {
    super(message, { cause });
  }
}
