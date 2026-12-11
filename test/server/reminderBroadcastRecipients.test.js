const test = require("node:test");
const assert = require("node:assert/strict");
const db = require("../../models");
const registerReminderRoutes = require("../../routes/reminders_api_routes");

const originalFindByPk = db.PoolSettings.findByPk;
const originalQuery = db.sequelize.query;
const handlers = new Map();

registerReminderRoutes({
    get(path, ...args) {
        handlers.set(path, args[args.length - 1]);
    },
    post(path, ...args) {
        handlers.set(path, args[args.length - 1]);
    },
    delete(path, ...args) {
        handlers.set(path, args[args.length - 1]);
    },
});

test.after(() => {
    db.PoolSettings.findByPk = originalFindByPk;
    db.sequelize.query = originalQuery;
});

async function invokeRoute(path, body) {
    const response = {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(value) {
            this.body = value;
            return this;
        },
    };

    await handlers.get(path)({ user: { is_admin: true }, body }, response);
    return response;
}

function configurePoolSettings() {
    db.PoolSettings.findByPk = async gameKey => ({
        game_key: gameKey,
        model_pattern: null,
    });
}

test("immediate all-users broadcasts exclude members of the selected pool", async () => {
    configurePoolSettings();
    let query;
    db.sequelize.query = async sql => {
        query = sql;
        return [[], []];
    };

    const response = await invokeRoute("/api/admin/reminders/broadcast", {
        pool_key: "all_users",
        exclude_pool_key: "cfb_bowl_pickem",
        subject: "Reminder",
        message: "Join the pool",
    });

    assert.equal(response.statusCode, 404);
    assert.match(query, /NOT EXISTS/);
    assert.match(query, /cfb_bowl_pickem_entries/);
});

test("scheduled all-users broadcasts apply the same pool exclusion", async () => {
    configurePoolSettings();
    let query;
    db.sequelize.query = async sql => {
        query = sql;
        return [[], []];
    };

    const response = await invokeRoute("/api/admin/reminders/schedule-broadcast", {
        pool_key: "all_users",
        exclude_pool_key: "cfb_bowl_pickem",
        subject: "Reminder",
        message: "Join the pool",
        send_at: "2026-12-01T10:00",
    });

    assert.equal(response.statusCode, 404);
    assert.match(query, /u\.id AS user_id/);
    assert.match(query, /NOT EXISTS/);
    assert.match(query, /cfb_bowl_pickem_entries/);
});

test("pool-specific broadcasts continue querying configured participants", async () => {
    configurePoolSettings();
    let query;
    db.sequelize.query = async sql => {
        query = sql;
        return [[], []];
    };

    const response = await invokeRoute("/api/admin/reminders/broadcast", {
        pool_key: "cfb_bowl_pickem",
        subject: "Reminder",
        message: "Pool update",
    });

    assert.equal(response.statusCode, 404);
    assert.match(query, /JOIN .*cfb_bowl_pickem_entries/);
});

test("pool exclusions are rejected for pool-specific broadcasts", async () => {
    let queryCalled = false;
    db.sequelize.query = async () => {
        queryCalled = true;
        return [[], []];
    };

    const response = await invokeRoute("/api/admin/reminders/broadcast", {
        pool_key: "cfb_bowl_pickem",
        exclude_pool_key: "nfl_pickem_ats",
        subject: "Reminder",
        message: "Join the pool",
    });

    assert.equal(response.statusCode, 400);
    assert.equal(queryCalled, false);
});

test("unconfigured exclusion pools are rejected", async () => {
    let queryCalled = false;
    db.PoolSettings.findByPk = async () => null;
    db.sequelize.query = async () => {
        queryCalled = true;
        return [[], []];
    };

    const response = await invokeRoute("/api/admin/reminders/broadcast", {
        pool_key: "all_users",
        exclude_pool_key: "unknown_pool",
        subject: "Reminder",
        message: "Join the pool",
    });

    assert.equal(response.statusCode, 400);
    assert.equal(queryCalled, false);
});
