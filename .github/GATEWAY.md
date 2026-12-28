# What a gateway can do to you

Your devices meet at a gateway: ours at app.veynode.com, or one of your own. This page says what it could do if whoever runs it, or broke into it, turned against you, and how you can check that yourself.

**It cannot read what your devices say to each other, and cannot use your computers.** It has neither the keys for it nor a way to get them. The tests below attack the real program to show that, and run on every push.

**That holds for the Veynode on your computers. A page that you open from a gateway is code from that gateway**, and [a browser runs whatever it gets](#what-this-does-not-show). So this has limits, and they are listed here too.

## Check it yourself

```bash
git clone https://github.com/Veynode/veynode && cd veynode && bun install
bun run test apps/node/src/main/hostile-gateway.test.ts
```

It takes some seconds and needs no account and no network. [The test](../apps/node/src/main/hostile-gateway.test.ts) starts a real gateway, two real computers and a phone (what the web app has of the account and the connection, without a browser around it), and stands in front of the gateway, where it sees and can change every byte. A person makes an account there, adds a computer by a link and a phone by a scan, and from the phone talks to an agent and reads a file.

GitHub runs the same on each push: [Check](https://github.com/Veynode/veynode/actions/workflows/check.yml).

## What it shows

| A gateway that turned against you | What comes of it | Test |
| --- | --- | --- |
| Reads all it gets, its database and its log | No prompt, answer, file, folder, name of a device, password, recovery code, login code or private key is in it: not as it is, nor in hex, base64 or UTF-16, nor packed | `gets, keeps and logs nothing` |
| Tries all that it ever got as a key, also its half of your password | It opens no copy of the account's root key | `opens a copy of the root key` |
| Changes, leaves out, repeats or swaps what a device sends, adds something, or plays a whole call again | The computer does nothing of it, and the call ends | `does nothing on a computer` |
| Puts a device of its own into your list, or takes one out | Your devices do not take it: the root key did not sign that | `neither come in as a device` |
| Calls your computer as itself or under the name of your phone, or answers your phone as if it were your computer | Refused, before anything is said | the same |
| Tells your computer to do something | Nothing. It hears only that somebody calls, and which devices there are | `nothing that the gateway tells it to` |
| Hands `vn login` a code for an account of its own, under your email address | Refused | `vn login takes no login code` |
| Takes the place of the phone that scans, or of the computer it scanned | Refused at both ends | `neither the place of a phone` |
| Writes a command into the line that you paste into a terminal | You get an error and no line | `the line that the person pastes` |

A test that finds nothing may just look badly. So this one also looks for what the gateway does know, and finds it, and finds each of the secrets once it is written down in any of those ways. And we broke the program on purpose, one thing at a time, to see that a test fails:

| What we took out | Noticed |
| --- | --- |
| The encryption of what is said | yes |
| The encryption of the devices' names | yes |
| That the gateway gets only half of what the password makes | yes |
| That this half opens nothing | yes |
| The look at who answers a call | yes |
| The look at who calls, by the list and by the signature | yes, both |
| The look at the certificates, and at the list of the removed | yes, both |
| The secret in the link and in the scan | yes |
| The look at a login code before it is shown | yes |

How the keys are made and what each is for: [packages/crypto](../packages/crypto/README.md). What a gateway answers, keeps and logs: [packages/relay](../packages/relay/README.md).

## What we found while looking

Up to 0.2.5 a gateway that turned against you could get in, in three ways. It took whoever runs the gateway, or somebody who broke into it.

- **`vn login` with the page.** The gateway knew the key that the login code is sealed for, and could seal one for an account of its own. The terminal then asked "Add this computer to you@example.com's account?", with your address, as the gateway says it. With a yes the computer was in theirs.
- **Letting a phone in by a scan.** It could put its own key in place of the phone's. Only the short code gave it away, if you compared it. With Let in it had the root key of your account.
- **The line to add a computer.** A gateway may make the login code itself, and what it answered went into that line as it was. It could have been a command, for you to paste into a terminal.

Since 0.2.6 the link and the scan carry a secret after the `#`, which no browser sends to a server. What is handed over is sealed with it, so it is from the one who had the link in front of them. And a login code has to look like one. A computer keeps itself at the newest version unless you turned that off: `vn status` says which one it has, and whose account it is in.

## What this does not show

- **A page from a gateway is code from that gateway.** Whoever serves app.veynode.com could serve another page, one that takes your password or uses your computers from your browser. No website can rule that out. The same goes for the install scripts there, and for the frame that an App runs in on such a page. What helps:
  - On your computer, the page that `vn` opens and `vn desktop` come with the program, and not from a gateway.
  - [A gateway of your own](https://veynode.com/self-hosting) serves its own page.
  - You can check that the page is the one in this repository, [as below](#is-what-you-get-the-source-that-is-here).
- **A password that can be guessed.** The gateway has something to try guesses on. Each takes 64 MB of memory and a good part of a second (Argon2id), and passwords that many people use are refused. That does not save a weak one. Take a long one from a password manager.
- **A device that you removed, together with the gateway.** A gateway can keep the removal from your other devices. They would go on letting that one in until they hear of it. A computer had the root key as well. If one was stolen and you do not trust the gateway, start over with a new key: choose a new password by mail, and then Start over in place of the recovery code.
- **What the gateway does know**: your email address, network addresses, which devices there are and what your passkeys are called, when they connect, and how long each message is and when it goes. In a terminal that is also the rhythm of your typing.
- **What it can always do**: keep your devices apart, sign them out, say wrongly who is online, or give one of your devices the name of another.
- **The program itself.** `vn` is from npm, and updates from there and not from the gateway. npm shows from [which commit it was built](../RELEASES.md#where-a-version-comes-from).
- **An audit.** We attacked this ourselves, and nobody independent has yet. If you find a way that is not here, [tell us](SECURITY.md).

## Is what you get the source that is here?

A test of this source says nothing if you get something else. So [gateway-proof](https://github.com/Veynode/gateway-proof) looks each day, from outside, at what everybody gets, and writes down what it found, also when that is bad:

- which commit the newest version on npm was built from, by its signed provenance,
- whether that commit passes the tests above,
- whether every file at app.veynode.com is the one that its source builds, but for the time of the build that each page has in it.

You can run it on your own computer, and need not take our word or GitHub's. It is what one computer got at one time, though. A server can answer others otherwise, so it counts more the more people look.
