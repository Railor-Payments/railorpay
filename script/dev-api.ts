import express from "express";

const server = express();
if (process.env.DATABASE_URL && process.env.ADMIN_WALLET && process.env.SESSION_SECRET) {
  const { default: api } = await import("../server/vercel.js");
  server.use(api);
} else {
  server.use((_req, res) => {
    res.status(503).json({ error: "Local API requires DATABASE_URL, ADMIN_WALLET and SESSION_SECRET." });
  });
}
server.listen(Number(process.env.PORT));
