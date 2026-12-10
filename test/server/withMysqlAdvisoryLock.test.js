const test = require("node:test");
const assert = require("node:assert/strict");
const withMysqlAdvisoryLock = require("../../jobs/withMysqlAdvisoryLock");

function createSequelize(queryResults) {
    const queries = [];
    let rolledBack = false;
    return {
        queries,
        get rolledBack() {
            return rolledBack;
        },
        async transaction() {
            return {
                async rollback() {
                    rolledBack = true;
                },
            };
        },
        async query(sql, options) {
            queries.push({ sql, options });
            return queryResults.shift();
        },
    };
}

test("skips the batch when another dyno holds the lock", async () => {
    const sequelize = createSequelize([[[{ acquired: 0 }], []]]);
    let taskRan = false;

    const result = await withMysqlAdvisoryLock(sequelize, "scheduled-sync", async () => {
        taskRan = true;
    });

    assert.deepEqual(result, { acquired: false });
    assert.equal(taskRan, false);
    assert.equal(sequelize.rolledBack, true);
    assert.equal(sequelize.queries.length, 1);
});

test("releases the lock and connection after a successful batch", async () => {
    const sequelize = createSequelize([[[{ acquired: 1 }], []], [[{ released: 1 }], []]]);
    const result = await withMysqlAdvisoryLock(sequelize, "scheduled-sync", async () => "done");

    assert.deepEqual(result, { acquired: true, value: "done" });
    assert.equal(sequelize.queries.length, 2);
    assert.match(sequelize.queries[1].sql, /RELEASE_LOCK/);
    assert.equal(sequelize.rolledBack, true);
});

test("releases the lock when the batch fails", async () => {
    const sequelize = createSequelize([[[{ acquired: 1 }], []], [[{ released: 1 }], []]]);

    await assert.rejects(
        withMysqlAdvisoryLock(sequelize, "scheduled-sync", async () => {
            throw new Error("sync failed");
        }),
        /sync failed/
    );
    assert.equal(sequelize.queries.length, 2);
    assert.equal(sequelize.rolledBack, true);
});
