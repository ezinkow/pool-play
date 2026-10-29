const axios = require("axios");
const db = require("../../models");

/**
 * 🧠 DYNAMIC CURRENT & NEXT NBA WEEK CALCULATOR
 */
function getCurrentAndNextNbaWeeks() {
    const now = new Date();

    // Set this to your actual NBA season start date (e.g., Opening Week Monday or Tuesday)
    const seasonStart = new Date("2026-10-19T00:00:00");

    // Calculate how many days have passed since the season started
    const diffTime = now.getTime() - seasonStart.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

    // If it's before the season starts, default to Week 1
    if (diffDays < 0) return 1;

    // Each week is 7 days
    const currentWeek = Math.floor(diffDays / 7) + 1;

    // Cap it at a max of 26 weeks just to be safe
    return Math.min(Math.max(currentWeek, 1), 26);
}

function getWeekendDatesForNbaWeek(weekNumber) {
    const weekendDates = [];
    if (weekNumber === 1) {
        let curr = new Date("2026-09-18T00:00:00");
        const endRange = new Date("2026-10-25T23:59:59");

        while (curr <= endRange) {
            const dayOfWeek = curr.getDay();
            if (dayOfWeek === 5 || dayOfWeek === 6 || dayOfWeek === 0) {
                const year = curr.getFullYear();
                const month = String(curr.getMonth() + 1).padStart(2, '0');
                const day = String(curr.getDate()).padStart(2, '0');
                weekendDates.push(`${year}${month}${day}`);
            }
            curr.setDate(curr.getDate() + 1);
        }
    } else {
        const week1Start = new Date("2026-10-26T00:00:00");
        const monday = new Date(week1Start);
        monday.setDate(week1Start.getDate() + (weekNumber - 2) * 7);

        for (let i = 0; i < 7; i++) {
            const currentDay = new Date(monday);
            currentDay.setDate(monday.getDate() + i);

            const dayOfWeek = currentDay.getDay();
            if (dayOfWeek === 5 || dayOfWeek === 6 || dayOfWeek === 0) {
                const year = currentDay.getFullYear();
                const month = String(currentDay.getMonth() + 1).padStart(2, '0');
                const day = String(currentDay.getDate()).padStart(2, '0');
                weekendDates.push(`${year}${month}${day}`);
            }
        }
    }

    return weekendDates;
}

function applyHookRule(spread, odds) {
    if (spread === null || spread === undefined) return spread;

    let absVal = Math.abs(spread);
    let adjustedAbs = absVal;

    const isWholeNumber = Number.isInteger(absVal);
    if (isWholeNumber) {
        if (odds !== null && odds !== undefined && odds >= -110) {
            adjustedAbs = absVal - 0.5;
        } else {
            adjustedAbs = absVal + 0.5;
        }
    }
    return -adjustedAbs;
}

