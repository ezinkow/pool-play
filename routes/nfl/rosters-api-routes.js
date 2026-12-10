const { NflRosters } = require("../../models");

module.exports = function (app) {

    // ----------------------------------
    // GET all rosters (admin/debug)
    // ----------------------------------
    app.get("/api/nfl_playoffs/rosters", async (req, res) => {
        try {
            const rows = await NflRosters.findAll();
            res.json(rows);
        } catch (err) {
            res.status(500).json(err);
        }
    });

    // ----------------------------------
    // GET roster by name (used for overwrite warning)
    // ----------------------------------
    app.get("/api/nfl_playoffs/rosters/by-name/:name", async (req, res) => {
        try {
            const rows = await NflRosters.findAll({
                where: { name: req.params.name },
                order: [["id", "ASC"]],
            });
            res.json(rows);
        } catch (err) {
            res.status(500).json(err);
        }
    });

    app.get("/api/nfl_playoffs/rosters/getmyroster", async (req, res) => {
        try {
            const { name } = req.query;
            if (!name) return res.status(400).json({ error: "Missing name parameter" });

            const rows = await NflRosters.findAll({
                where: { name },
                order: [["id", "ASC"]],
            });

            // just return the data as an array
            res.json(Array.isArray(rows) ? rows : []);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to fetch user's roster" });
        }
    });


    // ----------------------------------
    // POST roster (OVERWRITE SAFE)
    // ----------------------------------
    app.post("/api/nfl_playoffs/rosters", async (req, res) => {
        try {
            const data = Array.isArray(req.body) ? req.body : [req.body];
            if (data.length === 0) return res.status(400).json({ error: "Roster cannot be empty" });

            if (data.some(row => row.name && row.name !== req.user.name)) {
                return res.status(403).json({ error: "You can only change your own roster" });
            }

            await NflRosters.destroy({ where: { name: req.user.name } });

            const created = await NflRosters.bulkCreate(
                data.map(row => ({
                    name: req.user.name,
                    player_name: row.player_name,
                    position: row.position,
                    team: row.team,
                    tier: row.tier,
                }))
            );

            res.json({ success: true, overwritten: true, created });
        } catch (err) {
            console.error(err);
            res.status(500).json(err);
        }
    });
};