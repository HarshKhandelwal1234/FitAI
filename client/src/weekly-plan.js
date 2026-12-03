const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const photos = {
  strength: "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=800&q=80",
  upper: "https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?auto=format&fit=crop&w=800&q=80",
  cardio: "https://images.unsplash.com/photo-1538805060514-97d9cc17730c?auto=format&fit=crop&w=800&q=80",
  mobility: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=800&q=80",
};

const exerciseSets = {
  full: [
    { name: "Chair squat", dose: "3 sets · 8–12 reps", movement: "Sit your hips back toward a chair, then press through your feet to stand tall.", cue: "Keep your chest lifted and knees tracking over your toes.", photo: photos.strength },
    { name: "Incline push-up", dose: "3 sets · 6–10 reps", movement: "Place your hands on a stable counter, bend your elbows to lower your chest, then press away.", cue: "Make a straight line from head to heels; use a higher surface to make it easier.", photo: photos.upper },
    { name: "Glute bridge", dose: "3 sets · 10–12 reps", movement: "Lie on your back with knees bent. Squeeze your glutes to lift your hips, then lower slowly.", cue: "Keep ribs relaxed and avoid arching your lower back.", photo: photos.strength },
  ],
  upper: [
    { name: "Incline push-up", dose: "3 sets · 6–10 reps", movement: "With hands on a stable raised surface, lower your chest between your hands, then push back.", cue: "Keep your body long and elbows angled slightly back.", photo: photos.upper },
    { name: "Supported row", dose: "3 sets · 8–12 reps", movement: "Hinge forward with one hand supported. Pull a light weight toward your hip, then lower with control.", cue: "Keep your back long and shoulder away from your ear.", photo: photos.strength },
    { name: "Wall angel", dose: "2 sets · 8–10 reps", movement: "Stand against a wall and slowly slide your arms up and down in a comfortable range.", cue: "Move gently; do not force your shoulders against the wall.", photo: photos.upper },
  ],
  lower: [
    { name: "Chair squat", dose: "3 sets · 8–12 reps", movement: "Reach your hips back toward a chair, lightly tap it, then stand by pressing through your whole foot.", cue: "Keep your knees in line with your toes.", photo: photos.strength },
    { name: "Glute bridge", dose: "3 sets · 10–12 reps", movement: "Lie on your back, feet planted. Lift your hips by squeezing your glutes, then lower slowly.", cue: "Stop when your body forms a comfortable straight line.", photo: photos.strength },
    { name: "Calf raise", dose: "2 sets · 10–15 reps", movement: "Hold a wall for balance, rise onto the balls of your feet, then lower with control.", cue: "Use a small range if your ankles feel stiff.", photo: photos.upper },
  ],
  cardio: [
    { name: "Brisk walk or march", dose: "3 rounds · 2 minutes", movement: "Walk at a pace where you can still speak in short sentences, or march gently in place.", cue: "Start easy and build pace gradually.", photo: photos.cardio },
    { name: "Step-back lunge", dose: "2 sets · 6 each side", movement: "Step one foot back, bend both knees only as far as comfortable, then return to standing.", cue: "Hold a chair for balance and keep the movement smooth.", photo: photos.strength },
    { name: "Side steps", dose: "3 rounds · 30 seconds", movement: "Take controlled steps side to side, staying light on your feet.", cue: "Keep steps small and land softly.", photo: photos.cardio },
  ],
  mobility: [
    { name: "Cat-cow", dose: "2 sets · 8 slow reps", movement: "On hands and knees, gently round your back, then let your chest open as you look slightly forward.", cue: "Move with your breath and stay in a pain-free range.", photo: photos.mobility },
    { name: "Hip-flexor stretch", dose: "2 holds · 20 seconds each", movement: "Kneel with one foot forward and gently shift your hips forward until you feel a light stretch.", cue: "Keep your torso tall; use a cushion under your knee.", photo: photos.mobility },
    { name: "Child's-pose reach", dose: "2 holds · 20 seconds", movement: "From hands and knees, ease your hips back and reach your arms forward as far as comfortable.", cue: "Breathe slowly and stop if your knees or back feel uncomfortable.", photo: photos.mobility },
  ],
  core: [
    { name: "Dead bug", dose: "2 sets · 6 each side", movement: "Lie on your back with knees raised. Slowly lower one heel and the opposite arm, then return.", cue: "Keep your lower back comfortable and move slowly.", photo: photos.strength },
    { name: "Bird dog", dose: "2 sets · 6 each side", movement: "From hands and knees, reach one arm forward and the opposite leg back, then switch.", cue: "Keep hips level; shorten the reach if balance is tricky.", photo: photos.mobility },
    { name: "Standing side bend", dose: "2 sets · 8 each side", movement: "Stand tall and slide one hand down your thigh, then return to center and change sides.", cue: "Keep your shoulders relaxed and avoid twisting.", photo: photos.upper },
  ],
};

