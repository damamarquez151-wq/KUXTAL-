// graficas.js — KUXTAL trend charts
// Note: identifiers stay in Spanish because the whole team's code shares them.

let grafica = null;
let datosTripulacion = [];

// Simulated crew data (data/tripulacion.json)
async function cargarTripulacion() {
  try {
    const respuesta = await fetch("data/tripulacion.json");
    if (!respuesta.ok) throw new Error("File not found yet");
    datosTripulacion = await respuesta.json();
  } catch (e) {
    datosTripulacion = [];
    console.warn("data/tripulacion.json not found yet");
  }
}

// Mission replay (mision.js): position of the last check-in to show. null = show everything
let diaVisible = null;

// The check-ins as of the day being replayed (or all of them)
function historial(tripulante) {
  const todos = historialCompleto(tripulante);
  return diaVisible === null ? todos : todos.slice(0, diaVisible + 1);
}

// Joins the simulated data with the saved check-ins, sorted by date
function historialCompleto(tripulante) {
  const todos = datosTripulacion.concat(obtenerChequeos());
  return todos
    .filter(c => c.tripulante === tripulante)
    .sort((a, b) => (a.fecha + (a.hora || "")).localeCompare(b.fecha + (b.hora || "")));
}

// Draws the green, yellow and red bands behind the line (without overlapping)
const franjas = {
  id: "franjas",
  beforeDatasetsDraw(chart, args, opciones) {
    const ind = opciones.indicador;
    if (!ind) return;
    const { ctx, chartArea, scales } = chart;
    const y = scales.y;

    function banda(desde, hasta, color) {
      const arriba = Math.max(y.getPixelForValue(hasta), chartArea.top);
      const abajo = Math.min(y.getPixelForValue(desde), chartArea.bottom);
      if (abajo <= arriba) return;
      ctx.fillStyle = color;
      ctx.fillRect(chartArea.left, arriba, chartArea.right - chartArea.left, abajo - arriba);
    }

    const bajo = Math.min(ind.amarillo[0], ind.verde[0]);
    const alto = Math.max(ind.amarillo[1], ind.verde[1]);
    const ROJO = "rgba(198, 40, 40, 0.25)";
    const AMARILLO = "rgba(249, 168, 37, 0.40)";
    const VERDE = "rgba(46, 125, 50, 0.35)";

    ctx.save();
    banda(y.min, bajo, ROJO);                    // lower red
    banda(alto, y.max, ROJO);                    // upper red
    banda(bajo, ind.verde[0], AMARILLO);         // lower yellow
    banda(ind.verde[1], alto, AMARILLO);         // upper yellow
    banda(ind.verde[0], ind.verde[1], VERDE);    // green
    ctx.restore();
  }
};

// Colors of the current theme (Carlos changes them for ISS, Moon and Mars)
function colorTema(variable, respaldo) {
  const valor = getComputedStyle(document.body).getPropertyValue(variable).trim();
  return valor || respaldo;
}

const COLOR_SEMAFORO = { verde: "#22c55e", amarillo: "#f59e0b", rojo: "#ef4444" };

// Mini charts in the Vital Signs tiles: the real last 5 values of each indicator
const MINI_GRAFICAS = {
  "v-hr": "frecuencia_cardiaca", "v-bp": "presion_sistolica", "v-temp": "temperatura",
  "v-glucose": "glucosa", "v-sleep": "sueno", "v-mood": "animo"
};

function pintarMiniGraficas() {
  if (typeof indicadores === "undefined") return;
  const datos = historial(tripulanteActual());
  for (const idTexto in MINI_GRAFICAS) {
    const texto = document.getElementById(idTexto);
    const svg = texto && texto.closest(".vital-tile") && texto.closest(".vital-tile").querySelector(".mini-wave");
    if (!svg) continue;
    const campo = MINI_GRAFICAS[idTexto];
    const valores = datos.filter(c => typeof c[campo] === "number").map(c => c[campo]).slice(-5);
    if (valores.length < 2) continue;

    // Scale the values into the 56 x 16 box (higher value = higher point)
    const min = Math.min(...valores), max = Math.max(...valores);
    const puntos = valores.map((v, i) => {
      const x = 3 + i * (50 / (valores.length - 1));
      const y = max === min ? 8 : 13 - ((v - min) / (max - min)) * 10;
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    });
    const ultimo = puntos.at(-1);
    svg.innerHTML = '<polyline class="spark" pathLength="100" fill="none" stroke="currentColor" stroke-width="2" '
      + 'stroke-linecap="round" stroke-linejoin="round" points="' + puntos.map(p => p.join(",")).join(" ") + '"/>'
      + '<circle class="spark-dot" cx="' + ultimo[0] + '" cy="' + ultimo[1] + '" r="2.2" fill="currentColor"/>';
  }
}

