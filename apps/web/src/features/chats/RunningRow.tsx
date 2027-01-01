import { Sticker } from "@veynode/ui"

import { useAppNavigator } from "../../navigation"
import { NavRow } from "../../shell/NavRow"
import { useRunningCount } from "../../shell/running"

/** The row that says how many tasks run on all computers, and leads to them and the open tabs. */
export function RunningRow() {
  return (
    <NavRow
      page="/running"
      to={useAppNavigator().href("/running")}
      icon={<Sticker kind="hourglass" size={24} />}
      label="Running"
      count={useRunningCount()}
    />
  )
}