function focusCategory(focus = "") {
  const text = focus.toLowerCase();
  if (/rest|recovery|off day/.test(text)) return "rest";
  if (/yoga|mobility|stretch|flexib/.test(text)) return "mobility";
  if (/cardio|run|walk|cycle|conditioning/.test(text)) return "cardio";
  if (/upper|chest|arm|back|shoulder/.test(text)) return "upper";
  if (/lower|leg|glute/.test(text)) return "lower";
  if (/core|ab/.test(text)) return "core";
  return "full";
}

function createWeek(workouts = []) {
  const assigned = new Map();
  for (const workout of workouts) {
    const workoutDay = String(workout.day || "");
    const dayIndex = weekdays.findIndex((day) => workoutDay.toLowerCase().includes(day.toLowerCase()));
    const index = dayIndex >= 0 ? dayIndex : weekdays.findIndex((_day, candidate) => !assigned.has(candidate));
    if (index >= 0 && !assigned.has(index)) assigned.set(index, workout);
  }
  return weekdays.map((day, index) => {
    const workout = assigned.get(index);
    return workout ? { ...workout, day } : {
      day,
      focus: "Rest & recovery",
      durationMinutes: 0,
      intensity: "Gentle",
      isRest: true,
    };
  });
}

function createMealWeek(dailyMeals, sampleMeals = []) {
  if (Array.isArray(dailyMeals) && dailyMeals.length === weekdays.length &&
    weekdays.every((day, index) => dailyMeals[index]?.day === day && Array.isArray(dailyMeals[index].meals))) {
    return dailyMeals;
  }
  if (!Array.isArray(sampleMeals) || sampleMeals.length === 0) return weekdays.map((day) => ({ day, meals: [], isSample: true }));
  return weekdays.map((day, index) => ({
    day,
    isSample: true,
    meals: sampleMeals.map((meal) => ({
      ...meal,
      meal: meal.meal || `Meal idea ${index + 1}`,
    })),
  }));
}

