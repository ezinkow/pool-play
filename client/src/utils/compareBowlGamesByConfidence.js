function getKickoffTime(game) {
    return game.game_date ? new Date(game.game_date).getTime() : 0;
}

export default function compareBowlGamesByConfidence(a, b, picks, direction = "asc") {
    const hasPickA = Boolean(picks[a.id]?.picked_team);
    const hasPickB = Boolean(picks[b.id]?.picked_team);
    const kickoffOrder = getKickoffTime(a) - getKickoffTime(b);

    if (direction === "asc") {
        if (!hasPickA && !hasPickB) return kickoffOrder;
        if (!hasPickA) return -1;
        if (!hasPickB) return 1;
    }

    const pointsA = Number(picks[a.id]?.confidence_points) || 0;
    const pointsB = Number(picks[b.id]?.confidence_points) || 0;
    const confidenceOrder = direction === "desc" ? pointsB - pointsA : pointsA - pointsB;

    return confidenceOrder || kickoffOrder;
}
