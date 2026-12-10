const test = require("node:test");
const assert = require("node:assert/strict");
const { Op } = require("sequelize");
const {
    getActivePoolMemberships,
    getDailyReminderSlots,
    getLeagueLabel,
    getPicksPageUrl,
    resolveEntriesModel,
    resolveGamesModel,
    scheduleDueAutomaticReminders,
} = require("../../jobs/automaticGameReminders");

function game(game_date, status = "STATUS_SCHEDULED") {
    return { game_date: new Date(game_date), status };
}

test("uses the first game of each Central Time date within a pool", () => {
    const slots = getDailyReminderSlots([
        game("2026-12-10T18:00:00Z"),
        game("2026-12-10T16:30:00Z"),
        game("2026-12-11T17:00:00Z"),
    ], []);

    assert.deepEqual(
        slots.filter(slot => slot.kind === "first-game").map(slot => ({
            day: slot.day,
            gameAt: slot.gameAt.toISOString(),
            reminderAt: slot.reminderAt.toISOString(),
        })),
        [
            {
                day: "2026-12-10",
                gameAt: "2026-12-10T16:30:00.000Z",
                reminderAt: "2026-12-10T16:00:00.000Z",
            },
            {
                day: "2026-12-11",
                gameAt: "2026-12-11T17:00:00.000Z",
                reminderAt: "2026-12-11T16:30:00.000Z",
            },
        ]
    );
});

test("calculates a first-game slot from each pool's own schedule", () => {
    const poolOne = getDailyReminderSlots([game("2026-12-10T16:30:00Z")], []);
    const poolTwo = getDailyReminderSlots([game("2026-12-10T18:00:00Z")], []);

    assert.equal(poolOne[0].reminderAt.toISOString(), "2026-12-10T16:00:00.000Z");
    assert.equal(poolTwo[0].reminderAt.toISOString(), "2026-12-10T17:30:00.000Z");
});

test("adds a second reminder before the regular NFL kickoff block after an early game", () => {
    const slots = getDailyReminderSlots(
        [
            game("2026-12-10T14:30:00Z"),
            game("2026-12-10T18:00:00Z"),
            game("2026-12-10T19:00:00Z"),
        ],
        [
            game("2026-12-10T14:30:00Z"),
            game("2026-12-10T18:00:00Z"),
            game("2026-12-10T19:00:00Z"),
        ]
    );

    assert.deepEqual(
        slots.map(slot => [slot.kind, slot.gameAt.toISOString(), slot.reminderAt.toISOString()]),
        [
            ["first-game", "2026-12-10T14:30:00.000Z", "2026-12-10T14:00:00.000Z"],
            ["nfl-regular-kickoff", "2026-12-10T18:00:00.000Z", "2026-12-10T17:30:00.000Z"],
        ]
    );
});

test("does not add an NFL kickoff reminder without an early game or a later kickoff", () => {
    const noEarlyGame = getDailyReminderSlots(
        [game("2026-12-10T18:00:00Z"), game("2026-12-10T20:00:00Z")],
        [game("2026-12-10T18:00:00Z"), game("2026-12-10T20:00:00Z")]
    );
    const noRegularBlock = getDailyReminderSlots(
        [game("2026-12-10T14:30:00Z"), game("2026-12-10T16:00:00Z")],
        [game("2026-12-10T14:30:00Z"), game("2026-12-10T16:00:00Z")]
    );

    assert.equal(noEarlyGame.filter(slot => slot.kind === "nfl-regular-kickoff").length, 0);
    assert.equal(noRegularBlock.filter(slot => slot.kind === "nfl-regular-kickoff").length, 0);
});

test("keeps completed kickoffs for daily grouping but ignores postponed games", () => {
    const slots = getDailyReminderSlots([
        game("2026-12-10T14:00:00Z", "STATUS_POSTPONED"),
        game("2026-12-10T14:30:00Z", "STATUS_FINAL"),
        game("2026-12-10T18:00:00Z"),
    ], []);

    assert.equal(slots.length, 1);
    assert.equal(slots[0].gameAt.toISOString(), "2026-12-10T14:30:00.000Z");
});

test("still detects the NFL noon block after the early game has finished", () => {
    const games = [
        game("2026-12-10T14:30:00Z", "STATUS_FINAL"),
        game("2026-12-10T18:00:00Z"),
    ];
    const slots = getDailyReminderSlots(games, games);

    assert.deepEqual(
        slots.map(slot => [slot.kind, slot.gameAt.toISOString()]),
        [
            ["first-game", "2026-12-10T14:30:00.000Z"],
            ["nfl-regular-kickoff", "2026-12-10T18:00:00.000Z"],
        ]
    );
});

test("resolves pool entry models by their configured table name", () => {
    const entriesModel = {
        getTableName: () => "nfl_pickem_ats_entries",
    };
    const db = { NflPickemAtsEntries: entriesModel };

    assert.equal(
        resolveEntriesModel(db, { game_key: "nfl_pickem_ats" }),
        entriesModel
    );
});

test("resolves a game model by its configured table when no model name is set", () => {
    const gamesModel = {
        getTableName: () => "nfl_regular_season_games",
    };

    assert.deepEqual(
        resolveGamesModel({ NflRegularSeasonGames: gamesModel }, {
            games_table: "nfl_regular_season_games",
        }),
        ["NflRegularSeasonGames", gamesModel]
    );
});