function weekCard(day, index, selectedIndex) {
  const rest = day.isRest || focusCategory(day.focus) === "rest";
  return `<button type="button" class="week-day${index === selectedIndex ? " active" : ""}${rest ? " rest" : ""}" data-week-day="${index}" aria-pressed="${index === selectedIndex}">
    <span class="week-day-name">${day.day}</span>
    <span class="week-day-mark" aria-hidden="true">${rest ? "↗" : "✦"}</span>
    <strong>${escapeHtml(rest ? "Recovery" : day.focus)}</strong>
    <small>${rest ? "Rest day" : `${escapeHtml(day.durationMinutes)} min · ${escapeHtml(day.intensity)}`}</small>
  </button>`;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function renderDiet(mealPlan) {
  const meals = mealPlan.meals || [];
  return `<section class="day-diet">
    <div class="diet-heading"><div><p class="auth-kicker">DAILY MEAL PLAN</p><h2>Eat well, your way.</h2></div><span class="diet-day">${escapeHtml(mealPlan.day)}</span></div>
    ${mealPlan.isSample ? '<p class="diet-note">These are existing sample meal ideas. Generate a new plan for a different menu each day.</p>' : '<p class="diet-note">Flexible meal ideas to support your daily nutrition guide. Adjust ingredients and portions to suit your needs.</p>'}
    ${meals.length ? `<div class="meal-idea-list">${meals.map((meal) => `<article class="meal-idea">
      <span class="meal-label">${escapeHtml(meal.meal)}</span>
      <div><h3>${escapeHtml(meal.name)}</h3><p>${escapeHtml(meal.description)}</p></div>
    </article>`).join("")}</div>` : '<p class="meal-plan-empty">No meal ideas saved for this day yet. Ask your administrator to add them to the weekly plan.</p>'}
    <p class="diet-disclaimer">Meal ideas are general suggestions, not medical or nutrition advice.</p>
  </section>`;
}

function renderDetail(day, mealPlan) {
  const category = focusCategory(day.focus);
  let workoutContent;
  if (day.isRest || category === "rest") {
    workoutContent = `<div class="rest-workout">
      <div class="rest-photo"><img class="workout-photo" src="${photos.mobility}" alt="A calm, restorative stretch session" loading="lazy" /><span>RECOVERY COUNTS</span></div>
      <div class="day-detail-copy"><p class="auth-kicker">${day.day.toUpperCase()} · REST DAY</p><h2>Make room to recover.</h2><p>Take a full rest day, or choose an easy walk and a few gentle stretches. There is no need to make up missed workouts.</p><div class="recovery-note"><b>Listen to your body</b><span>Stop if anything feels painful, dizzying, or unusual. Rest is part of a balanced week.</span></div></div>
    </div>`;
  } else {
    const exercises = exerciseSets[category] || exerciseSets.full;
    const time = Number(day.durationMinutes) > 0 ? `${escapeHtml(day.durationMinutes)} minutes` : "20–30 minutes";
    workoutContent = `<div class="day-detail-heading"><div><p class="auth-kicker">${day.day.toUpperCase()} · ${escapeHtml(day.intensity || "Comfortable pace")}</p><h2>${escapeHtml(day.focus || "Full-body movement")}</h2></div><span class="duration-pill">${time}</span></div>
      <p class="day-intro">Move at a comfortable pace, take breaks when needed, and keep every rep controlled.</p>
      <div class="exercise-list">${exercises.map((exercise, index) => `<article class="exercise-card">
        <div class="exercise-photo-wrap"><img class="workout-photo" src="${exercise.photo}" alt="Workout reference photo for ${escapeHtml(exercise.name)}" loading="lazy" /><span class="photo-label">MOVEMENT ${String(index + 1).padStart(2, "0")}</span></div>
        <div class="exercise-copy"><div class="exercise-title"><h3>${escapeHtml(exercise.name)}</h3><span>${escapeHtml(exercise.dose)}</span></div><p>${escapeHtml(exercise.movement)}</p><div class="form-cue"><b>Form cue</b><span>${escapeHtml(exercise.cue)}</span></div></div>
      </article>`).join("")}</div>
      <p class="workout-safety">Choose a lighter option or stop if you feel pain, dizziness, or unusual shortness of breath.</p>`;
  }

  return `<div class="day-detail-layout">
    <section class="day-detail workout-day-detail">${workoutContent}</section>
    ${renderDiet(mealPlan)}
  </div>`;
}

function renderGenerator() {
  return `<section class="plan-generator" data-generator hidden>
    <div class="plan-generator-heading"><div><p class="auth-kicker">MAKE IT YOURS</p><h2>Build a new week</h2><p>Share a few basics to create a fresh personalized plan.</p></div><button class="quiet-button" type="button" data-action="close-generator">Close</button></div>
    <div class="notice notice-error" data-generator-message hidden></div>
    <form class="plan-form" data-plan-form>
      <label>Age<input name="age" type="number" min="18" max="100" value="28" required /></label>
      <label>Weight (kg)<input name="weightKg" type="number" min="30" max="300" step="0.1" value="68" required /></label>
      <label>Height (cm)<input name="heightCm" type="number" min="120" max="230" value="170" required /></label>
      <label>Goal<select name="goal"><option value="fat-loss">Improve fitness & lose fat</option><option value="muscle-gain">Build strength & muscle</option></select></label>
      <label>Activity level<select name="activityLevel"><option value="light">Light</option><option value="moderate" selected>Moderate</option><option value="active">Active</option></select></label>
      <label class="dietary-field">Dietary preference (optional)<input name="dietaryPreference" type="text" maxlength="120" placeholder="e.g. vegetarian" /></label>
      <button class="auth-button" type="submit">Generate my week <span>→</span></button>
    </form>
  </section>`;
}

export async function renderWeeklyPlan(container, api) {
  container.innerHTML = `<main class="weekly-page"><div class="weekly-loading">Loading your weekly plan…</div></main>`;
  let plans;
  try {
    ({ plans } = await api("/api/plans"));
  } catch (error) {
    container.innerHTML = `<main class="weekly-page"><div class="notice notice-error">${escapeHtml(error.message)}</div></main>`;
    return;
  }

  const plan = plans[0];
  if (!plan) {
    container.innerHTML = `<main class="weekly-page"><header class="weekly-heading"><div><p class="auth-kicker">YOUR TRAINING SPACE</p><h1>Your week, made personal.</h1><p>Build a balanced plan, then open any day for movement details and form guidance.</p></div></header>
      <section class="weekly-empty"><span class="empty-symbol">◈</span><h2>Your first week starts here.</h2><p>Tell us a little about your goals and we’ll create a personalized workout and seven-day meal plan.</p><button class="auth-button" type="button" data-action="open-generator">Create my weekly plan <span>→</span></button></section>
      ${renderGenerator()}</main>`;
    bindGenerator(container, api);
    return;
  }

  const week = createWeek(plan.workouts);
  const mealWeek = createMealWeek(plan.dailyMeals, plan.sampleMeals);
  let selectedIndex = 0;
  container.innerHTML = `<main class="weekly-page">
    <header class="weekly-heading">
      <div><p class="auth-kicker">YOUR TRAINING SPACE</p><h1>Your week, made personal.</h1><p>${escapeHtml(plan.summary || "A balanced week of movement, strength, and recovery.")}</p></div>
      <button class="quiet-button" type="button" data-action="open-generator">＋ New plan</button>
    </header>
    <section class="weekly-stats">
      <div><span>WEEKLY SCHEDULE</span><strong>7 days</strong><small>Workouts + recovery</small></div>
      <div><span>YOUR GOAL</span><strong>${plan.goal === "muscle-gain" ? "Build strength" : "Feel fitter"}</strong><small>${escapeHtml(plan.activityLevel || "Personalized")} activity level</small></div>
      <div><span>DAILY GUIDE</span><strong>${escapeHtml(plan.dailyCalories || "—")} kcal</strong><small>Estimated nutrition target</small></div>
    </section>
    <section class="week-section"><div class="week-section-title"><div><p class="auth-kicker">MONDAY – SUNDAY</p><h2>Tap a day to explore</h2></div><span>${week.filter((day) => !day.isRest && focusCategory(day.focus) !== "rest").length} planned sessions</span></div>
      <div class="week-grid">${week.map((day, index) => weekCard(day, index, selectedIndex)).join("")}</div>
    </section>
    <div data-day-detail>${renderDetail(week[selectedIndex], mealWeek[selectedIndex])}</div>
    ${renderGenerator()}
    <p class="weekly-disclaimer">Fitness guidance is general information, not medical advice. Adapt movements to your ability and consult a professional if you have health concerns.</p>
  </main>`;

  container.querySelectorAll("[data-week-day]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedIndex = Number(button.dataset.weekDay);
      container.querySelectorAll("[data-week-day]").forEach((dayButton) => {
        const selected = Number(dayButton.dataset.weekDay) === selectedIndex;
        dayButton.classList.toggle("active", selected);
        dayButton.setAttribute("aria-pressed", String(selected));
      });
      container.querySelector("[data-day-detail]").innerHTML = renderDetail(week[selectedIndex], mealWeek[selectedIndex]);
      bindPhotoFallbacks(container);
    });
  });

  bindGenerator(container, api);
  bindPhotoFallbacks(container);
}

