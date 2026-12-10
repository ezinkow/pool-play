const { Users, NcaabChampWeekPickemPicks, NcaabChampWeekGames } = require("../../models");

module.exports = function (app) {
    app.get("/api/ncaab_champweek_pickem/standings", async (req, res) => {
        try {
            const [users, picks, games] = await Promise.all([
                Users.findAll({ attributes: ["id", "name"] }),
                NcaabChampWeekPickemPicks.findAll(),
                NcaabChampWeekGames.findAll(),
            ]);
            const gamesById = Object.fromEntries(games.map(game => [game.id, game]));
            const picksByName = new Map();
            for (const pick of picks) {
                if (!picksByName.has(pick.name)) picksByName.set(pick.name, []);
                picksByName.get(pick.name).push(pick);
            }

            const standings = users.map(user => {
                let points = 0;
                let correct = 0;
                let missed = 0;

                for (const pick of picksByName.get(user.name) || []) {
                    const game = gamesById[pick.game_id];
                    if (!game?.winner || pick.pick !== game.winner) continue;

                    if (pick.missed_pick_flag) {
                        points += 0.5;
                        missed += 1;
                    } else {
                        points += 1;
                        correct += 1;
                    }
                }

                return {
                    user_id: user.id,
                    name: user.name,
                    points,
                    correct,
                    missed,
                    total_correct: correct + missed,
                };
            });

            standings.sort((a, b) => b.points - a.points);
            res.json(standings);
        } catch (err) {
            console.error("Standings error:", err);
            res.status(500).json({ error: "Failed to fetch standings" });
        }
    });
};
