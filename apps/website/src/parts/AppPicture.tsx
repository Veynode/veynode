/** A picture of the app on a computer, 1200 × 520 px at 2x, light or dark as the page is. */
export function AppPicture({ shows, says }: { shows: string; says: string }) {
  return (
    <figure className="shot wide">
      {["light", "dark"].map((theme) => (
        <img
          key={theme}
          className={theme}
          src={`/pictures/${theme}-wide-${shows}.webp`}
          alt={says}
          loading="lazy"
          decoding="async"
          width={1200}
          height={520}
        />
      ))}
      <figcaption>{says}</figcaption>
    </figure>
  );
}
