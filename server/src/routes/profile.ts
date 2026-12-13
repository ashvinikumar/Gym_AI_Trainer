import { Router } from "express";
import { prisma } from "../lib/prisma.js";

export const profileRouter = Router();

profileRouter.post("/", async (request, response) => {
  const { userId, goal, experience, daysPerWeek, sessionLength, equipment, injuries, preferredSplit } = request.body ?? {};
  if (!userId || !goal || !experience || !daysPerWeek || !sessionLength || !equipment || !preferredSplit) {
    return response.status(400).json({ error: "A user ID and all required profile fields are needed." });
  }
  if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return response.status(400).json({ error: "The user ID must be a UUID." });
  }

  try {
    const profile = await prisma.user_profiles.upsert({
      where: { user_id: userId },
      update: { goal, experience, days_per_week: Number(daysPerWeek), session_length: Number(sessionLength), equipment, injuries: injuries || null, preferred_split: preferredSplit, updated_at: new Date() },
      create: { user_id: userId, goal, experience, days_per_week: Number(daysPerWeek), session_length: Number(sessionLength), equipment, injuries: injuries || null, preferred_split: preferredSplit },
    });
    return response.json({ success: true, profile });
  } catch (error) {
    console.error("Failed to save profile", error);
    return response.status(500).json({ error: "Could not save the training profile." });
  }
});

profileRouter.get("/:userId", async (request, response) => {
  try {
    const profile = await prisma.user_profiles.findUnique({ where: { user_id: request.params.userId } });
    if (!profile) return response.status(404).json({ error: "Profile not found." });
    return response.json({
      userId: profile.user_id,
      goal: profile.goal,
      experience: profile.experience,
      daysPerWeek: profile.days_per_week,
      sessionLength: profile.session_length,
      equipment: profile.equipment,
      injuries: profile.injuries,
      preferredSplit: profile.preferred_split,
      updatedAt: profile.updated_at,
    });
  } catch (error) {
    console.error("Failed to load profile", error);
    return response.status(500).json({ error: "Could not load the training profile." });
  }
});
