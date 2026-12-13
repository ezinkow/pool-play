const test = require("node:test");
const assert = require("node:assert/strict");
const calculateBowlMaxPossiblePoints = require("../../utils/calculateBowlMaxPossiblePoints");

test("includes blank future games and excludes blank games whose kickoff has passed", () => {
    const now = new Date("2026-12-12T18:00:00Z");
    const games = [
        { id: "finished-blank", home_team: "Home", away_team: "Away", game_date: "2026-12-10T18:00:00Z", winner: "Home" },
        { id: "future-picked", home_team: "Home", away_team: "Away", game_date: "2026-12-15T18:00:00Z", winner: null },
        { id: "future-blank", home_team: "Home", away_team: "Away", game_date: "2026-12-16T18:00:00Z", winner: null },
        { id: "live-picked", home_team: "Home", away_team: "Away", game_date: "2026-12-12T17:00:00Z", winner: null },
        { id: "live-blank", home_team: "Home", away_team: "Away", game_date: "2026-12-12T17:00:00Z", winner: null }
    ];
    const picks = [
        { user_id: 7, game_id: "future-picked", picked_team: "Away", confidence_points: "3" },
        { user_id: 7, game_id: "live-picked", picked_team: "Home", confidence_points: "4" }
    ];

    const [standing] = calculateBowlMaxPossiblePoints(
        [{ user_id: 7, total_points: "4" }],
        games,
        picks,
        now
    );

    assert.equal(standing.max_possible_points, 13);
});

test("assigns default confidence ranks to blank future games", () => {
    const games = [
        { id: "game-1", game_date: "2026-12-15T18:00:00Z", winner: null },
        { id: "game-2", game_date: "2026-12-16T18:00:00Z", winner: null },
        { id: "game-3", game_date: "2026-12-17T18:00:00Z", winner: null }
    ];

    const [standing] = calculateBowlMaxPossiblePoints(
        [{ user_id: 7, total_points: 0 }],
        games,
        [],
        new Date("2026-12-12T18:00:00Z")
    );

    assert.equal(standing.max_possible_points, 6);
});
