function getSpreadMagnitude(game) {
    if (game.spread === null || game.spread === undefined || game.spread === "") {
        return null;
    }

    const spread = Number(game.spread);
    return Number.isFinite(spread) ? Math.abs(spread) : null;
}

export default function compareBowlGamesBySpread(a, b, direction = "asc") {
    const spreadA = getSpreadMagnitude(a);
    const spreadB = getSpreadMagnitude(b);

    if (spreadA === null) return spreadB === null ? 0 : 1;
    if (spreadB === null) return -1;

    return direction === "desc" ? spreadB - spreadA : spreadA - spreadB;
}
