const requireAuth = require("./Requireauth");

const requireAdmin = async (req, res, next) => {
    return requireAuth(req, res, () => {
        const isAdmin = req.user?.is_admin === true || req.user?.is_admin === 1 || req.user?.is_admin === "true";
        if (!isAdmin) {
            return res.status(403).json({ error: "Access denied. Administrator privileges required." });
        }

        next();
    });
};

module.exports = requireAdmin;