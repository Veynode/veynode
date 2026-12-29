import { Button, Spinner, Switch } from "@veynode/ui"
import { BellIcon, CircleCheckIcon } from "lucide-react"

import { windowBridge } from "../../data/web"
import { useAppNavigator } from "../../navigation"
import { installWay } from "../../shell/install"
import { useNoticesHere } from "../../shell/use-notices-here"
import { Row, Rows } from "./Rows"

/** What this browser tells the person of while they do not look at Veynode. */
export function Notifications() {
  const navigator = useAppNavigator()
  const { wanted, setWanted, turn, problem, reason, isOn } = useNoticesHere()
  const isWindow = windowBridge() !== undefined
  // An iPhone has them only for an app.
  const isAppFirst = problem !== undefined && installWay() === "ios"
  return (
    <div className="flex flex-col gap-4">
      <Rows>
        <Row
          icon={<BellIcon />}
          name="On this device"
          detail={
            isAppFirst
              ? "Install Veynode first"
              : isWindow && turn.isPending && turn.variables
                ? "Choose Allow under Options, where your computer asks"
                : "When an agent waits for you"
          }
          value={turn.isPending && <Spinner className="size-3.5" />}
          problem={!isAppFirst && problem}
          reason={reason}
        >
          {isAppFirst && (
            <Button size="sm" variant="outline" onClick={() => navigator.openOverlay("install")}>
              Show how
            </Button>
          )}
          {!problem && (
            <Switch
              aria-label="Notifications on this device"
              checked={isOn}
              disabled={turn.isPending}
              onCheckedChange={(on) => turn.mutate(on)}
            />
          )}
        </Row>
        {isOn && (
          <Row icon={<CircleCheckIcon />} name="Also when it is done">
            <Switch
              aria-label="Also when an agent is done"
              checked={wanted === "all"}
              onCheckedChange={(on) => setWanted(on ? "all" : "waits")}
            />
          </Row>
        )}
      </Rows>
      <p className="px-3 text-sm text-muted-foreground">
        While you use Veynode on any device, no notification comes. What it says is encrypted on its way here.
      </p>
    </div>
  )
}
