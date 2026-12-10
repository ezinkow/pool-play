import compareBowlGamesBySpread from "./compareBowlGamesBySpread";

it("orders bowl games by absolute spread in either direction", () => {
    const games = [
        { id: 1, spread: "-12.5" },
        { id: 2, spread: "3" },
        { id: 3, spread: "0" }
    ];

    expect([...games].sort(compareBowlGamesBySpread).map(game => game.id)).toEqual([3, 2, 1]);
    expect([...games].sort((a, b) => compareBowlGamesBySpread(a, b, "desc")).map(game => game.id)).toEqual([1, 2, 3]);
});

it("keeps games without a posted spread after games with a spread", () => {
    const games = [
        { id: 1, spread: null },
        { id: 2, spread: "4" },
        { id: 3, spread: "N/A" }
    ];

    expect([...games].sort(compareBowlGamesBySpread).map(game => game.id)).toEqual([2, 1, 3]);
});
