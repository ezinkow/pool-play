function buildPostseasonRankingsMap(data) {
    const rankingsMap = {};
    const ranks = data?.rankings?.[0]?.ranks;

    if (!Array.isArray(ranks)) return rankingsMap;

    for (const item of ranks) {
        const rank = Number(item.current);
        const refMatch = item.team?.$ref?.match(/\/teams\/(\d+)(?:\?|$)/);
        const teamId = item.team?.id ?? refMatch?.[1];

        if (teamId !== undefined && Number.isInteger(rank) && rank > 0) {
            rankingsMap[String(teamId)] = rank;
        }
    }

    return rankingsMap;
}

module.exports = buildPostseasonRankingsMap;
