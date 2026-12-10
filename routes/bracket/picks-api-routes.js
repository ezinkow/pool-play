const {
    NcaabTourneyBracketEntries,
    NcaabTourneyBracketPicks,
    NcaaTourneyGames,
    Users,
} = require("../../models");

module.exports = function (app) {
    app.get("/api/ncaab_bracket/picks", async (req, res) => {
        try {
            let entry = await NcaabTourneyBracketEntries.findOne({ where: { entry_name: req.query.name } });
            if (!entry) {
                const user = await Users.findOne({ where: { name: req.query.name } });
                if (user) {
                    entry = await NcaabTourneyBracketEntries.findOne({ where: { user_id: user.id } });
                }
            }
            if (!entry) return res.status(404).json({ error: "User has not joined this pool" });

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
            res.status(500).json({ error: "Failed to load picks" });
        }
    });

    app.post("/api/ncaab_bracket/picks/bulk", async (req, res) => {
        try {
            const { picks } = req.body;
            if (!Array.isArray(picks)) return res.status(400).json({ error: "Picks must be an array" });

            const entry = await NcaabTourneyBracketEntries.findOne({ where: { user_id: req.user.id } });
            if (!entry) return res.status(403).json({ error: "Join the pool before submitting picks" });

            for (const pick of picks) {
                await NcaabTourneyBracketPicks.upsert({
                    user_id: entry.id,
                    game_id: pick.game_id,
                    pick: pick.pick,
                });
            }
            res.json({ success: true, count: picks.length });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to save picks" });
        }
    });
};