function extractMatchups(data, weekNum) {
    if (!data?.events) {
        console.log(`[NBA Sync] ⚠️ No events found in ESPN data for Week ${weekNum}`);
        return [];
    }
    const matchups = [];

    data.events.forEach(event => {
        const seasonType = event.season?.type;
        if (seasonType !== 2) return;

        const comp = event.competitions?.[0];
        if (!comp) return;

        const gameId = event.id;
        const gameDate = event.date;

        const homeCompetitor = comp.competitors.find(c => c.homeAway === "home");
        const awayCompetitor = comp.competitors.find(c => c.homeAway === "away");

        if (!homeCompetitor || !awayCompetitor) return;

        let rawSpread = null;
        let favoriteTeamName = homeCompetitor.team.name;

        const oddsObj = Array.isArray(comp.odds) ? comp.odds[0] : comp.odds;

        const ps = oddsObj?.pointSpread;

        if (ps && ps.home?.close?.line !== undefined) {
            const homeLine = parseFloat(ps.home.close.line);
            if (!isNaN(homeLine)) {
                rawSpread = Math.abs(homeLine);
                if (homeLine < 0) {
                    favoriteTeamName = homeCompetitor.team.name;
                } else if (homeLine > 0) {
                    favoriteTeamName = awayCompetitor.team.name;
                }
            }
        } else if (ps && ps.home?.open?.line !== undefined) {
            const homeLine = parseFloat(ps.home.open.line);
            if (!isNaN(homeLine)) {
                rawSpread = Math.abs(homeLine);
                if (homeLine < 0) {
                    favoriteTeamName = homeCompetitor.team.name;
                } else if (homeLine > 0) {
                    favoriteTeamName = awayCompetitor.team.name;
                }
            }
        } else if (oddsObj?.spread !== undefined && !isNaN(parseFloat(oddsObj.spread))) {
            rawSpread = Math.abs(parseFloat(oddsObj.spread));
            console.log(`[NBA Sync] 📌 Found oddsObj.spread: ${oddsObj.spread}`);
        } else if (oddsObj?.details) {
            const parts = oddsObj.details.split(" ");
            const lastPart = parts[parts.length - 1];
            const parsedNum = parseFloat(lastPart);
            if (!isNaN(parsedNum)) {
                rawSpread = Math.abs(parsedNum);
            }
        }

        if (rawSpread === null || rawSpread === undefined) {
            rawSpread = 0;
        }

        if (oddsObj?.details) {
            const parts = oddsObj.details.split(" ");
            const favAbbr = parts[0];
            if (homeCompetitor.team.abbreviation === favAbbr || homeCompetitor.team.shortDisplayName === favAbbr) {
                favoriteTeamName = homeCompetitor.team.name;
            } else if (awayCompetitor.team.abbreviation === favAbbr || awayCompetitor.team.shortDisplayName === favAbbr) {
                favoriteTeamName = awayCompetitor.team.name;
            }
        }

        let homeSpreadOdds = -110;
        let awaySpreadOdds = -110;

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

        let overUnder = 220.0;
        if (oddsObj?.overUnder !== undefined && !isNaN(parseFloat(oddsObj.overUnder))) {
            overUnder = parseFloat(oddsObj.overUnder);
        } else if (oddsObj?.total?.over?.close?.line) {
            const lineStr = String(oddsObj.total.over.close.line).replace('o', '');
            const parsedOu = parseFloat(lineStr);
            if (!isNaN(parsedOu)) overUnder = parsedOu;
        }

        const finalSpread = rawSpread === 0 ? 0 : -rawSpread;
        const adjustedSpread = applyHookRule(rawSpread, homeSpreadOdds);

        console.log(`[NBA Sync] 🎯 Final Calculated for ${awayCompetitor.team.name} @ ${homeCompetitor.team.name} -> rawSpread: ${rawSpread}, finalSpread: ${finalSpread}, favorite: ${favoriteTeamName}, O/U: ${overUnder}`);

        const homeScore = homeCompetitor.score !== undefined && homeCompetitor.score !== null ? parseInt(homeCompetitor.score, 10) : null;
        const awayScore = awayCompetitor.score !== undefined && awayCompetitor.score !== null ? parseInt(awayCompetitor.score, 10) : null;
        const statusType = comp.status?.type?.name || "STATUS_SCHEDULED";
        const liveStatus = comp.status?.type?.shortDetail;

        let calculatedOutcomes = { home_score: homeScore, away_score: awayScore, winner: null, ats_winner: null, ou_result: null };
        const isFinal = statusType === "STATUS_FINAL" || statusType === "Final" || statusType === "completed" || statusType === "FINAL" || (liveStatus && liveStatus.toLowerCase().includes("final"));

        if (isFinal && homeScore !== null && awayScore !== null) {
            calculatedOutcomes = calculateGameOutcomes({ home_team: homeCompetitor.team.name, away_team: awayCompetitor.team.name, spread: finalSpread, adjusted_spread: adjustedSpread, favorite: favoriteTeamName, over_under: overUnder }, homeScore, awayScore);
        }

        matchups.push({
            id: parseInt(gameId, 10),
            week: weekNum,
            home_team: homeCompetitor.team.name,
            home_city: homeCompetitor.team.location,
            away_team: awayCompetitor.team.name,
            away_city: awayCompetitor.team.location,
            home_logo: homeCompetitor.team.logo || null,
            away_logo: awayCompetitor.team.logo || null,
            home_color: homeCompetitor.team.color ? `#${homeCompetitor.team.color}` : null,
            away_color: awayCompetitor.team.color ? `#${awayCompetitor.team.color}` : null,
            spread: finalSpread,
            spread_odds: homeSpreadOdds,
            away_spread_odds: awaySpreadOdds,
            adjusted_spread: adjustedSpread,
            over_under: overUnder,
            favorite: favoriteTeamName,
            game_date: gameDate,
            status: statusType,
            live_status: liveStatus,
            ...calculatedOutcomes
        });
        console.log(finalSpread, adjustedSpread)
    });

    return matchups;
}

