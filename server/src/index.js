import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import mongoose from "mongoose";
import { fileURLToPath } from "node:url";
import { AppSetting, Meal, Plan, User } from "./models.js";
import {
  checkPassword,
  createSession,
  decryptSecret,
  encryptSecret,
  getSessionCookie,
  isValidEmail,
  isValidPassword,
  makePasswordHash,
  normalizeEmail,
  publicUser,
  setSessionCookie,
  clearSessionCookie,
  verifySession,
} from "./auth.js";

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

const app = express();
const port = Number(process.env.PORT) || 5000;
const allowedOrigins = [
  ...(process.env.CLIENT_ORIGIN || "").split(",").map((origin) => origin.trim()).filter(Boolean),
  ...(!process.env.VERCEL ? ["http://localhost:5173"] : []),
  ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
    : []),
];
const loginAttempts = new Map();
const registrationAttempts = new Map();
let databaseConnection;

if (process.env.VERCEL) app.set("trust proxy", 1);

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: "12mb" }));

app.use("/api", async (_request, _response, next) => {
  try {
    await connectToDatabase();
    next();
  } catch (error) {
    next(error);
  }
});

app.get("/api/health", (_request, response) => {
  response.json({
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "not connected",
  });
});

app.post("/api/auth/login", async (request, response, next) => {
  const email = normalizeEmail(request.body?.email);
  const password = request.body?.password;
  const attempt = loginAttempts.get(request.ip);
  if (attempt && attempt.expiresAt > Date.now() && attempt.count >= 8) {
    return response.status(429).json({ error: "Too many sign-in attempts. Try again in 15 minutes." });
  }
  if (!isValidEmail(email) || typeof password !== "string" || password.length > 256) {
    recordLoginFailure(request.ip);
    return response.status(401).json({ error: "Email or password is incorrect." });
  }

  try {
    requireDatabase();
    const user = await User.findOne({ email }).select("+passwordHash +passwordSalt");
    const valid = await checkPassword(
      password,
      user?.passwordSalt || "00".repeat(16),
      user?.passwordHash || "00".repeat(64),
    );
    if (!user || !valid) {
      recordLoginFailure(request.ip);
      return response.status(401).json({ error: "Email or password is incorrect." });
    }

    loginAttempts.delete(request.ip);
    setSessionCookie(response, createSession(user));
    response.json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/register", async (request, response, next) => {
  const email = normalizeEmail(request.body?.email);
  const password = request.body?.password;
  const attempt = registrationAttempts.get(request.ip);
  if (attempt && attempt.expiresAt > Date.now() && attempt.count >= 5) {
    return response.status(429).json({ error: "Too many sign-up attempts. Try again in 15 minutes." });
  }
  recordAttempt(registrationAttempts, request.ip);
  if (!isValidEmail(email) || !isValidPassword(password)) {
    return response.status(400).json({ error: "Use a valid email and a password of at least 12 characters." });
  }

  try {
    requireDatabase();
    const credentials = await makePasswordHash(password);
    const user = await User.create({
      email,
      passwordHash: credentials.hash,
      passwordSalt: credentials.salt,
      role: "user",
    });
    setSessionCookie(response, createSession(user));
    response.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return response.status(409).json({ error: "An account with that email already exists." });
    next(error);
  }
});

app.post("/api/auth/logout", (_request, response) => {
  clearSessionCookie(response);
  response.status(204).end();
});

app.get("/api/auth/me", authenticateUser, (request, response) => {
  response.json({ user: publicUser(request.user) });
});

app.use("/api/admin", authenticateUser, requireAdmin);

app.get("/api/admin/users", async (_request, response, next) => {
  try {
    const users = await User.find().sort({ createdAt: -1 }).lean();
    const [planCounts, mealCounts] = await Promise.all([
      Plan.aggregate([{ $group: { _id: "$userId", count: { $sum: 1 } } }]),
      Meal.aggregate([{ $group: { _id: "$userId", count: { $sum: 1 } } }]),
    ]);
    const plansByUser = new Map(planCounts.map((entry) => [String(entry._id), entry.count]));
    const mealsByUser = new Map(mealCounts.map((entry) => [String(entry._id), entry.count]));
    response.json({
      users: users.map((user) => ({
        ...publicUser(user),
        planCount: plansByUser.get(String(user._id)) || 0,
        mealCount: mealsByUser.get(String(user._id)) || 0,
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/admin/users", async (request, response, next) => {
  const email = normalizeEmail(request.body?.email);
  const password = request.body?.password;
  const role = request.body?.role === "admin" ? "admin" : "user";
  if (!isValidEmail(email) || !isValidPassword(password)) {
    return response.status(400).json({ error: "Use a valid email and a password of at least 12 characters." });
  }

  try {
    const credentials = await makePasswordHash(password);
    const user = await User.create({
      email,
      passwordHash: credentials.hash,
      passwordSalt: credentials.salt,
      role,
    });
    response.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return response.status(409).json({ error: "An account with that email already exists." });
    next(error);
  }
});

app.get("/api/admin/users/:userId", async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.userId)) return response.status(400).json({ error: "Invalid user ID." });
  try {
    const [user, plans, meals] = await Promise.all([
      User.findById(request.params.userId).lean(),
      Plan.find({ userId: request.params.userId }).sort({ createdAt: -1 }).limit(200).lean(),
      Meal.find({ userId: request.params.userId }).sort({ createdAt: -1 }).limit(200).lean(),
    ]);
    if (!user) return response.status(404).json({ error: "User not found." });
    response.json({ user: publicUser(user), plans, meals });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/admin/users/:userId", async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.userId)) return response.status(400).json({ error: "Invalid user ID." });
  const updates = {};
  if (request.body?.email !== undefined) {
    const email = normalizeEmail(request.body.email);
    if (!isValidEmail(email)) return response.status(400).json({ error: "Enter a valid email address." });
    updates.email = email;
  }
  if (request.body?.password !== undefined) {
    if (!isValidPassword(request.body.password)) {
      return response.status(400).json({ error: "Passwords must contain at least 12 characters." });
    }
  }
  if (request.body?.role !== undefined) {
    if (!["user", "admin"].includes(request.body.role)) return response.status(400).json({ error: "Invalid role." });
    updates.role = request.body.role;
  }
  if (Object.keys(updates).length === 0 && request.body?.password === undefined) {
    return response.status(400).json({ error: "No editable account fields were provided." });
  }

  try {
    const existing = await User.findById(request.params.userId);
    if (!existing) return response.status(404).json({ error: "User not found." });
    if (request.body?.password !== undefined) {
      const credentials = await makePasswordHash(request.body.password);
      updates.passwordHash = credentials.hash;
      updates.passwordSalt = credentials.salt;
      updates.authVersion = (existing.authVersion || 0) + 1;
    }
    if (existing.role === "admin" && updates.role === "user" && await User.countDocuments({ role: "admin" }) <= 1) {
      return response.status(400).json({ error: "The last administrator account cannot be demoted." });
    }
    const user = await User.findByIdAndUpdate(request.params.userId, updates, { new: true, runValidators: true });
    response.json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return response.status(409).json({ error: "An account with that email already exists." });
    next(error);
  }
});

app.delete("/api/admin/users/:userId", async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.userId)) return response.status(400).json({ error: "Invalid user ID." });
  let session;
  try {
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const user = await User.findById(request.params.userId).session(session);
      if (!user) throw requestError(404, "User not found.");
      if (String(user._id) === String(request.user._id)) {
        throw requestError(400, "You cannot delete the account you are signed in with.");
      }
      if (user.role === "admin" && await User.countDocuments({ role: "admin" }).session(session) <= 1) {
        throw requestError(400, "The last administrator account cannot be deleted.");
      }
      await Plan.deleteMany({ userId: user._id }, { session });
      await Meal.deleteMany({ userId: user._id }, { session });
      await User.deleteOne({ _id: user._id }, { session });
    });
    response.status(204).end();
  } catch (error) {
    next(error);
  } finally {
    if (session) await session.endSession();
  }
});

