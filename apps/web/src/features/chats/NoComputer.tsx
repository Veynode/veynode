import { useQuery } from "@tanstack/react-query"
import { useSetAtom } from "jotai"
import { useEffect } from "react"

import { accountQuery, addsFirstAtom } from "../../shell/account"
import { Leave } from "../../shell/Leave"

/** At the foot of the list while there is no computer: whose account it is. Whoever is signed out goes to the gate. */
export function NoComputer() {
  const { data: account } = useQuery(accountQuery)
  const setAddsFirst = useSetAtom(addsFirstAtom)
  const isOut = account === null
  useEffect(() => {
    if (isOut) setAddsFirst(false)
  }, [isOut, setAddsFirst])
  return (
    account && (
      <Leave
        email={account.email}
        className="z-1 col-start-1 row-start-4 mt-auto flex-none justify-center gap-1 px-3 pb-[max(8px,var(--stack-inset-bottom,0px))]"
      />
    )
  )
}
