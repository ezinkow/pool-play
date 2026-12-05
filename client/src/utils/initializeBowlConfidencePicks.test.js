import initializeBowlConfidencePicks from "./initializeBowlConfidencePicks";

it("preserves string confidence values and assigns an unused rank to unranked games", () => {
  const result = initializeBowlConfidencePicks(
    [{ id: "game-1" }, { id: "game-2" }, { id: "game-3" }],
    {
      "game-1": { picked_team: "Away", confidence_points: "3" },
      "game-2": { picked_team: "Home", confidence_points: "2" }
    }
  );

  expect(result).toEqual({
    "game-1": { picked_team: "Away", confidence_points: 3 },
    "game-2": { picked_team: "Home", confidence_points: 2 },
    "game-3": { confidence_points: 1 }
  });
});

it("replaces duplicate and out-of-range confidence values with unused ranks", () => {
  const result = initializeBowlConfidencePicks(
    [{ id: "game-1" }, { id: "game-2" }, { id: "game-3" }],
    {
      "game-1": { confidence_points: "2" },
      "game-2": { confidence_points: 2 },
      "game-3": { confidence_points: "99" }
    }
  );

  expect(Object.values(result).map(pick => pick.confidence_points)).toEqual([2, 3, 1]);
});
