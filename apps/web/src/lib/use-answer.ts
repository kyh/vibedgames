import { useReducer } from "react";

type AnswerState<A extends string> =
  | { step: "asking" }
  | { step: "sending"; answer: A }
  | { step: "answered"; answer: A };

type AnswerEvent<A extends string> =
  | { type: "send"; answer: A }
  | { type: "settled"; sent: boolean };

const answerReducer: <A extends string>(
  state: AnswerState<A>,
  event: AnswerEvent<A>,
) => AnswerState<A> = (state, event) => {
  if (event.type === "send") {
    return state.step === "asking" ? { answer: event.answer, step: "sending" } : state;
  }

  if (state.step !== "sending") {
    return state;
  }

  return event.sent ? { answer: state.answer, step: "answered" } : { step: "asking" };
};

/**
 * One answer to a request a person was asked (approve or deny a device, allow
 * or deny an app). `answer` sends it unless one is already sending or sent;
 * `send` resolves true once it landed, false to ask again (it reports its own
 * error). `sending` names the answer in flight, `answered` the one that
 * landed, each null otherwise.
 */
export const useAnswer = <A extends string>(send: (answer: A) => Promise<boolean>) => {
  const [state, dispatch] = useReducer(answerReducer<A>, { step: "asking" });

  return {
    answer: async (answer: A) => {
      if (state.step !== "asking") {
        return;
      }

      dispatch({ answer, type: "send" });
      dispatch({ sent: await send(answer), type: "settled" });
    },
    answered: state.step === "answered" ? state.answer : null,
    sending: state.step === "sending" ? state.answer : null,
  };
};
