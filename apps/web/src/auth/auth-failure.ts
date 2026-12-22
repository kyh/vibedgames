import { z } from "zod";

const failureSchema = z.object({
  error: z
    .object({
      code: z.string().optional(),
      error_description: z.string().optional(),
      message: z.string().optional(),
    })
    .catch({}),
  status: z.number(),
});

const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

/**
 * The server's code and message behind a thrown auth client call, whose own `message` is only the
 * HTTP status text, or a plain error's message. The OAuth endpoints, the device ones among them,
 * name theirs `error_description` (RFC 6749 §5.2).
 */
export const authFailureOf = (thrown: Error) => {
  const { data } = failureSchema.safeParse(thrown);

  const message =
    data === undefined ? thrown.message : (data.error.message ?? data.error.error_description);

  return {
    code: data?.error.code,
    message: message === undefined || message === "" ? FALLBACK_MESSAGE : message,
  };
};
