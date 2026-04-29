const body = document.body;
const themeToggle = document.getElementById("themeToggle");
const fileInput = document.getElementById("scanFile");
const browseBtn = document.getElementById("browseBtn");
const analyzeBtn = document.getElementById("analyzeBtn");
const dropzone = document.getElementById("dropzone");
const uploadHint = document.getElementById("uploadHint");
const scoreValue = document.getElementById("scoreValue");
const resultTitle = document.getElementById("resultTitle");
const riskBadge = document.getElementById("riskBadge");
const diseaseValue = document.getElementById("diseaseValue");
const levelValue = document.getElementById("levelValue");

const THEME_KEY = "diagnoai-theme";
const AUTH_KEY = "diagnoai-authenticated";
const USER_KEY = "diagnoai-user";
const MODEL_ENDPOINT = window.DIAGNO_ML_API_URL || "http://127.0.0.1:5000/predict";
const REPORTS_TABLE = "reports";
const XRAY_BUCKET = "xray-images";
const DEFAULT_RESULT = Object.freeze({
  disease: "Pneumonia",
  confidence: 95.98,
  level: "High",
});

const getSupabaseClient = () => window.diagnoSupabase?.client || null;

let selectedFile = null;

const getInitialTheme = () => {
  const storedTheme = localStorage.getItem(THEME_KEY);
  return storedTheme === "dark" ? "dark" : "light";
};

const setTheme = (theme) => {
  const isDark = theme === "dark";
  body.classList.toggle("dark", isDark);
  localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");

  if (themeToggle) {
    themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
  }
};

const updateUploadHint = (message) => {
  uploadHint.textContent = message;
};

const setLegacyAuthenticatedUser = (user) => {
  const resolvedEmail = user?.email || "user@example.com";
  const resolvedName = user?.user_metadata?.full_name || user?.user_metadata?.name || resolvedEmail.split("@")[0] || "DiagnoAI User";

  localStorage.setItem(AUTH_KEY, "true");
  localStorage.setItem(
    USER_KEY,
    JSON.stringify({
      name: resolvedName,
      email: resolvedEmail,
    })
  );
};

const normalizeLevel = (value) => {
  const candidate = String(value || "").trim().toLowerCase();
  if (candidate === "low") return "Low";
  if (candidate === "medium") return "Medium";
  return "High";
};

const normalizeConfidence = (value) => {
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) return DEFAULT_RESULT.confidence;
  return Math.max(0, Math.min(parsed, 100));
};

const normalizeDisease = (prediction) => {
  const disease = String(prediction?.disease || "").trim().toLowerCase();
  if (disease === "normal") return "Normal";
  if (disease === "pneumonia") return "Pneumonia";

  const result = String(prediction?.prediction || "").trim().toUpperCase();
  if (result === "NORMAL") return "Normal";
  if (result === "PNEUMONIA") return "Pneumonia";

  return DEFAULT_RESULT.disease;
};

const setRiskBadge = (level, disease) => {
  const resolvedDisease = normalizeDisease({ disease });
  if (resolvedDisease === "Normal") {
    riskBadge.textContent = "Normal";
    riskBadge.dataset.level = "normal";
    return;
  }

  riskBadge.textContent = `${level} Risk`;
  riskBadge.dataset.level = level.toLowerCase();
};

const setInitialResultState = () => {
  riskBadge.textContent = "No Result";
  riskBadge.dataset.level = "pending";
  resultTitle.textContent = "No Analysis Yet";
  scoreValue.textContent = "0.0";
  diseaseValue.textContent = "-";
  levelValue.textContent = "-";
  updateUploadHint("Upload an X-ray and click Analyze. Result will appear in the right column.");
};

const renderPrediction = (prediction, options = {}) => {
  const { animate = true } = options;
  const disease = normalizeDisease(prediction);
  const level = normalizeLevel(prediction?.level);
  const confidence = normalizeConfidence(prediction?.confidence);

  diseaseValue.textContent = disease;
  levelValue.textContent = level;
  setRiskBadge(level, disease);

  resultTitle.textContent = disease === "Normal" ? "No Issue Detected" : "Potential Issue Detected";

  const currentScore = Number.parseFloat(scoreValue.textContent) || 0;
  if (!animate) {
    scoreValue.textContent = confidence.toFixed(1);
    return;
  }

  animateScore(currentScore, confidence, 1050);
};

const mapPredictionPayload = (payload) => {
  const disease = normalizeDisease(payload);
  const confidence = normalizeConfidence(payload?.confidence ?? payload?.confidence_score);
  const pneumoniaProbability = normalizeConfidence(payload?.pneumonia_probability);

  let level = payload?.level;
  if (!level) {
    if (pneumoniaProbability >= 75) level = "High";
    else if (pneumoniaProbability >= 40) level = "Medium";
    else level = "Low";
  }

  return {
    disease,
    confidence,
    level,
    prediction: payload?.prediction,
  };
};

const sanitizeFileName = (name) => {
  return String(name || "xray-image")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-");
};

const getSessionUser = async (supabase) => {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(error.message || "Failed to validate your session.");
  return data?.session?.user || null;
};