async function processMatchup(m) {
    const { NbaRegularSeasonGames } = db;
    try {
        const existingGame = await NbaRegularSeasonGames.findOne({
            where: { id: m.id }
        });

        if (!existingGame) {
            console.log(`[NBA Sync] ➕ Creating new game in DB: ID ${m.id} (${m.away_team} @ ${m.home_team}) with spread ${m.spread}`);
            await NbaRegularSeasonGames.create(m);
        } else {
            let payloadToUpdate = { ...m };

            const now = new Date();
            const gameDate = existingGame.game_date ? new Date(existingGame.game_date) : null;

            if (gameDate) {
                const hoursUntilKickoff = (gameDate.getTime() - now.getTime()) / (1000 * 60 * 60);
                const isWithin48Hours = hoursUntilKickoff <= 48;

                if (isWithin48Hours) {
                    console.log(`[NBA Sync] 🔒 Game ID ${m.id} is within 48 hours of kickoff. Locking existing spreads (spread: ${existingGame.spread}).`);
                    payloadToUpdate.spread = existingGame.spread;
                    payloadToUpdate.adjusted_spread = existingGame.adjusted_spread;
                    payloadToUpdate.spread_odds = existingGame.spread_odds;
                    payloadToUpdate.away_spread_odds = existingGame.away_spread_odds;
                    payloadToUpdate.over_under = existingGame.over_under;
                    payloadToUpdate.favorite = existingGame.favorite;
                } else {
                    console.log(`[NBA Sync] 🔄 Game ID ${m.id} is > 48 hours out. Updating live spread to: ${m.spread}`);
                }
            }

            payloadToUpdate.status = m.status;
            payloadToUpdate.live_status = m.live_status;
            payloadToUpdate.home_score = m.home_score;
            payloadToUpdate.away_score = m.away_score;

            const statusType = payloadToUpdate.status;
            const isFinal = statusType === "STATUS_FINAL" || statusType === "Final" || statusType === "completed" || statusType === "FINAL" || (payloadToUpdate.live_status && payloadToUpdate.live_status.toLowerCase().includes("final"));

            if (isFinal && payloadToUpdate.home_score !== null && payloadToUpdate.away_score !== null) {
                const lockedSpread = existingGame.adjusted_spread !== null ? existingGame.adjusted_spread : existingGame.spread;
                const lockedFavorite = existingGame.favorite;

                const gameObjForCalc = {
                    ...payloadToUpdate,
                    spread: lockedSpread,
                    adjusted_spread: lockedSpread,
                    favorite: lockedFavorite
                };
                const calculatedOutcomes = calculateGameOutcomes(gameObjForCalc, payloadToUpdate.home_score, payloadToUpdate.away_score);
                payloadToUpdate = { ...payloadToUpdate, ...calculatedOutcomes };
            }

            await existingGame.update(payloadToUpdate);
        }
    } catch (err) {
        console.error(`[NBA sync] ❌ Error saving matchup Week ${m.week} (${m.away_team} @ ${m.home_team}):`, err.message);
    }
}

function calculateGameOutcomes(m, homeScore, awayScore) {
    if (homeScore === undefined || awayScore === undefined || homeScore === null || awayScore === null) {
        return { home_score: null, away_score: null, winner: null, ats_winner: null, ou_result: null };
    }

    let winner = "PUSH";
    if (homeScore > awayScore) winner = m.home_team;
    else if (awayScore > homeScore) winner = m.away_team;

    const rawSpread = m.adjusted_spread !== undefined && m.adjusted_spread !== null ? m.adjusted_spread : m.spread;
    let ats_winner = "PUSH";

    if (rawSpread !== null && rawSpread !== undefined) {
        const spreadVal = Math.abs(Number(rawSpread));
        const favTeam = m.favorite;
        const isHomeFav = favTeam === m.home_team;
        const dogTeam = isHomeFav ? m.away_team : m.home_team;

        const favScore = isHomeFav ? homeScore : awayScore;
        const dogScore = isHomeFav ? awayScore : homeScore;

        const actualMargin = favScore - dogScore;

        if (actualMargin > spreadVal) {
            ats_winner = favTeam;
        } else if (actualMargin < spreadVal) {
            ats_winner = dogTeam;
        } else {
            ats_winner = "PUSH";
        }
    }

    let ou_result = "PUSH";
    if (m.over_under) {
        const totalPoints = homeScore + awayScore;
        if (totalPoints > m.over_under) ou_result = "OVER";
        else if (totalPoints < m.over_under) ou_result = "UNDER";
        else ou_result = "PUSH";
    }

    return {
        home_score: homeScore,
        away_score: awayScore,
        winner,
        ats_winner,
        ou_result
    };
}

/**
 * 🧠 SYNC TEAM RECORDS FROM ESPN API
 */
