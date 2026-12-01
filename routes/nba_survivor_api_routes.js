const { NbaSurvivorEntries, NbaSurvivorPicks, NbaRegularSeasonGames, Users, Settings } = require("../models");
const requireAuth = require("../middleware/Requireauth");
const db = require("../models");
const { Op } = require("sequelize");
const { isNbaSurvivorPaused, resumeAt } = require("../utils/nba_survivor_pause");

// Helper function to calculate the current active week dynamically based on 2026-2027 schedule
function getCurrentActiveWeek() {
    const now = new Date();

    // Set this to your actual NBA season start date (e.g., Opening Week Monday or Tuesday)
    const seasonStart = new Date("2026-10-19T00:00:00");

    // Calculate how many days have passed since the season started
    const diffTime = now.getTime() - seasonStart.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

    // If it's before the season starts, default to Week 1
    if (diffDays < 0) return 1;

    // Each week is 7 days
    const currentWeek = Math.floor(diffDays / 7) + 1;

    // Cap it at a max of 26 weeks just to be safe
    return Math.min(Math.max(currentWeek, 1), 26);
}

module.exports = function (app) {

    // ------------------------------------------------------------------
    // 1. GET Current User's Entry Status
    // ------------------------------------------------------------------
    app.get("/api/nba_survivor/entries/me", requireAuth, async (req, res) => {
        try {
            const entry = await NbaSurvivorEntries.findOne({
                where: { user_id: req.user.id }
            });
            res.json({ entry: entry || null });
        } catch (err) {
            console.error("❌ Error fetching survivor entry status:", err);
            res.status(500).json({ error: "Failed to fetch entry status" });
        }
    });

    // ------------------------------------------------------------------
    // 2. POST Create / Join Survivor Pool
    // ------------------------------------------------------------------
    app.post("/api/nba_survivor/entries/create", requireAuth, async (req, res) => {
        try {
            const entry_name = (req.body.entry_name || req.user.name).trim();

            if (!entry_name) {
                return res.status(400).json({ error: "Entry name is required" });
            }

            if (Settings && typeof Settings.findOne === "function") {
                const poolSetting = await Settings.findOne({ where: { game_key: "nba_survivor" } });
                if (poolSetting && poolSetting.lock_date && new Date() >= new Date(poolSetting.lock_date)) {
                    return res.status(403).json({ error: "The pool has already started. Cannot join." });
                }
            }

            const nameTaken = await NbaSurvivorEntries.findOne({ where: { entry_name } });
            if (nameTaken && nameTaken.user_id !== req.user.id) {
                return res.status(400).json({ error: "That display name is already taken" });
            }

            const existingEntry = await NbaSurvivorEntries.findOne({
                where: { user_id: req.user.id }
            });

            if (existingEntry) {
                return res.status(400).json({ error: "You are already entered in the survivor pool" });
            }

            const entry = await NbaSurvivorEntries.create({
                user_id: req.user.id,
                entry_name
            });

            res.json({ success: true, entry });
        } catch (err) {
            console.error("Survivor entry creation error:", err);
            res.status(500).json({ error: "Failed to join the pool" });
        }
    });

    // ------------------------------------------------------------------
    // 3. POST Leave Survivor Pool
    // ------------------------------------------------------------------
    app.post("/api/nba_survivor/entries/leave", requireAuth, async (req, res) => {
        try {
            if (Settings && typeof Settings.findOne === "function") {
                const poolSetting = await Settings.findOne({ where: { game_key: "nba_survivor" } });
                if (poolSetting && poolSetting.lock_date && new Date() >= new Date(poolSetting.lock_date)) {
                    return res.status(403).json({ error: "The pool has already started. You cannot leave." });
                }
            }

            const deletedCount = await NbaSurvivorEntries.destroy({
                where: { user_id: req.user.id }
            });

            if (deletedCount === 0) {
                return res.status(404).json({ error: "Entry not found" });
            }

            await NbaSurvivorPicks.destroy({
                where: { user_id: req.user.id }
            });

            res.json({ success: true });
        } catch (err) {
            console.error("Leave survivor pool error:", err);
            res.status(500).json({ error: "Failed to leave the pool" });
        }
    });

    // ------------------------------------------------------------------
    // 4. GET All Entries (Public)
    // ------------------------------------------------------------------
    app.get("/api/nba_survivor/entries", async (req, res) => {
        try {
            const entries = await NbaSurvivorEntries.findAll({
                attributes: ["id", "user_id", "entry_name", "is_eliminated", "eliminated_week", "createdAt"],
            });
            res.json(entries);
        } catch (err) {
            console.error("Failed to load survivor entries:", err);
            res.status(500).json({ error: "Failed to load entries" });
        }
    });

    // --------------------------------------------------------
    // 5. GET /api/nba_survivor/picks (Get weekly games & user picks)
    // --------------------------------------------------------
    app.get("/api/nba_survivor/picks", requireAuth, async (req, res) => {
        try {
            // Dynamically fall back to the current active week instead of hardcoded 1
            const SettingsModel = db.PoolSettings || db.gameSettings || db.GameSetting || db.game_settings || Settings;
            let settingWeek = null;
            if (SettingsModel && typeof SettingsModel.findOne === "function") {
                const setting = await SettingsModel.findOne({ where: { game_key: "nba_survivor" } });
                if (setting && setting.current_week) {
                    settingWeek = setting.current_week;
                }
            }

            const week = parseInt(req.query.week) || settingWeek || getCurrentActiveWeek();

            // 1. Fetch regular season games for the requested week
            const games = await NbaRegularSeasonGames.findAll({
                where: { week: week },
                order: [["game_date", "ASC"]]
            });

            // 2. Fetch all picks made by this user across all weeks using user_id
            const allPicks = await NbaSurvivorPicks.findAll({
                where: { user_id: req.user.id }
            });

            let userPicksMap = {};
            let usedTeamsArr = [];

            allPicks.forEach(pick => {
                userPicksMap[pick.week] = pick.team_name;
                if (pick.team_name) {
                    usedTeamsArr.push(pick.team_name);
                }
            });

            res.json({
                currentWeek: week,
                week: week,
                games: games || [],
                userPicks: userPicksMap,
                usedTeams: usedTeamsArr
            });
        } catch (err) {
            console.error("Error fetching survivor picks data:", err);
            res.status(500).json({ error: "Failed to fetch survivor picks" });
        }
    });

    // ------------------------------------------------------------------
    // 6. GET All Past Picks for User (to validate team reuse on frontend)
    // ------------------------------------------------------------------
    app.get("/api/nba_survivor/picks/all", requireAuth, async (req, res) => {
        try {
            const picks = await NbaSurvivorPicks.findAll({
                where: { user_id: req.user.id },
                attributes: ["week", "team_name", "status"]
            });
            res.json(picks);
        } catch (err) {
            console.error("Error fetching user pick history:", err);
            res.status(500).json({ error: "Failed to fetch pick history" });
        }
    });

    // ------------------------------------------------------------------
    // POST /api/nba_survivor/picks (Make or Clear a Survivor Pick)
    // ------------------------------------------------------------------
    app.post("/api/nba_survivor/picks", requireAuth, async (req, res) => {
        try {
            if (isNbaSurvivorPaused()) {
                return res.status(403).json({ error: "NBA Survivor is paused until December 14, 2026." });
            }

            const { week, game_id, picked_team } = req.body;
            const userId = req.user.id;

            let entry = await NbaSurvivorEntries.findOne({ where: { user_id: userId } });
            if (!entry) {
                entry = await NbaSurvivorEntries.create({
                    user_id: userId,
                    entry_name: req.user.name || "Participant",
                    is_eliminated: false
                });
            }

            if (entry.is_eliminated) {
                return res.status(400).json({ error: "Cannot make picks after being eliminated!" });
            }

            const game = await NbaRegularSeasonGames.findByPk(game_id);
            if (!game) {
                return res.status(404).json({ error: "Game not found" });
            }

            if (game.game_date && new Date() >= new Date(game.game_date)) {
                return res.status(400).json({ error: "Cannot change or remove pick after this game has started!" });
            }

            const existingPick = await NbaSurvivorPicks.findOne({
                where: { user_id: userId, week: week }
            });

            if (existingPick && String(existingPick.game_id) !== String(game_id)) {
                const prevGame = await NbaRegularSeasonGames.findByPk(existingPick.game_id);
                if (prevGame && prevGame.game_date && new Date() >= new Date(prevGame.game_date)) {
                    return res.status(400).json({ error: "Cannot switch picks; your previous pick's game has already started!" });
                }
            }

            if (existingPick && existingPick.team_name === picked_team) {
                await existingPick.destroy();
                return res.json({ success: true, message: "Pick removed successfully", cleared: true });
            }

            if (existingPick) {
                existingPick.team_name = picked_team;
                existingPick.game_id = game_id;
                existingPick.status = "pending";
                await existingPick.save();
            } else {
                await NbaSurvivorPicks.create({
                    user_id: userId,
                    week: week,
                    game_id: game_id,
                    team_name: picked_team,
                    status: "pending"
                });
            }

            res.json({ success: true, message: `Locked in pick: ${picked_team}` });
        } catch (err) {
            console.error("Error saving survivor pick:", err);
            res.status(500).json({ error: "Failed to save pick" });
        }
    });

    // ------------------------------------------------------------------
    // 8. GET Master Roster Dashboard Data
    // ------------------------------------------------------------------
    app.get("/api/nba_survivor/roster", requireAuth, async (req, res) => {
        try {
            const currentUserId = req.user.id;
            const now = new Date();

            const entries = await NbaSurvivorEntries.findAll();
            const allPicks = await NbaSurvivorPicks.findAll();
            const allGames = await NbaRegularSeasonGames.findAll();
            const gamesMap = {};
            allGames.forEach(g => { gamesMap[g.id] = g; });

            const teamGamesByWeek = {};
            allGames.forEach(g => {
                if (!g.week) return;
                [g.home_team, g.away_team].forEach(team => {
                    if (!team) return;
                    if (!teamGamesByWeek[g.week]) teamGamesByWeek[g.week] = {};
                    if (!teamGamesByWeek[g.week][team]) teamGamesByWeek[g.week][team] = [];
                    teamGamesByWeek[g.week][team].push(g);
                });
            });

            const picksByUser = {};
            allPicks.forEach(pick => {
                if (!picksByUser[pick.user_id]) {
                    picksByUser[pick.user_id] = [];
                }
                picksByUser[pick.user_id].push(pick);
            });

            const rosterResponse = entries.map(entry => {
                const picksMap = {};
                const userPicks = picksByUser[entry.user_id] || [];
                const isOwnEntry = Number(entry.user_id) === Number(currentUserId);

                userPicks.forEach(pick => {
                    const game = gamesMap[pick.game_id];
                    const gameStarted = game && game.game_date && now >= new Date(game.game_date);

                    let wins = 0;
                    let losses = 0;
                    let pushes = 0;
                    const teamGames = teamGamesByWeek[pick.week]?.[pick.team_name] || [];

                    teamGames.forEach(tg => {
                        const isFinal = ["STATUS_FINAL", "FINAL", "completed", "Final"].includes(tg.status);
                        if (isFinal && tg.winner) {
                            if (tg.winner === pick.team_name) wins++;
                            else if (tg.winner === "PUSH") pushes++;
                            else losses++;
                        }
                    });

                    const recordStr = teamGames.length > 0 ? `${wins}-${losses}${pushes > 0 ? `-${pushes}` : ''}` : "";

                    if (isOwnEntry || gameStarted) {
                        picksMap[pick.week] = {
                            team_name: pick.team_name,
                            status: pick.status,
                            game_id: pick.game_id,
                            team_record: recordStr
                        };
                    } else {
                        picksMap[pick.week] = {
                            team_name: "🔒 Hidden",
                            status: "hidden",
                            game_id: pick.game_id,
                            team_record: ""
                        };
                    }
                });

                return {
                    user_id: entry.user_id,
                    entry_name: entry.entry_name || "Participant",
                    is_eliminated: entry.is_eliminated,
                    eliminated_week: entry.eliminated_week,
                    picks: picksMap
                };
            });

            res.json(rosterResponse);
        } catch (err) {
            console.error("Error fetching survivor roster:", err);
            res.status(500).json({ error: "Failed to load roster" });
        }
    });

    // --------------------------------------------------------
    // GET /api/nba_survivor/settings (Fetch survivor pool active week dynamically)
    // --------------------------------------------------------
    app.get("/api/nba_survivor/settings", requireAuth, async (req, res) => {
        try {
            const SettingsModel = db.PoolSettings || db.gameSettings || db.GameSetting || db.game_settings;
            const setting = SettingsModel ? await SettingsModel.findOne({ where: { game_key: "nba_survivor" } }) : null;
            const dynamicWeek = getCurrentActiveWeek();

            return res.json({
                current_week: setting?.current_week || dynamicWeek,
                is_active: setting ? setting.is_active : true,
                is_paused: isNbaSurvivorPaused(),
                resume_at: resumeAt,
                title: setting?.title || "NBA Survivor"
            });
        } catch (err) {
            console.error("Failed to fetch survivor settings:", err);
            return res.status(500).json({ error: "Failed to load survivor settings" });
        }
    });
};