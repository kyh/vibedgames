import { toast } from "@repo/ui/components/toast-queue";
import { useMutation } from "@tanstack/react-query";

import { authFailureOf } from "#/auth/auth-failure.ts";

/** What someone said to a request to connect. */
export type Answer = "accept" | "deny";

/**
 * One answer to a request to connect a device or an app. `answer` sends it unless one is already sending or sent;
 * a `send` that throws says why and asks again. `sending` names the answer in
 * flight, `answered` the one that landed, each null otherwise.
 */
export const useAnswer = <R>(send: (answer: Answer) => Promise<R>) => {
  const { isPending, isSuccess, mutate, variables } = useMutation({
    mutationFn: send,
    networkMode: "always",
    onError: (error) => {
      toast.error(authFailureOf(error).message);
    },
  });

  return {
    answer: (answer: Answer) => {
      if (!isPending && !isSuccess) {
        mutate(answer);
      }
    },
    answered: isSuccess ? variables : null,
    sending: isPending ? variables : null,
  };
};
