export default function rankBowlGroupPlayers(players) {
  const sorted = [...players].sort((a, b) =>
    b.bowlPointsEarned - a.bowlPointsEarned
    || b.totalPoints - a.totalPoints
    || a.user_name.localeCompare(b.user_name)
  );

  let currentRank = 1;
  let previousBowlPoints;
  let previousTotalPoints;

  return sorted.map((player, index) => {
    if (
      index === 0
      || player.bowlPointsEarned !== previousBowlPoints
      || player.totalPoints !== previousTotalPoints
    ) {
      currentRank = index + 1;
    }
    previousBowlPoints = player.bowlPointsEarned;
    previousTotalPoints = player.totalPoints;
    return { ...player, rank: currentRank };
  });
}
