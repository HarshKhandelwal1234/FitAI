import "./auth.css";
import { renderWeeklyPlan } from "./weekly-plan.js";

const root = document.querySelector("#root");
let currentUser = null;
let selectedUserId = "";
let users = [];
let authMode = "login";

function routeFromLocation() {
  if (window.location.pathname === "/admin") return "admin";
  const requestedPage = new URLSearchParams(window.location.search).get("page");
  return ["plan", "meals"].includes(requestedPage) ? requestedPage : "home";
}

let currentPage = routeFromLocation();

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function showMessage(container, message, kind = "error") {
  const target = container.querySelector("[data-message]");
  if (target) {
    target.textContent = message;
    target.className = `notice notice-${kind}`;
    target.hidden = !message;
  }
}

function renderLogin(message = "", kind = "error") {
  const signingUp = authMode === "register";
  root.innerHTML = `
    <main class="auth-page">
      <section class="auth-card">
        <a class="auth-brand" href="/"><span class="auth-mark">✦</span>fit<span>ai</span></a>
        <p class="auth-kicker">YOUR PERSONAL FITNESS SPACE</p>
        <h1>${signingUp ? "Start your journey." : "Welcome back."}</h1>
        <p class="auth-copy">${signingUp ? "Create your account and build a plan that fits you." : "Sign in to continue to your private FitAI workspace."}</p>
        <div class="auth-switcher" role="tablist" aria-label="Account access">
          <button type="button" role="tab" aria-selected="${!signingUp}" data-auth-mode="login">Sign in</button>
          <button type="button" role="tab" aria-selected="${signingUp}" data-auth-mode="register">Sign up</button>
        </div>
        <div class="notice notice-${kind}" data-message ${message ? "" : "hidden"}>${escapeHtml(message)}</div>
        <form id="auth-form" class="auth-form">
          <label>Email address<input name="email" type="email" autocomplete="username" required maxlength="254" /></label>
          <label>Password<input name="password" type="password" autocomplete="${signingUp ? "new-password" : "current-password"}" required maxlength="256" ${signingUp ? 'minlength="12"' : ""} /></label>
          ${signingUp ? '<p class="auth-password-hint">Use at least 12 characters. Your account will have standard member access.</p>' : ""}
          <button class="auth-button" type="submit">${signingUp ? "Create account" : "Sign in"} <span>→</span></button>
        </form>
        <p class="auth-footnote">${signingUp ? "Already have an account? Choose Sign in above." : "New to FitAI? Choose Sign up to create an account."}</p>
      </section>
    </main>`;

  root.querySelectorAll("[data-auth-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      authMode = button.dataset.authMode;
      renderLogin();
    });
  });

  root.querySelector("#auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button");
    const values = Object.fromEntries(new FormData(form));
    button.disabled = true;
    button.textContent = signingUp ? "Creating account…" : "Signing in…";
    try {
      const result = await api(`/api/auth/${signingUp ? "register" : "login"}`, {
        method: "POST",
        body: JSON.stringify(values),
      });
      currentUser = result.user;
      authMode = "login";
      if (currentPage === "admin" && currentUser.role !== "admin") currentPage = "home";
      renderShell();
    } catch (error) {
      showMessage(root, error.message);
      button.disabled = false;
      button.innerHTML = `${signingUp ? "Create account" : "Sign in"} <span>→</span>`;
    }
  });
}

