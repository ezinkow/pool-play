"use strict";

require("dotenv").config();

const { PoolMetadata, PoolSettings, sequelize } = require("../models");

const GAME_KEYS = {
    nba: { key: "nba_playoffs", route: "nbaplayoffs" },
    mlb: { key: "mlb_playoffs", route: "mlbplayoffs" },
};

function renameNavLinks(value) {
    if (typeof value === "string") {
        if (value === "nba") return "nba_playoffs";
        if (value === "/nba") return "/nbaplayoffs";
        if (value === "mlb") return "mlb_playoffs";
        if (value === "/mlb") return "/mlbplayoffs";
        return value;
    }

    if (Array.isArray(value)) {
        return value.map(renameNavLinks);
    }

    if (value && typeof value === "object") {
        return Object.fromEntries(
            Object.entries(value).map(([key, child]) => [key, renameNavLinks(child)])
        );
    }

    return value;
}

function renameRoute(value, oldRoute, newRoute) {
    if (value === oldRoute) return newRoute;
    if (value === `/${oldRoute}`) return `/${newRoute}`;
    return value;
}

async function assertNoDuplicateKeys(Model, label, transaction) {
    const rows = await Model.findAll({ attributes: ["game_key"], transaction });
    const keys = new Set(rows.map(row => row.game_key));

    for (const [oldKey, { key: newKey }] of Object.entries(GAME_KEYS)) {
        if (keys.has(oldKey) && keys.has(newKey)) {
            throw new Error(`${label} contains both "${oldKey}" and "${newKey}". Resolve the duplicate before migrating.`);
        }
    }
}

async function migratePoolSettings(transaction) {
    const rows = await PoolSettings.findAll({ transaction });
    let updatedCount = 0;
    for (const row of rows) {
        const keyMigration = GAME_KEYS[row.game_key];
        const updates = {};

        if (keyMigration) {
            updates.game_key = keyMigration.key;
        }

        for (const field of ["route", "url_path"]) {
            const oldSlug = Object.keys(GAME_KEYS).find(old => (
                row[field] === old || row[field] === `/${old}`
            ));
            if (oldSlug) {
                updates[field] = renameRoute(
                    row[field],
                    oldSlug,
                    GAME_KEYS[oldSlug].route
                );
            }
        }

        const navLinks = renameNavLinks(row.nav_links);
        if (JSON.stringify(navLinks) !== JSON.stringify(row.nav_links)) {
            updates.nav_links = navLinks;
        }

        if (Object.keys(updates).length) {
            await PoolSettings.update(updates, {
                where: { game_key: row.game_key },
                transaction,
            });
            updatedCount += 1;
        }
    }
    return updatedCount;
}

async function migratePoolMetadata(transaction) {
    const rows = await PoolMetadata.findAll({ transaction });
    let updatedCount = 0;
    for (const row of rows) {
        const keyMigration = GAME_KEYS[row.game_key];
        if (!keyMigration) continue;

        await PoolMetadata.update(
            { game_key: keyMigration.key },
            { where: { game_key: row.game_key }, transaction }
        );
        updatedCount += 1;
    }
    return updatedCount;
}

async function main() {
    console.log(`Migrating game keys in ${process.env.NODE_ENV || "development"} database`);
    const counts = await sequelize.transaction(async transaction => {
        await assertNoDuplicateKeys(PoolSettings, "pool_settings", transaction);
        await assertNoDuplicateKeys(PoolMetadata, "pool_metadata", transaction);

        return {
            settings: await migratePoolSettings(transaction),
            metadata: await migratePoolMetadata(transaction),
        };
    });
    console.log(`Game key migration complete (${counts.settings} settings, ${counts.metadata} metadata rows)`);
}

main()
    .catch(error => {
        console.error("Game key migration failed:", error);
        process.exitCode = 1;
    })
    .finally(() => sequelize.close());
