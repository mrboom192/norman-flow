import { expect, it, jest } from "@jest/globals";
import { displayRoad, prettifyRoadNames } from "../src/analysis/roads";

it("shows road names in title case with directions and SH-9 in capitals", () => {
  expect(displayRoad("12TH AVE NE/SE")).toBe("12th Ave NE/SE");
  expect(displayRoad("24TH AVE NW/SW")).toBe("24th Ave NW/SW");
  expect(displayRoad("STATE HWY 9 HWY")).toBe("SH-9");
  expect(displayRoad("N INTERSTATE DR")).toBe("N Interstate Dr");
  expect(displayRoad("MCGEE DR")).toBe("McGee Dr");
  expect(displayRoad("ALAMEDA ST / CLASSEN BLVD")).toBe(
    "Alameda St / Classen Blvd",
  );
  expect(displayRoad("72ND AVE NE/SE / ALAMEDA DR")).toBe(
    "72nd Ave NE/SE / Alameda Dr",
  );
  expect(displayRoad("End of road")).toBe("End of road");
  expect(displayRoad(undefined)).toBe("");
});

it("rewrites all-caps road names inside chat answers", () => {
  expect(
    prettifyRoadNames(
      "CLASSEN BLVD, segment 3 (STATE HWY 9 HWY to 12TH AVE NE/SE) has 385 collisions. V/C and LOS E stay as they are.",
      ["CLASSEN BLVD", "STATE HWY 9 HWY", "12TH AVE NE/SE"],
    ),
  ).toBe(
    "Classen Blvd, segment 3 (SH-9 to 12th Ave NE/SE) has 385 collisions. V/C and LOS E stay as they are.",
  );
});

it("finds ranks shared by two or more segments without changing them", () => {
  const { tiedRanks } = jest.requireActual<
    typeof import("../src/analysis/rankings")
  >("../src/analysis/rankings");
  const row = (id: string, combinedRank: number, vcRank: number) =>
    ({ id, combinedRank, vcRank, collisionRank: vcRank }) as never;
  const lists = {
    combined: [row("A", 1, 1), row("B", 1, 2), row("C", 3, 3)],
    vc: [row("A", 1, 1), row("B", 1, 2), row("C", 3, 3)],
    collisions: [row("A", 1, 1), row("B", 1, 2), row("C", 3, 3)],
  };
  const ties = tiedRanks(lists);
  expect([...ties.combined]).toEqual([1]);
  expect([...ties.vc]).toEqual([]);
  expect(
    lists.combined.map((r: { combinedRank: number }) => r.combinedRank),
  ).toEqual([1, 1, 3]);
});