app.post("/api/admin/plans", async (request, response, next) => {
  const userId = request.body?.userId;
  if (!mongoose.isValidObjectId(userId)) return response.status(400).json({ error: "Choose a valid user for this plan." });
  try {
    if (!await User.exists({ _id: userId })) return response.status(404).json({ error: "User not found." });
    const { userId: _owner, ...planData } = request.body;
    const plan = await Plan.create({ ...planData, userId });
    response.status(201).json({ plan });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/admin/plans/:planId", async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.planId)) return response.status(400).json({ error: "Invalid plan ID." });
  const updates = pickFields(request.body, [
    "age", "weightKg", "heightCm", "bmi", "goal", "activityLevel",
    "dietaryPreference", "summary", "dailyCalories", "dailyProteinGrams",
    "workouts", "sampleMeals", "dailyMeals", "tips",
  ]);
  if (!Object.keys(updates).length) return response.status(400).json({ error: "No plan fields were provided." });
  try {
    const plan = await Plan.findByIdAndUpdate(request.params.planId, updates, { new: true, runValidators: true });
    if (!plan) return response.status(404).json({ error: "Plan not found." });
    response.json({ plan });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/admin/plans/:planId", async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.planId)) return response.status(400).json({ error: "Invalid plan ID." });
  try {
    const result = await Plan.deleteOne({ _id: request.params.planId });
    if (!result.deletedCount) return response.status(404).json({ error: "Plan not found." });
    response.status(204).end();
  } catch (error) {
    next(error);
  }
});

app.post("/api/admin/meals", async (request, response, next) => {
  const userId = request.body?.userId;
  if (!mongoose.isValidObjectId(userId)) return response.status(400).json({ error: "Choose a valid user for this meal." });
  try {
    if (!await User.exists({ _id: userId })) return response.status(404).json({ error: "User not found." });
    const { userId: _owner, ...mealData } = request.body;
    const meal = await Meal.create({ ...mealData, userId });
    response.status(201).json({ meal });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/admin/meals/:mealId", async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.mealId)) return response.status(400).json({ error: "Invalid meal ID." });
  const updates = pickFields(request.body, [
    "foodName", "calories", "proteinGrams", "carbsGrams", "fatGrams",
    "fiberGrams", "portionDescription", "confidence", "ingredients",
  ]);
  if (!Object.keys(updates).length) return response.status(400).json({ error: "No meal fields were provided." });
  try {
    const meal = await Meal.findByIdAndUpdate(request.params.mealId, updates, { new: true, runValidators: true });
    if (!meal) return response.status(404).json({ error: "Meal record not found." });
    response.json({ meal });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/admin/meals/:mealId", async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.mealId)) return response.status(400).json({ error: "Invalid meal ID." });
  try {
    const result = await Meal.deleteOne({ _id: request.params.mealId });
    if (!result.deletedCount) return response.status(404).json({ error: "Meal record not found." });
    response.status(204).end();
  } catch (error) {
    next(error);
  }
});

app.get("/api/admin/settings", async (_request, response, next) => {
  try {
    const override = await AppSetting.exists({ key: "gemini-api-key" });
    response.json({
      geminiKeyConfigured: Boolean(override || process.env.GEMINI_API_KEY),
      geminiKeyManagedInAdmin: Boolean(override),
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    });
  } catch (error) {
    next(error);
  }
});

app.put("/api/admin/settings/gemini-key", async (request, response, next) => {
  const apiKey = request.body?.apiKey;
  if (typeof apiKey !== "string" || apiKey.trim().length < 20 || apiKey.length > 512) {
    return response.status(400).json({ error: "Enter a valid Gemini API key." });
  }
  try {
    await AppSetting.findOneAndUpdate(
      { key: "gemini-api-key" },
      { value: encryptSecret(apiKey.trim()) },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    );
    response.json({ updated: true });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/admin/settings/gemini-key", async (_request, response, next) => {
  try {
    await AppSetting.deleteOne({ key: "gemini-api-key" });
    response.status(204).end();
  } catch (error) {
    next(error);
  }
});

app.use("/api", authenticateUser);

app.get("/api/plans", async (request, response, next) => {
  try {
    const plans = await Plan.find({ userId: request.user._id }).sort({ createdAt: -1 }).limit(4).lean();
    response.json({ plans });
  } catch (error) {
    next(error);
  }
});

app.post("/api/plans", async (request, response, next) => {
  const { age, weightKg, heightCm, bmi, goal, activityLevel, dietaryPreference = "" } = request.body ?? {};
  if (
    !Number.isFinite(age) || age < 18 || age > 100 ||
    !Number.isFinite(weightKg) || weightKg < 30 || weightKg > 300 ||
    !Number.isFinite(heightCm) || heightCm < 120 || heightCm > 230 ||
    !Number.isFinite(bmi) || bmi < 10 || bmi > 80 ||
    !["fat-loss", "muscle-gain"].includes(goal) ||
    !["light", "moderate", "active"].includes(activityLevel) ||
    typeof dietaryPreference !== "string" || dietaryPreference.length > 120
  ) {
    return response.status(400).json({ error: "Please check your age (18+), weight, height, goal and activity level." });
  }

  try {
    const planData = await generatePlan({ age, weightKg, heightCm, bmi, goal, activityLevel, dietaryPreference });
    const plan = await Plan.create({
      userId: request.user._id,
      age,
      weightKg,
      heightCm,
      bmi,
      goal,
      activityLevel,
      dietaryPreference,
      ...planData,
    });
    response.status(201).json({ plan });
  } catch (error) {
    next(error);
  }
});

app.get("/api/meals", async (request, response, next) => {
  try {
    const meals = await Meal.find({ userId: request.user._id }).sort({ createdAt: -1 }).limit(4).lean();
    response.json({ meals });
  } catch (error) {
    next(error);
  }
});

app.post("/api/meals/analyze", async (request, response, next) => {
  const { image } = request.body ?? {};
  if (typeof image !== "string" || image.length > 11_200_000) {
    return response.status(400).json({ error: "Upload an image smaller than 8 MB." });
  }
  const match = image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return response.status(400).json({ error: "Use a JPG, PNG or WEBP image." });

  try {
    const mealData = await analyzeMeal(match[1], match[2]);
    const meal = await Meal.create({ userId: request.user._id, ...mealData });
    response.status(201).json({ meal });
  } catch (error) {
    next(error);
  }
});

app.use((error, _request, response, _next) => {
  console.error(error);
  const status = error.status || 500;
  response.status(status).json({
    error: status === 500
      ? "Something went wrong. Check the server configuration and try again."
      : error.message,
  });
});

function requireDatabase() {
  if (mongoose.connection.readyState !== 1) {
    const error = new Error("Database is unavailable. Check MONGODB_URI and restart the server.");
    error.status = 503;
    throw error;
  }
}

async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) return;
  if (!process.env.MONGODB_URI) {
    throw requestError(503, "Database is unavailable. Configure MONGODB_URI and restart the API.");
  }
  if (!databaseConnection) {
    databaseConnection = mongoose.connect(process.env.MONGODB_URI, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10000,
    })
      .then(bootstrapAdmin)
      .catch((error) => {
        databaseConnection = null;
        throw error;
      });
  }
  try {
    await databaseConnection;
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    throw requestError(503, "Database is unavailable. Check MONGODB_URI and try again.");
  }
}

function requestError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function recordLoginFailure(ip) {
  recordAttempt(loginAttempts, ip);
}

function recordAttempt(attempts, ip) {
  const now = Date.now();
  const current = attempts.get(ip);
  if (!current || current.expiresAt <= now) {
    attempts.set(ip, { count: 1, expiresAt: now + 15 * 60 * 1000 });
  } else {
    current.count += 1;
  }
}

async function authenticateUser(request, response, next) {
  try {
    requireDatabase();
    const session = verifySession(getSessionCookie(request));
    if (!session) return response.status(401).json({ error: "Please sign in to continue." });
    const user = await User.findById(session.userId);
    if (!user) return response.status(401).json({ error: "This account is no longer available. Please sign in again." });
    if ((user.authVersion || 0) !== session.authVersion) {
      return response.status(401).json({ error: "Your session has expired. Please sign in again." });
    }
    request.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(request, response, next) {
  if (request.user.role !== "admin") return response.status(403).json({ error: "Administrator access is required." });
  next();
}

function pickFields(source, fields) {
  return Object.fromEntries(fields.filter((field) => source?.[field] !== undefined).map((field) => [field, source[field]]));
}

async function requestGemini(parts) {
  let apiKey = process.env.GEMINI_API_KEY;
  if (mongoose.connection.readyState === 1) {
    const override = await AppSetting.findOne({ key: "gemini-api-key" }).lean();
    if (override) apiKey = decryptSecret(override.value);
  }
  if (!apiKey) {
    const error = new Error("Add a Gemini API key in the admin panel or server/.env to use AI features.");
    error.status = 503;
    throw error;
  }

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const apiResponse = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.35 },
      }),
    },
  );
  const result = await apiResponse.json().catch(() => ({}));
  if (!apiResponse.ok) {
    console.error("Gemini request failed:", result.error?.message || apiResponse.statusText);
    const error = new Error("The AI service couldn't complete this request. Check the Gemini model and API key.");
    error.status = apiResponse.status === 429 ? 503 : 502;
    throw error;
  }
  const text = result.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("");
  if (!text) {
    const error = new Error("The AI service returned an empty result. Please try again.");
    error.status = 502;
    throw error;
  }
  try {
    return JSON.parse(text);
  } catch {
    const error = new Error("The AI service returned an unreadable result. Please try again.");
    error.status = 502;
    throw error;
  }
}

