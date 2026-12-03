import mongoose from "mongoose";

const workoutSchema = new mongoose.Schema(
  {
    day: { type: String, required: true },
    focus: { type: String, required: true },
    durationMinutes: { type: Number, required: true },
    intensity: { type: String, required: true },
  },
  { _id: false },
);

const sampleMealSchema = new mongoose.Schema(
  {
    meal: { type: String, required: true },
    name: { type: String, required: true },
    description: { type: String, required: true },
  },
  { _id: false },
);

const dailyMealSchema = new mongoose.Schema(
  {
    meal: { type: String, required: true },
    name: { type: String, required: true },
    description: { type: String, required: true },
  },
  { _id: false },
);

const dailyMealPlanSchema = new mongoose.Schema(
  {
    day: { type: String, required: true },
    meals: { type: [dailyMealSchema], required: true },
  },
  { _id: false },
);

const planSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    clientId: { type: String, index: true },
    age: { type: Number, required: true },
    weightKg: { type: Number, required: true },
    heightCm: { type: Number, required: true },
    bmi: { type: Number, required: true },
    goal: { type: String, enum: ["fat-loss", "muscle-gain"], required: true },
    activityLevel: { type: String, required: true },
    dietaryPreference: { type: String, default: "" },
    summary: { type: String, required: true },
    dailyCalories: { type: Number, required: true },
    dailyProteinGrams: { type: Number, required: true },
    workouts: { type: [workoutSchema], required: true },
    sampleMeals: { type: [sampleMealSchema], required: true },
    dailyMeals: { type: [dailyMealPlanSchema], default: [] },
    tips: { type: [String], default: [] },
  },
  { timestamps: true },
);

const mealSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    clientId: { type: String, index: true },
    foodName: { type: String, required: true },
    calories: { type: Number, required: true },
    proteinGrams: { type: Number, required: true },
    carbsGrams: { type: Number, required: true },
    fatGrams: { type: Number, required: true },
    fiberGrams: { type: Number, required: true },
    portionDescription: { type: String, default: "" },
    confidence: { type: String, enum: ["low", "medium", "high"], default: "low" },
    ingredients: { type: [String], default: [] },
  },
  { timestamps: true },
);

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    passwordSalt: { type: String, required: true, select: false },
    authVersion: { type: Number, default: 0 },
    role: { type: String, enum: ["admin", "user"], default: "user", required: true },
  },
  { timestamps: true },
);

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: String, required: true },
  },
  { timestamps: true },
);

export const User = mongoose.model("User", userSchema);
export const Plan = mongoose.model("Plan", planSchema);
export const Meal = mongoose.model("Meal", mealSchema);
export const AppSetting = mongoose.model("AppSetting", settingSchema);
