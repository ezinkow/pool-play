function calculateBowlMaxPossiblePoints(standings, games, picks, now = new Date()) {
    const picksByUser = new Map();
    picks.forEach(pick => {
        const userId = String(pick.user_id);
        const userPicks = picksByUser.get(userId) || new Map();
        userPicks.set(String(pick.game_id), pick);
        picksByUser.set(userId, userPicks);
    });

    const nowTime = now.getTime();

    return standings.map(standing => {
        const userPicks = picksByUser.get(String(standing.user_id)) || new Map();
        const usedPoints = new Set();
        const gamePicks = [];
        const gamesNeedingPoints = [];

        games.forEach((game, index) => {
            const savedPick = userPicks.get(String(game.id)) || {};
            let pickedTeam = savedPick.picked_team;

            if (pickedTeam !== null && pickedTeam !== undefined && pickedTeam !== "") {
                const selectedTeam = String(pickedTeam).trim().toLowerCase();
                pickedTeam = [game.home_team, game.away_team].find(team => (
                    typeof team === "string" && team.trim().toLowerCase() === selectedTeam
                )) || null;
            }

            const confidencePoints = Number(savedPick.confidence_points);
            if (
                pickedTeam
                && Number.isInteger(confidencePoints)
                && confidencePoints >= 1
                && confidencePoints <= games.length
                && !usedPoints.has(confidencePoints)
            ) {
                usedPoints.add(confidencePoints);
                gamePicks.push({ game, pickedTeam, confidencePoints });
            } else {
                gamesNeedingPoints.push({ index, game, pickedTeam, confidencePoints: null });
                gamePicks.push(null);
            }
        });

        let nextPoints = 1;
        gamesNeedingPoints.forEach(gamePick => {
            while (nextPoints <= games.length && usedPoints.has(nextPoints)) {
                nextPoints++;
            }
            if (nextPoints <= games.length) {
                gamePick.confidencePoints = nextPoints;
                usedPoints.add(nextPoints);
                nextPoints++;
            }
        });

        let maxPossiblePoints = Number(standing.total_points) || 0;
        gamesNeedingPoints.forEach(gamePick => {
            gamePicks[gamePick.index] = gamePick;
        });

        gamePicks.forEach(gamePick => {
            if (
                !gamePick
                || (gamePick.game.winner !== null && gamePick.game.winner !== undefined)
            ) {
                return;
            }

            const kickoffTime = gamePick.game.game_date
                ? new Date(gamePick.game.game_date).getTime()
                : NaN;
            const pickStillOpen = !Number.isFinite(kickoffTime) || kickoffTime > nowTime;

            if (gamePick.pickedTeam || pickStillOpen) {
                maxPossiblePoints += Number(gamePick.confidencePoints) || 0;
            }
        });

        return { ...standing, max_possible_points: maxPossiblePoints };
    });
}

module.exports = calculateBowlMaxPossiblePoints;
