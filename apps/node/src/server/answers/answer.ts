import type { Method, Params, Results } from "@veynode/protocol";

import type { Socket } from "../socket";

/** What this computer answers, by request. A request without a row, or with another one's answer, is a type error. */
export type Answers = { [M in Method]: (params: Params<M>, socket: Socket) => Results[M] | Promise<Results[M]> };

/** The rows for the requests that begin with this: `"disk"` for `disk/list` and all others of the disk. */
export type AnswersTo<Kind extends string> = Pick<Answers, Extract<Method, `${Kind}/${string}`>>;

export const done = async (doing: Promise<void>) => {
  await doing;
  return null;
};
