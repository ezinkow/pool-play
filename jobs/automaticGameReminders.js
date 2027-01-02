const moment = require("moment-timezone");
const { Op } = require("sequelize");

const CENTRAL_TIME_ZONE = "America/Chicago";
const REMINDER_LEAD_MINUTES = 30;
const NFL_EARLY_GAME_CUTOFF_HOUR = 10;
const NFL_REGULAR_KICKOFF_HOUR = 11;

const SEASON_LABELS = {
    // cfb_bowls: "CFB Bowls",
    cfb_bowls: "CFB Bowl Season",
    cfb_regular_season: "CFB Regular Season",
    mlb_playoffs: "MLB Playoffs",
    mlb_regular_season: "MLB Regular Season",
    nba_playoffs: "NBA Playoffs",
    nba_regular_season: "NBA Regular Season",
    ncaab_champweek: "NCAAB Champ Week",
    ncaab_regular_season: "NCAAB Regular Season",
    ncaab_tourney: "NCAAB Tournament",
    nfl_playoffs: "NFL Playoffs",
    nfl_regular_season: "NFL Regular Season",
    olympics: "Olympics",
    super_bowl: "Super Bowl",
    worldcup: "World Cup",
};

function getSeasonLabel(season) {
    const key = String(season || "").trim().toLowerCase();
    if (SEASON_LABELS[key]) return SEASON_LABELS[key];

    // Fallback for any future season key added to pool_settings
    return key
        .split("_")
        .filter(Boolean)
        .map(part =>
            ["cfb", "mlb", "nba", "ncaab", "nfl"].includes(part)
                ? part.toUpperCase()
                : part.charAt(0).toUpperCase() + part.slice(1)
        )
        .join(" ");
}

function getTableName(model) {
    const tableName = model.getTableName();
    return typeof tableName === "string" ? tableName : tableName.tableName;
}

function resolveEntriesModel(db, setting) {
    const patterns = [setting.model_pattern, setting.game_key].filter(Boolean);

    for (const pattern of patterns) {
        const baseName = pattern.replace(/_entries$/i, "");
        const tableName = `${baseName}_entries`.toLowerCase();
        const modelByTable = Object.values(db).find(model =>
            model && typeof model.getTableName === "function" &&
            getTableName(model).toLowerCase() === tableName
        );
        if (modelByTable) return modelByTable;

        const modelName = baseName
            .split("_")
            .map(part => part.charAt(0).toUpperCase() + part.slice(1))
            .join("") + "Entries";
        if (db[modelName]) return db[modelName];
    }

    return null;
}

function resolveGamesModel(db, setting) {
    if (setting.games_model_name && db[setting.games_model_name]) {
        return [setting.games_model_name, db[setting.games_model_name]];
    }

    if (setting.games_table) {
        const modelEntry = Object.entries(db).find(([, model]) =>
            model && typeof model.getTableName === "function" &&
            getTableName(model).toLowerCase() === setting.games_table.toLowerCase()
        );
        if (modelEntry) return modelEntry;
    }

    return null;
}

function getLeagueLabel(setting) {
    const source = String(setting.game_label || setting.game_key || "").trim();
    return source.split(/[\s_]+/)[0].toUpperCase();
}

function getPicksPageUrl(setting, baseUrl) {
    const route = String(setting.url_path || "").trim();
    if (!route.startsWith("/") || route.startsWith("//") || /[?#\\\s]/.test(route)) {
        return null;
    }

    const poolPath = route.replace(/\/+$/, "");
    if (!poolPath || poolPath === "/") return null;

    let pickRoute = null;
    let navLinks = setting.nav_links;
    if (typeof navLinks === "string") {
        try {
            navLinks = JSON.parse(navLinks);
        } catch (err) {
            console.error(`[Reminder Worker] Could not parse navigation links for pool "${setting.game_key}".`, err);
            navLinks = null;
        }
    }

    if (Array.isArray(navLinks)) {
        const pickLink = navLinks.find(link => /make picks/i.test(String(link.label || ""))) ||
            navLinks.find(link =>
                /picks|bracket|rosterpicks|countrypicks/i.test(String(link.to || "")) &&
                !/my(picks|bracket|roster)/i.test(String(link.to || ""))
            );
        if (pickLink && pickLink.to && !/^https?:\/\//i.test(pickLink.to)) {
            const suffix = String(pickLink.to).trim();
            pickRoute = suffix === "/"
                ? poolPath
                : `${poolPath}/${suffix.replace(/^\/+/, "")}`;
        }
    }

    if (!pickRoute) {
        const specialPickRoutes = {
            ncaab_tourney_bracket: "/bracket",
            nfl_playoffs_dfs: "/rosterpicks",
            olympics: "/countrypicks",
            ncaab_tourney_squares: "/grid",
            nfl_super_bowl_squares: "/grid",
        };
        const specialRoute = specialPickRoutes[setting.game_key];
        pickRoute = `${poolPath}${specialRoute || "/picks"}`;
    }

    return `${baseUrl.replace(/\/+$/, "")}/#${pickRoute}`;
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    })[character]);
}

