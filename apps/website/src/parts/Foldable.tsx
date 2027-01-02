const SIZES = { book: [951, 669], laptop: [669, 951] } as const;
export type FoldedPicture = {
  /** How it is folded: with its halves beside each other, or one over the other. */
  pose: keyof typeof SIZES;
  shows: string;
  says: string;
};

/** A picture of the app on a phone that is folded halfway. It is there twice, as each half of the phone shows its part. */
export function Foldable({ pose, shows, says, eager = false }: FoldedPicture & { eager?: boolean }) {
  const [width, height] = SIZES[pose];
  return (
    <figure className="shot">
      <div className={`foldable ${pose}`}>
        {(["first", "second"] as const).map((half) => (
          <div key={half} className={`half ${half}`}>
            {["light", "dark"].map((theme) => (
              <img
                key={theme}
                className={theme}
                src={`/pictures/${theme}-${shows}.webp`}
                alt={half === "first" ? says : ""}
                loading={eager ? undefined : "lazy"}
                decoding="async"
                width={width}
                height={height}
              />
            ))}
          </div>
        ))}
      </div>
      <figcaption>{says}</figcaption>
    </figure>
  );
}
