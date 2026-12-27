/** A thing in a window, as agent-desktop says it. */
export type Node = {
  ref_id?: string;
  role?: string;
  name?: string;
  description?: string;
  value?: unknown;
  states?: string[];
  children_count?: number;
  children?: Node[];
};

/** One of them without what is in it: a quarter as long as its JSON. */
export function lineOf(
  { ref_id, role = "", name, description, value, states = [], children_count, children = [] }: Node,
  refs = true,
): string {
  return [
    refs && ref_id,
    role,
    name && JSON.stringify(name),
    description && description !== name && `(${description})`,
    value !== undefined && value !== null && value !== "" && value !== name && `= ${JSON.stringify(value)}`,
    states.length > 0 && `[${states.join(", ")}]`,
    children_count !== undefined && children.length === 0 && children_count > 0 && `… ${children_count} inside`,
  ]
    .filter(Boolean)
    .join(" ");
}
