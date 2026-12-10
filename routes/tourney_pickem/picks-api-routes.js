const {
    NcaabTourneyPickemEntries,
    NcaabTourneyPickemPicks,
    NcaabTourneyPickemTiebreaker,
    NcaabTourneyGames,
    Users,
} = require("../../models");

async function findEntryByName(name) {
    const user = await Users.findOne({ where: { name } });
    if (!user) return null;
    return NcaabTourneyPickemEntries.findOne({ where: { user_id: user.id } });
}

module.exports = function (app) {
    app.get("/api/ncaab_tourney_pickem/picks", async (req, res) => {
        try {
            const entry = await findEntryByName(req.query.name);
            if (!entry) return res.status(404).json({ error: "User or pool entry not found" });

            const picks = await NcaabTourneyPickemPicks.findAll({
                where: { user_id: entry.id },
                include: [{
                    model: NcaabTourneyGames,
                    attributes: [
                        "id", "game_date", "home_team", "away_team",
                        "home_logo", "away_logo", "favorite", "underdog",
                        "fav_logo", "dog_logo", "line", "winner",
                        "status", "game_clock", "home_score", "away_score"
                    ]
                }]
            });
            res.json(picks);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load picks" });
        }
    });

    app.get("/api/ncaab_tourney_pickem/mypicks", async (req, res) => {
        try {
            const entry = await findEntryByName(req.query.name);
            if (!entry) return res.status(404).json({ error: "User or pool entry not found" });

            const picks = await NcaabTourneyPickemPicks.findAll({
                where: { user_id: entry.id },
                include: [{
                    model: NcaabTourneyGames,
                    attributes: [
                        "id", "home_team", "away_team", "home_logo", "away_logo",
                        "favorite", "underdog", "line", "game_clock", "winner",
                        "status", "home_score", "away_score"
                    ],
                }],
                order: [["game_date", "DESC"]],
            });

            res.json(picks.map(pick => ({
                ...pick.dataValues,
                Game: pick.NcaabTourneyGames?.dataValues,
                home_logo: pick.NcaabTourneyGames?.home_logo,
                away_logo: pick.NcaabTourneyGames?.away_logo,
                home_score: pick.NcaabTourneyGames?.home_score,
                away_score: pick.NcaabTourneyGames?.away_score,
                home_team: pick.NcaabTourneyGames?.home_team,
                away_team: pick.NcaabTourneyGames?.away_team,
            })));
        } catch (err) {
            console.error("mypicks error", err);
            res.status(500).json({ error: "Failed to load picks" });
        }
    });

    app.post("/api/ncaab_tourney_pickem/picks/bulk", async (req, res) => {
        try {
            const { picks } = req.body;
            if (!Array.isArray(picks)) return res.status(400).json({ error: "Picks must be an array" });

            const entry = await NcaabTourneyPickemEntries.findOne({ where: { user_id: req.user.id } });
            if (!entry) return res.status(403).json({ error: "Join the pool before submitting picks" });

            for (const pick of picks) {
                await NcaabTourneyPickemPicks.upsert({
                    user_id: entry.id,
                    game_id: pick.game_id,
                    pick: pick.pick,
                    game_date: pick.game_date,
                });
            }
            res.json({ success: true, count: picks.length });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to save picks" });
        }
    });

    app.get("/api/ncaab_tourney_pickem/tiebreaker", async (req, res) => {
        try {
            const entry = await findEntryByName(req.query.name);
            if (!entry) return res.json(null);
            const record = await NcaabTourneyPickemTiebreaker.findOne({ where: { user_id: entry.id } });
            res.json(record || null);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load tiebreaker" });
        }
    });

    app.post("/api/ncaab_tourney_pickem/tiebreaker", async (req, res) => {
        try {
            const champGame = await NcaabTourneyGames.findOne({ where: { id: "401856600" } });
            if (champGame && champGame.status !== "STATUS_SCHEDULED") {
                return res.status(403).json({ error: "Tiebreaker is locked" });
            }

            const { win_score, loss_score } = req.body;
            const entry = await NcaabTourneyPickemEntries.findOne({ where: { user_id: req.user.id } });
            if (!entry) return res.status(403).json({ error: "Join the pool before submitting a tiebreaker" });

            await NcaabTourneyPickemTiebreaker.upsert({ user_id: entry.id, win_score, loss_score });
            res.json({ success: true });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to save tiebreaker" });
        }
    });

    app.get("/api/ncaab_tourney_pickem/tiebreaker/all", async (req, res) => {
        try {
            const entries = await NcaabTourneyPickemEntries.findAll({ attributes: ["id", "entry_name"] });
            const tiebreakers = await NcaabTourneyPickemTiebreaker.findAll();
            const byEntry = Object.fromEntries(tiebreakers.map(record => [record.user_id, record]));
            res.json(entries.map(entry => ({
                name: entry.entry_name,
                win_score: byEntry[entry.id]?.win_score ?? null,
                loss_score: byEntry[entry.id]?.loss_score ?? null,
            })));
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load tiebreakers" });
        }
    });
};
