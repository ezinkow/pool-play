const {
    NcaabTourneyPickemEntries,
    NcaabTourneyPickemPicks,
    NcaabTourneyGames,
} = require("../../models");

module.exports = function (app) {
    app.get("/api/ncaab_tourney_pickem/standings", async (req, res) => {
        try {
            const [entries, games] = await Promise.all([
                NcaabTourneyPickemEntries.findAll({ attributes: ["id", "user_id", "entry_name"] }),
                NcaabTourneyGames.findAll(),
            ]);
            const gameMap = Object.fromEntries(games.map(game => [game.id, game]));
            const standings = [];

            for (const entry of entries) {
                const picks = await NcaabTourneyPickemPicks.findAll({ where: { user_id: entry.id } });
                let points = 0;
                let correct = 0;
                let missed = 0;

                for (const pick of picks) {
                    const game = gameMap[pick.game_id];
                    if (!game?.winner || pick.pick !== game.winner) continue;

                    const roundPoints = game.round_points || 1;
                    if (pick.missed_pick_flag) {
                        points += roundPoints * 0.5;
                        missed += 1;
                    } else {
                        points += roundPoints;
                        correct += 1;
                    }
                }

                standings.push({
                    user_id: entry.user_id,
                    entry_id: entry.id,
                    name: entry.entry_name,
                    points,
                    correct,
                    missed,
                });
            }

            standings.sort((a, b) => b.points - a.points || b.correct - a.correct);
            res.json(standings);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load standings" });
        }
    });
};
