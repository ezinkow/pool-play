module.exports = function (sequelize, DataTypes) {
    return sequelize.define("PasswordResetTokens", {
        token_hash: {
            type: DataTypes.STRING(64),
            primaryKey: true,
            allowNull: false,
        },
        user_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            unique: true,
        },
        expires_at: {
            type: DataTypes.DATE,
            allowNull: false,
        },
        created_at: {
            type: DataTypes.DATE,
            allowNull: false,
        },
    }, {
        tableName: "password_reset_tokens",
        timestamps: false,
        indexes: [
            { fields: ["expires_at"] },
        ],
    });
};
