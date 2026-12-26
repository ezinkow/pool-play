const axios = require("axios");
const db = require("../../models");
const buildPostseasonRankingsMap = require("./rankings");

function normalizeFavoriteSpread(spread) {
    if (spread === null || spread === undefined || spread === "") return null;
    const value = Number(spread);
    return Number.isFinite(value) ? -Math.abs(value) : null;
}

function isFinalStatus(status, liveStatus) {
    const normalizedStatus = String(status || "").trim().toLowerCase();
    const normalizedLive = String(liveStatus || "").trim().toLowerCase();
    return (
        normalizedStatus === "status_final" ||
        normalizedStatus === "final" ||
        normalizedStatus === "completed" ||
        normalizedLive.includes("final")
    );
}

/**
 * Fetch postseason team rankings from ESPN's site API.
 */
async function fetchPostseasonTeamRankings() {
    try {
        const rankingsUrl = `https://site.api.espn.com/apis/site/v2/sports/football/college-football/rankings`;
        const { data } = await axios.get(rankingsUrl, { timeout: 10000 });
        const rankingsMap = buildPostseasonRankingsMap(data);
        if (Object.keys(rankingsMap).length === 0) {
            console.warn("[CFB Bowl Sync] Rankings response contained no usable team ranks.");
        }
        return rankingsMap;
    } catch (err) {
        console.warn(
            `[CFB Bowl Sync] Failed to fetch post-season rankings: ${err.response?.status || err.message}`
        );
        return {};
    }
}

