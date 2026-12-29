import { useMutation, useQuery } from "@tanstack/react-query"
import { useAtom } from "jotai"

import { BravePushOff } from "../data/push"
import { windowBridge } from "../data/web"
import { useAppNavigator } from "../navigation"
import { allowNotices, endNotices, letHere, noNotices, noticesAtom } from "./notices"

/** Whether this browser, or the window, tells the person of their chats, and the switch for it. */
export function useNoticesHere() {
  const navigator = useAppNavigator()
  const [wanted, setWanted] = useAtom(noticesAtom)
  const isWindow = windowBridge() !== undefined
  // The person allows it in the settings of the system, and comes back.
  const allowed = useQuery({
    queryKey: ["notices-let"],
    networkMode: "always",
    queryFn: () => letHere(false),
    enabled: isWindow,
    staleTime: 0,
    refetchOnWindowFocus: "always",
  })
  const turn = useMutation({
    networkMode: "always",
    mutationFn: async (on: boolean) => {
      if (!on) {
        await endNotices()
        return "off"
      }
      try {
        await allowNotices()
      } catch (error) {
        if (!(error instanceof BravePushOff)) throw error
        // Too much to do for a toast.
        navigator.openOverlay("brave-push")
        return "off"
      }
      return wanted === "off" ? "all" : wanted
    },
    onSuccess: setWanted,
    onSettled: () => void allowed.refetch(),
  })
  const isRefused = isWindow && allowed.data === "denied"
  const [problem, reason] =
    noNotices() ??
    (isRefused ? ["Blocked", "Allow them in System Settings, Notifications, Veynode. Then come back here."] : [])
  return { wanted, setWanted, turn, problem, reason, isOn: wanted !== "off" && !problem }
}
