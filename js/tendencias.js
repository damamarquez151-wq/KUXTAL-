// tendencias.js — KUXTAL early warning (trend forecast)
// Looks at the last check-ins of the selected crew member and forecasts the next value of
// each indicator with a simple linear regression (least squares). If the forecast falls in a
// worse color than today, KUXTAL warns the astronaut BEFORE the indicator turns red, and
// explains why it matters, what to do now and how to measure it correctly.
// Note: identifiers stay in Spanish because the whole team's code shares them.

const VENTANA = 5;   // how many recent check-ins are analyzed
const MINIMO = 3;    // minimum check-ins needed to talk about a trend
const R2_MINIMO = 0.5; // minimum fit of the trend line to trust the forecast

const COLOR_PREVISION = { verde: "#22c55e", amarillo: "#f59e0b", rojo: "#ef4444" };

// Least-squares line through the points (x = 0, 1, 2, ...; y = values).
// Returns the slope, the intercept, R² (how well the line fits, 0 to 1)
// and the value the line predicts for the next check-in.
function regresionLineal(valores) {
  const n = valores.length;
  const xMedia = (n - 1) / 2;
  const yMedia = valores.reduce((suma, v) => suma + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  valores.forEach((v, x) => {
    sxy += (x - xMedia) * (v - yMedia);
    sxx += (x - xMedia) ** 2;
    syy += (v - yMedia) ** 2;
  });
  const pendiente = sxx === 0 ? 0 : sxy / sxx;
  const origen = yMedia - pendiente * xMedia;
  const r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
  return { pendiente: pendiente, origen: origen, r2: r2, siguiente: origen + pendiente * n };
}

// Rounds the forecast like the original values (whole numbers or one decimal)
function redondearComo(valores, numero) {
  const conDecimales = valores.some(v => !Number.isInteger(v));
  return conDecimales ? Math.round(numero * 10) / 10 : Math.round(numero);
}

// How many check-ins in a row the value has moved in the same direction (counting from the end)
function pasosSeguidos(valores, sube) {
  let pasos = 0;
  for (let i = valores.length - 1; i > 0; i--) {
    const cambio = valores[i] - valores[i - 1];
    if ((sube && cambio > 0) || (!sube && cambio < 0)) pasos++;
    else break;
  }
  return pasos;
}

// Analyzes ONE indicator of ONE crew member. Returns null if there is not enough history.
function analizarTendencia(idIndicador, tripulante) {
  if (typeof indicadores === "undefined" || typeof historial !== "function") return null;
  const ind = indicadores.find(i => i.id === idIndicador);
  if (!ind) return null;

  const puntos = historial(tripulante)
    .filter(c => typeof c[idIndicador] === "number")
    .slice(-VENTANA);
  if (puntos.length < MINIMO) return null;

  const valores = puntos.map(c => c[idIndicador]);
  const recta = regresionLineal(valores);
  const actual = valores.at(-1);
  const prevision = redondearComo(valores, recta.siguiente);
  const colorActual = clasificar(actual, ind);
  const colorPrevisto = clasificar(prevision, ind);
  const sube = recta.pendiente > 0;

  return {
    ind: ind,
    valores: valores,
    actual: actual,
    prevision: prevision,
    colorActual: colorActual,
    colorPrevisto: colorPrevisto,
    sube: sube,
    seguidos: pasosSeguidos(valores, sube),
    r2: recta.r2,
    // Warn only if: the forecast is a worse color, the last change goes the same way
    // (the trend has not already reversed) and the line fits the data well (R² ≥ 0.5)
    alerta: GRAVEDAD[colorPrevisto] > GRAVEDAD[colorActual]
      && pasosSeguidos(valores, sube) >= 1
      && recta.r2 >= R2_MINIMO
  };
}

// All the early warnings of a crew member (indicators that would get worse at the next check-in)
function alertasTempranas(tripulante) {
  if (typeof indicadores === "undefined") return [];
  return indicadores
    .map(ind => analizarTendencia(ind.id, tripulante))
    .filter(t => t && t.alerta);
}

// "3/10" for scores, "120 min" for the rest
function textoValor(valor, unidad) {
  return String(unidad).startsWith("/") ? valor + unidad : valor + " " + unidad;
}

// One sentence that a non-expert can understand
function fraseTendencia(t) {
  const verbo = t.sube ? "risen" : "dropped";
  if (t.seguidos >= 2) {
    return t.ind.nombre + " has " + verbo + " in each of the last " + t.seguidos + " check-ins.";
  }
  return t.ind.nombre + " is trending " + (t.sube ? "up" : "down") + " over the last " + t.valores.length + " check-ins.";
}

// Draws the Early Warning panel (#early-warnings)
function pintarAlertas() {
  const caja = document.getElementById("early-warnings");
  if (!caja || typeof tripulanteActual !== "function") return;

  const alertas = alertasTempranas(tripulanteActual());
  const contador = document.getElementById("ew-count");
  if (contador) contador.textContent = alertas.length === 0 ? "ALL STABLE" : alertas.length + " TREND(S)";

  if (alertas.length === 0) {
    caja.innerHTML = '<p class="ew-empty">No worrying trends. KUXTAL forecasts every indicator from the last '
      + VENTANA + " check-ins and warns you before it turns red.</p>";
    return;
  }

  let html = "";
  for (const t of alertas) {
    const ind = t.ind;
    const recomendacion = t.colorPrevisto === "rojo" ? ind.recomendacion_rojo : ind.recomendacion_amarillo;
    const serie = t.valores.join(" → ");
    html += '<div class="ew-card ew-' + t.colorPrevisto + '">'
      + '<div class="ew-head"><span class="ew-arrow">' + (t.sube ? "↗" : "↘") + "</span>"
      + "<strong>" + fraseTendencia(t) + "</strong></div>"
      + '<p class="ew-series">' + serie + ' <span class="ew-next">→ next ≈ ' + textoValor(t.prevision, ind.unidad)
      + ' <b style="color:' + COLOR_PREVISION[t.colorPrevisto] + '">' + ETIQUETAS[t.colorPrevisto] + "</b></span></p>"
      + '<details class="ew-more"><summary>Learn more</summary>'
      + (ind.por_que ? '<p><b>Why it matters:</b> ' + ind.por_que + "</p>" : "")
      + '<p><b>Act now:</b> ' + recomendacion + "</p>"
      + (ind.como_medir ? '<p><b>Measure it right:</b> ' + ind.como_medir + "</p>" : "")
      + "</details>"
      + '<button type="button" class="ew-link" data-indicador="' + ind.id + '">See trend ↓</button>'
      + "</div>";
  }
  html += '<p class="ew-method">Method: least-squares linear trend of the last ' + VENTANA
    + " check-ins (R² ≥ " + R2_MINIMO + "). A warning appears when the forecast falls in a worse color than today.</p>";
  caja.innerHTML = html;

  // "See trend": shows that indicator in the chart below
  caja.querySelectorAll(".ew-link").forEach(boton => {
    boton.addEventListener("click", () => {
      const selector = document.getElementById("indicador-grafica");
      if (!selector) return;
      selector.value = boton.dataset.indicador;
      if (typeof dibujarGrafica === "function") dibujarGrafica(selector.value);
      const lienzo = document.getElementById("grafica-tendencia");
      if (lienzo) lienzo.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });
}
