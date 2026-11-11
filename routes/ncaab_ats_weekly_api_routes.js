const { NcaabRegularSeasonGames, NcaabPickemAtsWeeklyPicks, NcaabPickemAtsWeeklyEntries, NcaaTeams, Users } = require("../models");
const requireAuth = require("../middleware/Requireauth");
const { Op } = require("sequelize");
const db = require("../models");
const saveAtsWeekPicks = require("../utils/saveAtsWeekPicks");

// 🧠 Centralized Season Weeks Definition (Defined once)
const WEEKS = [
    { week: 1, start: new Date("2026-11-02T00:00:00"), end: new Date("2026-11-08T23:59:59") },
    { week: 2, start: new Date("2026-11-09T00:00:00"), end: new Date("2026-11-15T23:59:59") },
    { week: 3, start: new Date("2026-11-16T00:00:00"), end: new Date("2026-11-22T23:59:59") },
    { week: 4, start: new Date("2026-11-23T00:00:00"), end: new Date("2026-11-29T23:59:59") },
    { week: 5, start: new Date("2026-11-30T00:00:00"), end: new Date("2026-12-06T23:59:59") },
    { week: 6, start: new Date("2026-12-07T00:00:00"), end: new Date("2026-12-13T23:59:59") },
    { week: 7, start: new Date("2026-12-14T00:00:00"), end: new Date("2026-12-20T23:59:59") },
    { week: 8, start: new Date("2026-12-21T00:00:00"), end: new Date("2027-01-03T23:59:59") },
    { week: 9, start: new Date("2027-01-04T00:00:00"), end: new Date("2027-01-10T23:59:59") },
    { week: 10, start: new Date("2027-01-11T00:00:00"), end: new Date("2027-01-17T23:59:59") },
    { week: 11, start: new Date("2027-01-18T00:00:00"), end: new Date("2027-01-24T23:59:59") },
    { week: 12, start: new Date("2027-01-25T00:00:00"), end: new Date("2027-01-31T23:59:59") },
    { week: 13, start: new Date("2027-02-01T00:00:00"), end: new Date("2027-02-07T23:59:59") },
    { week: 14, start: new Date("2027-02-08T00:00:00"), end: new Date("2027-02-14T23:59:59") },
    { week: 15, start: new Date("2027-02-15T00:00:00"), end: new Date("2027-02-21T23:59:59") },
    { week: 16, start: new Date("2027-02-22T00:00:00"), end: new Date("2027-02-28T23:59:59") },
    { week: 17, start: new Date("2027-03-01T00:00:00"), end: new Date("2027-03-07T23:59:59") }
];

// Helper to determine active week based on current date
function getCurrentActiveWeek() {
    const now = new Date();
    let activeIndex = 0;
    for (let i = WEEKS.length - 1; i >= 0; i--) {
        if (now >= WEEKS[i].start) {
            activeIndex = i;
            break;
        }
    }
    return WEEKS[activeIndex].week;
}

