import { toast } from "@repo/ui/components/toast-queue";
import { useMutation } from "@tanstack/react-query";

import { authFailureOf } from "#/auth/auth-failure.ts";

/**
 * One answer to a request a person was asked (approve or deny a device, allow
 * or deny an app). `answer` sends it unless one is already sending or sent;
 * a `send` that throws says why and asks again. `sending` names the answer in
 * flight, `answered` the one that landed, each null otherwise.
 */
export const useAnswer = <A extends string, R>(send: (answer: A) => Promise<R>) => {
  const { isPending, isSuccess, mutate, variables } = useMutation({
    mutationFn: send,
    networkMode: "always",
    onError: (error) => {
      toast.error(authFailureOf(error).message);
    },
  });

  return {
    answer: (answer: A) => {
      if (!isPending && !isSuccess) {
        mutate(answer);
      }
    },
    answered: isSuccess ? variables : null,
    sending: isPending ? variables : null,
  };
};