async function extractBowlMatchups(data) {
    if (!data?.events) return [];
    const matchups = [];

    const rankingsMap = await fetchPostseasonTeamRankings();
    const { CfbBowlGames } = db;

    for (const event of data.events) {
        const seasonType = event.season?.type;
        if (seasonType !== 3) continue;

        const comp = event.competitions?.[0];
        if (!comp) continue;

        const gameId = event.id;
        const gameDate = event.date;

        const notesObj = comp.notes?.[0] || event.notes?.[0];
        const bowlGameName = notesObj?.headline || event.shortName || "Bowl Game";

        const homeCompetitor = comp.competitors.find(c => c.homeAway === "home");
        const awayCompetitor = comp.competitors.find(c => c.awayAway === "away" || c.homeAway === "away");

        if (!homeCompetitor || !awayCompetitor) continue;

        const homeTeamId = homeCompetitor.team.id || null;
        const awayTeamId = awayCompetitor.team.id || null;

        // Check if teams are placeholder / TBD
        const isHomeTbd = homeCompetitor.team.isTBA || homeCompetitor.team.displayName?.includes("TBD") || !homeCompetitor.team.shortDisplayName;
        const isAwayTbd = awayCompetitor.team.isTBA || awayCompetitor.team.displayName?.includes("TBD") || !awayCompetitor.team.shortDisplayName;

        const homeTeamSchool = isHomeTbd ? "TBDH" : (homeCompetitor.team.shortDisplayName || homeCompetitor.team.location);
        const awayTeamSchool = isAwayTbd ? "TBDA" : (awayCompetitor.team.shortDisplayName || awayCompetitor.team.location);

        const homeTeamMascot = isHomeTbd ? "" : (homeCompetitor.team.name || homeCompetitor.team.nickname);
        const awayTeamMascot = isAwayTbd ? "" : (awayCompetitor.team.name || awayCompetitor.team.nickname);

        const homeColor = homeCompetitor.team.color ? `#${homeCompetitor.team.color.replace('#', '')}` : null;
        const homeSecondaryColor = homeCompetitor.team.alternateColor ? `#${homeCompetitor.team.alternateColor.replace('#', '')}` : (homeCompetitor.team.secondaryColor ? `#${homeCompetitor.team.secondaryColor.replace('#', '')}` : null);

        const awayColor = awayCompetitor.team.color ? `#${awayCompetitor.team.color.replace('#', '')}` : null;
        const awaySecondaryColor = awayCompetitor.team.alternateColor ? `#${awayCompetitor.team.alternateColor.replace('#', '')}` : (awayCompetitor.team.secondaryColor ? `#${awayCompetitor.team.secondaryColor.replace('#', '')}` : null);

        const existingGame = await CfbBowlGames.findOne({
            where: { id: gameId }
        });

        let rawSpread = null;
        let favoriteTeamSchool = "TBD";
        let favoriteTeamId = null;

        const oddsObj = Array.isArray(comp.odds) ? comp.odds[0] : comp.odds;

        if (oddsObj) {
            if (oddsObj.homeTeamOdds?.favorite) {
                favoriteTeamSchool = homeTeamSchool;
                favoriteTeamId = homeTeamId;
            } else if (oddsObj.awayTeamOdds?.favorite) {
                favoriteTeamSchool = awayTeamSchool;
                favoriteTeamId = awayTeamId;
            } else if (oddsObj.details) {
                const parts = oddsObj.details.split(" ");
                const favAbbr = parts[0];

                if (homeCompetitor.team.abbreviation === favAbbr || homeCompetitor.team.shortDisplayName === favAbbr || homeCompetitor.team.name === favAbbr) {
                    favoriteTeamSchool = homeTeamSchool;
                    favoriteTeamId = homeTeamId;
                } else if (awayCompetitor.team.abbreviation === favAbbr || awayCompetitor.team.shortDisplayName === favAbbr || awayCompetitor.team.name === favAbbr) {
                    favoriteTeamSchool = awayTeamSchool;
                    favoriteTeamId = awayTeamId;
                }
            }

            if (favoriteTeamId !== null && oddsObj.spread !== undefined && oddsObj.spread !== null) {
                rawSpread = normalizeFavoriteSpread(oddsObj.spread);
            }
        }

        let homeSpreadOdds = -110;
        let awaySpreadOdds = -110;

        const ps = oddsObj?.pointSpread;
        if (ps) {
            if (ps.home) {
                const hOdds = parseInt(ps.home.close?.odds ?? ps.home.open?.odds ?? -110, 10);
                if (!isNaN(hOdds)) homeSpreadOdds = hOdds;
            }
            if (ps.away) {
                const aOdds = parseInt(ps.away.close?.odds ?? ps.away.open?.odds ?? -110, 10);
                if (!isNaN(aOdds)) awaySpreadOdds = aOdds;
            }
        }

        let overUnder = oddsObj?.overUnder !== undefined && oddsObj?.overUnder !== null ? parseFloat(oddsObj.overUnder) : 0.0;
        let finalSpread = rawSpread;

        const homeScore = homeCompetitor.score !== undefined ? parseInt(homeCompetitor.score, 10) : null;
        const awayScore = awayCompetitor.score !== undefined ? parseInt(awayCompetitor.score, 10) : null;
        const statusType = comp.status?.type?.name || "STATUS_SCHEDULED";
        const liveStatus = comp.status?.type?.shortDetail;

        let lockedSpread = finalSpread;
        let lockedFavorite = favoriteTeamSchool;
        let lockedFavoriteId = favoriteTeamId;
        let lockedOverUnder = overUnder;
        let lockedSpreadOdds = homeSpreadOdds;

        if (existingGame) {
            const kickoffTime = existingGame.game_date ? new Date(existingGame.game_date).getTime() : new Date(gameDate).getTime();
            const now = Date.now();
            const hasKickedOff = now >= kickoffTime;

            const isAlreadyFinal = isFinalStatus(existingGame.status, existingGame.live_status);
            const isLiveOrStarted = hasKickedOff || (statusType !== "STATUS_SCHEDULED" && statusType !== "PRE");

            if (isLiveOrStarted || isAlreadyFinal) {
                // Lock lines once the game has kicked off, is live, or is final
                const existingSpread = normalizeFavoriteSpread(existingGame.spread);
                lockedSpread = existingSpread ?? finalSpread;
                lockedFavorite = existingSpread !== null
                    ? (existingGame.favorite || favoriteTeamSchool)
                    : favoriteTeamSchool;
                lockedFavoriteId = existingSpread !== null
                    ? (existingGame.favorite_id ?? favoriteTeamId)
                    : favoriteTeamId;
                lockedOverUnder = (existingGame.over_under !== null && existingGame.over_under > 0)
                    ? existingGame.over_under
                    : overUnder;
                lockedSpreadOdds = existingGame.spread_odds !== null ? existingGame.spread_odds : homeSpreadOdds;
            } else {
                // Pre-game: keep refreshing lines from ESPN; only fall back if ESPN drops a line to null/0
                if (finalSpread === null) {
                    lockedSpread = normalizeFavoriteSpread(existingGame.spread);
                    if (lockedSpread !== null) {
                        lockedFavorite = existingGame.favorite || favoriteTeamSchool;
                        lockedFavoriteId = existingGame.favorite_id ?? favoriteTeamId;
                    }
                }
                if (!overUnder || overUnder <= 0) {
                    lockedOverUnder = (existingGame.over_under !== null && existingGame.over_under > 0)
                        ? existingGame.over_under
                        : overUnder;
                }
            }
        }

        const isFinal = statusType === "STATUS_FINAL" || statusType === "Final" || statusType === "completed" || (liveStatus && liveStatus.toLowerCase().includes("final"));

        let calculatedOutcomes = { home_score: homeScore, away_score: awayScore, winner: null };
        if (isFinal && homeScore !== null && awayScore !== null) {
            calculatedOutcomes = calculateGameOutcomes({
                home_team: homeTeamSchool,
                away_team: awayTeamSchool
            }, homeScore, awayScore);
        }

        const getTeamRank = (teamObj) => {
            if (!teamObj || !teamObj.id) return null;
            return rankingsMap[String(teamObj.id)] || null;
        }

        matchups.push({
            id: gameId,
            bowl_game: bowlGameName,
            home_team_id: homeTeamId,
            home_team: homeTeamSchool,
            home_team_nickname: homeTeamMascot,
            home_team_rank: getTeamRank(homeCompetitor.team),
            away_team_id: awayTeamId,
            away_team: awayTeamSchool,
            away_team_nickname: awayTeamMascot,
            away_team_rank: getTeamRank(awayCompetitor.team),
            home_logo: isHomeTbd ? null : (homeCompetitor.team.logo || null),
            away_logo: isAwayTbd ? null : (awayCompetitor.team.logo || null),
            home_color: homeColor,
            home_secondary_color: homeSecondaryColor,
            away_color: awayColor,
            away_secondary_color: awaySecondaryColor,
            spread: lockedSpread,
            spread_odds: lockedSpreadOdds,
            over_under: lockedOverUnder,
            favorite: lockedFavorite,
            game_date: gameDate,
            status: statusType,
            live_status: liveStatus,
            ...calculatedOutcomes
        });
    }

    return matchups;
}