function renderShell() {
  root.innerHTML = `
    <div class="fitai-shell">
      <header class="shell-header">
        <a class="auth-brand" href="/"><span class="auth-mark">✦</span>fit<span>ai</span></a>
        <div class="shell-account">
          <span class="account-email">${escapeHtml(currentUser.email)}</span>
          <button class="quiet-button" data-action="logout">Sign out</button>
        </div>
      </header>
      <div id="shell-content"></div>
      <nav class="floating-nav" aria-label="App pages">
        <button type="button" data-page="home" ${currentPage === "home" ? 'aria-current="page"' : ""}><span aria-hidden="true">⌂</span><small>Home</small></button>
        <button type="button" data-page="plan" ${currentPage === "plan" ? 'aria-current="page"' : ""}><span aria-hidden="true">◈</span><small>Plan</small></button>
        <button type="button" data-page="meals" ${currentPage === "meals" ? 'aria-current="page"' : ""}><span aria-hidden="true">◉</span><small>Meals</small></button>
        ${currentUser.role === "admin" ? `<button type="button" data-page="admin" ${currentPage === "admin" ? 'aria-current="page"' : ""}><span aria-hidden="true">⚙</span><small>Admin</small></button>` : ""}
      </nav>
    </div>`;
  root.querySelector('[data-action="logout"]').addEventListener("click", signOut);
  root.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => navigateToPage(button.dataset.page));
  });

  const content = root.querySelector("#shell-content");
  if (currentPage === "admin" && currentUser.role === "admin") {
    renderAdmin(content);
  } else if (currentPage === "plan") {
    renderWeeklyPlan(content, api);
  } else {
    const page = currentPage === "admin" ? "home" : currentPage;
    const frame = document.createElement("iframe");
    frame.className = "fitai-frame";
    frame.title = `FitAI ${page} page`;
    frame.addEventListener("load", () => {
      if (frame.contentDocument?.location.pathname === "/legacy/index.html") {
        configureLegacyPageWhenReady(frame, page);
      }
    });
    content.replaceChildren(frame);
    frame.src = "/legacy/index.html";
  }
}

function navigateToPage(page) {
  if (!["home", "plan", "meals", "admin"].includes(page)) return;
  if (page === "admin" && currentUser.role !== "admin") return;
  if (page === currentPage) return;
  currentPage = page;
  const path = page === "admin" ? "/admin" : page === "home" ? "/" : `/?page=${page}`;
  history.pushState({}, "", path);
  renderShell();
}

function configureLegacyPageWhenReady(frame, page) {
  const frameDocument = frame.contentDocument;
  if (!frameDocument) return;
  if (configureLegacyPage(frame, page)) return;

  const observer = new MutationObserver(() => {
    if (configureLegacyPage(frame, page)) {
      observer.disconnect();
      window.clearTimeout(timeout);
    }
  });
  observer.observe(frameDocument.documentElement, { childList: true, subtree: true });
  const timeout = window.setTimeout(() => observer.disconnect(), 15000);
}

function configureLegacyPage(frame, page) {
  const document = frame.contentDocument;
  if (!document?.querySelector(".app-shell")) return false;

  const pageSections = {
    home: [".hero", ".trust-strip", ".closing-cta", ".footer"],
    plan: [".section-pad"],
    meals: [".meal-section"],
  };
  const visibleSections = pageSections[page] || pageSections.home;
  const sections = [".hero", ".trust-strip", ".section-pad", ".meal-section", ".closing-cta", ".footer"];
  for (const selector of sections) {
    document.querySelectorAll(selector).forEach((section) => {
      section.style.display = visibleSections.includes(selector) ? "" : "none";
    });
  }
  const topbar = document.querySelector(".topbar");
  if (topbar) topbar.style.display = "none";
  document.body.style.paddingBottom = "110px";
  document.querySelectorAll(".hero-actions .button-primary, .hero-actions .text-link, .closing-cta .button").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      navigateToPage("plan");
    });
  });
  return true;
}

async function signOut() {
  try {
    await api("/api/auth/logout", { method: "POST" });
  } finally {
    currentUser = null;
    currentPage = "home";
    history.replaceState({}, "", "/");
    renderLogin();
  }
}

