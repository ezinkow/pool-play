import compareBowlGamesByConfidence from "./compareBowlGamesByConfidence";

it("keeps games in confidence order when a pick is made", () => {
    const games = [
        { id: 1, game_date: "2026-12-20T20:00:00Z" },
        { id: 2, game_date: "2026-12-18T20:00:00Z" },
        { id: 3, game_date: "2026-12-19T20:00:00Z" }
    ];
    const unpicked = {
        1: { confidence_points: 3 },
        2: { confidence_points: 1 },
        3: { confidence_points: 2 }
    };
    const partiallyPicked = {
        ...unpicked,
        3: { ...unpicked[3], picked_team: "Team C" }
    };

    const sortByConfidence = pickMap => [...games]
        .sort((a, b) => compareBowlGamesByConfidence(a, b, pickMap))
        .map(game => game.id);

    expect(sortByConfidence(unpicked)).toEqual([2, 3, 1]);
    expect(sortByConfidence(partiallyPicked)).toEqual([2, 3, 1]);
    expect([...games].sort((a, b) => compareBowlGamesByConfidence(a, b, unpicked, "desc")).map(game => game.id)).toEqual([1, 3, 2]);
});