test("derives league labels and direct HashRouter picks links from pool settings", () => {
    assert.equal(getLeagueLabel({ game_label: "NFL Pick'em ATS", game_key: "ignored" }), "NFL");
    assert.equal(getLeagueLabel({ game_key: "ncaab_pickem_ats" }), "NCAAB");
    assert.equal(
        getPicksPageUrl({ url_path: "/nflpickemats/" }, "https://pool-play.herokuapp.com/"),
        "https://pool-play.herokuapp.com/#/nflpickemats/picks"
    );
    assert.equal(
        getPicksPageUrl({
            url_path: "/nflplayoffsdfs",
            nav_links: [{ to: "/rosterpicks", label: "Make Picks" }],
        }, "https://pool-play.herokuapp.com"),
        "https://pool-play.herokuapp.com/#/nflplayoffsdfs/rosterpicks"
    );
    assert.equal(
        getPicksPageUrl({ game_key: "ncaab_tourney_bracket", url_path: "/bracket" }, "https://pool-play.herokuapp.com"),
        "https://pool-play.herokuapp.com/#/bracket/bracket"
    );
    assert.equal(getPicksPageUrl({ url_path: "//external.example" }, "https://pool-play.herokuapp.com"), null);
});

test("deduplicates pool members and excludes eliminated survivor entries", async () => {
    const activeSurvivorEntries = {
        rawAttributes: { user_id: {}, is_eliminated: {} },
        findAll: async () => [
            { user_id: 1, is_eliminated: false },
            { user_id: 2, is_eliminated: 1 },
        ],
        getTableName: () => "nfl_survivor_entries",
    };
    const activeAtsEntries = {
        rawAttributes: { user_id: {} },
        findAll: async () => [{ user_id: 1 }, { user_id: 3 }],
        getTableName: () => "nfl_pickem_ats_entries",
    };
    const db = {
        NflSurvivorEntries: activeSurvivorEntries,
        NflPickemAtsEntries: activeAtsEntries,
        Users: {
            findAll: async ({ where }) => {
                assert.deepEqual(where.id[Op.in], [1, 3]);
                return [
                    { id: 1, email: "one@example.com", name: "One" },
                    { id: 3, email: "three@example.com", name: "Three" },
                ];
            },
        },
    };

    const recipients = await getActivePoolMemberships(db, [
        { game_key: "nfl_survivor" },
        { game_key: "nfl_pickem_ats" },
    ]);

    assert.deepEqual(
        recipients.map(user => [user.id, user.poolSettings.map(setting => setting.game_key)]),
        [
            [1, ["nfl_survivor", "nfl_pickem_ats"]],
            [3, ["nfl_pickem_ats"]],
        ]
    );
});

test("combines same-season pool memberships into one email with a link for each pool", async () => {
    const now = new Date("2026-12-10T17:30:00Z");
    const reminders = [];
    const poolSettings = [
        {
            game_key: "nfl_pickem_ats",
            game_label: "NFL Pick'em ATS",
            model_pattern: "nfl_pickem_ats",
            season: "2026",
            url_path: "/nflpickemats",
            games_model_name: "PoolOneGames",
        },
        {
            game_key: "nfl_survivor",
            game_label: "NFL Survivor",
            model_pattern: "nfl_survivor",
            season: "2026",
            url_path: "/nflsurvivor",
            games_model_name: "PoolTwoGames",
        },
    ];
    const entriesModel = (tableName, userId) => ({
        rawAttributes: { user_id: {} },
        getTableName: () => tableName,
        findAll: async () => [{ user_id: userId }],
    });
    const gamesModel = gameAt => ({
        rawAttributes: { game_date: {}, status: {} },
        findAll: async () => [{ game_date: new Date(gameAt), status: "STATUS_SCHEDULED" }],
    });
    const db = {
        PoolSettings: { findAll: async () => poolSettings },
        PoolOneGames: gamesModel("2026-12-10T18:00:00Z"),
        PoolTwoGames: gamesModel("2026-12-10T19:00:00Z"),
        NflPickemAtsEntries: entriesModel("nfl_pickem_ats_entries", 1),
        NflSurvivorEntries: entriesModel("nfl_survivor_entries", 1),
        Users: {
            findAll: async ({ where }) => where.id[Op.in].map(id => ({
                id,
                email: `user${id}@example.com`,
                name: `User ${id}`,
            })),
        },
        Reminder: {
            findOne: async ({ where }) => reminders.find(reminder =>
                reminder.user_id === where.user_id && reminder.subject === where.subject
            ) || null,
            create: async reminder => reminders.push(reminder),
        },
    };

    await scheduleDueAutomaticReminders(db, now);
    await scheduleDueAutomaticReminders(db, now);

    assert.equal(reminders.length, 1);
    assert.equal(reminders[0].user_id, 1);
    assert.equal(reminders[0].subject, "Pool Play reminder 2026 2026-12-10 first game");
    assert.equal(reminders[0].send_at.toISOString(), now.toISOString());
    assert.match(reminders[0].message, /Make your NFL picks/);
    assert.match(reminders[0].message, /#\/nflpickemats\/picks/);
    assert.match(reminders[0].message, /#\/nflsurvivor\/picks/);
});
