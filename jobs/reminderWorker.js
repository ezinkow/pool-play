const cron = require("node-cron");
const { Op } = require("sequelize");
const db = require("../models");
const { sendEmail } = require("../utils/mailer");
const withMysqlAdvisoryLock = require("./withMysqlAdvisoryLock");
const { scheduleDueAutomaticReminders } = require("./automaticGameReminders");

function startReminderCron() {
    // Runs every minute to check for due reminders
    cron.schedule("*/1 * * * *", async () => {
        try {
            const now = new Date();

            await withMysqlAdvisoryLock(db.sequelize, "poolplay:reminder-worker", async () => {
                await scheduleDueAutomaticReminders(db, now);

                const pendingReminders = await db.Reminder.findAll({
                    where: {
                        send_at: { [Op.lte]: now },
                        sent: false
                    }
                });

                if (pendingReminders.length === 0) return;

                console.log(`[Reminder Worker] Found ${pendingReminders.length} pending reminders to send.`);

                for (const reminder of pendingReminders) {
                    let userName = "Participant";

                    if (reminder.user_id && (db.Users || db.User)) {
                        const User = db.Users || db.User;
                        const user = await User.findByPk(reminder.user_id);
                        if (user && user.name) {
                            userName = user.name;
                        }
                    }

                    const sent = await sendEmail(reminder.email, reminder.subject, reminder.message, userName);
                    if (!sent) {
                        console.error(`[Reminder Worker] Email delivery failed for reminder ${reminder.id}; it will be retried.`);
                        continue;
                    }

                    reminder.sent = true;
                    await reminder.save();
                }
            });
        } catch (err) {
            console.error("[Reminder Worker Error]:", err);
        }
    });

    console.log("[Reminder Worker] Background cron initialized successfully.");
}

module.exports = startReminderCron;