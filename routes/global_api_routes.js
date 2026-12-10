const { Users, Tokens, PasswordResetTokens, SyncStatus, PoolSettings, CfbRegularSeasonGames } = require("../models");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const { Op } = require("sequelize");
const { rateLimit } = require("express-rate-limit");
const requireAuth = require("../middleware/Requireauth");
const db = require("../models");
const Filter = require("bad-words");
const { sendPasswordResetEmail } = require("../utils/mailer");

const PASSWORD_RESET_TTL_MS = 20 * 60 * 1000;
const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000;
const passwordResetRequestLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many reset requests. Please try again later." },
});
const passwordResetConfirmLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many reset attempts. Please try again later." },
});

function getPasswordResetUrl(token) {
    const defaultBaseUrl = process.env.NODE_ENV === "production"
        ? "https://pool-play.herokuapp.com"
        : "http://localhost:3000";
    const baseUrl = (process.env.APP_URL || defaultBaseUrl).replace(/\/+$/, "");
    return `${baseUrl}/#/changepassword?token=${encodeURIComponent(token)}`;
}

module.exports = function (app) {
    if (process.env.NODE_ENV === "production") {
        app.set("trust proxy", 1);
    }

    ////////////////////////////
    ////////AUTH ROUTES/////////
    ////////////////////////////
    // GET /api/auth/users — public list (id + name only, for dropdowns)
    app.get("/api/auth/users", async (req, res) => {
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

    // POST /api/auth/verify — login with username OR email + password, returns token
    app.post("/api/auth/verify", async (req, res) => {
        try {
            const { name, password } = req.body; // 'name' payload field can carry either username or email
            if (!name || !password) {
                return res.json({ success: false });
            }

            const identifier = name.trim();
            const user = await Users.findOne({
                where: {
                    [Op.or]: [
                        { name: identifier },
                        { email: identifier }
                    ]
                }
            });

            if (!user || !(await user.validPassword(password))) {
                return res.json({ success: false });
            }

            const token = crypto.randomBytes(32).toString("hex");
            const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
            await Tokens.upsert({ token, user_id: user.id, expires });

            res.json({
                success: true,
                token,
                id: user.id,
                name: user.name,
                real_name: user.real_name,
                is_admin: !!user.is_admin
            });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Verify failed" });
        }
    });

    // POST /api/auth/verify-token — validate stored token on page load
    app.post("/api/auth/verify-token", async (req, res) => {
        try {
            const { name, token } = req.body;
            const user = await Users.findOne({ where: { name } });
            if (!user) return res.json({ success: false });

            const record = await Tokens.findOne({
                where: { token, user_id: user.id },
            });
            if (!record || new Date() > new Date(record.expires)) {
                return res.json({ success: false });
            }

            await record.update({
                expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            });

            res.json({
                success: true,
                id: user.id,
                name: user.name,
                real_name: user.real_name,
                is_admin: !!user.is_admin
            });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Token verify failed" });
        }
    });

    // POST /api/auth/logout — destroy token
    app.post("/api/auth/logout", async (req, res) => {
        try {
            const { token } = req.body;
            await Tokens.destroy({ where: { token } });
            res.json({ success: true });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Logout failed" });
        }
    });

    // POST /api/auth/signup — create new shared user with security question/answer
    app.post("/api/auth/signup", async (req, res) => {
        try {
            const { real_name, name, password, email, phone, securityQuestion, securityAnswer } = req.body;

            if (!real_name || !name || !password || !email || !email.trim() || !securityQuestion || !securityAnswer) {
                return res.status(400).json({ error: "All required fields including security question and answer must be provided." });
            }

            const existingUsername = await Users.findOne({ where: { name } });
            if (existingUsername) return res.status(400).json({ error: "Username taken" });

            const existingEmail = await Users.findOne({ where: { email: email.trim() } });
            if (existingEmail) {
                return res.status(400).json({ error: "An account already exists for this email address." });
            }

            const salt = await bcrypt.genSalt(10);
            const hashedAnswer = await bcrypt.hash(securityAnswer.trim().toLowerCase(), salt);

            await Users.create({
                real_name: real_name.trim(),
                name: name.trim(),
                password,
                email: email.trim(),
                phone: phone ? phone.trim() : null,
                security_question: securityQuestion,
                security_answer: hashedAnswer
            });

            res.json({ success: true });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Signup failed" });
        }
    });

    // GET /api/auth/security-question — fetch current user's set security question
    app.get("/api/auth/security-question", requireAuth, async (req, res) => {
        try {
            const user = await Users.findByPk(req.user.id);
            if (!user) return res.status(404).json({ error: "User not found" });
            res.json({ security_question: user.security_question || "" });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to fetch security question" });
        }
    });

    // POST /api/auth/update-security-question — update security question & answer
    app.post("/api/auth/update-security-question", requireAuth, async (req, res) => {
        try {
            const { securityQuestion, securityAnswer, currentPassword } = req.body;
            if (!securityQuestion || !securityAnswer || !currentPassword) {
                return res.status(400).json({ error: "All fields are required" });
            }

            const user = await Users.findByPk(req.user.id);
            if (!user || !(await user.validPassword(currentPassword))) {
                return res.status(400).json({ error: "Incorrect current password" });
            }

            const salt = await bcrypt.genSalt(10);
            const hashedAnswer = await bcrypt.hash(securityAnswer.trim().toLowerCase(), salt);

            user.security_question = securityQuestion;
            user.security_answer = hashedAnswer;
            await user.save();

            res.json({ success: true });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Failed to update security question" });
        }
    });

    app.post("/api/auth/password-reset/request", passwordResetRequestLimiter, async (req, res) => {
        const response = {
            success: true,
            message: "If an account exists for that email, you will receive a reset link shortly.",
        };
        const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
        if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: "Enter a valid email address." });
        }

        try {
            await PasswordResetTokens.destroy({
                where: { expires_at: { [Op.lte]: new Date() } },
            });

            const user = await Users.findOne({
                where: db.Sequelize.where(
                    db.Sequelize.fn("LOWER", db.Sequelize.col("email")),
                    email.toLowerCase()
                ),
            });
            if (!user) return res.json(response);

            const now = new Date();
            const token = crypto.randomBytes(32).toString("hex");
            const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
            let shouldSendEmail = false;

            await db.sequelize.transaction(async transaction => {
                const existingToken = await PasswordResetTokens.findOne({
                    where: { user_id: user.id },
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                });
                if (
                    existingToken &&
                    now.getTime() - new Date(existingToken.created_at).getTime() < PASSWORD_RESET_COOLDOWN_MS &&
                    new Date(existingToken.expires_at) > now
                ) {
                    return;
                }

                if (existingToken) {
                    await existingToken.update({
                        token_hash: tokenHash,
                        expires_at: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
                        created_at: now,
                    }, { transaction });
                } else {
                    await PasswordResetTokens.create({
                        token_hash: tokenHash,
                        user_id: user.id,
                        expires_at: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
                        created_at: now,
                    }, { transaction });
                }
                shouldSendEmail = true;
            });

            if (shouldSendEmail) {
                sendPasswordResetEmail(user.email, getPasswordResetUrl(token)).catch(async mailError => {
                    console.error("Password reset email failed:", mailError);
                    try {
                        await PasswordResetTokens.destroy({ where: { token_hash: tokenHash } });
                    } catch (cleanupError) {
                        console.error("Failed to remove unsent password reset token:", cleanupError);
                    }
                });
            }

            return res.json(response);
        } catch (err) {
            console.error("Password reset request failed:", err);
            return res.status(500).json({ error: "Unable to process the reset request. Please try again later." });
        }
    });

    app.post("/api/auth/password-reset/confirm", passwordResetConfirmLimiter, async (req, res) => {
        const { token, newPassword } = req.body || {};
        if (
            typeof token !== "string" ||
            !/^[a-f0-9]{64}$/i.test(token) ||
            typeof newPassword !== "string" ||
            newPassword.length < 8 ||
            Buffer.byteLength(newPassword, "utf8") > 72
        ) {
            return res.status(400).json({
                error: "Use a valid reset link and a password of at least 8 characters and no more than 72 UTF-8 bytes.",
            });
        }

        try {
            const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
            const now = new Date();
            const resetCompleted = await db.sequelize.transaction(async transaction => {
                const resetToken = await PasswordResetTokens.findOne({
                    where: {
                        token_hash: tokenHash,
                        expires_at: { [Op.gt]: now },
                    },
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                });
                if (!resetToken) return false;

                const user = await Users.findByPk(resetToken.user_id, {
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                });
                if (!user) {
                    await resetToken.destroy({ transaction });
                    return false;
                }

                user.password = newPassword;
                await user.save({ transaction });
                await PasswordResetTokens.destroy({
                    where: { user_id: user.id },
                    transaction,
                });
                await Tokens.destroy({
                    where: { user_id: user.id },
                    transaction,
                });
                return true;
            });

            if (!resetCompleted) {
                return res.status(400).json({
                    error: "This reset link is invalid or expired. Request a new one.",
                });
            }

            return res.json({ success: true });
        } catch (err) {
            console.error("Password reset confirmation failed:", err);
            return res.status(500).json({ error: "Unable to reset the password. Please try again later." });
        }
    });

    // POST /api/auth/forgot-username
    app.post("/api/auth/forgot-username", async (req, res) => {
        try {
            const { email } = req.body;
            if (!email) {
                return res.status(400).json({ error: "Email address is required." });
            }

            const user = await Users.findOne({ where: { email: email.trim() } });

            if (!user) {
                return res.status(404).json({ error: "No account found with that email address." });
            }

            res.json({ success: true, username: user.name });
        } catch (err) {
            console.error("Error recovering username:", err);
            res.status(500).json({ error: "Failed to retrieve username." });
        }
    });

    ////////////////////////////
    /////Account Dashboard//////
    ////////////////////////////

    app.get("/api/users/my-pools", async (req, res) => {
        const userId = req.query.user_id;
        if (!userId) {
            return res.status(400).json({ error: "Missing authentic user credential index." });
        }

        try {
            const SettingsModel = db.PoolSettings || db.gameSettings || db.GameSetting || db.game_settings;
            const allGames = await SettingsModel.findAll();

            const activePoolsSummary = [];

            for (const game of allGames) {
                const gameKey = game.game_key;
                let entryRecord = null;

                try {
                    // Dynamically map camelCase model names from game_key (e.g., nfl_pickem_ats -> NflPickemAtsEntry or NflPickemAtsEntries)
                    const normalizedKey = gameKey
                        .split('_')
                        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
                        .join('');

                    const possibleModelNames = [
                        `${normalizedKey}Entries`,
                        `${normalizedKey}Entry`,
                        `${gameKey}Entries`,
                        `${gameKey}Entry`
                    ];

                    let TargetModel = null;
                    for (const modelName of possibleModelNames) {
                        if (db[modelName]) {
                            TargetModel = db[modelName];
                            break;
                        }
                    }

                    if (TargetModel) {
                        entryRecord = await TargetModel.findOne({ where: { user_id: userId } });
                    }

                    if (entryRecord) {
                        activePoolsSummary.push({
                            key: gameKey,
                            label: game.game_label,
                            emoji: game.emoji || "🏆",
                            route: game.url_path,
                            accent: game.accent || "#13447a",
                            title: game.title || "",
                            is_active: game.is_active
                        });
                    }
                } catch (scanErr) {
                    console.error(`Failed scanning entries for ${gameKey}:`, scanErr);
                }
            }

            return res.json(activePoolsSummary);
        } catch (err) {
            console.error("❌ Comprehensive pool scanner error:", err);
            return res.status(500).json({ error: "Failed to gather operational pool profiles." });
        }
    });

    /////////////////////////
    ///////Game Settings/////
    /////////////////////////

    app.get("/api/settings/active-states", async (req, res) => {
        try {
            const SettingsModel = db.PoolSettings || db.gameSettings || db.GameSetting || db.game_settings;

            if (!SettingsModel) {
                console.error("❌ Available Models inside your Sequelize index instance:", Object.keys(db));
                return res.status(500).json({ error: "PoolSettings model was not registered correctly by the database engine." });
            }

            const records = await SettingsModel.findAll({
                order: [['createdAt', 'ASC']]
            });

            const recordsWithUserIds = await Promise.all(records.map(async (record) => {
                const gameData = record.toJSON();
                gameData.user_ids = [];

                // 1. Get the pattern/name from database and build the proper model name key
                const rawPattern = gameData.model_pattern || gameData.game_key;

                // Convert snake_case or standard string to PascalCase + Entries (e.g., cfb_bowl_pickem -> CfbBowlPickemEntries)
                const normalizedPascal = rawPattern
                    .split('_')
                    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
                    .join('');

                const possibleModelNames = [
                    `${normalizedPascal}Entries`,
                    `${normalizedPascal}Entry`,
                    `${rawPattern}_entries`,
                    `${rawPattern}entries`
                ];

                let TargetModel = null;
                for (const name of possibleModelNames) {
                    if (db[name]) {
                        TargetModel = db[name];
                        break;
                    }
                }

                // console.log(`🧩 Resolved model for ${gameData.game_key}:`, TargetModel ? "FOUND" : "NOT FOUND");

                if (TargetModel && typeof TargetModel.findAll === 'function') {
                    try {
                        const entries = await TargetModel.findAll({ attributes: ['user_id'] });
                        gameData.user_ids = entries.map(e => e.user_id);
                    } catch (e) {
                        console.error(`❌ Error querying entries for ${gameData.game_key}:`, e.message);
                    }
                } else {
                    console.warn(`⚠️ No matching entries model found in db registry for game: ${gameData.game_key} (Tried patterns like ${possibleModelNames.join(', ')})`);
                }

                return gameData;
            }));

            return res.json(recordsWithUserIds);
        } catch (err) {
            console.error("❌ Error retrieving game dashboard data rows:", err);
            return res.status(500).json({ error: "Failed to resolve system activation properties." });
        }
    });

    app.get("/api/settings/pool-started", async (req, res) => {
        try {
            const { game_key } = req.query;
            let started = false;
            const now = new Date();

            const SettingsModel = db.PoolSettings || db.gameSettings || db.GameSetting || db.game_settings;
            if (SettingsModel) {
                const setting = await SettingsModel.findOne({ where: { game_key } });

                // Dynamically check if a corresponding sequelize model exists for this game prefix/key
                const dynamicModelName = Object.keys(db).find(m => m.toLowerCase().includes(game_key.toLowerCase().replace(/_/g, '')));
                if (dynamicModelName && db[dynamicModelName] && typeof db[dynamicModelName].findOne === 'function') {
                    try {
                        const firstEntry = await db[dynamicModelName].findOne({
                            order: [["game_date", "ASC"]]
                        });
                        if (firstEntry && firstEntry.game_date) {
                            started = now >= new Date(firstEntry.game_date);
                        }
                    } catch (e) {
                        // Fallback if table schema lacks game_date
                    }
                }

                // Fallback check via global PoolSettings lock_date if dynamic schedule lookup isn't matched
                if (!started && setting && setting.lock_date) {
                    let lockStr = setting.lock_date;
                    if (typeof lockStr === 'string' && !lockStr.endsWith('Z') && !lockStr.includes('+')) {
                        lockStr = lockStr.replace(' ', 'T') + 'Z';
                    }
                    started = now >= new Date(lockStr);
                }
            }

            res.json({ started });
        } catch (err) {
            console.error("Error checking if pool started:", err);
            res.json({ started: false });
        }
    });



    ////////////////////////
    /////Pool Metadata /////
    ////////////////////////

    app.get("/api/pools/metadata/:gameKey", async (req, res) => {
        try {
            const MetadataModel = db.PoolMetadata || db.pool_metadata;
            const metadata = await MetadataModel.findOne({ where: { game_key: req.params.gameKey } });
            if (!metadata) {
                return res.status(404).json({ error: "Metadata not found" });
            }
            res.json(metadata);
        } catch (err) {
            console.error("Error fetching pool metadata:", err);
            res.status(500).json({ error: "Failed to fetch metadata" });
        }
    });

    ////////////////////////
    //Countdown Component///
    ////////////////////////
    app.get("/api/pools/next-game", async (req, res) => {
        try {
            const { game_key } = req.query;
            const now = new Date();

            const SettingsModel = db.PoolSettings || db.gameSettings || db.GameSetting || db.game_settings;
            if (!SettingsModel) {
                return res.status(500).json({ error: "PoolSettings model not found" });
            }

            // 1. Fetch settings for this pool
            const setting = await SettingsModel.findOne({ where: { game_key } });
            if (!setting || !setting.games_model_name) {
                return res.json(null);
            }

            // 2. Grab the model directly from the db registry using the stored string name!
            const Model = db[setting.games_model_name];
            if (!Model || typeof Model.findOne !== "function") {
                return res.status(400).json({ error: `Invalid model name: ${setting.games_model_name}` });
            }

            // 3. Query the next upcoming game universally
            const nextGame = await Model.findOne({
                where: { game_date: { [Op.gt]: now } },
                order: [["game_date", "ASC"]]
            });

            if (!nextGame) {
                return res.json(null);
            }

            // Return game data combined with the games_model_name for series checks
            res.json({
                ...nextGame.toJSON(),
                games_model_name: setting.games_model_name
            });
        } catch (err) {
            console.error("Error fetching next game:", err);
            res.status(500).json({ error: "Failed to fetch next game" });
        }
    });

    /////////////////////
    ///////Banter////////
    /////////////////////

    const filter = new Filter();

    // 1. GET ALL SMACK TALK FOR A SPECIFIC GAME POOL
    app.get("/api/banter/:gameKey", async (req, res) => {
        try {
            const BanterModel = db.Banter || db.banter || db.pool_banter;
            const UserModel = db.Users || db.User || db.users;

            const chatLog = await BanterModel.findAll({
                where: { game_key: req.params.gameKey },
                include: [{
                    model: UserModel,
                    as: "author",
                    attributes: ["id", "name"]
                }],
                order: [["createdAt", "ASC"]],
                limit: 100
            });

            return res.json(chatLog);
        } catch (err) {
            console.error("❌ Failed fetching pool banter:", err);
            return res.status(500).json({ error: "Failed to gather smack talk logs." });
        }
    });

    // 2. SUBMIT A NEW SMACK TALK MESSAGE LINE WITH EXTERNAL DICTIONARY GUARD
    app.post("/api/banter", async (req, res) => {
        const { user_id, game_key, message } = req.body;

        if (!user_id || !game_key || !message?.trim()) {
            return res.status(400).json({ error: "Missing required chat parameters." });
        }

        try {
            const BanterModel = db.Banter || db.banter || db.pool_banter;
            const UserModel = db.Users || db.User || db.users;

            let sanitizedMessage = message.trim();

            // 🧼 The Package Shield: Checks the string and swaps out any hidden matches
            if (filter.isProfane(sanitizedMessage)) {
                sanitizedMessage = filter.clean(sanitizedMessage);
            }

            const entry = await BanterModel.create({
                user_id,
                game_key,
                message: sanitizedMessage
            });

            const enriched = await BanterModel.findOne({
                where: { id: entry.id },
                include: [{ model: UserModel, as: "author", attributes: ["id", "name"] }]
            });

            return res.json(enriched);
        } catch (err) {
            console.error("❌ Failed logging banter text line:", err);
            return res.status(500).json({ error: "Failed sending message line." });
        }
    });

    ///////////////////
    /////Comments//////
    ///////////////////
    app.get("/api/comments", async (req, res) => {
        try {
            const CommentModel = db.Comments || db.comment || db.comments;
            const UserModel = db.Users || db.User || db.users;

            const logs = await CommentModel.findAll({
                where: {
                    is_private: false // 🚫 Blocks ALL private notes from rendering on the front-end stream
                },
                include: [{
                    model: UserModel,
                    as: "author",
                    attributes: ["id", "name"]
                }],
                order: [["createdAt", "DESC"]],
                limit: 150
            });

            return res.json(logs);
        } catch (err) {
            console.error("❌ Failed fetching comments:", err);
            return res.status(500).json({ error: "Failed to gather comments feed." });
        }
    });

    // 2. CREATE A NEW COMMENT WITH PRIVACY TOGGLE + PROFANITY GUARD
    app.post("/api/comments", async (req, res) => {
        let { user_id, message, is_private } = req.body; // 🧠 Switched const to let so we can clean the text string

        if (!user_id || !message?.trim()) {
            return res.status(400).json({ error: "Required parameters are missing." });
        }

        try {
            const CommentModel = db.Comments || db.comment || db.comments;
            const UserModel = db.Users || db.User || db.users;

            // ✨ THE PROFANITY SHIELD: Checks and censors bad words with **** before hitting the DB
            let sanitizedMessage = message.trim();
            if (filter.isProfane(sanitizedMessage)) {
                sanitizedMessage = filter.clean(sanitizedMessage);
            }

            const newComment = await CommentModel.create({
                user_id,
                message: sanitizedMessage,
                is_private: !!is_private // Ensure strict boolean casting
            });

            const enriched = await CommentModel.findOne({
                where: { id: newComment.id },
                include: [{ model: UserModel, as: "author", attributes: ["id", "name"] }]
            });

            return res.json(enriched);
        } catch (err) {
            console.error("❌ Failed saving comment:", err);
            return res.status(500).json({ error: "Failed submitting comment." });
        }
    });
};