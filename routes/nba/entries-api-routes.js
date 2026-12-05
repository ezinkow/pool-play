const {
    NbaPlayoffsEntries: NbaEntries,
    NbaPlayoffsPicks: NbaPicks,
    NbaPlayoffsSeries: NbaSeries,
    NbaTiebreaker,
    Users
} = require("../../models");
const requireAuth = require("../../middleware/Requireauth");

module.exports = function (app) {

    // GET /api/nba_playoffs/entries/check/:name
    app.get("/api/nba_playoffs/entries/check/:name", async (req, res) => {
        try {
            const { name } = req.params;

            const user = await Users.findOne({ where: { name } });
            if (!user) return res.json({ exists: false });

            const entry = await NbaEntries.findOne({ where: { user_id: user.id } });
            res.json({ exists: !!entry });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Check failed" });
        }
    });

    app.get("/api/nba_playoffs/entries/me", requireAuth, async (req, res) => {
        try {
            const entry = await NbaEntries.findOne({ where: { user_id: req.user.id } });
            res.json({ entry: entry || null });
        } catch (err) {
            console.error("Failed to load NBA playoff entry:", err);
            res.status(500).json({ error: "Failed to load entry" });
        }
    });

    app.delete("/api/nba_playoffs/entries/me", requireAuth, async (req, res) => {
        let transaction;
        try {
            transaction = await NbaEntries.sequelize.transaction();
            const lockedSeries = await NbaSeries.findOne({
                where: { locked: true },
                transaction
            });
            if (lockedSeries) {
                await transaction.rollback();
                return res.status(403).json({ error: "You cannot leave after the pool has locked" });
            }

            const entry = await NbaEntries.findOne({
                where: { user_id: req.user.id },
                transaction
            });
            if (!entry) {
                await transaction.rollback();
                return res.status(404).json({ error: "Pool entry not found" });
            }

            await NbaPicks.destroy({ where: { user_id: req.user.id }, transaction });
            await NbaTiebreaker.destroy({ where: { user_id: req.user.id }, transaction });
            await entry.destroy({ transaction });
            await transaction.commit();

            res.json({ success: true });
        } catch (err) {
            if (transaction && !transaction.finished) {
                await transaction.rollback();
            }
            console.error("NBA playoff leave error:", err);
            res.status(500).json({ error: "Failed to leave the pool" });
        }
    });

    // POST /api/nba_playoffs/entries/create
    app.post("/api/nba_playoffs/entries/create", requireAuth, async (req, res) => {
        try {
            const lockedSeries = await NbaSeries.findOne({ where: { locked: true } });
            if (lockedSeries) {
                return res.status(403).json({ error: "Registration is closed" });
            }

            const entry_name = (req.body.entry_name || req.user.name).trim();

            if (!entry_name) {
                return res.status(400).json({ error: "Entry name is required" });
            }

            // Check if display name is taken by someone else
            const nameTaken = await NbaEntries.findOne({ where: { entry_name } });
            if (nameTaken && nameTaken.user_id !== req.user.id) {
                return res.status(400).json({ error: "That display name is already taken" });
            }

            const [entry, created] = await NbaEntries.findOrCreate({
                where: { user_id: req.user.id },
                defaults: { entry_name },
            });

            res.json({ success: true, created, entry_name: entry.entry_name });
        } catch (err) {
            console.error("Entry creation error:", err);
            res.status(500).json({ error: "Failed to join the pool" });
        }
    });

    // GET /api/nba_playoffs/entries
    app.get("/api/nba_playoffs/entries", async (req, res) => {
        try {
            const entries = await NbaEntries.findAll({
                attributes: ["id", "user_id", "entry_name", "createdAt"],
            });
            res.json(entries);
        } catch (err) {
            res.status(500).json({ error: "Failed to load entries" });
        }
    });
};