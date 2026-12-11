const db = require("../models");
const { PoolSettings, Reminder, sequelize } = db;
const requireAdmin = require("../middleware/requireAdmin");
const { sendEmail } = require("../utils/mailer");
const { resolveEntriesModel } = require("../jobs/automaticGameReminders");

async function getPoolEntriesTable(poolKey) {
    const setting = await PoolSettings.findByPk(poolKey);
    if (!setting) return null;

    const entriesModel = resolveEntriesModel(db, setting);
    if (!entriesModel) return null;

    return sequelize.getQueryInterface().queryGenerator.quoteTable(entriesModel.getTableName());
}

async function getBroadcastRecipients(poolKey, excludePoolKey, includeUserId) {
    let targetEntriesTable = null;
    if (poolKey !== "all_users") {
        targetEntriesTable = await getPoolEntriesTable(poolKey);
        if (!targetEntriesTable) return null;
    }

    let excludedEntriesTable = null;
    if (excludePoolKey) {
        excludedEntriesTable = await getPoolEntriesTable(excludePoolKey);
        if (!excludedEntriesTable) return null;
    }

    const userIdSelection = includeUserId ? "u.id AS user_id, " : "";
    const targetJoin = targetEntriesTable
        ? `JOIN ${targetEntriesTable} target_entries ON target_entries.user_id = u.id`
        : "";
    const distinct = targetEntriesTable ? "DISTINCT " : "";
    const exclusion = excludedEntriesTable
        ? `AND NOT EXISTS (
                SELECT 1 FROM ${excludedEntriesTable} excluded_entries
                WHERE excluded_entries.user_id = u.id
            )`
        : "";

    const [results] = await sequelize.query(`
        SELECT ${distinct}${userIdSelection}u.email, u.name
        FROM users u
        ${targetJoin}
        WHERE u.email IS NOT NULL AND u.email != ''
        ${exclusion}
    `);

    return results;
}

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

            const { pool_key, exclude_pool_key, subject, message } = req.body;
            const hasExcludePool = exclude_pool_key !== undefined && exclude_pool_key !== null && exclude_pool_key !== "";

            if (typeof pool_key !== "string" || !pool_key || !subject || !message) {
                return res.status(400).json({ error: "pool_key, subject, and message are required" });
            }
            if (hasExcludePool && (pool_key !== "all_users" || typeof exclude_pool_key !== "string")) {
                return res.status(400).json({ error: "A valid exclusion pool can only be used with all_users broadcasts" });
            }

            const results = await getBroadcastRecipients(pool_key, hasExcludePool ? exclude_pool_key : "", false);
            if (!results) {
                return res.status(400).json({ error: "Invalid pool selection" });
            }

            if (!results || results.length === 0) {
                const target = hasExcludePool ? `${pool_key} excluding ${exclude_pool_key}` : pool_key;
                return res.status(404).json({ error: `No participants found for target: ${target}` });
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

            const { pool_key, exclude_pool_key, subject, message, send_at } = req.body;
            const hasExcludePool = exclude_pool_key !== undefined && exclude_pool_key !== null && exclude_pool_key !== "";

            if (typeof pool_key !== "string" || !pool_key || !subject || !message || !send_at) {
                return res.status(400).json({ error: "pool_key, subject, message, and send_at are required" });
            }
            if (hasExcludePool && (pool_key !== "all_users" || typeof exclude_pool_key !== "string")) {
                return res.status(400).json({ error: "A valid exclusion pool can only be used with all_users broadcasts" });
            }

            const results = await getBroadcastRecipients(pool_key, hasExcludePool ? exclude_pool_key : "", true);
            if (!results) {
                return res.status(400).json({ error: "Invalid pool selection" });
            }

            if (!results || results.length === 0) {
                const target = hasExcludePool ? `${pool_key} excluding ${exclude_pool_key}` : pool_key;
                return res.status(404).json({ error: `No participants found for target: ${target}` });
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