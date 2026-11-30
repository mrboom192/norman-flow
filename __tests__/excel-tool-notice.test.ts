import { expect, it } from "@jest/globals";
import { isPhoneOrTabletEnv } from "../src/services/deviceKind";

const ua = {
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
  ipadDesktop:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
  android:
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
  windows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
};

it("treats iPhones, iPads (even in desktop mode) and Android as phones or tablets", () => {
  expect(isPhoneOrTabletEnv({ userAgent: ua.iphone })).toBe(true);
  expect(
    isPhoneOrTabletEnv({
      userAgent: ua.ipadDesktop,
      platform: "MacIntel",
      maxTouchPoints: 5,
    }),
  ).toBe(true);
  expect(isPhoneOrTabletEnv({ userAgent: ua.android })).toBe(true);
});

it("treats Windows and Mac computers as computers", () => {
  expect(isPhoneOrTabletEnv({ userAgent: ua.windows })).toBe(false);
  expect(
    isPhoneOrTabletEnv({
      userAgent: ua.ipadDesktop,
      platform: "MacIntel",
      maxTouchPoints: 0,
    }),
  ).toBe(false);
});
