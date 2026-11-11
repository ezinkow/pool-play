module.exports = function (sequelize, DataTypes) {
    const NcaabPickemAtsPicks = sequelize.define("NcaabPickemAtsPicks", {
        user_id: { type: DataTypes.INTEGER, allowNull: false },
        week: { type: DataTypes.INTEGER, allowNull: false },
        game_id: { type: DataTypes.INTEGER, allowNull: false },
        picked_team: { type: DataTypes.STRING, allowNull: true },
        is_best_bet: { type: DataTypes.BOOLEAN, defaultValue: false }
    }, {
        tableName: "ncaab_pickem_ats_picks",
        timestamps: true
    });

    return NcaabPickemAtsPicks;
};