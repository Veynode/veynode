import { useQuery } from "@tanstack/react-query"
import { currentGateway, type Device, GATEWAY, type MyAccount } from "@veynode/protocol"
import { Button, Sticker, SwitchAction, dateOf, toast } from "@veynode/ui"
import { useAtom } from "jotai"
import {
  GlobeIcon,
  KeyRoundIcon,
  LockIcon,
  LogOutIcon,
  PlusIcon,
  SmartphoneIcon,
  Trash2Icon,
  UnlinkIcon,
  UserIcon,
} from "lucide-react"
import { useEffect } from "react"

import { HOSTED } from "../../data/hosted"
import { connected } from "../../data/mailed-link"
import { useNodes } from "../../data/node"
import { PROVIDERS } from "../../data/social"
import { hasProviders, wordsFor } from "../../data/to-provider"
import { useAppNavigator } from "../../navigation"
import { ONLY_CONTROLLED } from "../../shell/account"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { ProviderMark } from "../../shell/ProviderMark"
import { InAccount, useAccountChange } from "./InAccount"
import { addPasskeyQuery, providersQuery } from "./queries"
import { Row, RowActions, Rows, Section } from "./Rows"

/** The person's account and where they are signed in, or the way in. */
export const AccountView = () => (
  <InAccount>{(account) => (account.controlled ? <Controlled {...account} /> : <SignedIn {...account} />)}</InAccount>
)

