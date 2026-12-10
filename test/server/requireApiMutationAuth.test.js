const test = require("node:test");
const assert = require("node:assert/strict");
const { createApiMutationAuth } = require("../../middleware/requireApiMutationAuth");

function runMiddleware(middleware, { method = "POST", path = "/picks", body = {}, user } = {}) {
    let statusCode = 200;
    let responseBody;
    let nextCalled = false;
    const req = { method, path, body, user };
    const res = {
        status(code) {
            statusCode = code;
            return this;
        },
        json(bodyValue) {
            responseBody = bodyValue;
            return this;
        },
    };

    return Promise.resolve(middleware(req, res, () => {
        nextCalled = true;
    })).then(() => ({ statusCode, responseBody, nextCalled, req }));
}

test("requires authentication for mutations but leaves reads public", async () => {
    const calls = [];
    const middleware = createApiMutationAuth({
        authenticate: (req, res, next) => {
            calls.push("authenticate");
            req.user = { name: "alice" };
            next();
        },
        authorizeAdmin: (req, res, next) => {
            calls.push("admin");
            req.user = { name: "alice", is_admin: true };
            next();
        },
    });

    const read = await runMiddleware(middleware, { method: "GET" });
    const write = await runMiddleware(middleware);

    assert.equal(read.nextCalled, true);
    assert.deepEqual(calls, ["authenticate"]);
    assert.equal(write.nextCalled, true);
});

test("admin paths use the admin guard and login routes remain public", async () => {
    const calls = [];
    const middleware = createApiMutationAuth({
        authenticate: (req, res, next) => {
            calls.push("authenticate");
            next();
        },
        authorizeAdmin: (req, res, next) => {
            calls.push("admin");
            next();
        },
    });

    const adminWrite = await runMiddleware(middleware, { path: "/pools/admin/refresh" });
    const login = await runMiddleware(middleware, { path: "/auth/verify" });
    const resetRequest = await runMiddleware(middleware, { path: "/auth/password-reset/request" });
    const resetConfirm = await runMiddleware(middleware, { path: "/auth/password-reset/confirm" });
    const legacyReset = await runMiddleware(middleware, { path: "/auth/changepassword" });

    assert.equal(adminWrite.nextCalled, true);
    assert.equal(login.nextCalled, true);
    assert.equal(resetRequest.nextCalled, true);
    assert.equal(resetConfirm.nextCalled, true);
    assert.equal(legacyReset.nextCalled, true);
    assert.equal(legacyReset.req.user, undefined);
    assert.deepEqual(calls, ["admin", "authenticate"]);
});

test("prevents a user from mutating another account's data", async () => {
    const middleware = createApiMutationAuth({
        authenticate: (req, res, next) => {
            req.user = { name: "alice" };
            next();
        },
        authorizeAdmin: (req, res, next) => next(),
    });

    const result = await runMiddleware(middleware, { body: { name: "bob" } });

    assert.equal(result.statusCode, 403);
    assert.equal(result.nextCalled, false);
});
