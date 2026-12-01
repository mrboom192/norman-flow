// About Norman Flow: team cards with tappable email (mailto:) and phone
// (tel:), and no "Data" row.
import { expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import About from "../src/app/about/team";
import { team, telLink } from "../src/config/insightPages";

jest.mock("../src/store/storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));
jest.mock("expo-router", () => ({
  router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
  useFocusEffect: () => {},
}));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);

it("makes phone numbers dialable", () => {
  expect(telLink("(405) 555-0100")).toBe("tel:4055550100");
  expect(telLink("+1 405 555 0100")).toBe("tel:+14055550100");
});

it("lists the team with majors, tappable contacts and no Data row", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  {
    await render(<About />);
    for (const m of team.members) expect(screen.getByText(m.name)).toBeTruthy();
    expect(screen.queryByText("Data")).toBeNull();
    // Only the app version row; the credit line is centered.
    expect(screen.queryByText("Course")).toBeNull();
    expect(screen.getByText("App version")).toBeTruthy();
    expect(screen.getByText(/Built for the City of Norman/).props.style).toMatchObject({ textAlign: "center" });
    await fireEvent.press(screen.getByLabelText(/^Email Chloé Li/));
    await fireEvent.press(screen.getByLabelText(/^Call Chloé Li/));
    expect(open).toHaveBeenCalledWith("mailto:Halazxia@ou.edu");
    expect(open).toHaveBeenCalledWith("tel:4059673059");
    for (const m of team.members) {
      expect(screen.getByText(m.email)).toBeTruthy();
      expect(screen.getByText(m.phone)).toBeTruthy();
    }
    expect(screen.getByText("Majors: Accounting, Finance, MIS")).toBeTruthy();
    expect(screen.getByText("Minor: Economics")).toBeTruthy();
    expect(screen.getByText("Major: MIS")).toBeTruthy();
  }
});
