module.exports = function (sequelize, DataTypes) {
    const NcaabPickemAtsWeeklyEntries = sequelize.define("NcaabPickemAtsWeeklyEntries", {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        user_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: { model: "users", key: "id" },
        },
        entry_name: {
            type: DataTypes.STRING(255), // Explicit bounds for clean indexing
            allowNull: false,
        },
        week: {
            type: DataTypes.STRING(255),
            allowNull: false,
        },
    }, {
        tableName: "ncaab_pickem_ats_weekly_entries",
        timestamps: true,
        createdAt: "createdAt",
        updatedAt: false,
    });

    // Standard association mapping block
    NcaabPickemAtsWeeklyEntries.associate = function (models) {
        NcaabPickemAtsWeeklyEntries.belongsTo(models.Users, { foreignKey: "user_id" });
    };

    return NcaabPickemAtsWeeklyEntries;
};