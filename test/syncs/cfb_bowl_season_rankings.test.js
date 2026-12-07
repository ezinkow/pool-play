const test = require("node:test");
const assert = require("node:assert/strict");
const buildPostseasonRankingsMap = require("../../syncs/cfb_bowl_season/rankings");

test("maps site API rankings by embedded team IDs", () => {
    const rankings = buildPostseasonRankingsMap({
        rankings: [{
            ranks: [
                { current: 1, team: { id: "61" } },
                { current: "8", team: { id: 252 } },
            ],
        }],
    });

    assert.deepEqual(rankings, { "61": 1, "252": 8 });
});

test("supports core API team references and ignores invalid ranks", () => {
    const rankings = buildPostseasonRankingsMap({
        rankings: [{
            ranks: [
                { current: 4, team: { $ref: "https://sports.core.api.espn.com/v2/teams/99?lang=en" } },
                { current: 0, team: { id: "100" } },
                { current: "unranked", team: { id: "101" } },
                { current: 3, team: {} },
            ],
        }],
    });

    assert.deepEqual(rankings, { "99": 4 });
});

test("returns an empty map when rankings are absent", () => {
    assert.deepEqual(buildPostseasonRankingsMap({}), {});
});
