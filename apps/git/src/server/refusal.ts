import type { GitRefusal } from "../git";

/** What is refused, but can be had in another way. The page goes by `why`; the message is for the person. */
export class Refusal extends Error {
  constructor(
    readonly why: GitRefusal,
    message: string,
  ) {
    super(message);
  }
}