async function generatePlan(profile) {
  const prompt = `Create a safe, practical fitness and nutrition plan for this adult:\n${JSON.stringify(profile)}

Return ONLY JSON with this shape:
{"summary":"two friendly sentences","dailyCalories":2000,"dailyProteinGrams":100,"workouts":[{"day":"Monday","focus":"Full-body strength","durationMinutes":30,"intensity":"Easy"}],"sampleMeals":[{"meal":"Breakfast","name":"Meal name","description":"Short balanced meal idea"}],"dailyMeals":[{"day":"Monday","meals":[{"meal":"Breakfast","name":"Meal name","description":"Short balanced meal idea"},{"meal":"Lunch","name":"Meal name","description":"Short balanced meal idea"},{"meal":"Dinner","name":"Meal name","description":"Short balanced meal idea"},{"meal":"Snack","name":"Meal name","description":"Short balanced meal idea"}]}],"tips":["One supportive practical tip"]}

Include exactly seven dailyMeals entries in Monday-to-Sunday order, one for each weekday, with a different practical menu idea for breakfast, lunch, dinner, and an optional snack each day. Give varied, balanced food ideas that reflect the dietary preference. Keep recipes and portions flexible; do not make medical claims or prescribe extreme restriction, supplements, or guaranteed outcomes. Include 4 or 5 accessible workouts across a balanced week, with rest/recovery days represented where appropriate, and 3 varied sampleMeals. Make calorie and protein values sensible estimates, not medical prescriptions. Be encouraging and avoid judging BMI or appearance.`;

  const result = await requestGemini([{ text: prompt }]);
  const isText = (value) => typeof value === "string" && value.trim().length > 0;
  if (
    !result || !isText(result.summary) ||
    !Number.isFinite(result.dailyCalories) || result.dailyCalories < 1000 || result.dailyCalories > 6000 ||
    !Number.isFinite(result.dailyProteinGrams) || result.dailyProteinGrams < 20 || result.dailyProteinGrams > 400 ||
    !Array.isArray(result.workouts) || result.workouts.length < 3 || result.workouts.length > 7 ||
    !Array.isArray(result.sampleMeals) || result.sampleMeals.length < 2 || result.sampleMeals.length > 5 ||
    !Array.isArray(result.dailyMeals) || result.dailyMeals.length !== 7
  ) {
    const error = new Error("The AI service returned an incomplete plan. Please try again.");
    error.status = 502;
    throw error;
  }
  const workouts = result.workouts.map((item) => {
    if (!item || !isText(item.day) || !isText(item.focus) || !isText(item.intensity) ||
      !Number.isFinite(item.durationMinutes) || item.durationMinutes < 0 || item.durationMinutes > 180) {
      const error = new Error("The AI service returned an invalid workout. Please try again.");
      error.status = 502;
      throw error;
    }
    return item;
  });
  const sampleMeals = result.sampleMeals.map((item) => {
    if (!item || !isText(item.meal) || !isText(item.name) || !isText(item.description)) {
      const error = new Error("The AI service returned an invalid meal idea. Please try again.");
      error.status = 502;
      throw error;
    }
    return item;
  });
  const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const dailyMeals = result.dailyMeals.map((day, index) => {
    if (!day || day.day !== weekdays[index] || !Array.isArray(day.meals) || day.meals.length < 3 || day.meals.length > 5 ||
      day.meals.some((meal) => !meal || !isText(meal.meal) || !isText(meal.name) || !isText(meal.description))) {
      const error = new Error("The AI service returned an invalid weekly diet plan. Please try again.");
      error.status = 502;
      throw error;
    }
    return {
      day: day.day,
      meals: day.meals.map((meal) => ({
        meal: meal.meal.trim().slice(0, 40),
        name: meal.name.trim().slice(0, 120),
        description: meal.description.trim().slice(0, 300),
      })),
    };
  });
  return {
    summary: result.summary,
    dailyCalories: result.dailyCalories,
    dailyProteinGrams: result.dailyProteinGrams,
    workouts,
    sampleMeals,
    dailyMeals,
    tips: Array.isArray(result.tips) ? result.tips.filter(isText).slice(0, 4) : [],
  };
}