const gatewayOf = (gateway: string) => currentGateway(gateway) !== GATEWAY && gateway.replace(/^https?:\/\//, "")

/** What is left on a computer that is only controlled: the rest needs a device that may use the others. */
function Controlled({ email, gateway }: MyAccount) {
  const navigator = useAppNavigator()
  return (
    <div className="flex flex-col gap-1.5">
      <Rows>
        <Row icon={<UserIcon />} name={email} detail={gatewayOf(gateway)}>
          <RowActions
            of={email}
            actions={[{ name: "Sign out", icon: <LogOutIcon />, onClick: () => navigator.openOverlay("sign-out") }]}
          />
        </Row>
      </Rows>
      <p className="px-3 text-sm text-muted-foreground">
        This computer is only controlled: your other devices use it, and it can use none of them. Change the account on
        one of those.
      </p>
    </div>
  )
}

function SignedIn({ email, gateway, devices, here, passkeys, passwordOff }: MyAccount) {
  const navigator = useAppNavigator()
  const leaving = useAccountChange("account/sign_out")
  const leave = () => {
    // A computer leaves the account with it, and a browser only signs in again.
    if (!HOSTED) return navigator.openOverlay("sign-out")
    leaving.mutate({})
    // The gate takes the place of every page, and whoever signs in there again begins with the chats. Not once it is
    // done: that waits for the gateway, and they may be in again by then.
    navigator.reset("/")
  }
  return (
    <div className="flex flex-col gap-5">
      <Rows>
        <Row icon={<UserIcon />} name={email} detail={gatewayOf(gateway)}>
          <RowActions
            of={email}
            actions={[
              {
                name: passwordOff ? "Set a password" : "Change password",
                icon: <LockIcon />,
                onClick: () => navigator.openOverlay("password"),
              },
              {
                name: "New recovery code",
                icon: <KeyRoundIcon />,
                onClick: () => navigator.openOverlay("recovery-code"),
              },
              { name: "Sign out", icon: <LogOutIcon />, onClick: leave },
              {
                name: "Delete account",
                icon: <Trash2Icon />,
                destructive: true,
                onClick: () => navigator.openOverlay("delete-account"),
              },
            ]}
          />
        </Row>
        {passwordOff !== undefined && (
          <SwitchAction
            name="Sign in with a password"
            detail={passwordOff && "Your recovery code is in its place"}
            checked={!passwordOff}
            // Both ask for something first, and the switch turns once that is done.
            onChange={(on) => navigator.openOverlay(on ? "password" : "password-off")}
          />
        )}
      </Rows>
      <Section
        name="Devices"
        action={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Add your phone"
            title="Add your phone"
            onClick={() => navigator.openOverlay("phone")}
          >
            <SmartphoneIcon />
          </Button>
        }
      >
        <Rows>
          {devices.map((device) => (
            <DeviceRow key={device.id} device={device} isThis={device.id === here} />
          ))}
        </Rows>
      </Section>
      <Providers />
      <Passkeys passkeys={passkeys} />
    </div>
  )
}

function DeviceRow({ device, isThis }: { device: Device; isThis: boolean }) {
  const { places } = useNodes()
  const navigator = useAppNavigator()
  const isBrowser = device.kind === "browser"
  // As it is called and looks elsewhere.
  const place = places.find(({ id }) => id === (isThis ? undefined : device.id))
  const name = place?.name ?? device.name
  return (
    <Row
      icon={
        place ? (
          <ComputerIcon place={place} size="row" />
        ) : isBrowser ? (
          <GlobeIcon />
        ) : (
          <Sticker kind="monitor" size="row" />
        )
      }
      name={name}
      detail={[
        isThis && isBrowser ? "This browser" : place?.isHere ? "This computer" : `Last seen ${dayOf(device.seen)}`,
        ...(device.controlled ? [ONLY_CONTROLLED] : []),
      ].join(" · ")}
    >
      {!isThis && (
        <RowActions
          of={name}
          actions={[
            {
              name: "Remove",
              icon: <Trash2Icon />,
              destructive: true,
              onClick: () => navigator.openOverlay("remove-device", { param: device.id }),
            },
          ]}
        />
      )}
    </Row>
  )
}

/** Google and GitHub, for whoever has a password too. They are connected on a page of the gateway, and let go of anywhere. */
function Providers() {
  const navigator = useAppNavigator()
  const { data: linked } = useQuery(providersQuery)
  const [back, setBack] = useAtom(connected)
  useEffect(() => {
    if (!back) return
    setBack(undefined)
    if (back.problem !== undefined) toast.error(`${back.name} is not connected`, { detail: wordsFor(back.problem) })
  }, [back, setBack])
  const shown = PROVIDERS.filter(({ id }) => hasProviders() || linked?.includes(id))
  if (!linked || shown.length === 0) return null
  return (
    <Section name="Other ways to sign in">
      <Rows>
        {shown.map(({ id, name }) => {
          const isLinked = linked.includes(id)
          return (
            <Row key={id} icon={<ProviderMark of={id} />} name={name} detail={isLinked ? "Connected" : "Not connected"}>
              {isLinked ? (
                <RowActions
                  of={name}
                  actions={[
                    {
                      name: "Disconnect",
                      icon: <UnlinkIcon />,
                      destructive: true,
                      onClick: () => navigator.openOverlay("disconnect-provider", { param: id }),
                    },
                  ]}
                />
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Connect ${name}`}
                  onClick={() => navigator.openOverlay("connect-provider", { param: id })}
                >
                  Connect
                </Button>
              )}
            </Row>
          )
        })}
      </Rows>
    </Section>
  )
}

function Passkeys({ passkeys }: Pick<MyAccount, "passkeys">) {
  const navigator = useAppNavigator()
  const canAdd = !!useQuery(addPasskeyQuery).data
  if (!canAdd && passkeys.length === 0) return null
  return (
    <Section
      name="Passkeys"
      action={
        canAdd && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Add a passkey"
            title="Add a passkey"
            onClick={() => navigator.openOverlay("passkey")}
          >
            <PlusIcon />
          </Button>
        )
      }
    >
      {passkeys.length === 0 ? (
        <p className="px-3 text-sm text-muted-foreground">No passkeys</p>
      ) : (
        <Rows>
          {passkeys.map(({ id, name, made }) => (
            <Row key={id} icon={<KeyRoundIcon />} name={name} detail={`Added ${dayOf(made)}`}>
              <RowActions
                of={name}
                actions={[
                  {
                    name: "Remove",
                    icon: <Trash2Icon />,
                    destructive: true,
                    onClick: () => navigator.openOverlay("remove-passkey", { param: id }),
                  },
                ]}
              />
            </Row>
          ))}
        </Rows>
      )}
    </Section>
  )
}

const dayOf = (at: number) => (dateOf(at) === dateOf(Date.now()) ? "today" : dateOf(at))