function dibujarGrafica(idIndicador) {
  const lienzo = document.getElementById("grafica-tendencia");
  if (!lienzo || typeof Chart === "undefined") return;

  const ind = indicadores.find(i => i.id === idIndicador);
  if (!ind) return;

  const datos = historial(tripulanteActual()).filter(c => c[idIndicador] !== undefined);
  const bajo = Math.min(ind.amarillo[0], ind.verde[0]);
  const alto = Math.max(ind.amarillo[1], ind.verde[1]);
  const margen = (alto - bajo) * 0.25;

  // Forecast (tendencias.js): dashed segment from the last value to the predicted next one
  const tendencia = typeof analizarTendencia === "function"
    ? analizarTendencia(idIndicador, tripulanteActual()) : null;
  const etiquetas = datos.map(c => c.hora ? c.fecha.slice(5) + " " + c.hora : c.fecha.slice(5));
  const valores = datos.map(c => c[idIndicador]);
  const acentoTema = colorTema("--cyan", "#38bdf8");
  const acento = /^#[0-9a-f]{6}$/i.test(acentoTema) ? acentoTema : "#38bdf8";
  const texto = colorTema("--muted", "#93b4d8");
  const colores = valores.map(v => COLOR_SEMAFORO[clasificar(v, ind)]);
  const series = [{
    label: ind.nombre + " (" + ind.unidad + ")",
    data: valores,
    borderColor: acento,
    borderWidth: 2.5,
    tension: 0.35,
    fill: true,
    // Soft gradient under the line, from the accent color to transparent
    backgroundColor: (contexto) => {
      const area = contexto.chart.chartArea;
      if (!area) return "transparent";
      const degradado = contexto.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
      degradado.addColorStop(0, acento + "55");
      degradado.addColorStop(1, acento + "00");
      return degradado;
    },
    // Each point takes the traffic-light color of its own value
    pointBackgroundColor: colores,
    pointBorderColor: "#ffffff",
    pointBorderWidth: 1.5,
    pointRadius: 5,
    pointHoverRadius: 8
  }];
  if (tendencia) {
    const colorPrevision = COLOR_PREVISION[tendencia.colorPrevisto];
    etiquetas.push("Next (forecast)");
    series.push({
      label: "Forecast",
      data: valores.map((v, i) => (i === valores.length - 1 ? v : null)).concat([tendencia.prevision]),
      borderColor: colorPrevision,
      backgroundColor: colorPrevision,
      borderDash: [6, 4],
      pointRadius: valores.map(() => 0).concat([7]),
      pointStyle: "triangle",
      fill: false,
      spanGaps: false
    });
  }

  if (grafica) grafica.destroy();
  grafica = new Chart(lienzo, {
    type: "line",
    data: { labels: etiquetas, datasets: series },
    options: {
      responsive: true,
      aspectRatio: 1.5,
      animation: { duration: 900, easing: "easeOutCubic" },
      interaction: { mode: "nearest", intersect: false },
      scales: {
        x: { ticks: { color: texto, font: { size: 10 } }, grid: { color: "rgba(255,255,255,0.06)" } },
        y: { suggestedMin: bajo - margen, suggestedMax: alto + margen,
             ticks: { color: texto, font: { size: 10 } }, grid: { color: "rgba(255,255,255,0.06)" } }
      },
      plugins: {
        franjas: { indicador: ind },
        legend: { labels: { color: texto, boxWidth: 12, usePointStyle: true } },
        tooltip: {
          backgroundColor: "rgba(4, 13, 29, 0.92)",
          borderColor: acento,
          borderWidth: 1,
          callbacks: {
            // "128 mmHg · YELLOW"
            label: (item) => {
              const v = item.parsed.y;
              const color = ETIQUETAS[clasificar(v, ind)];
              const nombre = item.datasetIndex === 1 ? "Forecast: " : "";
              return " " + nombre + textoConUnidad(v, ind.unidad) + " · " + color;
            }
          }
        }
      }
    },
    plugins: [franjas]
  });
}

// "3/10" for scores, "120 min" for the rest
function textoConUnidad(valor, unidad) {
  return String(unidad).startsWith("/") ? valor + unidad : valor + " " + unidad;
}

// The list to choose which indicator to see
function llenarSelector() {
  const selector = document.getElementById("indicador-grafica");
  if (!selector) return;
  selector.innerHTML = "";
  for (const ind of indicadores) {
    const opcion = document.createElement("option");
    opcion.value = ind.id;
    opcion.textContent = ind.nombre;
    selector.appendChild(opcion);
  }
  selector.addEventListener("change", () => dibujarGrafica(selector.value));
}

function actualizarGrafica() {
  if (typeof pintarAlertas === "function") pintarAlertas();   // Early Warning panel (tendencias.js)
  pintarMiniGraficas();                                        // mini charts in Vital Signs
  const selector = document.getElementById("indicador-grafica");
  if (selector && selector.value) dibujarGrafica(selector.value);
}

async function iniciarGraficas() {
  await cargarTripulacion();
  llenarSelector();
  const crew = document.getElementById("crew-select");
  if (crew) crew.addEventListener("change", actualizarGrafica);
  // When the mission environment changes, Carlos changes the theme colors: redraw with them
  window.addEventListener("kuxtal:environment-change", () => setTimeout(actualizarGrafica, 60));
  actualizarGrafica();
}