async function analyzeMeal(mimeType, base64Data) {
  const prompt = `Look at this meal photo and estimate the nutrition for the visible serving. Return ONLY JSON with exactly these fields:
{"foodName":"short meal name","calories":450,"proteinGrams":25,"carbsGrams":50,"fatGrams":15,"fiberGrams":7,"portionDescription":"brief estimate of the visible portion","confidence":"medium","ingredients":["visible ingredient"]}

Use non-negative, plausible whole-number estimates. If food is unclear, say so and choose low confidence. Do not claim precise measurement; account for uncertainty in portions, cooking oils and hidden ingredients.`;
  const result = await requestGemini([
    { text: prompt },
    { inline_data: { mime_type: mimeType, data: base64Data } },
  ]);
  const numericFields = ["calories", "proteinGrams", "carbsGrams", "fatGrams", "fiberGrams"];
  if (
    !result || typeof result.foodName !== "string" || !result.foodName.trim() ||
    numericFields.some((field) => !Number.isFinite(result[field]) || result[field] < 0 || result[field] > 5000) ||
    !["low", "medium", "high"].includes(result.confidence)
  ) {
    const error = new Error("The AI service returned an incomplete nutrition estimate. Please try again.");
    error.status = 502;
    throw error;
  }
  return {
    foodName: result.foodName.slice(0, 120),
    ...Object.fromEntries(numericFields.map((field) => [field, Math.round(result[field])])),
    portionDescription: typeof result.portionDescription === "string" ? result.portionDescription.slice(0, 240) : "",
    confidence: result.confidence,
    ingredients: Array.isArray(result.ingredients)
      ? result.ingredients.filter((item) => typeof item === "string").slice(0, 12).map((item) => item.slice(0, 60))
      : [],
  };
}

async function bootstrapAdmin() {
  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn("Admin bootstrap is not configured. Set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env.");
    return;
  }
  if (!isValidEmail(email) || !isValidPassword(password)) {
    console.error("Admin bootstrap credentials are invalid; use a valid email and a 12+ character password.");
    return;
  }
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== "admin") console.error("Configured admin email belongs to a non-admin account.");
    return;
  }
  const credentials = await makePasswordHash(password);
  await User.create({
    email,
    passwordHash: credentials.hash,
    passwordSalt: credentials.salt,
    role: "admin",
  });
  console.log("Bootstrap administrator account created.");
}

if (process.env.MONGODB_URI && !process.env.VERCEL) {
  connectToDatabase().catch((error) => console.error("MongoDB connection failed:", error.message));
}

if (!process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`FitAI API listening on http://localhost:${port}`);
  });
}

export default app;
