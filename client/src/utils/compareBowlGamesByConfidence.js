function getKickoffTime(game) {
    return game.game_date ? new Date(game.game_date).getTime() : 0;
}

export default function compareBowlGamesByConfidence(a, b, picks, direction = "asc") {
    const kickoffOrder = getKickoffTime(a) - getKickoffTime(b);

    const pointsA = Number(picks[a.id]?.confidence_points) || 0;
    const pointsB = Number(picks[b.id]?.confidence_points) || 0;
    const confidenceOrder = direction === "desc" ? pointsB - pointsA : pointsA - pointsB;

    return confidenceOrder || kickoffOrder;
}
