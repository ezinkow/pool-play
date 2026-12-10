const { NcaabChampWeekGames } = require("../../models");

module.exports = function (app) {
    app.get("/api/ncaab_champweek_games", async (req, res) => {
        try {
            const games = await NcaabChampWeekGames.findAll();
            res.json(games);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load games" });
        }
    });
};