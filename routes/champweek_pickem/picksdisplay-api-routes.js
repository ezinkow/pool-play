// Requiring our models
const { NcaabChampWeekGames } = require("../../models");


module.exports = function (app) {

      // Find picks_display where set to visible
    app.get('/api/ncaab_champweek_games/finishedAndInProgress', function (req, res) {
        NcaabChampWeekGames.findAll({
            where: {
                status: ['STATUS_FINAL', 'STATUS_IN_PROGRESS', 'STATUS_HALFTIME']
            }
        })
            .then(function (dbgames) {
                res.json(dbgames)
            })
    })


}