async function syncTeamRecords() {
    const { NbaTeams } = db;
    try {
        const teams = await NbaTeams.findAll();
        for (const team of teams) {
            if (!team.team_id) continue;
            try {
                // Target the overall team record endpoint (using type 2 regular season or general records list)
                const recordUrl = `http://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/2027/types/2/teams/${team.team_id}/record?lang=en&region=us`;
                const { data } = await axios.get(recordUrl, { timeout: 10000 });

                // Look for the overall record entry (usually type 'total' or 'overall', or fallback to the first item's summary)
                let overallSummary = "";
                const recordsList = Array.isArray(data) ? data : (data.items || data.records || []);

                const overallRec = recordsList.find(r => r.type === "total" || r.type === "overall" || r.name === "Overall");
                if (overallRec) {
                    overallSummary = overallRec.summary || overallRec.displayValue;
                } else if (recordsList.length > 0) {
                    // Fallback to the first record summary found if overall isn't explicitly named
                    overallSummary = recordsList[0].summary || recordsList[0].displayValue;
                } else if (data.summary) {
                    overallSummary = data.summary;
                }

                if (overallSummary) {
                    team.record = overallSummary;
                    await team.save();
                }
            } catch (err) {
                console.error(`[NBA Sync] Failed to fetch record for team_id ${team.team_id}:`, err.message);
            }
        }
        console.log("[NBA Sync] Team records updated successfully.");
    } catch (err) {
        console.error("[NBA Sync] Error syncing team records:", err);
    }
}

async function evaluateSurvivorResults() {
    const { NbaSurvivorEntries, NbaSurvivorPicks, NbaRegularSeasonGames } = db;
    try {
        const allGames = await NbaRegularSeasonGames.findAll();
        if (!allGames || allGames.length === 0) return;

        // 1. Map all games by week and team to track total games vs completed games
        const weekTeamGames = {}; // { week: { teamName: [ { status, winner, home_team, away_team }, ... ] } }

        allGames.forEach(game => {
            if (!game.week) return;
            if (!weekTeamGames[game.week]) {
                weekTeamGames[game.week] = {};
            }

            const teams = [game.home_team, game.away_team];
            teams.forEach(team => {
                if (!weekTeamGames[game.week][team]) {
                    weekTeamGames[game.week][team] = [];
                }
                weekTeamGames[game.week][team].push(game);
            });
        });

        const entries = await NbaSurvivorEntries.findAll();
        const allPicks = await NbaSurvivorPicks.findAll();

        const picksByUserAndWeek = {};
        allPicks.forEach(p => {
            if (!picksByUserAndWeek[p.user_id]) {
                picksByUserAndWeek[p.user_id] = {};
            }
            picksByUserAndWeek[p.user_id][p.week] = p;
        });

        for (const entry of entries) {
            let isEliminated = false;
            let eliminatedWeek = null;
            const userPicks = picksByUserAndWeek[entry.user_id] || {};

            const weeksPlayed = Object.keys(userPicks).map(Number).sort((a, b) => a - b);

            for (const wk of weeksPlayed) {
                const pick = userPicks[wk];
                if (!pick || !pick.team_name) continue;

                const teamGames = weekTeamGames[wk]?.[pick.team_name] || [];
                if (teamGames.length === 0) continue;

                // Check if ALL games for this team in this week are final
                const allGamesFinal = teamGames.every(g => {
                    const st = (g.status || "").toUpperCase();
                    return st === "STATUS_FINAL" || st === "FINAL" || st === "COMPLETED";
                });

                if (!allGamesFinal) {
                    // Team still has games left this week/weekend! Do not eliminate yet.
                    pick.status = "pending";
                    await pick.save();
                    continue;
                }

                // All games are final for the week. Calculate aggregate or final game outcome.
                // In NBA survivor, if they play multiple games, did they win at least one / avoid a total sweep loss, 
                // or check standard win/loss. Let's look at individual outcomes: if they lost *all* games or if any loss seals elimination, 
                // typically a survivor pick requires a win. Let's aggregate wins vs losses across their games that week.
                let hasWonAny = false;
                let hasLostAll = true;

                teamGames.forEach(g => {
                    if (g.winner === pick.team_name) {
                        hasWonAny = true;
                        hasLostAll = false;
                    } else if (g.winner && g.winner !== "PUSH") {
                        // They lost this specific game
                    } else {
                        // Push counts as not a clean win, but let's check standard logic
                    }
                });

                // If they won at least one game during the week's slate, they survive! 
                // (Alternatively, adjust if your pool requires winning a specific matchup; usually avoiding a loss or winning at least one game keeps them alive).
                if (hasWonAny) {
                    pick.status = "win";
                    await pick.save();
                } else {
                    // They lost all games scheduled for that week
                    pick.status = "loss";
                    await pick.save();

                    isEliminated = true;
                    eliminatedWeek = wk;
                    break;
                }
            }

            entry.is_eliminated = isEliminated;
            entry.eliminated_week = eliminatedWeek;
            await entry.save();
        }

        console.log("[NBA Survivor] Automated eliminations evaluated successfully with multi-game weekend protection.");
    } catch (err) {
        console.error("[NBA Survivor] Error evaluating automated survivor outcomes:", err);
    }
}

