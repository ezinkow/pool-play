const {
    NcaabTourneyBracketEntries,
    NcaabTourneyBracketPicks,
    NcaaTourneyGames,
} = require("../../models");

module.exports = function (app) {
    app.get("/api/ncaab_bracket/standings", async (req, res) => {
        try {
            const [entries, games] = await Promise.all([
                NcaabTourneyBracketEntries.findAll({ attributes: ["id", "entry_name"] }),
                NcaaTourneyGames.findAll(),
            ]);
            const gameMap = Object.fromEntries(games.map(game => [game.id, game]));
            const championship = games.find(game => game.round === 6);
            const standings = [];

            for (const entry of entries) {
                const picks = await NcaabTourneyBracketPicks.findAll({ where: { user_id: entry.id } });
                let points = 0;
                let correct = 0;
                let predictedWinner = null;

                for (const pick of picks) {
                    const game = gameMap[pick.game_id];
                    if (!game) continue;
                    if (championship && pick.game_id === championship.id) predictedWinner = pick.pick;
                    if (game.status !== "STATUS_FINAL" || !game.winner || pick.pick !== game.winner) continue;

                    const roundPoints = game.round_points || game.round || 1;
                    const winningSeed = game.winner === game.home_team ? game.home_seed : game.away_seed;
                    points += roundPoints + (winningSeed || 0);
                    correct += 1;
                }

                standings.push({ name: entry.entry_name, points, correct, predictedWinner });
            }

            standings.sort((a, b) => b.points - a.points || b.correct - a.correct);
            res.json(standings);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load standings" });
        }
    });
};
