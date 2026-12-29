/** Another computer of the person's account. Each may do on the other what a page here may. */
export type Computer = {
  /** Its public key. */
  id: string;
  name: string;
  online: boolean;
  /** It is only controlled: it uses no other one, so its chats cannot have their Apps. */
  controlled?: true | undefined;
};

/** Said of a computer that is only controlled. `reached`: it has its line to the relay, by which the others come from anywhere. */
export type OnlyControlled = { reached: boolean };

/**
 * What these are called where one has to know which is meant: of those with the same name each has the start of its id
 * too. All of them, so that a name never comes to mean another one when a computer joins or leaves.
 */
export function distinctNames(computers: { id: string | undefined; name: string }[]): string[] {
  const times = new Map<string, number>();
  for (const { name } of computers) times.set(name.toLowerCase(), (times.get(name.toLowerCase()) ?? 0) + 1);
  return computers.map(({ id, name }) =>
    id !== undefined && times.get(name.toLowerCase())! > 1 ? `${name} (${id.slice(0, 4)})` : name,
  );
}

/**
 * What is at `localhost` on another computer, and for now on this one too. `computer`: the id of that one. `sessionId`: of
 * the chat beside which its page was. `url`: where a browser here finds it, maybe at another port.
 */
export type Localhost = { id: string; computer: string; sessionId: string; url: string };

/** The way to another computer, as it is now. */
export type Route = {
  /** `straight`: from one to the other without the relay. `network`: in the same one. */
  by: "relay" | "network" | "cable" | "straight";
  /** How long a word there and back took last. Undefined: not known yet, or that computer is too old to answer. */
  ms?: number | undefined;
  /**
   * The last line to it that is no more, and how many ms ago that was. `none`: it did not open. `broken`: it went.
   * `poor`: worse than what there was before. `quiet`: there was little to say.
   */
  last?: { was: "none" | "broken" | "poor" | "quiet"; ago: number } | undefined;
};
