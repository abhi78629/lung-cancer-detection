const body = document.body;
const themeToggle = document.getElementById("themeToggle");
const signOutBtn = document.getElementById("signOutBtn");
const userIdentity = document.getElementById("userIdentity");
const latestReportMeta = document.getElementById("latestReportMeta");
const latestDisease = document.getElementById("latestDisease");
const latestLevel = document.getElementById("latestLevel");
const latestConfidence = document.getElementById("latestConfidence");
const reportList = document.getElementById("reportList");
const emptyReports = document.getElementById("emptyReports");

const THEME_KEY = "diagnoai-theme";
const AUTH_KEY = "diagnoai-authenticated";
const USER_KEY = "diagnoai-user";
const LEGACY_THEME_KEYS = ["diagnoai-login-theme", "diagnoai-signup-theme", "diagnoai-dashboard-theme"];
const REPORTS_TABLE = "reports";
const XRAY_BUCKET = "xray-images";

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

const formatConfidence = (value) => {
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) return "-";
  return `${parsed.toFixed(1)}%`;
};

const formatDate = (value) => {
  if (!value) return "Unknown date";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

const clearLegacyAuth = () => {
  localStorage.setItem(AUTH_KEY, "false");
  localStorage.removeItem(USER_KEY);
};

const applyLatestReport = (report) => {
  if (!report) {
    latestReportMeta.textContent = "No reports generated yet.";
    latestDisease.textContent = "Pneumonia";
    latestLevel.textContent = "-";
    latestConfidence.textContent = "-";
    return;
  }

  latestReportMeta.textContent = `Saved ${formatDate(report.created_at)}`;
  latestDisease.textContent = report.disease || "Pneumonia";
  latestLevel.textContent = report.level || "-";
  latestConfidence.textContent = formatConfidence(report.confidence);
};

const resolveSignedImageUrl = async (supabase, imagePath) => {
  if (!imagePath) return null;
  if (/^https?:\/\//i.test(imagePath)) return imagePath;

  const { data, error } = await supabase.storage.from(XRAY_BUCKET).createSignedUrl(imagePath, 60 * 60);
  if (error) return null;
  return data?.signedUrl || null;
};

const renderReports = async (supabase, reports) => {
  reportList.innerHTML = "";
  applyLatestReport(reports[0] || null);

  if (!reports.length) {
    emptyReports.hidden = false;
    return;
  }

  emptyReports.hidden = true;

  const rows = await Promise.all(
    reports.map(async (report) => {
      const imageUrl = await resolveSignedImageUrl(supabase, report.image_url);
      const reportItem = document.createElement("li");
      reportItem.className = "report-item";

      const info = document.createElement("div");
      const heading = document.createElement("h3");
      heading.textContent = `${report.disease || "Pneumonia"} | ${report.level || "-"}`;

      const details = document.createElement("p");
      details.textContent = `${formatConfidence(report.confidence)} confidence | ${formatDate(report.created_at)}`;

      info.appendChild(heading);
      info.appendChild(details);

      reportItem.appendChild(info);

      if (imageUrl) {
        const imageLink = document.createElement("a");
        imageLink.className = "report-link";
        imageLink.href = imageUrl;
        imageLink.target = "_blank";
        imageLink.rel = "noopener noreferrer";
        imageLink.textContent = "View X-ray";
        reportItem.appendChild(imageLink);
      }

      return reportItem;
    })
  );

  rows.forEach((row) => reportList.appendChild(row));
};

const loadDashboard = async () => {
  const supabase = getSupabaseClient();

  if (!supabase) {
    userIdentity.textContent = "Supabase Missing";
    emptyReports.hidden = false;
    emptyReports.textContent = "Supabase is not configured. Update supabase-config.js to load report history.";
    if (signOutBtn) signOutBtn.hidden = true;
    applyLatestReport(null);
    return;
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData?.session?.user) {
    window.location.href = "login.html";
    return;
  }

  const activeUser = sessionData.session.user;
  const resolvedEmail = activeUser.email || "user@example.com";
  const resolvedName = activeUser.user_metadata?.full_name || activeUser.user_metadata?.name || toDisplayName(resolvedEmail);
  userIdentity.textContent = resolvedName;

  localStorage.setItem(AUTH_KEY, "true");
  localStorage.setItem(
    USER_KEY,
    JSON.stringify({
      name: resolvedName,
      email: resolvedEmail,
    })
  );

  const { data: reports, error: reportsError } = await supabase
    .from(REPORTS_TABLE)
    .select("id, disease, level, confidence, image_url, created_at")
    .order("created_at", { ascending: false });

  if (reportsError) {
    emptyReports.hidden = false;
    emptyReports.textContent = reportsError.message || "Could not load reports.";
    applyLatestReport(null);
    return;
  }

  await renderReports(supabase, reports || []);

  supabase.auth.onAuthStateChange((event, nextSession) => {
    if (event !== "SIGNED_OUT" && nextSession?.user) return;
    clearLegacyAuth();
    window.location.href = "login.html";
  });
};

setTheme(getInitialTheme());

themeToggle.addEventListener("click", () => {
  setTheme(body.classList.contains("dark") ? "light" : "dark");
});

if (signOutBtn) {
  signOutBtn.addEventListener("click", async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }

    clearLegacyAuth();
    window.location.href = "login.html";
  });
}

loadDashboard();