async function renderAdmin(container) {
  container.innerHTML = `
    <main class="admin-page">
      <div class="admin-heading">
        <div><p class="auth-kicker">FITAI CONTROL CENTER</p><h1>Admin panel</h1><p>Manage accounts, wellness records, and the AI service key.</p></div>
        <span class="admin-badge">ADMIN ACCESS</span>
      </div>
      <div class="notice notice-error" data-message hidden></div>
      <div class="admin-grid">
        <aside class="admin-sidebar">
          <section class="admin-card">
            <h2>Add an account</h2>
            <form id="create-user-form" class="stack-form">
              <label>Email<input name="email" type="email" required maxlength="254" /></label>
              <label>Temporary password<input name="password" type="password" minlength="12" required autocomplete="new-password" /><small>At least 12 characters. Share it securely with the user.</small></label>
              <label>Role<select name="role"><option value="user">User</option><option value="admin">Administrator</option></select></label>
              <button class="auth-button" type="submit">Create account</button>
            </form>
          </section>
          <section class="admin-card user-list-card">
            <div class="card-title-row"><h2>Accounts</h2><button class="icon-button" data-action="refresh-users" title="Refresh accounts">↻</button></div>
            <div id="user-list" class="user-list"><p class="muted-copy">Loading accounts…</p></div>
          </section>
        </aside>
        <section id="user-detail" class="admin-main">
          <div class="admin-card empty-admin"><span class="empty-symbol">◎</span><h2>Select an account</h2><p>Choose a user to review and manage their plans and meal records.</p></div>
        </section>
      </div>
      <section class="admin-card key-card">
        <div><p class="auth-kicker">AI CONFIGURATION</p><h2>Gemini API key</h2><p>Replace an expired key. It is encrypted before storage and never shown again.</p></div>
        <form id="gemini-key-form" class="key-form">
          <input name="apiKey" type="password" autocomplete="new-password" placeholder="Paste replacement Gemini API key" required minlength="20" maxlength="512" />
          <button class="auth-button" type="submit">Save key</button>
        </form>
        <div class="key-state" id="key-state">Checking key status…</div>
        <button class="danger-button" id="remove-gemini-key" type="button" hidden>Remove admin-managed key</button>
      </section>
    </main>
    <dialog class="json-dialog" id="record-dialog">
      <form method="dialog" class="dialog-close-row"><button class="quiet-button" aria-label="Close">Close</button></form>
      <h2 id="record-dialog-title">Edit record</h2>
      <p data-dialog-help>Update the record JSON. The account owner cannot change here.</p>
      <div class="notice notice-error" data-dialog-message hidden></div>
      <textarea id="record-json" spellcheck="false"></textarea>
      <div class="dialog-actions"><button class="quiet-button" data-action="cancel-record">Cancel</button><button class="auth-button" data-action="save-record">Save record</button></div>
    </dialog>`;

  container.querySelector("#create-user-form").addEventListener("submit", createUser);
  container.querySelector("#gemini-key-form").addEventListener("submit", rotateGeminiKey);
  container.querySelector("#remove-gemini-key").addEventListener("click", removeGeminiKey);
  container.querySelector('[data-action="refresh-users"]').addEventListener("click", refreshUsers);
  await Promise.all([refreshUsers(), refreshKeyStatus()]);
}

async function refreshUsers() {
  const list = root.querySelector("#user-list");
  if (!list) return;
  try {
    const data = await api("/api/admin/users");
    users = data.users;
    list.innerHTML = users.length ? users.map((user) => `
      <button class="user-row ${selectedUserId === user._id ? "active" : ""}" data-user-id="${escapeHtml(user._id)}">
        <span class="user-avatar">${escapeHtml(user.email.slice(0, 1).toUpperCase())}</span>
        <span class="user-row-copy"><b>${escapeHtml(user.email)}</b><small>${user.planCount} plans · ${user.mealCount} meals</small></span>
        <span class="role-pill">${escapeHtml(user.role)}</span>
      </button>`).join("") : '<p class="muted-copy">No accounts yet. Create the first user above.</p>';
    list.querySelectorAll("[data-user-id]").forEach((button) => {
      button.addEventListener("click", () => selectUser(button.dataset.userId));
    });
    if (selectedUserId && users.some((user) => user._id === selectedUserId)) await selectUser(selectedUserId);
  } catch (error) {
    showMessage(root, error.message);
    list.innerHTML = '<p class="muted-copy">Could not load accounts.</p>';
  }
}