module.exports = function (app) {

    // --------------------------------------------------------
    // GET /api/ncaab_pickem_ats_weekly/entries/me (Check user entry status for specific week)
    // --------------------------------------------------------
    app.get("/api/ncaab_pickem_ats_weekly/entries/me", requireAuth, async (req, res) => {
        try {
            const targetWeek = parseInt(req.query.week) || getCurrentActiveWeek();
            const entry = await NcaabPickemAtsWeeklyEntries.findOne({
                where: { user_id: req.user.id, week: targetWeek }
            });
            res.json({ entry: entry || null });
        } catch (err) {
            console.error("Error fetching weekly pick'em entry:", err);
            res.status(500).json({ error: "Failed to fetch entry" });
        }
    });

    // --------------------------------------------------------
    // POST /api/ncaab_pickem_ats_weekly/entries/create (Join weekly pool)
    // --------------------------------------------------------
    app.post("/api/ncaab_pickem_ats_weekly/entries/create", requireAuth, async (req, res) => {
        try {
            const { entry_name, week } = req.body;
            const targetWeek = parseInt(week) || getCurrentActiveWeek();
            const finalName = entry_name?.trim() || req.user.name || "Player";

            let entry = await NcaabPickemAtsWeeklyEntries.findOne({
                where: { user_id: req.user.id, week: targetWeek }
            });

            if (entry) {
                await entry.update({ entry_name: finalName });
            } else {
                entry = await NcaabPickemAtsWeeklyEntries.create({
                    user_id: req.user.id,
                    week: targetWeek,
                    entry_name: finalName
                });
            }

            res.json({ success: true, entry });
        } catch (err) {
            console.error("Error creating weekly pick'em entry:", err);
            res.status(500).json({ error: "Failed to join weekly pool" });
        }
    });

    // --------------------------------------------------------
    // POST /api/ncaab_pickem_ats_weekly/entries/leave (Leave weekly pool)
    // --------------------------------------------------------
    app.post("/api/ncaab_pickem_ats_weekly/entries/leave", requireAuth, async (req, res) => {
        try {
            const { week } = req.body;
            const targetWeek = parseInt(week) || getCurrentActiveWeek();

            await NcaabPickemAtsWeeklyEntries.destroy({
                where: { user_id: req.user.id, week: targetWeek }
            });
            res.json({ success: true, message: `Successfully left Week ${targetWeek} pool.` });
        } catch (err) {
            console.error("Error leaving weekly pick'em pool:", err);
            res.status(500).json({ error: "Failed to leave pool" });
        }
    });

    // --------------------------------------------------------
    // GET /api/ncaab_pickem_ats_weekly/games (Fetch schedule & user picks for a week)
    // --------------------------------------------------------
    app.get("/api/ncaab_pickem_ats_weekly/games", requireAuth, async (req, res) => {
        try {
            const week = parseInt(req.query.week) || getCurrentActiveWeek();

            const games = await NcaabRegularSeasonGames.findAll({
                where: { week },
                order: [["game_date", "ASC"]]
            });

            const userPicks = await NcaabPickemAtsWeeklyPicks.findAll({
                where: { user_id: req.user.id, week },
                order: [["updatedAt", "DESC"], ["id", "DESC"]]
            });

            const pickMap = {};
            userPicks.forEach(p => {
                if (pickMap[p.game_id] === undefined) pickMap[p.game_id] = {
                    picked_team: p.picked_team,
                    is_best_bet: p.is_best_bet
                };
            });

            res.json({ games, userPicks: pickMap });
        } catch (err) {
            console.error("Error fetching weekly pick'em games:", err);
            res.status(500).json({ error: "Failed to load weekly schedule" });
        }
    });

    // --------------------------------------------------------
    // POST /api/ncaab_pickem_ats_weekly/picks (Save batch picks for the week)
    // --------------------------------------------------------
    app.post("/api/ncaab_pickem_ats_weekly/picks", requireAuth, async (req, res) => {
        const t = await db.sequelize.transaction();
        try {
            const { week, picks } = req.body;
            const targetWeek = Number.parseInt(week, 10) || getCurrentActiveWeek();
            await saveAtsWeekPicks({
                pickModel: NcaabPickemAtsWeeklyPicks,
                gameModel: NcaabRegularSeasonGames,
                userId: req.user.id,
                week: targetWeek,
                picks,
                transaction: t
            });

            await t.commit();
            res.json({ success: true, message: "Weekly picks saved successfully!" });
        } catch (err) {
            await t.rollback();
            console.error("CRITICAL Error saving weekly pick'em picks:", err);
            res.status(err.statusCode || 500).json({ error: err.message || "Failed to save picks" });
        }
    });

    // --------------------------------------------------------
    // GET /api/ncaab_pickem_ats_weekly/settings 
    // --------------------------------------------------------
    app.get("/api/ncaab_pickem_ats_weekly/settings", requireAuth, async (req, res) => {
        try {
            const SettingsModel = db.PoolSettings || db.gameSettings || db.GameSetting || db.game_settings;
            const setting = SettingsModel ? await SettingsModel.findOne({ where: { game_key: "ncaab_pickem_ats_weekly" } }) : null;

            res.json({
                title: setting?.title || "NCAAB ATS Weekly Pick 'em",
                current_week: getCurrentActiveWeek(),
                is_active: setting ? setting.is_active : true
            });
        } catch (err) {
            console.error("Error fetching weekly pool settings:", err);
            res.status(500).json({ error: "Failed to fetch settings" });
        }
    });

    // --------------------------------------------------------
    // GET /api/ncaab_pickem_ats_weekly/mypicks (Fetch user's picks and results for a week)
    // --------------------------------------------------------
    app.get("/api/ncaab_pickem_ats_weekly/mypicks", requireAuth, async (req, res) => {
        try {
            const week = parseInt(req.query.week) || getCurrentActiveWeek();

            const games = await NcaabRegularSeasonGames.findAll({
                where: { week },
                order: [["game_date", "ASC"]]
            });

            const teamNames = new Set();
            games.forEach(g => {
                if (g.home_team) teamNames.add(g.home_team);
                if (g.away_team) teamNames.add(g.away_team);
            });

            const teamsData = await NcaaTeams.findAll({
                where: { name: Array.from(teamNames) }
            });

            const teamColorMap = {};
            teamsData.forEach(t => {
                teamColorMap[t.name] = {
                    primaryColor: t.primary_color,
                    secondaryColor: t.secondary_color,
                    logo: t.logo
                };
            });

            const enhancedGames = games.map(g => {
                const gameJson = g.toJSON();
                const homeTeamMeta = teamColorMap[gameJson.home_team] || {};
                const awayTeamMeta = teamColorMap[gameJson.away_team] || {};

                return {
                    ...gameJson,
                    home_color: homeTeamMeta.primaryColor || gameJson.home_color,
                    home_secondary_color: homeTeamMeta.secondaryColor || gameJson.home_secondary_color,
                    home_logo: homeTeamMeta.logo || gameJson.home_logo,
                    away_color: awayTeamMeta.primaryColor || gameJson.away_color,
                    away_secondary_color: awayTeamMeta.secondaryColor || gameJson.away_secondary_color,
                    away_logo: awayTeamMeta.logo || gameJson.away_logo
                };
            });

            const userPicks = await NcaabPickemAtsWeeklyPicks.findAll({
                where: { user_id: req.user.id, week },
                order: [["updatedAt", "DESC"], ["id", "DESC"]]
            });

            const pickMap = {};
            userPicks.forEach(p => {
                if (pickMap[p.game_id] === undefined) pickMap[p.game_id] = {
                    picked_team: p.picked_team,
                    is_best_bet: p.is_best_bet,
                    status: p.status
                };
            });

            res.json({ games: enhancedGames, userPicks: pickMap });
        } catch (err) {
            console.error("Error fetching user weekly pickem summary:", err);
            res.status(500).json({ error: "Failed to load pick summary" });
        }
    });

    // --------------------------------------------------------
    // GET /api/ncaab_pickem_ats_weekly/matrix (Fetch group picks matrix for a week)
    // --------------------------------------------------------
    app.get("/api/ncaab_pickem_ats_weekly/matrix", requireAuth, async (req, res) => {
        try {
            const week = parseInt(req.query.week) || getCurrentActiveWeek();

            const query = `
                SELECT 
                    e.user_id,
                    e.entry_name as user_name,
                    g.id as game_id,
                    g.week,
                    g.home_team,
                    g.home_color,
                    g.home_secondary_color,
                    g.home_team_nickname,
                    g.home_logo,
                    g.home_score,
                    g.away_team,
                    g.away_color,
                    g.away_secondary_color,
                    g.away_team_nickname,
                    g.away_logo,
                    g.away_score,
                    g.game_date,
                    g.adjusted_spread,
                    g.favorite,
                    g.status,
                    p.picked_team as ats_pick,
                    p.is_best_bet,
                    g.winner,
                    g.ats_winner,
                    g.must_pick
                FROM ncaab_pickem_ats_weekly_entries e
                CROSS JOIN ncaab_regular_season_games g
                LEFT JOIN ncaab_pickem_ats_weekly_picks p ON e.user_id = p.user_id AND g.id = p.game_id AND p.week = :week
                WHERE e.week = :week AND g.week = :week
                ORDER BY e.entry_name ASC, g.game_date ASC;
            `;

            const [results] = await db.sequelize.query(query, {
                replacements: { week }
            });

            const teamNames = new Set();
            results.forEach(row => {
                if (row.home_team) teamNames.add(row.home_team);
                if (row.away_team) teamNames.add(row.away_team);
            });

            const teamsData = await NcaaTeams.findAll({
                where: { name: Array.from(teamNames) }
            });

            const teamColorMap = {};
            teamsData.forEach(t => {
                teamColorMap[t.name] = {
                    primaryColor: t.primary_color,
                    secondaryColor: t.secondary_color,
                    logo: t.logo
                };
            });

            const mappedResults = results.map(row => {
                let pickStatus = (row.pick_status || row.status || "").toLowerCase();
                const atsWinner = row.ats_winner;
                const atsPick = row.ats_pick;

                if (!pickStatus || pickStatus === "" || pickStatus === "pending") {
                    if (atsWinner && atsPick) {
                        if (atsWinner === "PUSH") {
                            pickStatus = "push";
                        } else if (atsWinner === atsPick) {
                            pickStatus = "win";
                        } else {
                            pickStatus = "loss";
                        }
                    }
                }

                const homeTeamMeta = teamColorMap[row.home_team] || {};
                const awayTeamMeta = teamColorMap[row.away_team] || {};

                return {
                    ...row,
                    home_color: homeTeamMeta.primaryColor || row.home_color,
                    home_secondary_color: homeTeamMeta.secondaryColor || row.home_secondary_color,
                    home_logo: homeTeamMeta.logo || row.home_logo,
                    away_color: awayTeamMeta.primaryColor || row.away_color,
                    away_secondary_color: awayTeamMeta.secondaryColor || row.away_secondary_color,
                    away_logo: awayTeamMeta.logo || row.away_logo,
                    pick_status: pickStatus
                };
            });

            res.json(mappedResults);
        } catch (err) {
            console.error("Error fetching weekly pickem matrix:", err);
            res.status(500).json({ error: "Failed to fetch group matrix" });
        }
    });

    // --------------------------------------------------------
    // GET /api/ncaab_pickem_ats_weekly/standings (Weekly Leaderboard)
    // --------------------------------------------------------
    app.get("/api/ncaab_pickem_ats_weekly/standings", requireAuth, async (req, res) => {
        try {
            const week = parseInt(req.query.week) || getCurrentActiveWeek();

            const query = `
                SELECT 
                    e.user_id,
                    e.entry_name,
                    SUM(CASE 
                        WHEN g.ats_winner IS NOT NULL AND g.ats_winner = p.picked_team 
                        THEN (CASE WHEN p.is_best_bet = 1 THEN 2 ELSE 1 END) 
                        ELSE 0 
                    END) as total_points,
                    SUM(CASE WHEN g.ats_winner IS NOT NULL AND g.ats_winner = p.picked_team THEN 1 ELSE 0 END) as wins,
                    SUM(CASE WHEN g.ats_winner IS NOT NULL AND g.ats_winner != 'PUSH' AND g.ats_winner != p.picked_team THEN 1 ELSE 0 END) as losses,
                    SUM(CASE WHEN g.ats_winner IS NOT NULL AND g.ats_winner = 'PUSH' THEN 1 ELSE 0 END) as pushes,
                    SUM(CASE WHEN p.is_best_bet = 1 AND g.ats_winner = p.picked_team THEN 1 ELSE 0 END) as best_bet_wins,
                    SUM(CASE WHEN p.is_best_bet = 1 AND g.ats_winner IS NOT NULL AND g.ats_winner != 'PUSH' AND g.ats_winner != p.picked_team THEN 1 ELSE 0 END) as best_bet_losses
                FROM ncaab_pickem_ats_weekly_entries e
                LEFT JOIN ncaab_pickem_ats_weekly_picks p ON e.user_id = p.user_id AND p.week = :week
                LEFT JOIN ncaab_regular_season_games g ON p.game_id = g.id AND g.week = :week
                WHERE e.week = :week
                GROUP BY e.user_id, e.entry_name
                ORDER BY total_points DESC, wins DESC;
            `;

            const [results] = await db.sequelize.query(query, {
                replacements: { week }
            });
            res.json(results);
        } catch (err) {
            console.error("Error fetching weekly pickem standings:", err);
            res.status(500).json({ error: "Failed to fetch standings" });
        }
    });

};