function calculateGameOutcomes(m, homeScore, awayScore) {
    if (homeScore === undefined || awayScore === undefined || homeScore === null || awayScore === null) {
        return { home_score: null, away_score: null, winner: null };
    }

    let winner = "PUSH";
    if (homeScore > awayScore) winner = m.home_team;
    else if (awayScore > homeScore) winner = m.away_team;

    return { home_score: homeScore, away_score: awayScore, winner };
}

async function processBowlMatchup(m) {
    const { CfbBowlGames } = db;
    try {
        const existingGame = await CfbBowlGames.findOne({
            where: { id: m.id }
        });

        if (!existingGame) {
            await CfbBowlGames.create(m);
        } else {
            // Note: omitting bowl_logo from m ensures your manual data remains untouched
            await existingGame.update(m);
        }
    } catch (err) {
        console.error(`[CFB Bowl Sync] Error saving bowl matchup (${m.bowl_game}: ${m.away_team} vs ${m.home_team}):`, err.message);
    }
}

async function syncCfbBowlSeasonGames() {
    try {
        const scoreboardUrl = `https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?seasontype=3&groups=80&limit=500`;

        console.log(`[CFB Bowl Sync] Fetching all post-season bowl games...`);
        const { data } = await axios.get(scoreboardUrl, { timeout: 15000 });

        const matchups = await extractBowlMatchups(data);
        for (const m of matchups) {
            await processBowlMatchup(m);
        }
        console.log(`[CFB Bowl Sync] Successfully synced ${matchups.length} bowl games.`);

    } catch (err) {
        console.error(`[CFB Bowl Sync] Fatal Error:`, err.response?.status, err.response?.data || err.message);
    }
}

module.exports = syncCfbBowlSeasonGames;