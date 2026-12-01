const PAUSE_START = new Date("2026-12-01T00:00:00-06:00");
const RESUME_AT = new Date("2026-12-14T00:00:00-06:00");
const PAUSED_WEEKS = new Set([7, 8]);

function isNbaSurvivorPaused(now = new Date()) {
    return now >= PAUSE_START && now < RESUME_AT;
}

function isNbaSurvivorWeekPaused(week) {
    return PAUSED_WEEKS.has(Number(week));
}

module.exports = {
    isNbaSurvivorPaused,
    isNbaSurvivorWeekPaused,
    resumeAt: RESUME_AT.toISOString()
};
