import compareBowlGamesByConfidence from "./compareBowlGamesByConfidence";

it("orders all unpicked games by scheduled kickoff", () => {
    const games = [
        { id: 1, game_date: "2026-12-20T20:00:00Z" },
        { id: 2, game_date: "2026-12-18T20:00:00Z" },
        { id: 3, game_date: "2026-12-19T20:00:00Z" }
    ];
    const picks = {
        1: { confidence_points: 1 },
        2: { confidence_points: 3 },
        3: { confidence_points: 2 }
    };

    expect([...games].sort((a, b) => compareBowlGamesByConfidence(a, b, picks)).map(game => game.id)).toEqual([2, 3, 1]);
});

it("puts unpicked games first by kickoff, then picked games from low to high", () => {
    const games = [
        { id: 1, game_date: "2026-12-20T20:00:00Z" },
        { id: 2, game_date: "2026-12-18T20:00:00Z" },
        { id: 3, game_date: "2026-12-19T20:00:00Z" },
        { id: 4, game_date: "2026-12-17T20:00:00Z" }
    ];
    const picks = {
        1: { picked_team: "A", confidence_points: 20 },
        2: { confidence_points: 1 },
        3: { picked_team: "B", confidence_points: 5 },
        4: { picked_team: "C", confidence_points: 2 }
    };

    expect([...games].sort((a, b) => compareBowlGamesByConfidence(a, b, picks)).map(game => game.id)).toEqual([2, 4, 3, 1]);
});
