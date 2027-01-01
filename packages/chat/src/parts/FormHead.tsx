import { Sticker, type StickerKind } from "@veynode/ui"

type FormHeadProps = {
  sticker: StickerKind
  title: string
  /** What is to be known with it. */
  line?: string | undefined
  id?: string | undefined
}

/** The head of a card that the person fills in. What they fill in is in an `ask-box` as wide as the card, under it. */
export const FormHead = ({ sticker, title, line, id }: FormHeadProps) => (
  <div data-slot="form-head">
    <Sticker kind={sticker} size={40} />
    <div>
      <h4 id={id} className="font-semibold">
        {title}
      </h4>
      {line && <p className="text-muted-foreground">{line}</p>}
    </div>
  </div>
)
