const { Reminder, sequelize } = require("../models");
const requireAdmin = require("../middleware/requireAdmin");
const { sendEmail } = require("../utils/mailer");

module.exports = function (app) {
    // GET all reminders (Admin view)
    app.get("/api/admin/reminders", requireAdmin, async (req, res) => {
        try {
            if (!req.user.is_admin) {
                return res.status(403).json({ error: "Access denied" });
            }
            const reminders = await Reminder.findAll({ order: [["send_at", "DESC"]] });
            res.json(reminders);
        } catch (err) {
            console.error("Failed to fetch reminders:", err);
            res.status(500).json({ error: "Failed to fetch reminders" });
        }
    });

    // POST create a new reminder manually
    app.post("/api/admin/reminders", requireAdmin, async (req, res) => {
        try {
            if (!req.user.is_admin) {
                return res.status(403).json({ error: "Access denied" });
            }
            const { email, subject, message, send_at } = req.body;
            const reminder = await Reminder.create({
                user_id: req.user.id,
                email,
                subject,
                message,
                send_at: new Date(send_at),
                sent: false
            });
            res.json({ success: true, reminder });
        } catch (err) {
            console.error("Failed to create reminder:", err);
            res.status(500).json({ error: "Failed to create reminder" });
        }
    });

    // POST immediate broadcast reminder
    app.post("/api/admin/reminders/broadcast", requireAdmin, async (req, res) => {
        try {
            if (!req.user.is_admin) {
                return res.status(403).json({ error: "Access denied" });
            }

            const { pool_key, subject, message } = req.body;

            if (!pool_key || !subject || !message) {
                return res.status(400).json({ error: "pool_key, subject, and message are required" });
            }

            let results = [];

            if (pool_key === "all_users") {
                // Global Broadcast: Fetch all users with valid emails
                [results] = await sequelize.query(`
                    SELECT email, name FROM users WHERE email IS NOT NULL AND email != ''
                `);
            } else {
                // Pool-specific Broadcast: Construct table name safely
                const tableName = `${pool_key}_entries`;
                [results] = await sequelize.query(`
                    SELECT DISTINCT u.email, u.name 
                    FROM users u 
                    JOIN ${tableName} e ON e.user_id = u.id
                    WHERE u.email IS NOT NULL AND u.email != ''
                `);
            }

            if (!results || results.length === 0) {
                return res.status(404).json({ error: `No participants found for target: ${pool_key}` });
            }

            let sentCount = 0;
            for (const row of results) {
                if (row.email) {
                    await sendEmail(row.email, subject, message, row.name);
                    sentCount++;
                }
            }

            res.json({
                success: true,
                message: `Successfully broadcasted reminder to ${sentCount} participants!`
            });

        } catch (err) {
            console.error("Failed to broadcast pool reminders:", err);
            res.status(500).json({ error: "Failed to broadcast reminders. Check if the table name or database schema is correct." });
        }
    });

    // POST schedule a broadcast reminder for an entire pool or all users
    app.post("/api/admin/reminders/schedule-broadcast", requireAdmin, async (req, res) => {
        try {
            if (!req.user.is_admin) {
                return res.status(403).json({ error: "Access denied" });
            }

            const { pool_key, subject, message, send_at } = req.body;

            if (!pool_key || !subject || !message || !send_at) {
                return res.status(400).json({ error: "pool_key, subject, message, and send_at are required" });
            }

            let results = [];

            if (pool_key === "all_users") {
                [results] = await sequelize.query(`
                    SELECT id as user_id, email, name FROM users WHERE email IS NOT NULL AND email != ''
                `);
            } else {
                const tableName = `${pool_key}_entries`;
                [results] = await sequelize.query(`
                    SELECT DISTINCT u.id as user_id, u.email, u.name 
                    FROM users u 
                    JOIN ${tableName} e ON e.user_id = u.id
                    WHERE u.email IS NOT NULL AND u.email != ''
                `);
            }

            if (!results || results.length === 0) {
                return res.status(404).json({ error: `No participants found for target: ${pool_key}` });
            }

            let scheduledCount = 0;
            for (const row of results) {
                if (row.email) {
                    await Reminder.create({
                        user_id: row.user_id,
                        email: row.email,
                        subject: subject,
                        message: message,
                        send_at: new Date(send_at),
                        sent: false
                    });
                    scheduledCount++;
                }
            }

            res.json({
                success: true,
                message: `Successfully scheduled reminder for ${scheduledCount} participants!`
            });

        } catch (err) {
            console.error("Failed to schedule pool broadcast reminders:", err);
            res.status(500).json({ error: "Failed to schedule broadcast reminders. Check if the table name is correct." });
        }
    });

    // DELETE a reminder
    app.delete("/api/admin/reminders/:id", requireAdmin, async (req, res) => {
        try {
            if (!req.user.is_admin) {
                return res.status(403).json({ error: "Access denied" });
            }
            await Reminder.destroy({ where: { id: req.params.id } });
            res.json({ success: true });
        } catch (err) {
            console.error("Failed to delete reminder:", err);
            res.status(500).json({ error: "Failed to delete reminder" });
        }
    });
};