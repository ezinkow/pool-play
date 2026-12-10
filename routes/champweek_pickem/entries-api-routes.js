// Requiring our models
const { Users, Tokens } = require("../../models/");
const requireAdmin = require("../../middleware/requireAdmin");


module.exports = function (app) {

    // Get everything in Users table
    app.get("/api/ncaab_champweek_pickem/users", async function (req, res) {
        try {
            const users = await Users.findAll({
                attributes: ["id", "name", "real_name"],
                order: [["name", "ASC"]],
            });
            res.json(users);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load users" });
        }
    });

    // Find users where id = __
    app.get('/api/ncaab_champweek_pickem/users/:id', async function (req, res) {
        try {
            const user = await Users.findByPk(req.params.id, {
                attributes: ["id", "name", "real_name"],
            });
            if (!user) return res.status(404).json({ error: "User not found" });
            res.json(user);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load user" });
        }
    });

    // Find users where name = __
    app.get('/api/ncaab_champweek_pickem/users/by-name/:name', async function (req, res) {
        try {
            const user = await Users.findOne({
                where: { name: req.params.name },
                attributes: ["id", "name", "real_name"],
            });
            if (!user) return res.status(404).json({ error: "User not found" });
            res.json(user);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to load user" });
        }
    });

    //Submit name
    app.post("/api/ncaab_champweek_pickem/users", requireAdmin, async function (req, res) {
        try {
            const user = await Users.create({
                real_name: req.body.real_name,
                name: req.body.name,
                password: req.body.password,
                email: req.body.email,
                phone: req.body.phone,
            });
            res.status(201).json({ id: user.id, name: user.name });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to create user" });
        }
    });

    app.post("/api/ncaab_champweek_pickem/users/change-password", async (req, res) => {
        try {
            const { currentPassword, newPassword } = req.body;
            if (!currentPassword || !newPassword) {
                return res.status(400).json({ error: "Current and new passwords are required" });
            }
            const user = await Users.findByPk(req.user.id);
            if (!user || !(await user.validPassword(currentPassword))) {
                return res.status(400).json({ error: "Incorrect current password" });
            }
            await user.update({ password: newPassword });
            res.json({ success: true });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to update password" });
        }
    });

    const crypto = require("crypto");

    // Verify with password — returns token on success
    app.post("/api/ncaab_champweek_pickem/users/verify", async (req, res) => {
        try {
            const { name, password } = req.body;
            const user = await Users.findOne({ where: { name } });
            if (!user || !(await user.validPassword(password))) {
                return res.json({ success: false });
            }

            const token = crypto.randomBytes(32).toString("hex");
            const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
            await Tokens.create({ token, user_id: user.id, expires });
            res.json({ success: true, token, id: user.id, name: user.name });
        } catch (err) {
            console.error("Champ Week login failed:", err);
            res.status(500).json({ error: "Login failed" });
        }
    });

    // Verify with saved token
    app.post("/api/ncaab_champweek_pickem/users/verify-token", async (req, res) => {
        try {
            if (!req.user || req.body.name !== req.user.name) {
                return res.status(403).json({ success: false });
            }
            res.json({ success: true, id: req.user.id, name: req.user.name });
        } catch (err) {
            console.error("Token verify error:", err);
            res.status(500).json({ error: "Token verify failed" });
        }
    });

    // Call this on logout if you add a logout button
    app.post("/api/ncaab_champweek_pickem/users/logout", async (req, res) => {
        try {
            await Tokens.destroy({ where: { token: req.authToken } });
            res.json({ success: true });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Logout failed" });
        }
    });

}