async function withMysqlAdvisoryLock(sequelize, lockName, task, logger = console) {
    const transaction = await sequelize.transaction();
    let acquired = false;
    let operationError;

    try {
        const [rows] = await sequelize.query(
            "SELECT GET_LOCK(:lockName, 0) AS acquired",
            { replacements: { lockName }, transaction }
        );
        acquired = Number(rows?.[0]?.acquired) === 1;
        if (!acquired) return { acquired: false };

        return { acquired: true, value: await task() };
    } catch (err) {
        operationError = err;
        throw err;
    } finally {
        let cleanupError;
        if (acquired) {
            try {
                await sequelize.query(
                    "SELECT RELEASE_LOCK(:lockName) AS released",
                    { replacements: { lockName }, transaction }
                );
            } catch (err) {
                cleanupError = err;
            }
        }

        try {
            await transaction.rollback();
        } catch (err) {
            cleanupError = cleanupError || err;
        }

        if (cleanupError) {
            if (operationError) {
                logger.error("Failed to release MySQL advisory lock cleanly:", cleanupError);
            } else {
                throw cleanupError;
            }
        }
    }
}

module.exports = withMysqlAdvisoryLock;