async function processMatchup(m) {
    const { NbaRegularSeasonGames } = db;
    try {
        const existingGame = await NbaRegularSeasonGames.findOne({
            where: { id: m.id }
        });

        if (!existingGame) {
            await NbaRegularSeasonGames.create(m);
        } else {
            let payloadToUpdate = { ...m };

            const now = new Date();
            const gameDate = existingGame.game_date ? new Date(existingGame.game_date) : null;

            if (gameDate) {
                const hoursUntilKickoff = (gameDate.getTime() - now.getTime()) / (1000 * 60 * 60);
                const isWithin48Hours = hoursUntilKickoff <= 48;

                if (isWithin48Hours) {
                    payloadToUpdate.spread = existingGame.spread;
                    payloadToUpdate.adjusted_spread = existingGame.adjusted_spread;
                    payloadToUpdate.spread_odds = existingGame.spread_odds;
                    payloadToUpdate.away_spread_odds = existingGame.away_spread_odds;
                    payloadToUpdate.over_under = existingGame.over_under;
                    payloadToUpdate.favorite = existingGame.favorite;
                }
            }

            payloadToUpdate.status = m.status;
            payloadToUpdate.live_status = m.live_status;
            payloadToUpdate.home_score = m.home_score;
            payloadToUpdate.away_score = m.away_score;

            const statusType = payloadToUpdate.status;
            const isFinal = statusType === "STATUS_FINAL" || statusType === "Final" || statusType === "completed" || statusType === "FINAL" || (payloadToUpdate.live_status && payloadToUpdate.live_status.toLowerCase().includes("final"));

            if (isFinal && payloadToUpdate.home_score !== null && payloadToUpdate.away_score !== null) {
                const lockedSpread = existingGame.adjusted_spread !== null ? existingGame.adjusted_spread : existingGame.spread;
                const lockedFavorite = existingGame.favorite;

                const gameObjForCalc = {
                    ...payloadToUpdate,
                    spread: lockedSpread,
                    adjusted_spread: lockedSpread,
                    favorite: lockedFavorite
                };
                const calculatedOutcomes = calculateGameOutcomes(gameObjForCalc, payloadToUpdate.home_score, payloadToUpdate.away_score);
                payloadToUpdate = { ...payloadToUpdate, ...calculatedOutcomes };
            }

            await existingGame.update(payloadToUpdate);
        }
    } catch (err) {
        console.error(`[NBA sync] Error saving matchup Week ${m.week} (${m.away_team} @ ${m.home_team}):`, err.message);
    }
}

async function syncNbaWeek(targetWeek) {
    const dateStrings = getWeekendDatesForNbaWeek(targetWeek);
    console.log(`[NBA Sync] Syncing Week ${targetWeek} weekend dates (Fri-Sun): ${dateStrings.join(", ")}`);

    let allMatchups = [];

    for (const dateStr of dateStrings) {
        try {
            const url = `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${dateStr}`;
            const { data } = await axios.get(url, { timeout: 15000 });

            const dailyMatchups = extractMatchups(data, targetWeek);
            allMatchups = allMatchups.concat(dailyMatchups);
        } catch (err) {
            console.error(`[NBA Sync] Error fetching scoreboard for date ${dateStr}:`, err.message);
        }
    }

    for (const m of allMatchups) {
        await processMatchup(m);
    }
    console.log(`[NBA Sync] Successfully synced ${allMatchups.length} weekend matchups for Week ${targetWeek}.`);
}

async function syncNbaSeason() {
    const currentWeek = getCurrentAndNextNbaWeeks();
    const targetWeeks = [currentWeek, currentWeek + 1, currentWeek + 2];

    console.log(`[NBA Sync Job] Current Active Week: Week ${currentWeek} | Syncing Weeks: ${targetWeeks.join(", ")}`);

    for (const wk of targetWeeks) {
        await syncNbaWeek(wk);
    }

    await evaluateSurvivorResults();
    await syncTeamRecords();
}

module.exports = syncNbaSeason;