async function createUser(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form));
  try {
    const result = await api("/api/admin/users", { method: "POST", body: JSON.stringify(values) });
    form.reset();
    selectedUserId = result.user._id;
    showMessage(root, "Account created.", "success");
    await refreshUsers();
  } catch (error) {
    showMessage(root, error.message);
  }
}

async function selectUser(userId) {
  selectedUserId = userId;
  const detail = root.querySelector("#user-detail");
  detail.innerHTML = '<div class="admin-card"><p class="muted-copy">Loading account records…</p></div>';
  try {
    const data = await api(`/api/admin/users/${encodeURIComponent(userId)}`);
    detail.innerHTML = `
      <section class="admin-card selected-user">
        <div class="card-title-row"><div><p class="auth-kicker">ACCOUNT</p><h2>${escapeHtml(data.user.email)}</h2></div><span class="role-pill">${escapeHtml(data.user.role)}</span></div>
        <form id="account-edit-form" class="inline-form">
          <input name="email" type="email" value="${escapeHtml(data.user.email)}" required aria-label="Account email" />
          <input name="password" type="password" minlength="12" placeholder="New password (optional)" aria-label="New password" />
          <select name="role" aria-label="Account role">
            <option value="user" ${data.user.role === "user" ? "selected" : ""}>User</option>
            <option value="admin" ${data.user.role === "admin" ? "selected" : ""}>Administrator</option>
          </select>
          <button class="quiet-button" type="submit">Update account</button>
          <button class="danger-button" type="button" data-action="delete-user" data-id="${escapeHtml(data.user._id)}">Delete account</button>
        </form>
      </section>
      <section class="admin-card records-card">
        <div class="card-title-row"><div><p class="auth-kicker">WORKOUT & DIET PLANS</p><h2>Plans <span class="count-pill">${data.plans.length}</span></h2></div><button class="quiet-button" data-action="add-plan">＋ Add plan</button></div>
        <p class="admin-plan-help">Edit a plan to update its workouts and the seven-day meal plan shown to the account owner.</p>
        <div class="record-list">${data.plans.length ? data.plans.map((plan) => recordCard("plan", plan)).join("") : '<p class="muted-copy">No saved plans for this account.</p>'}</div>
      </section>
      <section class="admin-card records-card">
        <div class="card-title-row"><div><p class="auth-kicker">PHOTO NUTRITION ESTIMATES</p><h2>Meal records <span class="count-pill">${data.meals.length}</span></h2></div><button class="quiet-button" data-action="add-meal">＋ Add meal</button></div>
        <div class="record-list">${data.meals.length ? data.meals.map((meal) => recordCard("meal", meal)).join("") : '<p class="muted-copy">No meal records for this account.</p>'}</div>
      </section>`;

    detail.querySelector("#account-edit-form").addEventListener("submit", updateUser);
    detail.querySelector('[data-action="delete-user"]').addEventListener("click", deleteUser);
    detail.querySelector('[data-action="add-plan"]').addEventListener("click", () => editRecord("plan", {
      userId,
      age: 28,
      weightKg: 68,
      heightCm: 170,
      bmi: 23.5,
      goal: "fat-loss",
      activityLevel: "moderate",
      dietaryPreference: "",
      summary: "Administrator-added wellness plan.",
      dailyCalories: 2000,
      dailyProteinGrams: 100,
      workouts: [],
      sampleMeals: [],
      dailyMeals: [],
      tips: [],
    }));
    detail.querySelector('[data-action="add-meal"]').addEventListener("click", () => editRecord("meal", {
      userId,
      foodName: "Meal",
      calories: 0,
      proteinGrams: 0,
      carbsGrams: 0,
      fatGrams: 0,
      fiberGrams: 0,
      portionDescription: "",
      confidence: "low",
      ingredients: [],
    }));
    detail.querySelectorAll('[data-action="edit-record"]').forEach((button) => {
      button.addEventListener("click", () => {
        const collection = button.dataset.type === "plan" ? data.plans : data.meals;
        const record = collection.find((item) => item._id === button.dataset.id);
        if (record) editRecord(button.dataset.type, record);
      });
    });
    detail.querySelectorAll('[data-action="delete-record"]').forEach((button) => {
      button.addEventListener("click", () => deleteRecord(button.dataset.type, button.dataset.id));
    });
  } catch (error) {
    showMessage(root, error.message);
    detail.innerHTML = '<div class="admin-card"><p class="muted-copy">Could not load this account.</p></div>';
  }
}