function buildPoolReminderMessage(poolSettings, slot, baseUrl) {
    const leagues = Array.from(new Set(poolSettings.map(getLeagueLabel).filter(Boolean)));
    const leagueDescription = leagues.length ? ` ${leagues.join(" and ")}` : "";
    const gameTime = moment(slot.gameAt).tz(CENTRAL_TIME_ZONE).format("h:mm A");
    const message = slot.kind === "first-game"
        ? `Make your${leagueDescription} picks before the first game starts at ${gameTime} Central Time today.`
        : `The regular NFL kickoff block starts at ${gameTime} Central Time today. Make your${leagueDescription} picks before those games begin.`;
    const links = poolSettings
        .map(setting => {
            const url = getPicksPageUrl(setting, baseUrl);
            if (!url) return null;
            const label = setting.game_label || setting.game_key;
            return `<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`;
        })
        .filter(Boolean);

    return links.length
        ? `${message}<br><br><strong>Your picks pages:</strong><br>${links.join("<br>")}`
        : message;
}

function validScheduledGames(games) {
    return games
        .map(game => ({
            gameAt: new Date(game.game_date),
            status: `${game.status || ""} ${game.live_status || ""}`.toUpperCase(),
        }))
        .filter(game =>
            !Number.isNaN(game.gameAt.getTime()) &&
            !/CANCEL|POSTPONED/.test(game.status)
        )
        .sort((a, b) => a.gameAt - b.gameAt);
}

function getDailyReminderSlots(allGames, nflGames, timeZone = CENTRAL_TIME_ZONE) {
    const gamesByDay = new Map();
    const nflGamesByDay = new Map();

    function groupByDay(games, groups) {
        for (const game of validScheduledGames(games)) {
            const day = moment(game.gameAt).tz(timeZone).format("YYYY-MM-DD");
            const dayGames = groups.get(day) || [];
            dayGames.push(game);
            groups.set(day, dayGames);
        }
    }

    groupByDay(allGames, gamesByDay);
    groupByDay(nflGames, nflGamesByDay);

    const slots = [];
    for (const [day, games] of gamesByDay) {
        const firstGame = games[0];
        slots.push({
            day,
            kind: "first-game",
            gameAt: firstGame.gameAt,
            reminderAt: moment(firstGame.gameAt).subtract(REMINDER_LEAD_MINUTES, "minutes").toDate(),
        });
    }

    for (const [day, games] of nflGamesByDay) {
        const firstGameLocal = moment(games[0].gameAt).tz(timeZone);
        if (firstGameLocal.hour() >= NFL_EARLY_GAME_CUTOFF_HOUR) continue;

        const regularKickoff = games.find(game => {
            const localKickoff = moment(game.gameAt).tz(timeZone);
            return localKickoff.hour() >= NFL_REGULAR_KICKOFF_HOUR;
        });
        if (!regularKickoff) continue;

        slots.push({
            day,
            kind: "nfl-regular-kickoff",
            gameAt: regularKickoff.gameAt,
            reminderAt: moment(regularKickoff.gameAt).subtract(REMINDER_LEAD_MINUTES, "minutes").toDate(),
        });
    }

    return slots.sort((a, b) => a.reminderAt - b.reminderAt);
}

async function getActivePoolMemberships(db, settings) {
    const poolMembers = new Map();
    const userIds = new Set();

    for (const setting of settings) {
        const Entries = resolveEntriesModel(db, setting);
        if (!Entries) {
            console.error(`[Reminder Worker] No entries model found for active pool "${setting.game_key}".`);
            continue;
        }

        const attributes = Entries.rawAttributes || {};
        const selectedAttributes = ["user_id"];
        if (attributes.is_eliminated) selectedAttributes.push("is_eliminated");

        const entries = await Entries.findAll({ attributes: selectedAttributes });
        const memberIds = new Set();
        for (const entry of entries) {
            const isEliminated = [true, 1, "1"].includes(entry.is_eliminated);
            if (entry.user_id != null && !isEliminated) {
                userIds.add(entry.user_id);
                memberIds.add(entry.user_id);
            }
        }
        poolMembers.set(setting.game_key, memberIds);
    }

    if (userIds.size === 0) return [];

    const users = await db.Users.findAll({
        where: {
            id: { [Op.in]: Array.from(userIds) },
            email: { [Op.ne]: "" },
        },
        attributes: ["id", "email", "name"],
    });

    return users
        .filter(user => user.email && user.email.trim())
        .map(user => ({
            id: user.id,
            email: user.email,
            name: user.name,
            poolSettings: settings.filter(setting => poolMembers.get(setting.game_key)?.has(user.id)),
        }));
}

