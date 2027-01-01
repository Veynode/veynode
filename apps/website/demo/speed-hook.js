/* In the head of the app that speed.ts measures, before React, which takes this for its DevTools and tells of each draw. */
{
  const DRAWN = 1;
  /* The tags of what has a function: components, and those in forwardRef and memo. */
  const FUNCTIONS = new Set([0, 1, 11, 14, 15]);
  const nameOf = (type) =>
    typeof type === "function" ? type.displayName || type.name || "?" : type ? nameOf(type.type ?? type.render) : "?";
  const count = (fiber) => {
    const before = fiber.alternate;
    if (FUNCTIONS.has(fiber.tag) && (fiber.flags & DRAWN || !before)) {
      const name = nameOf(fiber.type);
      draws.byName[name] = (draws.byName[name] ?? 0) + 1;
    }
    /* With the same children as before, nothing in it was drawn. */
    if (!before || fiber.child !== before.child) for (let at = fiber.child; at; at = at.sibling) count(at);
  };
  /* Each time React put something on the page, and how often each component was drawn for it. */
  const draws = (window.__draws = { commits: 0, byName: {} });
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject: () => 1,
    checkDCE() {},
    onScheduleFiberRoot() {},
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    onCommitFiberRoot(_, root) {
      draws.commits++;
      count(root.current);
    },
  };
}
