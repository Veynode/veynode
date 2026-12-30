import { expect, test } from "bun:test";
import { browserSwipesBack } from "./browser";

const IPHONE = {
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Version/27.0 Mobile/15E148 Safari/604.1",
  platform: "iPhone",
  maxTouchPoints: 5,
};
const IPAD = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 5 };
const ANDROID = { userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/140.0", platform: "Linux", maxTouchPoints: 5 };

test("a tab on iOS swipes back by itself, once there is something to go back to", () => {
  expect(browserSwipesBack(IPHONE, 2)).toBe(true);
  expect(browserSwipesBack(IPAD, 2)).toBe(true);
  expect(browserSwipesBack(IPHONE, 1)).toBe(false); // a deep link in a new tab
});

test("on Android the swipe is the system's, whatever there is to go back to", () => {
  expect(browserSwipesBack(ANDROID, 2)).toBe(true);
  expect(browserSwipesBack(ANDROID, 1)).toBe(true);
  // A large tablet, which asks for the site of a computer, and a computer.
  const tablet = {
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0",
    platform: "Linux armv81",
    maxTouchPoints: 5,
  };
  expect(browserSwipesBack(tablet, 2)).toBe(true);
  expect(browserSwipesBack({ ...tablet, platform: "Linux x86_64" }, 2)).toBe(false);
});

test("an app on the home screen and other systems leave the swipe to the page", () => {
  expect(browserSwipesBack({ ...IPHONE, standalone: true }, 2)).toBe(false);
  expect(browserSwipesBack({ ...IPAD, maxTouchPoints: 0 }, 2)).toBe(false); // a Mac
});
