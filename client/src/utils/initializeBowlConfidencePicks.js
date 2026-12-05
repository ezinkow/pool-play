export default function initializeBowlConfidencePicks(games, existingPicks = {}) {
  const initializedPicks = { ...existingPicks };
  const usedPoints = new Set();
  const gamesNeedingPoints = [];

  games.forEach(game => {
    const gameId = String(game.id);
    const pick = { ...(initializedPicks[gameId] || {}) };
    const points = Number(pick.confidence_points);

    if (Number.isInteger(points) && points >= 1 && points <= games.length && !usedPoints.has(points)) {
      pick.confidence_points = points;
      usedPoints.add(points);
    } else {
      delete pick.confidence_points;
      gamesNeedingPoints.push(gameId);
    }

    initializedPicks[gameId] = pick;
  });

  let nextPoints = games.length;
  gamesNeedingPoints.forEach(gameId => {
    while (nextPoints > 0 && usedPoints.has(nextPoints)) {
      nextPoints--;
    }
    if (nextPoints > 0) {
      initializedPicks[gameId].confidence_points = nextPoints;
      usedPoints.add(nextPoints);
      nextPoints--;
    }
  });

  return initializedPicks;
}
