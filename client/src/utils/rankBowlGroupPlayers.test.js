import rankBowlGroupPlayers from "./rankBowlGroupPlayers";

it("ranks by bowl points, then overall points, and preserves tied ranks", () => {
  const players = [
    { user_name: "Charlie", bowlPointsEarned: 8, totalPoints: 12 },
    { user_name: "Bob", bowlPointsEarned: 10, totalPoints: 4 },
    { user_name: "Alice", bowlPointsEarned: 10, totalPoints: 4 },
    { user_name: "Dana", bowlPointsEarned: 10, totalPoints: 3 }
  ];

  expect(rankBowlGroupPlayers(players).map(({ user_name, rank }) => [user_name, rank])).toEqual([
    ["Alice", 1],
    ["Bob", 1],
    ["Dana", 3],
    ["Charlie", 4]
  ]);
});
