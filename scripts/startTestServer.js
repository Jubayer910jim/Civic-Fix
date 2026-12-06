"use strict";

process.env.NODE_ENV = "test";
process.env.DB_SSL = "false";
process.env.SESSION_SECRET = "civic-fix-test-session-secret-only";
process.env.PORT = process.env.PORT || "4179";

const app = require("../server");
const port = Number(process.env.PORT || 4179);
const server = app.listen(port, "127.0.0.1", () => console.log(`Test server listening on ${port}`));
const shutdown = () => server.close(() => process.exit(0));
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
