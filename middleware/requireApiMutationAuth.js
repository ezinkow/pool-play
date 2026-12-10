const requireAuth = require("./Requireauth");
const requireAdmin = require("./requireAdmin");

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const PUBLIC_POST_PATHS = new Set([
    "/auth/verify",
    "/auth/signup",
    "/auth/password-reset/request",
    "/auth/password-reset/confirm",
    "/auth/forgot-username",
    "/ncaab_champweek_pickem/users/verify",
]);

function createApiMutationAuth({ authenticate = requireAuth, authorizeAdmin = requireAdmin } = {}) {
    return function apiMutationAuth(req, res, next) {
        if (!MUTATION_METHODS.has(req.method)) return next();
        if (req.method === "POST" && PUBLIC_POST_PATHS.has(req.path)) return next();

        const authorize = /(^|\/)admin(\/|$)/i.test(req.path) ? authorizeAdmin : authenticate;
        return authorize(req, res, () => {
            const submittedName = req.body?.name;
            const isAdmin = req.user?.is_admin === true || req.user?.is_admin === 1 || req.user?.is_admin === "true";
            if (
                typeof submittedName === "string" &&
                submittedName.trim() !== req.user?.name &&
                !isAdmin
            ) {
                return res.status(403).json({ error: "You can only change your own data." });
            }

            next();
        });
    };
}

module.exports = createApiMutationAuth();
module.exports.createApiMutationAuth = createApiMutationAuth;
