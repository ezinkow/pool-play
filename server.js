require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const bodyParser = require("body-parser");
const cron = require('node-cron');
const requireApiMutationAuth = require("./middleware/requireApiMutationAuth");
const withMysqlAdvisoryLock = require("./jobs/withMysqlAdvisoryLock");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(bodyParser.json());
app.use("/api", requireApiMutationAuth);

if (process.env.NODE_ENV === "production") {
  app.use(express.static("client/build"));
}

// ── 1. IMPORT DATABASE OBJECT FIRST ──────────────────────────────────────────
const db = require("./models");

// ── 2. INITIALIZE SYNCHRONIZATION MATRIX ─────────────────────────────────────
// NOTE: Turn force: false and alter: false once your tables create so you don't drop data!
db.sequelize.sync({ force: false, alter: false }).then(() => {
  // ── 3. MOVED INSIDE: Routes only load AFTER tables exist ────────────────────

  // Global api routes
  require("./routes/global_api_routes.js")(app);
  require("./routes/team_colors_api_routes.js")(app);

  // Email Reminders API
  require("./routes/reminders_api_routes.js")(app);

  // Admin api routes
  require("./routes/admin_api_routes.js")(app);

  // CFB Pickem
  require("./routes/cfb_ats_api_routes.js")(app);

  // CFB Bowl Confidence Pickem
  require("./routes/cfb_bowl_confidence.js")(app);

  // MLB Home Run Derby
  require("./routes/mlb_hrd_api_routes.js")(app);

  // NBA Playoffs
  require("./routes/nba/entries-api-routes.js")(app);
  require("./routes/nba/series-api-routes.js")(app);
  require("./routes/nba/picks-api-routes.js")(app);
  require("./routes/nba/standings-api-routes.js")(app);
  require("./routes/nba/tiebreaker-api-routes.js")(app);
  require("./routes/nba/admin-api-routes.js")(app);

  // NBA Regular Season
  require("./routes/nba_regular_season_api_routes.js")(app);

  // NBA Survivor
  require("./routes/nba_survivor_api_routes.js")(app);

  // NCAAB Bracket
  require("./routes/bracket/picks-api-routes.js")(app);
  require("./routes/bracket/games-api-routes.js")(app);
  require("./routes/bracket/entries-api-routes.js")(app);
  require("./routes/bracket/standings-api-routes.js")(app);
  require("./routes/bracket/scoreboard-api-routes.js")(app);
  require("./routes/bracket/adminRefreshGames.js")(app);
  require("./routes/bracket/picksdisplay-api-routes.js")(app);
  require("./routes/bracket/tiebreaker-api-routes.js")(app);

  // NCAAB Champ Week
  require("./routes/champweek_pickem/picks-api-routes.js")(app);
  require("./routes/champweek_pickem/games-api-routes.js")(app);
  require("./routes/champweek_pickem/entries-api-routes.js")(app);
  require("./routes/champweek_pickem/standings-api-routes.js")(app);
  require("./routes/champweek_pickem/scoreboard-api-routes.js")(app);
  require("./routes/champweek_pickem/adminRefreshGames.js")(app);
  require("./routes/champweek_pickem/picksdisplay-api-routes.js")(app);
  require("./routes/champweek_pickem/tiebreaker-api-routes.js")(app);
  
    // NCAAB Pick em ATS
    require("./routes/ncaab_ats_api_routes.js")(app);
  
    // NCAAB Pick em ATS Weekly
    require("./routes/ncaab_ats_weekly_api_routes.js")(app);

  // NCAAB Tourney Pickem
  require("./routes/tourney_pickem/picks-api-routes.js")(app);
  require("./routes/tourney_pickem/games-api-routes.js")(app);
  require("./routes/tourney_pickem/entries-api-routes.js")(app);
  require("./routes/tourney_pickem/standings-api-routes.js")(app);
  require("./routes/tourney_pickem/scoreboard-api-routes.js")(app);
  require("./routes/tourney_pickem/adminRefreshGames.js")(app);
  require("./routes/tourney_pickem/picksdisplay-api-routes.js")(app);
  require("./routes/tourney_pickem/picksdisplay-api-routes.js")(app);

  // NCAAB Tourney Squares
  require("./routes/tourney_squares/entries-api-routes.js")(app);
  require("./routes/tourney_squares/grid-api-routes.js")(app);

  // NFL Playoffs
  require("./routes/nfl_playoffs_api_routes.js")(app);

  // NFL Playoffs DFS
  require("./routes/nfl/rosters-api-routes.js")(app);
  require("./routes/nfl/playerpools-api-routes.js")(app);
  require("./routes/nfl/entries-api-routes.js")(app);
  require("./routes/nfl/standings-api-routes.js")(app);
  require("./routes/nfl/startingrosters-api-routes.js")(app);
  require("./routes/nfl/gamestates-api-routes.js")(app);

  // NFL Playoffs Pick Three
  require("./routes/nfl_playoffs_pickthree_api_routes.js")(app);

  // NFL Regular Season Games
  require("./routes/nfl_regular_season_api_routes.js")(app);

  // NFL ATS
  require("./routes/nfl_ats_api_routes.js")(app);

  // NFL BTS
  require("./routes/nfl_bts_api_routes.js")(app);

  // NFL Survivor
  require("./routes/nfl_survivor_api_routes.js")(app);

  // NFL Survivor 2nd Chance
  require("./routes/nfl_survivor_secondchance_api_routes.js")(app);

  // MLB
  require("./routes/mlb_playoffs_api_routes.js")(app);

  // Olympics
  require("./routes/olympics_api_routes.js")(app);

  // World Cup
  require("./routes/world_cup_api_routes.js")(app);

  // ── 4. MOVED INSIDE: Background jobs can safely execute query sets ────────
  const syncCfbRegSeason = require("./syncs/cfb_season/sync.js");
  const syncCfbBowlSeason = require("./syncs/cfb_bowl_season/sync.js");
  const syncMlbSeason = require("./syncs/mlb_season/sync.js");
  const syncMlbPlayoffs = require("./syncs/mlb_playoffs/sync.js");
  const syncNbaPlayoffs = require("./syncs/nba_playoffs/sync.js");
  const syncNbaSeason = require("./syncs/nba_season/sync.js");
  const syncNcaabTourney = require("./syncs/ncaab_tourney/sync.js");
  const syncNcaabChampWeekPickem = require("./syncs/ncaab_champweek/sync.js");
  const syncNcaabSeason = require("./syncs/ncaab_season/sync.js");
  const syncNflSeason = require("./syncs/nfl_season/sync.js");
  const syncNflPlayoffsPlayerScores = require("./syncs/nfl_playoffs/sync.js");
  const syncOlympics = require("./syncs/olympics/sync.js");
  const syncWorldCup = require("./syncs/world_cup/sync.js");

  //email reminders
  const startReminderCron = require("./jobs/reminderWorker");

  // Add SyncStatus model import or access it via db.SyncStatus

  async function runSync() {
    try {
      const lockResult = await withMysqlAdvisoryLock(
        db.sequelize,
        "poolplay:scheduled-sync",
        async () => {
          const syncTasks = [
            { route: "cfb_bowl_season", run: syncCfbBowlSeason },
            { route: "cfb_season", run: syncCfbRegSeason },
            { route: "mlb_season", run: syncMlbSeason },
            { route: "mlb_playoffs", run: syncMlbPlayoffs },
            { route: "nba_season", run: syncNbaSeason },
            { route: "nba_playoffs", run: syncNbaPlayoffs },
            { route: "ncaab_champweek", run: syncNcaabChampWeekPickem },
            { route: "ncaab_season", run: syncNcaabSeason },
            { route: "ncaab_tourney", run: syncNcaabTourney },
            { route: "nfl_season", run: syncNflSeason },
            { route: "nfl_playoffs", run: syncNflPlayoffsPlayerScores },
            { route: "olympics", run: syncOlympics },
            { route: "world_cup", run: syncWorldCup }
          ];

          const syncStatuses = await db.SyncStatus.findAll();
          const statusMap = {};
          syncStatuses.forEach(s => {
            statusMap[s.sync_file_route] = s;
          });

          for (const task of syncTasks) {
            const record = statusMap[task.route];
            if (!record || !(record.sync_enabled === true || record.sync_enabled === 1)) continue;

            try {
              await task.run();
            } catch (taskErr) {
              console.error(`Sync execution failed for [${task.route}]:`, taskErr.message);
            }
          }
        }
      );
      if (!lockResult.acquired) console.info("Skipping sync batch; another process holds the lock.");
    } catch (err) {
      console.error("Background job batch failed:", err);
    }
  }

  //run on startup
  runSync();

  // Start background email worker once on startup
  startReminderCron();

  cron.schedule('0,02,05,10,20,30,35,40,50 * * * *', () => {
    runSync();
  });

  if (process.env.NODE_ENV === "production") {
    app.get("*", (req, res) => {
      res.sendFile(path.resolve(__dirname, "client", "build", "index.html"));
    });
  }

  // ── 5. START SERVER LISTENER ───────────────────────────────────────────────
  app.listen(PORT, () => {
    console.log(`App listening on PORT ${PORT}`);
  });
}).catch(err => {
  console.error("❌ Database sync step structurally failed:", err);
});