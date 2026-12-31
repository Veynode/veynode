import { $, $$ } from "./dom";
import { ease, clamp, mix } from "./maths";

/** The Dock grows under the pointer, and what is pressed hops. */
export function startDock() {
  const dock = $(".dock");
  const items = $$<HTMLAnchorElement>("a", dock);
  const grow = (item: HTMLElement, by: number) => item.style.setProperty("--s", by.toFixed(3));
  if (matchMedia("(hover:hover)").matches) {
    let frame = 0;
    let x = 0;
    const enlarge = () => {
      frame = 0;
      // Read the whole row before resizing any icon. The Dock is centred, so each
      // previous icon moves the following centres by half its change in width.
      const boxes = items.map((item) => item.getBoundingClientRect());
      let shift = 0;
      items.forEach((item, i) => {
        const { left, width } = boxes[i]!;
        const was = Number(item.style.getPropertyValue("--s") || 1);
        const scale = 1 + 0.55 * Math.exp(-(((x - left - shift - width / 2) / 78) ** 2));
        shift += ((width / was) * scale - width) / 2;
        grow(item, scale);
      });
    };
    dock.addEventListener("pointerenter", () => {
      cancelAnimationFrame(frame);
      frame = 0;
    });
    dock.addEventListener("pointermove", (e) => {
      x = e.clientX;
      if (!frame) frame = requestAnimationFrame(enlarge);
    });
    dock.addEventListener("pointerleave", () => {
      cancelAnimationFrame(frame);
      frame = 0;
      const start = performance.now();
      const was = items.map((item) => Number(item.style.getPropertyValue("--s") || 1));
      const shrink = () => {
        const q = ease(clamp((performance.now() - start) / 180));
        items.forEach((item, i) => grow(item, mix(was[i]!, 1, q)));
        if (q < 1 && !dock.matches(":hover")) frame = requestAnimationFrame(shrink);
        else frame = 0;
      };
      shrink();
    });
  }
  for (const item of items)
    item.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || item.classList.contains("hop")) return;
      e.preventDefault();
      item.classList.add("hop");
      setTimeout(() => {
        item.classList.remove("hop");
        const href = item.getAttribute("href")!;
        if (href.startsWith("#")) scrollTo({ top: $(href).offsetTop, behavior: "smooth" });
        else location.assign(href);
      }, 1240);
    });

  /** The last button breathes once, when it comes into view. */
  const eye = new IntersectionObserver(
    (seen) => {
      for (const { isIntersecting, target } of seen) {
        if (!isIntersecting) continue;
        target.classList.add("breathe");
        eye.disconnect();
      }
    },
    { threshold: 1, rootMargin: "0px 0px -20% 0px" },
  );
  eye.observe($("#end .btn"));
}
