const body = document.body;
const themeToggle = document.getElementById("themeToggle");
const mobileToggle = document.getElementById("mobileToggle");
const mainNav = document.getElementById("mainNav");
const loginForm = document.getElementById("loginForm");
const emailInput = document.getElementById("emailInput");
const passwordInput = document.getElementById("passwordInput");
const emailError = document.getElementById("emailError");
const passwordError = document.getElementById("passwordError");
const formStatus = document.getElementById("formStatus");
const googleSignInBtn = document.getElementById("googleSignInBtn");
const microsoftSignInBtn = document.getElementById("microsoftSignInBtn");
const submitButton = loginForm?.querySelector(".signin-btn");

const THEME_KEY = "diagnoai-theme";
const AUTH_KEY = "diagnoai-authenticated";
const USER_KEY = "diagnoai-user";
const LEGACY_THEME_KEYS = ["diagnoai-login-theme", "diagnoai-signup-theme", "diagnoai-dashboard-theme"];

const getSupabaseClient = () => window.diagnoSupabase?.client || null;

const toDisplayName = (email) => {
  const localPart = email.split("@")[0].trim();
  if (!localPart) return "DiagnoAI User";

  return localPart
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const getInitialTheme = () => {
  const sharedTheme = localStorage.getItem(THEME_KEY);
  if (sharedTheme === "dark" || sharedTheme === "light") return sharedTheme;

  for (const key of LEGACY_THEME_KEYS) {
    const legacyTheme = localStorage.getItem(key);
    if (legacyTheme === "dark" || legacyTheme === "light") {
      localStorage.setItem(THEME_KEY, legacyTheme);
      return legacyTheme;
    }
  }

  return "light";
};

const applyTheme = (theme) => {
  const isDark = theme === "dark";
  body.classList.toggle("dark", isDark);
  localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
  themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
};

applyTheme(getInitialTheme());

themeToggle.addEventListener("click", () => {
  applyTheme(body.classList.contains("dark") ? "light" : "dark");
});

const setMobileMenuState = (isOpen) => {
  mainNav.classList.toggle("open", isOpen);
  mobileToggle.classList.toggle("active", isOpen);
  mobileToggle.setAttribute("aria-expanded", String(isOpen));
};

mobileToggle.addEventListener("click", () => {
  setMobileMenuState(!mainNav.classList.contains("open"));
});

document.addEventListener("click", (event) => {
  if (window.innerWidth > 900) return;
  if (!event.target.closest(".nav-shell")) setMobileMenuState(false);
});

window.addEventListener("resize", () => {
  if (window.innerWidth > 900) setMobileMenuState(false);
});

const clearError = (fieldErrorElement) => {
  fieldErrorElement.textContent = "";
};

const setStatus = (message, type = "") => {
  formStatus.textContent = message;
  formStatus.className = "form-status";
  if (type) formStatus.classList.add(type);
};

const setLegacyAuthenticatedUser = (user, fallbackEmail = "") => {
  const resolvedEmail = user?.email || fallbackEmail || "user@example.com";
  const resolvedName =
    user?.user_metadata?.full_name || user?.user_metadata?.name || user?.user_metadata?.display_name || toDisplayName(resolvedEmail);

  localStorage.setItem(
    USER_KEY,
    JSON.stringify({
      name: resolvedName,
      email: resolvedEmail,
    })
  );
  localStorage.setItem(AUTH_KEY, "true");
};

const getOAuthRedirectUrl = () => {
  return new URL("start-detection.html", window.location.href).toString();
};

const formatAuthError = (message, fallbackMessage) => {
  const resolved = message || fallbackMessage;
  if (!resolved) return "Authentication failed.";

  if (resolved.toLowerCase().includes("provider is not enabled")) {
    return "Google provider is disabled in Supabase. Enable Authentication > Providers > Google and save your client credentials.";
  }

  return resolved;
};

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

const validateForm = () => {
  const email = emailInput.value.trim();
  const password = passwordInput.value.trim();
  let isValid = true;

  clearError(emailError);
  clearError(passwordError);
  setStatus("");

  if (!email) {
    emailError.textContent = "Email is required.";
    isValid = false;
  } else if (!isValidEmail(email)) {
    emailError.textContent = "Enter a valid email address.";
    isValid = false;
  }

  if (!password) {
    passwordError.textContent = "Password is required.";
    isValid = false;
  }

  if (!isValid) {
    setStatus("Please fix the highlighted fields.", "error");
  }

  return isValid;
};

const setBusy = (isBusy) => {
  if (submitButton) {
    submitButton.disabled = isBusy;
    submitButton.textContent = isBusy ? "Signing In..." : "Sign In";
  }

  if (googleSignInBtn) googleSignInBtn.disabled = isBusy;
  if (microsoftSignInBtn) microsoftSignInBtn.disabled = isBusy;
};

const bootstrapSession = async () => {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.user) return;

  setLegacyAuthenticatedUser(data.session.user);
  window.location.href = "start-detection.html";
};

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!validateForm()) return;

  const supabase = getSupabaseClient();
  if (!supabase) {
    setStatus("Supabase is not configured. Update supabase-config.js to enable login.", "error");
    return;
  }

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  setBusy(true);
  setStatus("Signing in securely...");

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setStatus(formatAuthError(error.message, "Unable to sign in with those credentials."), "error");
      return;
    }

    const activeUser = data?.user || data?.session?.user;
    setLegacyAuthenticatedUser(activeUser, email);
    setStatus("Authentication successful. Redirecting to detection workspace...", "success");

    window.setTimeout(() => {
      window.location.href = "start-detection.html";
    }, 450);
  } catch {
    setStatus("Unexpected authentication issue. Please try again.", "error");
  } finally {
    setBusy(false);
  }
});

if (googleSignInBtn) {
  googleSignInBtn.addEventListener("click", async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setStatus("Supabase is not configured. Update supabase-config.js to enable Google login.", "error");
      return;
    }

    setStatus("Redirecting to Google...");

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getOAuthRedirectUrl(),
        },
      });

      if (error) {
        setStatus(formatAuthError(error.message, "Google sign-in could not be started."), "error");
      }
    } catch {
      setStatus("Google sign-in could not be started.", "error");
    }
  });
}

if (microsoftSignInBtn) {
  microsoftSignInBtn.addEventListener("click", () => {
    setStatus("Microsoft OAuth is not enabled yet. Use Email/Password or Google.", "error");
  });
}

emailInput.addEventListener("input", () => {
  clearError(emailError);
  setStatus("");
});

passwordInput.addEventListener("input", () => {
  clearError(passwordError);
  setStatus("");
});

bootstrapSession();
