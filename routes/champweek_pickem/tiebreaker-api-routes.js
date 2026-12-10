const { NcaabChampWeekPickemTiebreaker } = require("../../models");

module.exports = function (app) {
    app.get("/api/ncaab_champweek_pickem/tiebreaker", async (req, res) => {
        try {
            const { name } = req.query;
            const record = await NcaabChampWeekPickemTiebreaker.findOne({ where: { name } });
            res.json(record || null);
        } catch (err) {
            res.status(500).json({ error: "Failed" });
        }
    });

    app.post("/api/ncaab_champweek_pickem/tiebreaker", async (req, res) => {
        try {
            const { win_score, loss_score } = req.body;
            await NcaabChampWeekPickemTiebreaker.upsert({
                name: req.user.name,
                win_score,
                loss_score,
            });
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: "Failed" });
        }
    });
}