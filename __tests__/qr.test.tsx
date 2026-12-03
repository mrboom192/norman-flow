// The presentation QR (/qr and the pop-up on /landing): generated in the app
// from the landing link (medium error correction, white quiet zone), and
// kept out of the Menu, search, tours, the chatbot and search engines.
import { expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import QRCode from "qrcode";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Landing from "../src/app/landing";
import QrPage from "../src/app/qr";
import { qrPath, quietZone } from "../src/components/QrCode";
import { qrPopupSize } from "../src/components/QrPopup";
import { landingUrl, landingUrlText, qrPrompt } from "../src/config/qr";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useFocusEffect: () => {}, router: { replace: jest.fn(), push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock("expo-router/head", () => ({ __esModule: true, default: () => null }));
jest.mock("lucide-react-native", () => new Proxy({}, { get: () => () => null }));
jest.mock("../src/services/download", () => ({ download: jest.fn() }));
jest.mock("../src/services/landingBase", () => ({ loadLandingBase: async () => [] }));
(globalThis as { window?: unknown }).window ??= globalThis;

const root = join(__dirname, "..");
const wrap = (el: React.ReactElement) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 1280, height: 800 },
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
    }}
  >
    {el}
  </SafeAreaProvider>
);

it("encodes exactly the landing link, medium error correction, with a quiet zone", () => {
  expect(landingUrl).toBe("https://normanflow.netlify.app/landing");
  const qr = QRCode.create(landingUrl, { errorCorrectionLevel: "M" });
  expect(qr.errorCorrectionLevel.bit).toBe(0); // M (L=1, M=0, Q=3, H=2)
  const { d, size, modules } = qrPath(landingUrl);
  expect(modules).toBe(qr.modules.size);
  expect(size).toBe(modules + 2 * quietZone);
  // Every dark module is drawn, and nothing in the quiet zone.
  const dark = [...qr.modules.data].filter(Boolean).length;
  expect(d.match(/M/g)).toHaveLength(dark);
  for (const [, x, y] of d.matchAll(/M(\d+) (\d+)/g)) {
    expect(Number(x)).toBeGreaterThanOrEqual(quietZone);
    expect(Number(y)).toBeLessThan(size - quietZone);
  }
});

it("shows /qr with the prompt, the link and an Open landing page button", async () => {
  await render(wrap(<QrPage />));
  expect(screen.getByText(qrPrompt)).toBeTruthy();
  expect(screen.getByText(landingUrlText)).toBeTruthy();
  // At least 60% of the screen height.
  expect(screen.getByTestId("qr-code").props.width).toBeGreaterThanOrEqual(800 * 0.6);
  await act(async () => fireEvent.press(screen.getByTestId("qr-open-landing")));
  expect(mockPush).toHaveBeenCalledWith("/landing");
});

it("the landing header's QR button shows only the QR code, and closes without navigating", async () => {
  mockPush.mockClear();
  await render(wrap(<Landing />));
  await act(async () => new Promise((r) => setTimeout(r, 10)));
  expect(screen.queryByTestId("landing-qr-popup")).toBeNull();
  const open = async () => {
    await act(async () => fireEvent.press(screen.getByLabelText("Show QR code for this page")));
    expect(screen.getByTestId("landing-qr-popup")).toBeTruthy();
  };
  await open();
  // Only the code: no title, prompt, link or buttons besides the X.
  expect(screen.queryByText("Share this page")).toBeNull();
  expect(screen.queryByText(qrPrompt)).toBeNull();
  expect(screen.queryByText(landingUrlText)).toBeNull();
  expect(screen.queryByTestId("qr-open-landing")).toBeNull();
  const code = screen.getByTestId("landing-qr-code");
  expect(code.props.width).toBeGreaterThanOrEqual(160);
  // The X, a tap outside and Esc each close it; nothing navigates.
  await act(async () => fireEvent.press(screen.getByTestId("landing-qr-close")));
  expect(screen.queryByTestId("landing-qr-popup")).toBeNull();
  await open();
  await act(async () => fireEvent.press(screen.getByTestId("landing-qr-backdrop", { includeHiddenElements: true })));
  expect(screen.queryByTestId("landing-qr-popup")).toBeNull();
  await open();
  expect(mockPush).not.toHaveBeenCalled();
});

it("sizes the pop-up QR at 300 on phones and 360 on desktop, black on white with a quiet zone", () => {
  expect(qrPopupSize(390, false)).toBe(300);
  expect(qrPopupSize(1440, true)).toBe(360);
  expect(qrPopupSize(320, false)).toBe(248);
  const src = readFileSync(join(root, "src/components/QrPopup.tsx"), "utf8");
  expect(src).toMatch(/color="#000000"/);
  expect(src).toMatch(/text=\{landingUrl\}/);
  expect(src).not.toMatch(/router|Link|href/);
  expect(quietZone).toBeGreaterThanOrEqual(4);
});

it("is not in the Menu, search, tours or chatbot, and tells search engines not to index it", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx|json)$/.test(f)) files.push(p);
    }
  };
  walk(join(root, "src"));
  walk(join(root, "proxy/src"));
  const allowed = ["src/app/qr.tsx", "src/app/_layout.tsx", "src/config/qr.ts", "src/services/launch.ts"];
  for (const f of files) {
    if (allowed.some((a) => f.endsWith(a))) continue;
    const text = readFileSync(f, "utf8");
    expect([f, /["'`(]\/qr\b/.test(text)]).toEqual([f, false]);
    expect([f, text.includes(qrPrompt) && !f.endsWith("config/qr.ts")]).toEqual([f, false]);
  }
  expect(readFileSync(join(root, "src/app/qr.tsx"), "utf8")).toMatch(/name="robots" content="noindex/);
  expect(readFileSync(join(root, "public/_headers"), "utf8")).toMatch(/\/qr\n\s+X-Robots-Tag: noindex/);
});