const uploadImageToStorage = async (supabase, user, file) => {
  const safeName = sanitizeFileName(file.name);
  const storagePath = `${user.id}/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage.from(XRAY_BUCKET).upload(storagePath, file, {
    upsert: false,
    contentType: file.type || "application/octet-stream",
  });

  if (error) {
    throw new Error(error.message || "Failed to upload X-ray image.");
  }

  return storagePath;
};

const createSignedImageUrl = async (supabase, storagePath) => {
  const { data, error } = await supabase.storage.from(XRAY_BUCKET).createSignedUrl(storagePath, 60 * 15);
  if (error) throw new Error(error.message || "Failed to generate secure image URL.");
  return data?.signedUrl || "";
};

const saveReport = async (supabase, user, storagePath, prediction) => {
  const reportPayload = {
    user_id: user.id,
    image_url: storagePath,
    disease: normalizeDisease(prediction),
    level: normalizeLevel(prediction?.level),
    confidence: normalizeConfidence(prediction?.confidence),
  };

  const { error } = await supabase.from(REPORTS_TABLE).insert(reportPayload);
  if (error) {
    throw new Error(error.message || "Failed to save report.");
  }
};

const updateFileState = (file) => {
  selectedFile = file || null;

  if (!selectedFile) {
    updateUploadHint("Drag and drop your DICOM or high-res JPG files here for instant processing.");
    analyzeBtn.disabled = true;
    dropzone.classList.remove("has-file");
    return;
  }

  updateUploadHint(`Selected file: ${selectedFile.name}`);
  analyzeBtn.disabled = false;
  dropzone.classList.add("has-file");
};

const animateScore = (from, to, durationMs) => {
  const start = performance.now();

  const frame = (time) => {
    const progress = Math.min((time - start) / durationMs, 1);
    const eased = 1 - (1 - progress) ** 3;
    const value = from + (to - from) * eased;
    scoreValue.textContent = value.toFixed(1);

    if (progress < 1) requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
};

const requestPrediction = async (file, imageSignedUrl = "") => {
  const formData = new FormData();
  formData.append("image", file);
  formData.append("file", file);
  if (imageSignedUrl) formData.append("image_url", imageSignedUrl);

  const response = await fetch(MODEL_ENDPOINT, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    let details = "";
    try {
      details = await response.text();
    } catch {
      details = "";
    }

    const trimmedDetails = details.trim();
    if (trimmedDetails) {
      throw new Error(`Prediction request failed (${response.status}): ${trimmedDetails.slice(0, 200)}`);
    }

    throw new Error(`Prediction request failed (${response.status}).`);
  }

  try {
    return await response.json();
  } catch {
    throw new Error("Prediction service returned an invalid response.");
  }
};

const initializeSessionHints = async () => {
  const supabase = getSupabaseClient();

  if (!supabase) {
    updateUploadHint("Supabase is not configured. Update supabase-config.js to enable secure uploads and reports.");
    return;
  }

  try {
    const activeUser = await getSessionUser(supabase);
    if (!activeUser) {
      updateUploadHint("Sign in to upload X-rays and save private medical reports.");
      return;
    }

    setLegacyAuthenticatedUser(activeUser);
  } catch {
    updateUploadHint("Session check failed. Please sign in again.");
  }
};

setTheme(getInitialTheme());
setInitialResultState();
initializeSessionHints();

if (themeToggle) {
  themeToggle.addEventListener("click", () => {
    setTheme(body.classList.contains("dark") ? "light" : "dark");
  });
}

browseBtn.addEventListener("click", () => {
  fileInput.click();
});

fileInput.addEventListener("change", () => {
  updateFileState(fileInput.files?.[0] || null);
});

dropzone.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  fileInput.click();
});

dropzone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropzone.classList.add("drag-over");
});

dropzone.addEventListener("dragleave", () => {
  dropzone.classList.remove("drag-over");
});

dropzone.addEventListener("drop", (event) => {
  event.preventDefault();
  dropzone.classList.remove("drag-over");

  const droppedFile = event.dataTransfer?.files?.[0] || null;
  updateFileState(droppedFile);
});

analyzeBtn.addEventListener("click", async () => {
  if (!selectedFile) return;

  analyzeBtn.disabled = true;
  analyzeBtn.textContent = "Analyzing...";
  resultTitle.textContent = "Running Clinical Detection";

  try {
    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error("Supabase is not configured. Update supabase-config.js first.");
    }

    const activeUser = await getSessionUser(supabase);
    if (!activeUser) {
      throw new Error("Please sign in to analyze and save reports.");
    }

    setLegacyAuthenticatedUser(activeUser);

    updateUploadHint("Uploading X-ray securely...");
    const storagePath = await uploadImageToStorage(supabase, activeUser, selectedFile);

    let imageSignedUrl = "";
    try {
      imageSignedUrl = await createSignedImageUrl(supabase, storagePath);
    } catch {
      imageSignedUrl = "";
    }

    updateUploadHint("Running ML inference...");
    const predictionResponse = await requestPrediction(selectedFile, imageSignedUrl);
    const normalizedPrediction = mapPredictionPayload(predictionResponse);
    renderPrediction(normalizedPrediction);

    updateUploadHint("Saving report to your private history...");
    await saveReport(supabase, activeUser, storagePath, normalizedPrediction);
    updateUploadHint("Analysis complete. Result is shown in the right panel and saved to your private history.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Analysis failed. Please try again.";
    updateUploadHint(message);
    if (message.includes("Please sign in")) {
      window.setTimeout(() => {
        window.location.href = "login.html";
      }, 650);
    }
  } finally {
    analyzeBtn.textContent = "Re-analyze";
    analyzeBtn.disabled = false;
  }
});