function recordCard(type, record) {
  const title = type === "plan" ? `${record.goal === "muscle-gain" ? "Muscle gain" : "Fat loss"} plan` : record.foodName;
  const detail = type === "plan"
    ? `${record.dailyCalories} kcal · ${record.dailyProteinGrams} g protein`
    : `${record.calories} kcal · ${record.proteinGrams} g protein`;
  return `<article class="record-row">
    <div><b>${escapeHtml(title || "Record")}</b><small>${escapeHtml(detail)}</small></div>
    <div class="record-actions"><button class="quiet-button" data-action="edit-record" data-type="${type}" data-id="${escapeHtml(record._id)}">${type === "plan" ? "Edit plan & diet" : "Edit JSON"}</button><button class="danger-button" data-action="delete-record" data-type="${type}" data-id="${escapeHtml(record._id)}">Delete</button></div>
  </article>`;
}

async function updateUser(event) {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget));
  if (!values.password) delete values.password;
  try {
    await api(`/api/admin/users/${selectedUserId}`, { method: "PATCH", body: JSON.stringify(values) });
    showMessage(root, "Account updated.", "success");
    await refreshUsers();
  } catch (error) {
    showMessage(root, error.message);
  }
}

async function deleteUser(event) {
  if (!confirm("Delete this account and all of its saved plans and meal records? This cannot be undone.")) return;
  try {
    await api(`/api/admin/users/${event.currentTarget.dataset.id}`, { method: "DELETE" });
    selectedUserId = "";
    showMessage(root, "Account and associated records deleted.", "success");
    await refreshUsers();
    root.querySelector("#user-detail").innerHTML = '<div class="admin-card empty-admin"><h2>Select an account</h2><p>Choose a user to review and manage their records.</p></div>';
  } catch (error) {
    showMessage(root, error.message);
  }
}

function editRecord(type, record) {
  const dialog = root.querySelector("#record-dialog");
  const cleanRecord = Object.fromEntries(Object.entries(record).filter(([key]) =>
    !["_id", "__v", "createdAt", "updatedAt"].includes(key),
  ));
  dialog.dataset.type = type;
  dialog.dataset.id = record._id || "";
  dialog.querySelector("#record-dialog-title").textContent = `${record._id ? "Edit" : "Add"} ${type}`;
  dialog.querySelector("[data-dialog-help]").textContent = type === "plan"
    ? "Edit workouts, nutrition targets, or dailyMeals. Each dailyMeals entry has a day and a meals array with meal, name, and description."
    : "Update the record JSON. The account owner cannot change here.";
  dialog.querySelector("#record-json").value = JSON.stringify(cleanRecord, null, 2);
  dialog.querySelector("[data-dialog-message]").hidden = true;
  dialog.showModal();
  dialog.querySelector('[data-action="save-record"]').onclick = saveRecord;
  dialog.querySelector('[data-action="cancel-record"]').onclick = () => dialog.close();
}

