import OpenAI from "openai";

type Profile = {
  goal: string;
  experience: string;
  days_per_week: number;
  session_length: number;
  equipment: string;
  injuries: string | null;
  preferred_split: string;
};

type FormattedPlan = {
  overview: {
    goal: string;
    frequency: string;
    split: string;
    notes: string;
  };
  weeklySchedule: Array<{
    day: string;
    focus: string;
    exercises: Array<{
      name: string;
      sets: number;
      reps: string;
      rest: string;
      rpe: number;
      notes?: string;
      alternatives?: string[];
    }>;
  }>;
  progression: string;
};

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

function buildPrompt(profile: Profile): string {
  const goalMap: Record<string, string> = {
    bulk: "build muscle and gain size",
    cut: "lose fat and maintain muscle",
    recomp: "simultaneously lose fat and build muscle",
    strength: "build maximum strength",
    endurance: "improve cardiovascular endurance and stamina",
  };

  const experienceMap: Record<string, string> = {
    beginner: "beginner (0-1 years of training experience)",
    intermediate: "intermediate (1-3 years of training experience)",
    advanced: "advanced (3+ years of training experience)",
  };

  const equipmentMap: Record<string, string> = {
    full_gym: "full gym access with all equipment",
    home: "home gym with limited equipment",
    dumbbells: "only dumbbells available",
  };

  const splitMap: Record<string, string> = {
    full_body: "full body workouts",
    upper_lower: "upper/lower split",
    ppl: "push/pull/legs split",
    custom: "best split for their goals",
  };

  return `Create a personalized ${profile.days_per_week}-day per week training plan for someone with the following profile:

Goal: ${goalMap[profile.goal] || profile.goal}
Experience Level: ${experienceMap[profile.experience] || profile.experience}
Session Length: ${profile.session_length} minutes per session
Equipment: ${equipmentMap[profile.equipment] || profile.equipment}
Preferred Split: ${splitMap[profile.preferred_split] || profile.preferred_split}
${profile.injuries ? `Injuries/Limitations: ${profile.injuries}` : "Injuries/Limitations: none reported"}

Generate a complete training plan in JSON format with this exact structure:
{
  "overview": {
    "goal": "brief description of the training goal",
    "frequency": "${profile.days_per_week} days per week",
    "split": "training split name",
    "notes": "important notes about the program (2-3 sentences)"
  },
  "weeklySchedule": [
    {
      "day": "Day 1",
      "focus": "muscle group or focus area",
      "exercises": [
        {
          "name": "Exercise Name",
          "sets": 4,
          "reps": "6-8",
          "rest": "2-3 min",
          "rpe": 8,
          "notes": "form cues or tips (optional)",
          "alternatives": ["Alternative 1", "Alternative 2"]
        }
      ]
    }
  ],
  "progression": "detailed progression strategy (2-3 sentences explaining how to progress)"
}

Requirements:
- Create exactly ${profile.days_per_week} workout days
- Each workout should fit within ${profile.session_length} minutes
- Include 4-6 exercises per workout
- RPE (Rate of Perceived Exertion) should be 6-9
- Include compound movements for beginners/intermediate; advanced can include more isolation
- Match the preferred split type: ${profile.preferred_split}
${profile.injuries ? `- Avoid exercises that could aggravate: ${profile.injuries}` : ""}
- Provide exercise alternatives where appropriate
- Do not claim to diagnose or treat injuries
- Return ONLY the JSON object (no markdown, no extra text).`;
}

function formatPlanResponse(
  aiResponse: Record<string, unknown>,
  profile: Profile,
): FormattedPlan {
  const overviewRaw = (aiResponse.overview ?? {}) as Record<string, unknown>;
  const scheduleRaw = Array.isArray(aiResponse.weeklySchedule)
    ? aiResponse.weeklySchedule
    : [];

  if (scheduleRaw.length === 0) {
    throw new Error("The AI provider returned an empty weeklySchedule.");
  }

  return {
    overview: {
      goal:
        typeof overviewRaw.goal === "string" && overviewRaw.goal.trim()
          ? overviewRaw.goal
          : `Customized ${profile.goal} program`,
      frequency:
        typeof overviewRaw.frequency === "string" && overviewRaw.frequency.trim()
          ? overviewRaw.frequency
          : `${profile.days_per_week} days per week`,
      split:
        typeof overviewRaw.split === "string" && overviewRaw.split.trim()
          ? overviewRaw.split
          : profile.preferred_split,
      notes:
        typeof overviewRaw.notes === "string" && overviewRaw.notes.trim()
          ? overviewRaw.notes
          : "Follow the program consistently and prioritize clean technique.",
    },
    weeklySchedule: scheduleRaw.map((dayItem, idx) => {
      const day = (dayItem ?? {}) as Record<string, unknown>;
      const exercises = Array.isArray(day.exercises) ? day.exercises : [];
      return {
        day:
          typeof day.day === "string" && day.day.trim()
            ? day.day
            : `Day ${idx + 1}`,
        focus:
          typeof day.focus === "string" && day.focus.trim()
            ? day.focus
            : "Full Body",
        exercises: exercises.map((exItem) => {
          const ex = (exItem ?? {}) as Record<string, unknown>;
          return {
            name:
              typeof ex.name === "string" && ex.name.trim()
                ? ex.name
                : "Exercise",
            sets: typeof ex.sets === "number" ? ex.sets : 3,
            reps:
              typeof ex.reps === "string" && ex.reps.trim()
                ? ex.reps
                : "8-12",
            rest:
              typeof ex.rest === "string" && ex.rest.trim()
                ? ex.rest
                : "60-90 sec",
            rpe: typeof ex.rpe === "number" ? ex.rpe : 7,
            notes: typeof ex.notes === "string" ? ex.notes : undefined,
            alternatives: Array.isArray(ex.alternatives)
              ? ex.alternatives.filter(
                  (alt): alt is string => typeof alt === "string",
                )
              : undefined,
          };
        }),
      };
    }),
    progression:
      typeof aiResponse.progression === "string" && aiResponse.progression.trim()
        ? aiResponse.progression
        : "Increase weight gradually once you hit the top of your target rep range with solid form.",
  };
}

export async function generateTrainingPlan(profile: Profile) {
  const apiKey = process.env.OPEN_ROUTER_KEY;
  if (!apiKey) {
    throw new Error("OPEN_ROUTER_KEY is not configured on the server.");
  }

  const openai = new OpenAI({
    apiKey,
    baseURL: "https://openrouter.ai/api/v1",
    defaultHeaders: {
      "HTTP-Referer": process.env.CLIENT_URL ?? "http://localhost:5173",
      "X-Title": "GymAI Planner",
    },
  });

  const completion = await openai.chat.completions.create({
    model: process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini",
    temperature: 0.6,
    max_tokens: 3000,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You are a cautious strength coach. Return valid JSON only without markdown fences. Do not claim to diagnose or treat injuries.",
      },
      {
        role: "user",
        content: buildPrompt(profile),
      },
    ],
  });

  const content = completion.choices[0]?.message.content;
  if (!content) {
    throw new Error("The AI provider returned an empty response.");
  }

  const parsed = JSON.parse(stripCodeFences(content)) as Record<string, unknown>;
  return formatPlanResponse(parsed, profile);
}
