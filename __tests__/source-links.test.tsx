// Sources and Downloads link the street centerlines and Council Wards sources
// to City of Norman Open Data, opening in a new tab.
import { expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { cityLinks, openDataLabel } from "../src/config/cityLinks";
import { sources } from "../src/config/aboutPages";

jest.mock("../src/services/network", () => ({ openExternal: jest.fn() }));
jest.mock(
  "lucide-react-native",
  () =>
    new Proxy(
      {},
      { get: (_t, key) => (key === "__esModule" ? false : () => null) },
    ),
);

it("links each source to City of Norman Open Data", () => {
  const link = (id: string) => sources.find((s) => s.id === id)?.link;
  expect(link("centerlines")).toBe(
    "https://norman-gis-open-data-normanok.hub.arcgis.com/datasets/c49151dc955e46c8917c4b35f2759980/explore?location=35.235520%2C-97.396421%2C11",
  );
  expect(link("wards")).toBe(
    "https://norman-gis-open-data-normanok.hub.arcgis.com/datasets/6cc446cda3074f46a9bef86eb471160f_1/explore?location=35.218267%2C-97.393188%2C12",
  );
});

it("the link is tappable and opens the URL", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { SourceLink } = require("../src/components/SourceLink");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { openExternal } = require("../src/services/network");
  await render(<SourceLink url={cityLinks.centerlines} />);
  await fireEvent.press(screen.getByRole("link", { name: openDataLabel }));
  expect(openExternal).toHaveBeenCalledWith(cityLinks.centerlines);
});