async function saveRecord(event) {
  event.preventDefault();
  const dialog = root.querySelector("#record-dialog");
  const type = dialog.dataset.type;
  const id = dialog.dataset.id;
  let record;
  try {
    record = JSON.parse(dialog.querySelector("#record-json").value);
  } catch {
    const message = dialog.querySelector("[data-dialog-message]");
    message.textContent = "Enter valid JSON before saving.";
    message.hidden = false;
    return;
  }
  const path = type === "plan" ? "/api/admin/plans" : "/api/admin/meals";
  try {
    if (id) {
      delete record.userId;
      delete record.clientId;
      await api(`${path}/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(record) });
    } else {
      await api(path, { method: "POST", body: JSON.stringify(record) });
    }
    dialog.close();
    await selectUser(selectedUserId);
    showMessage(root, `${type === "plan" ? "Plan" : "Meal"} saved.`, "success");
    await refreshUsers();
  } catch (error) {
    const message = dialog.querySelector("[data-dialog-message]");
    message.textContent = error.message;
    message.hidden = false;
  }
}

async function deleteRecord(type, id) {
  if (!confirm(`Delete this ${type}? This cannot be undone.`)) return;
  const path = type === "plan" ? "/api/admin/plans" : "/api/admin/meals";
  try {
    await api(`${path}/${encodeURIComponent(id)}`, { method: "DELETE" });
    await selectUser(selectedUserId);
    showMessage(root, `${type === "plan" ? "Plan" : "Meal"} deleted.`, "success");
    await refreshUsers();
  } catch (error) {
    showMessage(root, error.message);
  }
}

async function refreshKeyStatus() {
  try {
    const settings = await api("/api/admin/settings");
    root.querySelector("#key-state").textContent = settings.geminiKeyManagedInAdmin
      ? `Admin-managed key is saved · model ${settings.model}`
      : `${settings.geminiKeyConfigured ? "Environment key is configured" : "No key configured"} · model ${settings.model}`;
    root.querySelector("#remove-gemini-key").hidden = !settings.geminiKeyManagedInAdmin;
  } catch (error) {
    root.querySelector("#key-state").textContent = error.message;
  }
}

async function removeGeminiKey() {
  if (!confirm("Remove the admin-managed Gemini key and use the Vercel/server environment key instead?")) return;
  try {
    await api("/api/admin/settings/gemini-key", { method: "DELETE" });
    showMessage(root, "Admin-managed key removed. The environment key will be used.", "success");
    await refreshKeyStatus();
  } catch (error) {
    showMessage(root, error.message);
  }
}

async function rotateGeminiKey(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const input = form.elements.apiKey;
  try {
    await api("/api/admin/settings/gemini-key", {
      method: "PUT",
      body: JSON.stringify({ apiKey: input.value }),
    });
    input.value = "";
    showMessage(root, "Key encrypted and saved. It was not sent to Gemini for validation.", "success");
    await refreshKeyStatus();
  } catch (error) {
    showMessage(root, error.message);
  }
}

window.addEventListener("popstate", () => {
  currentPage = routeFromLocation();
  if (currentPage === "admin" && currentUser?.role !== "admin") currentPage = "home";
  if (currentUser) renderShell();
});

api("/api/auth/me")
  .then((result) => {
    currentUser = result.user;
    if (currentPage === "admin" && currentUser.role !== "admin") currentPage = "home";
    renderShell();
  })
  .catch((error) => {
    if (error.message.includes("Database is unavailable")) {
      root.innerHTML = `<main class="auth-page"><section class="auth-card"><a class="auth-brand" href="/"><span class="auth-mark">✦</span>fit<span>ai</span></a><p class="auth-kicker">SETUP NEEDED</p><h1>Database unavailable.</h1><p class="auth-copy">Authentication needs MongoDB. Configure MONGODB_URI in server/.env and restart the API.</p></section></main>`;
    } else {
      renderLogin();
    }
  });
