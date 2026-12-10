const { NcaaTourneyGames } = require("../../models");
const { Op } = require("sequelize");

module.exports = function (app) {

    app.get("/api/ncaa_tourney_games", async (req, res) => {
        try {
            const games = await NcaaTourneyGames.findAll({
                order: [["round", "ASC"], ["bracket_slot", "ASC"]]
            });
            res.json(games);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load bracket games" });
        }
    });

    app.get("/api/ncaa_tourney_games/finishedAndInProgress", async (req, res) => {
        try {
            const games = await NcaaTourneyGames.findAll({
                where: {
                    status: {
                        [Op.in]: ["STATUS_FINAL", "STATUS_IN_PROGRESS", "STATUS_HALFTIME"]
                    }
                },
                order: [["round", "ASC"], ["bracket_slot", "ASC"]]
            });
            res.json(games);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load bracket games" });
        }
    });
};