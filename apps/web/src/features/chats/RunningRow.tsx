import { Sticker } from "@veynode/ui"

import { useNodes } from "../../data/node"
import { useAppNavigator } from "../../navigation"
import { NavRow } from "../../shell/NavRow"
import { countRunning, runningOn } from "../../shell/running"

/** The row that says how many tasks run on all computers, and leads to them and the open tabs. */
export function RunningRow() {
  const { places } = useNodes()
  return (
    <NavRow
      page="/running"
      to={useAppNavigator().href("/running")}
      icon={<Sticker kind="hourglass" size={24} />}
      label="Running"
      count={countRunning(runningOn(places))}
    />
  )
}
