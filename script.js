const body = document.body;
const themeToggle = document.getElementById("themeToggle");
const menuToggle = document.getElementById("menuToggle");
const mainNavigation = document.getElementById("mainNavigation");
const dropdowns = [...document.querySelectorAll("[data-dropdown]")];
const navigationWrapper = document.querySelector(".nav-wrap");
const signInLink = document.querySelector(".sign-in");
const getStartedLink = document.querySelector(".nav-actions .btn.btn-primary");
const accountMenu = document.getElementById("accountMenu");
const accountToggle = document.getElementById("accountToggle");
const accountDropdown = document.getElementById("accountDropdown");
const accountName = document.getElementById("accountName");
const accountEmail = document.getElementById("accountEmail");
const signOutBtn = document.getElementById("signOutBtn");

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

const toDisplayName = (email) => {
  if (!email || typeof email !== "string") return "DiagnoAI User";
  const localPart = email.split("@")[0].trim();
  if (!localPart) return "DiagnoAI User";

  return localPart
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const getStoredUser = () => {
  try {
    const rawUser = localStorage.getItem(USER_KEY);
    if (!rawUser) return null;
    const parsedUser = JSON.parse(rawUser);
    if (!parsedUser || typeof parsedUser !== "object") return null;
    return parsedUser;
  } catch {
    return null;
  }
};

const setStoredUser = (user) => {
  const resolvedEmail = user?.email || "user@example.com";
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

const clearStoredAuth = () => {
  localStorage.setItem(AUTH_KEY, "false");
  localStorage.removeItem(USER_KEY);
};

const closeAccountMenu = () => {
  if (!accountMenu || !accountToggle) return;
  accountMenu.classList.remove("open");
  accountToggle.setAttribute("aria-expanded", "false");
};

const toggleAccountMenu = () => {
  if (!accountMenu || !accountToggle) return;
  const willOpen = !accountMenu.classList.contains("open");
  accountMenu.classList.toggle("open", willOpen);
  accountToggle.setAttribute("aria-expanded", String(willOpen));
};

const updateAuthUI = () => {
  const isAuthenticated = localStorage.getItem(AUTH_KEY) === "true";
  const user = getStoredUser();
  const resolvedEmail = user?.email || "user@example.com";
  const resolvedName = user?.name || toDisplayName(resolvedEmail);

  if (signInLink) signInLink.hidden = isAuthenticated;
  if (getStartedLink) getStartedLink.hidden = isAuthenticated;
  if (accountMenu) accountMenu.hidden = !isAuthenticated;
  if (accountName) accountName.textContent = resolvedName;
  if (accountEmail) accountEmail.textContent = resolvedEmail;

  if (!isAuthenticated) closeAccountMenu();
};

const syncAuthFromSession = async () => {
  const supabase = getSupabaseClient();
  if (!supabase) {
    updateAuthUI();
    return;
  }

  const { data, error } = await supabase.auth.getSession();

  if (error || !data?.session?.user) {
    clearStoredAuth();
    updateAuthUI();
    return;
  }

  setStoredUser(data.session.user);
  updateAuthUI();

  supabase.auth.onAuthStateChange((event, nextSession) => {
    if ((event === "SIGNED_IN" || event === "TOKEN_REFRESHED") && nextSession?.user) {
      setStoredUser(nextSession.user);
      updateAuthUI();
      return;
    }

    if (event === "SIGNED_OUT") {
      clearStoredAuth();
      updateAuthUI();
    }
  });
};

syncAuthFromSession();

if (accountToggle) {
  accountToggle.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleAccountMenu();
  });
}

if (signOutBtn) {
  signOutBtn.addEventListener("click", async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }

    clearStoredAuth();
    closeAccountMenu();
    updateAuthUI();
  });
}

themeToggle.addEventListener("click", () => {
  const nextTheme = body.classList.contains("dark") ? "light" : "dark";
  setTheme(nextTheme);
});

const closeAllDropdowns = (except = null) => {
  dropdowns.forEach((dropdown) => {
    if (dropdown === except) return;
    dropdown.classList.remove("open");
    const button = dropdown.querySelector(".dropdown-toggle");
    if (button) button.setAttribute("aria-expanded", "false");
  });
};

const setMenuState = (isOpen) => {
  mainNavigation.classList.toggle("open", isOpen);
  menuToggle.classList.toggle("active", isOpen);
  menuToggle.setAttribute("aria-expanded", String(isOpen));
};

menuToggle.addEventListener("click", () => {
  const willOpen = !mainNavigation.classList.contains("open");
  setMenuState(willOpen);
  if (!willOpen) closeAllDropdowns();
});

dropdowns.forEach((dropdown) => {
  const toggle = dropdown.querySelector(".dropdown-toggle");
  if (!toggle) return;

  toggle.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();

    const willOpen = !dropdown.classList.contains("open");
    closeAllDropdowns(willOpen ? dropdown : null);
    dropdown.classList.toggle("open", willOpen);
    toggle.setAttribute("aria-expanded", String(willOpen));
  });
});

mainNavigation.addEventListener("click", (event) => {
  const clickedLink = event.target.closest("a");
  const clickedToggle = event.target.closest(".dropdown-toggle");

  if (!clickedLink || clickedToggle) return;

  closeAccountMenu();

  if (window.innerWidth <= 920) {
    setMenuState(false);
    closeAllDropdowns();
  }
});

document.addEventListener("click", (event) => {
  if (!navigationWrapper.contains(event.target)) {
    closeAllDropdowns();
    closeAccountMenu();
    if (window.innerWidth <= 920) setMenuState(false);
    return;
  }

  if (accountMenu && !accountMenu.contains(event.target)) closeAccountMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeAllDropdowns();
    closeAccountMenu();
    setMenuState(false);
  }
});

window.addEventListener("resize", () => {
  if (window.innerWidth > 920) {
    setMenuState(false);
  }
});

const revealElements = [...document.querySelectorAll(".reveal")];
revealElements.forEach((element, index) => {
  element.style.transitionDelay = `${Math.min(index * 0.08, 0.28)}s`;
});

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries, currentObserver) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in-view");
        currentObserver.unobserve(entry.target);
      });
    },
    {
      threshold: 0.16,
      rootMargin: "0px 0px -8% 0px",
    }
  );

  revealElements.forEach((element) => observer.observe(element));
} else {
  revealElements.forEach((element) => element.classList.add("in-view"));
}
