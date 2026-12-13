import { Router, type Request, type Response } from "express";
import { generateTrainingPlan } from "../lib/ai.js";
import { prisma } from "../lib/prisma.js";

export const planRouter = Router();

const UUID_RE = /^[0-9a-f-]{36}$/i;

planRouter.post("/generate", async (request: Request, response: Response) => {
  const { userId } = request.body ?? {};
  if (typeof userId !== "string" || !UUID_RE.test(userId)) {
    return response.status(400).json({ error: "A valid user ID is required." });
  }
  try {
    const profile = await prisma.user_profiles.findUnique({
      where: { user_id: userId },
    });
    if (!profile) {
      return response
        .status(400)
        .json({ error: "Complete your profile before generating a plan." });
    }
    const latest = await prisma.training_plans.findFirst({
      where: { user_id: userId },
      orderBy: { created_at: "desc" },
      select: { version: true },
    });
    const plan = await generateTrainingPlan(profile);
    const saved = await prisma.training_plans.create({
      data: {
        user_id: userId,
        plan_json: plan as never,
        plan_text: JSON.stringify(plan, null, 2),
        version: (latest?.version ?? 0) + 1,
      },
    });
    return response.json({
      id: saved.id,
      userId,
      ...plan,
      version: saved.version,
      createdAt: saved.created_at,
    });
  } catch (error) {
    console.error("Failed to generate plan", error);
    const message =
      error instanceof Error ? error.message : "Plan generation failed.";
    return response.status(500).json({ error: message });
  }
});

async function handleGetCurrentPlan(userId: string | undefined, response: Response) {
  if (!userId || !UUID_RE.test(userId)) {
    return response.status(400).json({ error: "A valid user ID is required." });
  }
  try {
    const plan = await prisma.training_plans.findFirst({
      where: { user_id: userId },
      orderBy: { created_at: "desc" },
    });
    if (!plan) return response.status(404).json({ error: "No plan found." });
    return response.json({
      id: plan.id,
      userId: plan.user_id,
      ...(plan.plan_json as object),
      version: plan.version,
      createdAt: plan.created_at,
    });
  } catch (error) {
    console.error("Failed to load plan", error);
    return response
      .status(500)
      .json({ error: "Could not load the training plan." });
  }
}

planRouter.get("/current/:userId", async (request: Request, response: Response) => {
  const rawUserId = request.params.userId;
  const userId = Array.isArray(rawUserId) ? rawUserId[0] : rawUserId;
  return handleGetCurrentPlan(userId, response);
});

planRouter.get("/current", async (request: Request, response: Response) => {
  const userId =
    typeof request.query.userId === "string" ? request.query.userId : undefined;
  return handleGetCurrentPlan(userId, response);
});