async function scheduleDueAutomaticReminders(db, now = new Date()) {
    const PoolSettings = db.PoolSettings;
    const settings = await PoolSettings.findAll({ where: { is_active: true } });
    const gamesByModel = new Map();
    const seasons = new Map();
    const today = moment(now).tz(CENTRAL_TIME_ZONE).startOf("day");
    const scheduleEnd = today.clone().add(7, "days").endOf("day");

    for (const setting of settings) {
        const season = String(setting.season || "").trim();
        if (!season) {
            console.error(`[Reminder Worker] Active pool "${setting.game_key}" has no season; it cannot be grouped for reminders.`);
            continue;
        }

        if (!seasons.has(season)) {
            seasons.set(season, { settings: [], games: [], nflGames: [] });
        }
        const seasonGroup = seasons.get(season);
        seasonGroup.settings.push(setting);

        const resolvedGameModel = resolveGamesModel(db, setting);
        if (!resolvedGameModel) {
            if (setting.games_model_name || setting.games_table) {
                console.error(`[Reminder Worker] Active pool "${setting.game_key}" has no registered games model.`);
            }
            continue;
        }
        const [modelName, GameModel] = resolvedGameModel;
        if (!GameModel || !GameModel.rawAttributes || !GameModel.rawAttributes.game_date) {
            console.error(`[Reminder Worker] Active pool "${setting.game_key}" has a games model without a game_date field.`);
            continue;
        }

        if (!gamesByModel.has(modelName)) {
            const attributes = GameModel.rawAttributes;
            const selectedAttributes = ["game_date"];
            if (attributes.status) selectedAttributes.push("status");
            if (attributes.live_status) selectedAttributes.push("live_status");

            const games = await GameModel.findAll({
                where: {
                    game_date: {
                        [Op.gte]: today.toDate(),
                        [Op.lte]: scheduleEnd.toDate(),
                    },
                },
                attributes: selectedAttributes,
                order: [["game_date", "ASC"]],
            });
            gamesByModel.set(modelName, games);
        }

        const games = gamesByModel.get(modelName);
        const isNflRegularSeason = modelName.toLowerCase().includes("nflregularseasongames");
        seasonGroup.games.push(...games);
        if (isNflRegularSeason) seasonGroup.nflGames.push(...games);
    }

    const defaultBaseUrl = process.env.NODE_ENV === "production"
        ? "https://pool-play.herokuapp.com"
        : "http://localhost:3000";
    const baseUrl = (process.env.APP_URL || defaultBaseUrl).replace(/\/+$/, "");

    for (const [season, seasonGroup] of seasons) {
        const dueSlots = getDailyReminderSlots(seasonGroup.games, seasonGroup.nflGames)
            .filter(slot =>
                slot.gameAt > now &&
                slot.reminderAt.getTime() <= now.getTime() + 60_000
            );
        if (dueSlots.length === 0) continue;

        const recipients = await getActivePoolMemberships(db, seasonGroup.settings);
        for (const slot of dueSlots) {
            const seasonLabel = getSeasonLabel(season);
            const slotLabel = slot.kind === "first-game" ? "first game" : "NFL regular kickoff";
            const subject = `Pool Play reminder - ${seasonLabel} (${slot.day}, ${slotLabel})`;
            const sendAt = slot.reminderAt > now ? slot.reminderAt : now;

            for (const user of recipients) {
                const message = buildPoolReminderMessage(user.poolSettings, slot, baseUrl);
                const existing = await db.Reminder.findOne({
                    where: { user_id: user.id, subject },
                });
                if (existing) continue;

                await db.Reminder.create({
                    user_id: user.id,
                    email: user.email,
                    subject,
                    message,
                    send_at: sendAt,
                    sent: false,
                });
            }
        }
    }
}

module.exports = {
    CENTRAL_TIME_ZONE,
    buildPoolReminderMessage,
    getActivePoolMemberships,
    getDailyReminderSlots,
    getLeagueLabel,
    getSeasonLabel,
    getPicksPageUrl,
    resolveEntriesModel,
    resolveGamesModel,
    scheduleDueAutomaticReminders,
};
