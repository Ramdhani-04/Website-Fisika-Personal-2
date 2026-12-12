(() => {
  const accountKey = "gelombang-bunyi-accounts-v1";
  const sessionKey = "gelombang-bunyi-session-v1";
  const authScreen = document.getElementById("auth-screen");
  const store = window.LearningStore;
  const learningSite = document.getElementById("learning-site");
  const teacherSite = document.getElementById("teacher-site");
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const loginError = document.getElementById("login-error");
  const registerError = document.getElementById("register-error");
  const title = document.getElementById("auth-title");
  const subtitle = document.getElementById("auth-subtitle");
  const eyebrow = document.getElementById("auth-eyebrow");
  let activeSession = null;

  function accounts() {
    try {
      const parsed = JSON.parse(localStorage.getItem(accountKey) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }

  function showError(element, message) {
    element.textContent = message;
    element.hidden = false;
  }

  function clearErrors() {
    for (const element of [loginError, registerError]) {
      element.textContent = "";
      element.hidden = true;
    }
  }

  function setView(view) {
    const registering = view === "register";
    loginForm.hidden = registering;
    registerForm.hidden = !registering;
    title.textContent = registering ? "Buat akun PHYSVERSE" : "Masuk ke akun Anda";
    subtitle.textContent = registering ? "Daftar dan mulai jelajahi fisika bersama PHYSVERSE." : "Lanjutkan perjalanan belajar fisika.";
    eyebrow.textContent = registering ? "REGISTRASI AKUN" : "RUANG BELAJAR · SISWA SMA";
    clearErrors();
  }

  function roleName(role) { return role === "teacher" ? "Guru" : "Siswa"; }

  async function enter(account) {
    try { await store?.loadPublishedMaterials?.({ force: account.role === "student" }); } catch { /* Published content can be loaded again when available. */ }
    const session = { username: account.username, role: account.role };
    try { localStorage.setItem(sessionKey, JSON.stringify(session)); sessionStorage.removeItem(sessionKey); } catch { /* The current screen can still open. */ }
    activeSession = session;
    document.getElementById("account-name").textContent = `${account.firstName} ${account.lastName}`.trim();
    document.getElementById("account-role").textContent = roleName(account.role);
    document.getElementById("teacher-account-name").textContent = `${account.firstName} ${account.lastName}`.trim();
    authScreen.hidden = true;
    const isTeacher = account.role === "teacher";
    learningSite.hidden = isTeacher;
    teacherSite.hidden = !isTeacher;
    const eventData = { username: account.username, role: account.role, firstName: account.firstName, lastName: account.lastName };
    window.dispatchEvent(new CustomEvent("gelombang-account-change", { detail: eventData }));
    document.getElementById(isTeacher ? "teacher-main" : "main-content").focus({ preventScroll: true });
  }

  function setBusy(form, busy, text) {
    const button = form.querySelector("button[type=submit]");
    if (!button.dataset.label) button.dataset.label = button.textContent.trim();
    button.disabled = busy;
    button.firstChild.textContent = busy ? text : button.dataset.label.replace(/\s*→$/, "");
  }

  function makeSalt() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return [...bytes].map((n) => n.toString(16).padStart(2, "0")).join("");
  }

  async function passwordDigest(password, salt) {
    if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
      throw new Error("Browser ini belum mendukung penyimpanan kata sandi yang aman. Coba gunakan browser versi terbaru.");
    }
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const digest = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 150000, hash: "SHA-256" }, key, 256);
    return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, "0")).join("");
  }

  function usernameValue(value) { return value.trim().toLowerCase(); }

  document.querySelectorAll("[data-auth-view]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.authView)));

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();
    if (!loginForm.reportValidity()) return;
    const data = new FormData(loginForm);
    const username = usernameValue(data.get("username"));
    const password = String(data.get("password") || "");
    const role = String(data.get("role") || "");
    const account = accounts().find((entry) => entry.username === username && entry.role === role);
    if (!account) {
      showError(loginError, "Akun tidak ditemukan. Periksa username dan jenis akun, atau lakukan registrasi terlebih dahulu.");
      return;
    }
    setBusy(loginForm, true, "Memeriksa...");
    try {
      const digest = await passwordDigest(password, account.salt);
      if (digest !== account.passwordHash) {
        showError(loginError, "Username atau kata sandi tidak sesuai.");
        return;
      }
      await enter(account);
    } catch (error) {
      showError(loginError, error.message || "Kata sandi belum dapat diperiksa di browser ini.");
    } finally { setBusy(loginForm, false); }
  });

  document.getElementById("demo-login").addEventListener("click", async (event) => {
    const button = event.currentTarget; button.disabled = true; button.textContent = "Membuka ruang belajar…";
    try {
      const username = "demo@sma.physverse";
      const list = accounts();
      let account = list.find((entry) => entry.username === username && entry.role === "student");
      if (!account) {
        account = { firstName: "Siswa", lastName: "Demo", username, gender: "", role: "student", demo: true };
        localStorage.setItem(accountKey, JSON.stringify([...list, account]));
      }
      await enter(account);
    } catch (error) {
      showError(loginError, error.message || "Mode demo belum dapat dibuka. Periksa koneksi dan coba lagi.");
    } finally { button.disabled = false; button.textContent = "Masuk sebagai siswa demo"; }
  });

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();
    if (!registerForm.reportValidity()) return;
    const data = new FormData(registerForm);
    const firstName = String(data.get("firstName") || "").trim();
    const lastName = String(data.get("lastName") || "").trim();
    const username = usernameValue(data.get("username"));
    const password = String(data.get("password") || "");
    const gender = String(data.get("gender") || "");
    const role = String(data.get("role") || "");
    if (!/^[a-z0-9._-]+@[a-z0-9._-]+$/i.test(username)) {
      showError(registerError, "Username harus memuat simbol @, misalnya nama@kelas.");
      return;
    }
    if (password.length < 6) {
      showError(registerError, "Kata sandi harus memiliki minimal 6 karakter.");
      return;
    }
    const existing = accounts();
    if (existing.some((entry) => entry.username === username)) {
      showError(registerError, "Username ini sudah digunakan. Silakan pilih username lain.");
      return;
    }
    setBusy(registerForm, true, "Membuat akun...");
    try {
      const salt = makeSalt();
      const passwordHash = await passwordDigest(password, salt);
      const account = { firstName, lastName, username, gender, role, salt, passwordHash };
      localStorage.setItem(accountKey, JSON.stringify([...existing, account]));
      await enter(account);
    } catch (error) {
      showError(registerError, error.message || "Akun belum dapat disimpan. Pastikan penyimpanan browser tersedia.");
    } finally { setBusy(registerForm, false); }
  });

  function logout() {
    try { localStorage.removeItem(sessionKey); sessionStorage.removeItem(sessionKey); } catch { /* Clear the visible session regardless. */ }
    activeSession = null;
    learningSite.hidden = true;
    teacherSite.hidden = true;
    authScreen.hidden = false;
    loginForm.reset();
    registerForm.reset();
    setView("login");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  document.getElementById("logout-button").addEventListener("click", logout);
  document.getElementById("teacher-logout-button").addEventListener("click", logout);

  window.addEventListener("storage", (event) => {
    if (event.key !== sessionKey || !activeSession) return;
    if (!event.newValue) { logout(); return; }
    try {
      const active = JSON.parse(localStorage.getItem(sessionKey) || "null");
      if (!active || active.username !== activeSession.username || active.role !== activeSession.role) logout();
    } catch { logout(); }
  });

  try {
    const session = JSON.parse(localStorage.getItem(sessionKey) || sessionStorage.getItem(sessionKey) || "null");
    const account = session && accounts().find((entry) => entry.username === session.username && entry.role === session.role);
    if (account) void enter(account);
  } catch { /* Start at the sign-in page when session storage is unavailable. */ }
})();
