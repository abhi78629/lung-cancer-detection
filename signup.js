const body = document.body;
const themeToggle = document.getElementById("themeToggle");
const mobileToggle = document.getElementById("mobileToggle");
const mainNav = document.getElementById("mainNav");
const signupForm = document.getElementById("signupForm");
const fullNameInput = document.getElementById("fullName");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const termsInput = document.getElementById("terms");

const fullNameError = document.getElementById("fullNameError");
const emailError = document.getElementById("emailError");
const passwordError = document.getElementById("passwordError");
const termsError = document.getElementById("termsError");
const formStatus = document.getElementById("formStatus");
const submitButton = signupForm?.querySelector(".submit-btn");
const googleSignupBtn = document.getElementById("googleSignupBtn");

const THEME_KEY = "diagnoai-theme";
const AUTH_KEY = "diagnoai-authenticated";
const USER_KEY = "diagnoai-user";
const LEGACY_THEME_KEYS = ["diagnoai-login-theme", "diagnoai-signup-theme", "diagnoai-dashboard-theme"];

const getSupabaseClient = () => window.diagnoSupabase?.client || null;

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

const setTheme = (theme) => {
  const isDark = theme === "dark";
  body.classList.toggle("dark", isDark);
  localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
  themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
};

setTheme(getInitialTheme());

themeToggle.addEventListener("click", () => {
  setTheme(body.classList.contains("dark") ? "light" : "dark");
});

const setMenuOpen = (isOpen) => {
  mainNav.classList.toggle("open", isOpen);
  mobileToggle.classList.toggle("active", isOpen);
  mobileToggle.setAttribute("aria-expanded", String(isOpen));
};

mobileToggle.addEventListener("click", () => {
  setMenuOpen(!mainNav.classList.contains("open"));
});

document.addEventListener("click", (event) => {
  if (window.innerWidth > 880) return;
  if (!event.target.closest(".nav-shell")) setMenuOpen(false);
});

window.addEventListener("resize", () => {
  if (window.innerWidth > 880) setMenuOpen(false);
});

const clearFieldErrors = () => {
  fullNameError.textContent = "";
  emailError.textContent = "";
  passwordError.textContent = "";
  termsError.textContent = "";
};

const resetStatus = () => {
  formStatus.textContent = "";
  formStatus.className = "form-status";
};

const setStatus = (message, type = "") => {
  formStatus.textContent = message;
  formStatus.className = "form-status";
  if (type) formStatus.classList.add(type);
};

const setLegacyAuthenticatedUser = (user, fallbackName, fallbackEmail) => {
  const resolvedEmail = user?.email || fallbackEmail || "user@example.com";
  const resolvedName =
    user?.user_metadata?.full_name || user?.user_metadata?.name || fallbackName || resolvedEmail.split("@")[0] || "DiagnoAI User";

  localStorage.setItem(
    USER_KEY,
    JSON.stringify({
      name: resolvedName,
      email: resolvedEmail,
    })
  );
  localStorage.setItem(AUTH_KEY, "true");
};

const getEmailRedirectUrl = () => {
  return new URL("index.html", window.location.href).toString();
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

const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

const validateForm = () => {
  clearFieldErrors();
  resetStatus();

  const fullName = fullNameInput.value.trim();
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  let isValid = true;

  if (!fullName) {
    fullNameError.textContent = "Full name is required.";
    isValid = false;
  } else if (fullName.length < 2) {
    fullNameError.textContent = "Enter at least 2 characters.";
    isValid = false;
  }

  if (!email) {
    emailError.textContent = "Email is required.";
    isValid = false;
  } else if (!validEmail(email)) {
    emailError.textContent = "Enter a valid email address.";
    isValid = false;
  }

  if (!password.trim()) {
    passwordError.textContent = "Password is required.";
    isValid = false;
  } else if (password.length < 8) {
    passwordError.textContent = "Use at least 8 characters.";
    isValid = false;
  }

  if (!termsInput.checked) {
    termsError.textContent = "Please accept the terms to continue.";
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
    submitButton.textContent = isBusy ? "Creating Account..." : "Create My Account";
  }

  if (googleSignupBtn) {
    googleSignupBtn.disabled = isBusy;
  }
};

const bootstrapSession = async () => {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.user) return;

  setLegacyAuthenticatedUser(data.session.user, data.session.user.user_metadata?.full_name, data.session.user.email);
  window.location.href = "start-detection.html";
};

signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!validateForm()) return;

  const supabase = getSupabaseClient();
  if (!supabase) {
    setStatus("Supabase is not configured. Update supabase-config.js to enable signup.", "error");
    return;
  }

  const fullName = fullNameInput.value.trim();
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  setBusy(true);
  setStatus("Creating your secure account...");

  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
        emailRedirectTo: getEmailRedirectUrl(),
      },
    });

    if (error) {
      setStatus(formatAuthError(error.message, "Could not create account."), "error");
      return;
    }

    if (data?.session?.user) {
      setLegacyAuthenticatedUser(data.session.user, fullName, email);
      setStatus("Account created successfully. Redirecting to detection workspace...", "success");
      window.setTimeout(() => {
        window.location.href = "start-detection.html";
      }, 550);
      return;
    }

    setStatus("Signup successful. Check your email to verify your account before signing in.", "success");
  } catch {
    setStatus("Unexpected signup issue. Please try again.", "error");
  } finally {
    setBusy(false);
  }
});

[fullNameInput, emailInput, passwordInput].forEach((input) => {
  input.addEventListener("input", () => {
    clearFieldErrors();
    resetStatus();
  });
});

termsInput.addEventListener("change", () => {
  termsError.textContent = "";
  resetStatus();
});

if (googleSignupBtn) {
  googleSignupBtn.addEventListener("click", async () => {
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
        setStatus(formatAuthError(error.message, "Google sign-up could not be started."), "error");
      }
    } catch {
      setStatus("Google sign-up could not be started.", "error");
    }
  });
}

bootstrapSession();
