const STORAGE_KEY = "edubright-demo-v1";
const SESSION_KEY = "edubright-demo-session";
const TRIAL_MS = 90 * 24 * 60 * 60 * 1000;
const DEFAULT_SCHOOL = {
  id: "edubright-academy",
  name: "EduBright Academy",
  headteacher: "School Headteacher",
  headteacherPhone: "",
  address: "School address not added yet",
  createdAt: new Date().toISOString()
};

function readDatabase() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (stored && Array.isArray(stored.schools) && Array.isArray(stored.users)) {
      return {
        ...stored,
        posts: stored.posts || [],
        resources: stored.resources || [],
        notifications: stored.notifications || [],
        notices: stored.notices || [],
        gallery: stored.gallery || []
      };
    }
  } catch (error) {
    console.error("Could not read the EduBright prototype data.", error);
  }
  return { schools: [DEFAULT_SCHOOL], users: [], posts: [], resources: [], notifications: [], notices: [], gallery: [] };
}

function saveDatabase(database) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(database));
}

function bytesToHex(bytes) {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password, salt) {
  if (!crypto.subtle) throw new Error("Secure password hashing is unavailable. Open this site on localhost or HTTPS.");
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: encoder.encode(salt), iterations: 120000, hash: "SHA-256" }, key, 256);
  return bytesToHex(bits);
}

const database = readDatabase();
const signInPanel = document.querySelector("#signin-panel");
const signUpPanel = document.querySelector("#signup-panel");
const signInTab = document.querySelector("#signin-tab");
const signUpTab = document.querySelector("#signup-tab");
const schoolSelect = document.querySelector("#signup-school");
const roleSelect = document.querySelector("#signup-role");
const invitationMessage = document.createElement("p");
invitationMessage.className = "form-footnote";
invitationMessage.hidden = true;
document.querySelector("#signup-email").insertAdjacentElement("afterend", invitationMessage);

document.querySelector("#signup-email").addEventListener("input", (event) => {
  const invite = database.users.find((item) => item.email === event.currentTarget.value.trim().toLowerCase() && item.invited);
  invitationMessage.hidden = !invite;
  if (invite) {
    roleSelect.value = invite.role;
    schoolSelect.value = invite.schoolId;
    roleSelect.disabled = true;
    schoolSelect.disabled = true;
    invitationMessage.textContent = `This invitation is for ${roleName(invite.role)} at ${database.schools.find((item) => item.id === invite.schoolId)?.name || "your school"}.`;
  } else {
    roleSelect.disabled = false;
    schoolSelect.disabled = !database.schools.length;
    invitationMessage.textContent = "";
  }
});

function roleName(role) {
  return ({ "school-admin": "School admin", developer: "Platform developer", teacher: "Teacher", student: "Student", parent: "Parent / guardian" })[role] || "School member";
}

function showPanel(panel) {
  const isSignIn = panel === "signin";
  signInPanel.hidden = !isSignIn;
  signUpPanel.hidden = isSignIn;
  signInTab.classList.toggle("active", isSignIn);
  signUpTab.classList.toggle("active", !isSignIn);
  signInTab.setAttribute("aria-selected", String(isSignIn));
  signUpTab.setAttribute("aria-selected", String(!isSignIn));
}

function refreshSchoolOptions() {
  schoolSelect.replaceChildren();
  database.schools.forEach((school) => {
    const option = document.createElement("option");
    option.value = school.id;
    option.textContent = school.name;
    schoolSelect.appendChild(option);
  });
  if (!database.schools.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Ask your developer to add a school";
    schoolSelect.appendChild(option);
    schoolSelect.disabled = true;
  }
}

refreshSchoolOptions();
signInTab.addEventListener("click", () => showPanel("signin"));
signUpTab.addEventListener("click", () => showPanel("signup"));
document.querySelectorAll("[data-show-signup]").forEach((button) => button.addEventListener("click", () => showPanel("signup")));
document.querySelectorAll("[data-show-signin]").forEach((button) => button.addEventListener("click", () => showPanel("signin")));

document.querySelector("#signup-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const message = document.querySelector("#signup-message");
  const values = new FormData(form);
  const name = String(values.get("name")).trim();
  const email = String(values.get("email")).trim().toLowerCase();
  const invite = database.users.find((user) => user.email === email && user.invited);
  const role = invite ? invite.role : String(values.get("role"));
  const schoolId = invite ? invite.schoolId : String(values.get("schoolId"));
  const password = String(values.get("password"));
  message.textContent = "";
  if (!name || !email || !schoolId || !database.schools.some((school) => school.id === schoolId)) {
    message.textContent = "Please enter your details and select an available school.";
    return;
  }
  if (database.users.some((user) => user.email === email && !user.invited)) {
    message.textContent = "An account with that email already exists. Please sign in.";
    return;
  }
  try {
    const invitedUser = database.users.find((user) => user.email === email && user.invited);
    const salt = crypto.randomUUID();
    const passwordHash = await hashPassword(password, salt);
    if (invitedUser) {
      invitedUser.name = name;
      invitedUser.salt = salt;
      invitedUser.passwordHash = passwordHash;
      invitedUser.invited = false;
    } else {
      database.users.push({ id: crypto.randomUUID(), name, email, role, schoolId, salt, passwordHash, createdAt: new Date().toISOString(), trialStartedAt: null, paidUntil: null });
    }
    saveDatabase(database);
    form.reset();
    roleSelect.disabled = false;
    schoolSelect.disabled = !database.schools.length;
    invitationMessage.hidden = true;
    invitationMessage.textContent = "";
    document.querySelector("#signin-message").textContent = "Account created. Sign in to start your 3-month trial.";
    showPanel("signin");
    document.querySelector("#signin-email").value = email;
  } catch (error) {
    message.textContent = error.message || "Could not create the account. Please try again.";
  }
});

document.querySelector("#signin-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = new FormData(event.currentTarget);
  const email = String(values.get("email")).trim().toLowerCase();
  const password = String(values.get("password"));
  const message = document.querySelector("#signin-message");
  message.textContent = "";
  const user = database.users.find((item) => item.email === email && !item.invited);
  if (!user || !user.passwordHash || !user.salt) {
    message.textContent = "We couldn’t find an active account with those details.";
    return;
  }
  try {
    if (await hashPassword(password, user.salt) !== user.passwordHash) {
      message.textContent = "Email or password is incorrect.";
      return;
    }
    if (!user.trialStartedAt && !user.paidUntil) user.trialStartedAt = new Date().toISOString();
    sessionStorage.setItem(SESSION_KEY, user.id);
    saveDatabase(database);
    window.location.replace("app.html#home");
  } catch (error) {
    message.textContent = error.message || "Could not sign in. Please try again.";
  }
});

const sessionUserId = sessionStorage.getItem(SESSION_KEY);
if (sessionUserId) {
  const signedInUser = database.users.find((user) => user.id === sessionUserId && !user.invited);
  if (signedInUser && database.schools.some((school) => school.id === signedInUser.schoolId)) {
    window.location.replace("app.html#home");
  } else {
    sessionStorage.removeItem(SESSION_KEY);
  }
}
