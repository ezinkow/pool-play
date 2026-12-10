const {
    NcaabTourneyPickemEntries,
    NcaabTourneyPickemPicks,
    NcaabTourneyGames,
} = require("../../models");

module.exports = function (app) {
    app.get("/api/ncaab_tourney_pickem/picks/display", async (req, res) => {
        try {
            const entry = await NcaabTourneyPickemEntries.findOne({
                where: { entry_name: req.query.name },
            });
            if (!entry) return res.status(404).json({ error: "Entry not found" });

            const picks = await NcaabTourneyPickemPicks.findAll({
                where: { user_id: entry.id },
                include: [{
                    model: NcaabTourneyGames,
                    attributes: [
                        "id", "game_date", "home_team", "away_team",
                        "home_logo", "away_logo", "favorite", "underdog",
                        "fav_logo", "dog_logo", "line", "winner",
                        "status", "game_clock", "home_score", "away_score",
                        "missed_pick_flag"
                    ]
                }]
            });
            res.json(picks);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load picks display" });
        }
    });

    app.get("/api/ncaab_tourney_pickem/picks/all", async (req, res) => {
        try {
            const [entries, picks, games] = await Promise.all([
                NcaabTourneyPickemEntries.findAll({ attributes: ["id", "entry_name"] }),
                NcaabTourneyPickemPicks.findAll({
                    attributes: ["user_id", "game_id", "pick", "missed_pick_flag"],
                }),
                NcaabTourneyGames.findAll({
                    where: { status: ["STATUS_IN_PROGRESS", "STATUS_HALFTIME", "STATUS_FINAL"] },
                    attributes: ["id", "underdog"],
                }),
            ]);

            const entryNames = Object.fromEntries(entries.map(entry => [entry.id, entry.entry_name]));
            const flat = picks.map(pick => ({
                game_id: pick.game_id,
                pick: pick.pick,
                missed_pick_flag: pick.missed_pick_flag,
                name: entryNames[pick.user_id],
            })).filter(pick => pick.name);
            const existing = new Set(flat.map(pick => `${pick.name}||${pick.game_id}`));

            for (const game of games) {
                for (const entry of entries) {
                    const key = `${entry.entry_name}||${game.id}`;
                    if (existing.has(key)) continue;
                    flat.push({
                        game_id: game.id,
                        pick: game.underdog,
                        missed_pick_flag: true,
                        name: entry.entry_name,
                    });
                }
            }

            res.json(flat);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load all picks" });
        }
    });
};
