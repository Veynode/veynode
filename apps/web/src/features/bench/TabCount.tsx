/* Drawn at 22px, with each straight edge on a whole pixel of a phone's screen, or it is soft there: a line is five
   of them wide, at three in a px. The corners begin to bend slowly, as those of iOS. */
const LINE = 5 / 3
const FRONT =
  "M7.233 4.833H10.767C15.055 4.833 17.167 6.945 17.167 11.233V14.767C17.167 19.055 15.055 21.167 10.767 21.167H7.233C2.945 21.167 0.833 19.055 0.833 14.767V11.233C0.833 6.945 2.945 4.833 7.233 4.833Z"
/** The same card behind it, as far as it is seen. */
const BEHIND = "M7 0.833H14.767C19.055 0.833 21.167 2.945 21.167 7.233V15"

/** How many tabs there are, as an icon: the frame that browsers have for it, on a phone with another one behind it. */
export const TabCount = ({ count }: { count: number }) => (
  <>
    <span className="grid h-[18px] min-w-[18px] place-items-center rounded-[6px] border-[1.5px] border-current px-[3px] text-[11px] leading-none font-semibold tabular-nums max-md:hidden">
      {count}
    </span>
    <svg
      viewBox="0 0 22 22"
      className="size-[22px]! flex-none md:hidden"
      fill="none"
      stroke="currentColor"
      strokeWidth={LINE}
      strokeLinecap="round"
    >
      {count > 1 && <path d={BEHIND} opacity={0.36} />}
      {/* Alone it stands in the middle. */}
      <g transform={count > 1 ? undefined : "translate(2 -2)"}>
        <path d={FRONT} />
        <text
          x={9}
          y={13}
          dy="0.355em"
          textAnchor="middle"
          fill="currentColor"
          stroke="none"
          fontSize={count > 9 ? 9.6 : 11.5}
          fontWeight={600}
          fontFamily="ui-rounded, system-ui, sans-serif"
        >
          {count}
        </text>
      </g>
    </svg>
  </>
)
