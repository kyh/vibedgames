import { Button } from "@repo/ui/components/button";

import type { Answer, useAnswer } from "#/lib/use-answer.ts";

interface AnswerButtonsProps extends ReturnType<typeof useAnswer> {
  /** What the button that says yes says. */
  accept: string;
}

/** The two answers to a request to connect, side by side. Both are out of use once one is given. */
export const AnswerButtons = ({ accept, answer, answered, sending }: AnswerButtonsProps) => {
  const button = (choice: Answer) => ({
    disabled: (sending ?? answered) !== null,
    loading: (sending ?? answered) === choice,
    onClick: () => {
      answer(choice);
    },
    size: "form" as const,
    type: "button" as const,
  });

  return (
    <div className="grid grid-cols-2 gap-2">
      <Button {...button("deny")} variant="secondary">
        Deny
      </Button>
      <Button {...button("accept")}>{accept}</Button>
    </div>
  );
};
