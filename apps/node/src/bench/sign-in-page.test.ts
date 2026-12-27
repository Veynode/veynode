import { expect, test } from "bun:test";

import { signInPageIn } from "./sign-in-page";

const page = (output: string, cols = 80) => signInPageIn(output.replaceAll("\n", "\r\n"), cols);

test("the page of a sign-in and its code are found in what programs print", () => {
  expect(
    page(
      "! First copy your one-time code: \x1b[1m1A2B-3C4D\x1b[0m\nPress Enter to open https://github.com/login/device in your browser... ",
    ),
  ).toEqual({ url: "https://github.com/login/device", code: "1A2B-3C4D" });
  expect(
    page(
      "To sign in, use a web browser to open the page https://microsoft.com/devicelogin and enter the code ABCDEFGHJ to authenticate.\n",
    ),
  ).toEqual({ url: "https://microsoft.com/devicelogin", code: "ABCDEFGHJ" });
  expect(
    page(
      "open the following URL:\n\nhttps://device.sso.us-east-1.amazonaws.com/\n\nThen enter the code:\n\nWXYZ-ABCD\n",
    ),
  ).toEqual({ url: "https://device.sso.us-east-1.amazonaws.com/", code: "WXYZ-ABCD" });
  // Something before it speaks of a code too.
  expect(page("response_type=code at 8085\nYour code: 1A2B-3C4D\nOpen https://github.com/login/device\n")?.code).toBe(
    "1A2B-3C4D",
  );
  const google = `https://accounts.google.com/o/oauth2/auth?client_id=1&redirect_uri=http%3A%2F%2Flocalhost%3A8085%2F&scope=${"a".repeat(90)}`;
  expect(page(`Your browser has been opened to visit:\n\n    ${google}\n\n`)).toEqual({ url: google });
  for (const url of [
    "https://login.tailscale.com/a/1234567890ab",
    "https://www.npmjs.com/login?next=/login/cli/6d1f",
    "https://vercel.com/oauth/device?user_code=ABCD-EFGH",
    "https://dashboard.stripe.com/stripecli/confirm_auth?t=abc",
    "https://cli-auth.heroku.com/auth/cli/browser/6d1f",
  ])
    expect(page(`Go to ${url}.\n`)).toEqual({ url });
});

test("an address that a program broke at the edge is whole again", () => {
  const url = `https://claude.com/cai/oauth/authorize?code=true&state=${"x".repeat(60)}`;
  const broken = url.match(/.{1,40}/g)!.join("\n");
  expect(page(`Visit:\n${broken}\n\nPaste code here if prompted > `, 40)?.url).toBe(url);
});

test("other addresses are none, nor one that is far up", () => {
  for (const url of [
    "https://github.com/me/authors/pull/new/x",
    "https://docs.github.com/en/auth/setup",
    "https://example.com/docs/login",
    "https://example.com/?next=/login",
    "http://localhost:3000/login",
    "https://localhost:3000/login",
  ])
    expect(page(`See ${url}\n`)).toBeUndefined();
  expect(page(`https://github.com/login/device\n${"more\n".repeat(50)}`)).toBeUndefined();
});
