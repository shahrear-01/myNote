// Vercel serverless entry point for all /api/* requests.
const { handler } = require("../backend/server");
module.exports = handler;
