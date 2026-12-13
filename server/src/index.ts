import "dotenv/config";
import cors from "cors";
import express from "express";
import { planRouter } from "./routes/plan.js";
import { profileRouter } from "./routes/profile.js";

const allowedOrigin = (process.env.CLIENT_URL ?? "http://localhost:5173").replace(/\/+$/, "");

const app = express();
app.use(cors({ origin: allowedOrigin }));
app.use(express.json({ limit: "1mb" }));
app.get("/api/health", (_request, response) => response.json({ status: "ok" }));
app.use("/api/profile", profileRouter);
app.use("/api/plan", planRouter);

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => console.log(`GymAI API listening on port ${port}`));
