/**
 * Sets what a page or a store calls back. In a function of its own: React Compiler does not compile what writes to a
 * prop or to what a hook gave.
 */
export function assign<T extends object>(target: T, values: Partial<T>): void {
  Object.assign(target, values)
}
