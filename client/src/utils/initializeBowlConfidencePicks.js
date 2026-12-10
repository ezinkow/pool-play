export default function initializeBowlConfidencePicks(games, existingPicks = {}) {
  const initializedPicks = { ...existingPicks };
  const usedPoints = new Set();
  const gamesNeedingPoints = [];

  games.forEach(game => {
    const gameId = String(game.id);
    const pick = { ...(initializedPicks[gameId] || {}) };
    if (pick.picked_team !== null && pick.picked_team !== undefined && pick.picked_team !== "") {
      const selectedTeam = String(pick.picked_team).trim().toLowerCase();
      const currentTeam = [game.home_team, game.away_team].find(team => (
        typeof team === "string" && team.trim().toLowerCase() === selectedTeam
      ));
      pick.picked_team = currentTeam || null;
    }

    const points = Number(pick.confidence_points);

    if (pick.picked_team && Number.isInteger(points) && points >= 1 && points <= games.length && !usedPoints.has(points)) {
      pick.confidence_points = points;
      usedPoints.add(points);
    } else {
      delete pick.confidence_points;
      gamesNeedingPoints.push(gameId);
    }

    initializedPicks[gameId] = pick;
  });

  let nextPoints = 1;
  gamesNeedingPoints.forEach(gameId => {
    while (nextPoints <= games.length && usedPoints.has(nextPoints)) {
      nextPoints++;
    }
    if (nextPoints <= games.length) {
      initializedPicks[gameId].confidence_points = nextPoints;
      usedPoints.add(nextPoints);
      nextPoints++;
    }
  });

  return initializedPicks;
}
