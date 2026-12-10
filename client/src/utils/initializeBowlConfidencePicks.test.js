import initializeBowlConfidencePicks from "./initializeBowlConfidencePicks";

it("assigns default confidence points in schedule order", () => {
  const result = initializeBowlConfidencePicks(
    [{ id: "game-1" }, { id: "game-2" }, { id: "game-3" }]
  );

  expect(Object.values(result).map(pick => pick.confidence_points)).toEqual([1, 2, 3]);
});

it("clears picks for teams no longer in a matchup and normalizes equivalent current names", () => {
  const result = initializeBowlConfidencePicks(
    [
      { id: "game-1", home_team: "Current Home", away_team: "Current Away" },
      { id: "game-2", home_team: "Home Team", away_team: "Away Team" }
    ],
    {
      "game-1": { picked_team: "Old Team", confidence_points: "1" },
      "game-2": { picked_team: " home team ", confidence_points: "2" }
    }
  );

  expect(result["game-1"]).toEqual({ picked_team: null, confidence_points: 1 });
  expect(result["game-2"]).toEqual({ picked_team: "Home Team", confidence_points: 2 });
});

it("reassigns saved ranks for unpicked games in schedule order", () => {
  const result = initializeBowlConfidencePicks(
    [{ id: "game-1" }, { id: "game-2" }, { id: "game-3" }],
    {
      "game-1": { confidence_points: 3 },
      "game-2": { confidence_points: 2 },
      "game-3": { confidence_points: 1 }
    }
  );

  expect(Object.values(result).map(pick => pick.confidence_points)).toEqual([1, 2, 3]);
});

it("preserves string confidence values and assigns an unused rank to unranked games", () => {
  const result = initializeBowlConfidencePicks(
    [
      { id: "game-1", away_team: "Away" },
      { id: "game-2", home_team: "Home" },
      { id: "game-3" }
    ],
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
    [
      { id: "game-1", away_team: "Away" },
      { id: "game-2", home_team: "Home" },
      { id: "game-3", away_team: "Other" }
    ],
    {
      "game-1": { picked_team: "Away", confidence_points: "2" },
      "game-2": { picked_team: "Home", confidence_points: 2 },
      "game-3": { picked_team: "Other", confidence_points: "99" }
    }
  );

  expect(Object.values(result).map(pick => pick.confidence_points)).toEqual([2, 1, 3]);
});
