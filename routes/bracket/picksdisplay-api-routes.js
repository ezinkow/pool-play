const {
    NcaabTourneyBracketEntries,
    NcaabTourneyBracketPicks,
    NcaaTourneyGames,
    Users,
} = require("../../models");

module.exports = function (app) {
    app.get("/api/ncaab_bracket/picks/display", async (req, res) => {
        try {
            let entry = await NcaabTourneyBracketEntries.findOne({ where: { entry_name: req.query.name } });
            if (!entry) {
                const user = await Users.findOne({ where: { name: req.query.name } });
                if (user) {
                    entry = await NcaabTourneyBracketEntries.findOne({ where: { user_id: user.id } });
                }
            }
            if (!entry) return res.json([]);

            const picks = await NcaabTourneyBracketPicks.findAll({
                where: { user_id: entry.id },
                include: [{
                    model: NcaaTourneyGames,
                    attributes: [
                        "id", "round", "round_label", "round_points",
                        "region", "bracket_slot", "status", "winner",
                        "home_team", "home_seed", "home_logo",
                        "away_team", "away_seed", "away_logo",
                        "home_score", "away_score", "game_clock"
                    ]
                }]
            });
            res.json(picks);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load picks display" });
        }
    });

    app.get("/api/ncaab_bracket/picks/all", async (req, res) => {
        try {
            const [entries, picks] = await Promise.all([
                NcaabTourneyBracketEntries.findAll({ attributes: ["id", "entry_name"] }),
                NcaabTourneyBracketPicks.findAll({ attributes: ["user_id", "game_id", "pick"] }),
            ]);
            const entryNames = Object.fromEntries(entries.map(entry => [entry.id, entry.entry_name]));
            res.json(picks.map(pick => ({
                game_id: pick.game_id,
                pick: pick.pick,
                name: entryNames[pick.user_id],
            })).filter(pick => pick.name));
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load all bracket picks" });
        }
    });
};
