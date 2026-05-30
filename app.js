// ============================================================
//  Animal Classifier AI — app.js
//  Teachable Machine + TensorFlow.js
//  Clases: Cat 🐱 / Dog 🐶 / Fox 🦊
// ============================================================

const MODEL_PATH = "./model/";   // carpeta con model.json, weights.bin, metadata.json

// Emojis y colores por clase (en minúscula para comparar)
const CLASS_META = {
  cat:     { emoji: "🐱", colorClass: "bar-cat",     label: "Gato"  },
  dog:     { emoji: "🐶", colorClass: "bar-dog",     label: "Perro" },
  fox:     { emoji: "🦊", colorClass: "bar-fox",     label: "Zorro" },
  default: { emoji: "🐾", colorClass: "bar-default", label: null    },
};

let model, webcam, maxPredictions;
let animFrameId = null;
let modelLoaded = false;

// ── Utilidades UI ─────────────────────────────────────────

function setStatus(text, state = "idle") {
  document.getElementById("status-text").textContent = text;
  const dot = document.getElementById("status-dot");
  dot.className = "status-dot";
  if (state === "active") dot.classList.add("active");
  if (state === "error")  dot.classList.add("error");
}

function getMeta(className) {
  const key = className.toLowerCase();
  return CLASS_META[key] || { ...CLASS_META.default, label: className };
}

// ── Cargar modelo ─────────────────────────────────────────

async function loadModel() {
  if (modelLoaded) return true;
  setStatus("Cargando modelo...", "idle");
  try {
    const modelURL    = MODEL_PATH + "model.json";
    const metadataURL = MODEL_PATH + "metadata.json";
    model = await tmImage.load(modelURL, metadataURL);
    maxPredictions = model.getTotalClasses();
    modelLoaded = true;
    setStatus(`Modelo listo · ${maxPredictions} clases detectadas`, "active");
    return true;
  } catch (e) {
    setStatus("Error al cargar modelo. ¿Está la carpeta /model/ en su lugar?", "error");
    console.error(e);
    return false;
  }
}

// ── WEBCAM ────────────────────────────────────────────────

async function init() {
  const ok = await loadModel();
  if (!ok) return;

  document.getElementById("btn-start").disabled = true;
  document.getElementById("btn-stop").disabled  = false;
  setStatus("Iniciando cámara...", "idle");

  try {
    const flip = true;
    webcam = new tmImage.Webcam(300, 300, flip);
    await webcam.setup();
    await webcam.play();

    // Limpiar placeholder y añadir canvas
    const container = document.getElementById("webcam-container");
    container.innerHTML = "";
    container.appendChild(webcam.canvas);

    buildPredictionUI("label-container");
    setStatus("Cámara activa · clasificando en tiempo real", "active");
    animFrameId = requestAnimationFrame(loop);
  } catch (e) {
    setStatus("No se pudo acceder a la cámara.", "error");
    document.getElementById("btn-start").disabled = false;
    document.getElementById("btn-stop").disabled  = true;
    console.error(e);
  }
}

async function loop() {
  webcam.update();
  await predict(webcam.canvas, "label-container");
  animFrameId = requestAnimationFrame(loop);
}

function stopWebcam() {
  if (animFrameId) cancelAnimationFrame(animFrameId);
  if (webcam) webcam.stop();

  const container = document.getElementById("webcam-container");
  container.innerHTML = `
    <div class="cam-placeholder">
      <span class="icon">📷</span>
      <p>Presiona START<br>para activar la cámara</p>
    </div>`;

  document.getElementById("btn-start").disabled = false;
  document.getElementById("btn-stop").disabled  = true;
  setStatus("Cámara detenida", "idle");
}

// ── IMAGEN (upload) ───────────────────────────────────────

async function handleFile(event) {
  const file = event.target.files[0];
  if (!file) return;

  const ok = await loadModel();
  if (!ok) return;

  const url = URL.createObjectURL(file);
  const img  = document.getElementById("preview-img");
  const zone = document.getElementById("upload-zone");

  img.src = url;
  img.style.display = "block";
  zone.style.display = "none";

  img.onload = async () => {
    buildPredictionUI("label-container-upload");
    await predict(img, "label-container-upload");
    setStatus("Imagen clasificada ✓", "active");
  };
}

// ── PREDICCIÓN ────────────────────────────────────────────

async function predict(source, containerId) {
  if (!model) return;
  const predictions = await model.predict(source);

  // Encontrar el ganador
  const winner = predictions.reduce((a, b) => a.probability > b.probability ? a : b);

  predictions.forEach((pred, i) => {
    const pct  = Math.round(pred.probability * 100);
    const meta = getMeta(pred.className);
    const isWinner = pred.className === winner.className && pct > 10;

    const bar    = document.getElementById(`bar-${containerId}-${i}`);
    const pctEl  = document.getElementById(`pct-${containerId}-${i}`);
    const badge  = document.getElementById(`badge-${containerId}-${i}`);

    if (bar)   bar.style.width = pct + "%";
    if (pctEl) pctEl.textContent = pct + "%";
    if (badge) badge.className = "winner-badge" + (isWinner ? " visible" : "");
  });
}

function buildPredictionUI(containerId) {
  if (!model) return;
  const container = document.getElementById(containerId);
  container.innerHTML = "";

  const classes = [];
  for (let i = 0; i < maxPredictions; i++) {
    // tmImage no expone los nombres fácilmente, los sacamos al predecir
    // Usamos índice como placeholder, se actualiza al predecir
    classes.push({ name: `Clase ${i}`, index: i });
  }

  // Hacemos una predicción vacía para obtener los nombres reales
  (async () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 10;
    const preds = await model.predict(canvas);

    container.innerHTML = "";
    preds.forEach((pred, i) => {
      const meta  = getMeta(pred.className);
      const label = meta.label || pred.className;
      const div   = document.createElement("div");
      div.className = "prediction-item";
      div.innerHTML = `
        <div class="prediction-header">
          <span class="animal-name">
            <span class="animal-emoji">${meta.emoji}</span>
            ${label}
            <span class="winner-badge" id="badge-${containerId}-${i}">TOP</span>
          </span>
          <span class="prediction-pct" id="pct-${containerId}-${i}">0%</span>
        </div>
        <div class="bar-bg">
          <div class="bar-fill ${meta.colorClass}" id="bar-${containerId}-${i}" style="width:0%"></div>
        </div>`;
      container.appendChild(div);
    });
  })();
}

// ── TABS ─────────────────────────────────────────────────

function switchTab(tab) {
  // Detener webcam al cambiar de tab
  if (tab !== "webcam" && webcam) stopWebcam();

  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));

  event.target.classList.add("active");
  document.getElementById(`tab-${tab}`).classList.add("active");
}