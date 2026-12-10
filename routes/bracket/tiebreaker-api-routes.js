const {
    NcaabTourneyBracketEntries,
    NcaabTourneyBracketTiebreaker,
    Users,
} = require("../../models");

module.exports = function (app) {
    app.get("/api/ncaab_bracket/tiebreaker", async (req, res) => {
        try {
            const user = await Users.findOne({ where: { name: req.query.name } });
            if (!user) return res.json(null);

            const entry = await NcaabTourneyBracketEntries.findOne({ where: { user_id: user.id } });
            if (!entry) return res.json(null);

            const record = await NcaabTourneyBracketTiebreaker.findOne({ where: { user_id: entry.id } });
            res.json(record || null);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load tiebreaker" });
        }
    });

    app.post("/api/ncaab_bracket/tiebreaker", async (req, res) => {
        try {
            const { win_score, loss_score } = req.body;
            const entry = await NcaabTourneyBracketEntries.findOne({ where: { user_id: req.user.id } });
            if (!entry) return res.status(403).json({ error: "Join the pool before submitting a tiebreaker" });

            await NcaabTourneyBracketTiebreaker.upsert({ user_id: entry.id, win_score, loss_score });
            res.json({ success: true });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to save tiebreaker" });
        }
    });
};