function bindPhotoFallbacks(container) {
  container.querySelectorAll(".workout-photo").forEach((image) => {
    image.addEventListener("error", () => {
      image.hidden = true;
      image.closest(".exercise-photo-wrap, .rest-photo")?.classList.add("photo-unavailable");
    }, { once: true });
  });
}

function bindGenerator(container, api) {
  const generator = container.querySelector("[data-generator]");
  container.querySelectorAll('[data-action="open-generator"]').forEach((button) => {
    button.addEventListener("click", () => {
      generator.hidden = false;
      generator.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });
  container.querySelector('[data-action="close-generator"]')?.addEventListener("click", () => {
    generator.hidden = true;
  });
  container.querySelector("[data-plan-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    const values = Object.fromEntries(new FormData(form));
    values.age = Number(values.age);
    values.weightKg = Number(values.weightKg);
    values.heightCm = Number(values.heightCm);
    values.bmi = Number((values.weightKg / (values.heightCm / 100) ** 2).toFixed(1));
    button.disabled = true;
    button.textContent = "Building your week…";
    try {
      await api("/api/plans", { method: "POST", body: JSON.stringify(values) });
      await renderWeeklyPlan(container, api);
    } catch (error) {
      const notice = container.querySelector("[data-generator-message]");
      notice.textContent = error.message;
      notice.hidden = false;
      button.disabled = false;
      button.innerHTML = "Generate my week <span>→</span>";
    }
  });
}
