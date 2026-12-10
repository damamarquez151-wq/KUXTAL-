// mision.js — KUXTAL mission replay ("Play mission")
// Replays the crew member's check-ins day by day: the body, the cards, the chart and the
// Early Warning panel show the mission as it was on each day. When a forecast made one day
// comes true the next day, KUXTAL shows "Forecast confirmed".
// Note: identifiers stay in Spanish because the whole team's code shares them.

const PAUSA_DIA = 2600;   // milliseconds per day during the replay
let reproduciendo = false;
let temporizador = null;

// Text of the timeline bar
function letreroMision(texto) {
  const letrero = document.getElementById("timeline-label");
  if (letrero) letrero.textContent = texto;
}

function letreroNormal() {
  letreroMision("CREWMEMBER " + tripulanteActual() + " — " + historialCompleto(tripulanteActual()).length + "-DAY SIMULATION:");
}

// Shows the mission as it was at check-in number "posicion" (null = today, everything)
function mostrarDia(posicion) {
  diaVisible = posicion;
  if (typeof mostrarUltimoDia === "function") mostrarUltimoDia();   // Carlos: body, cards, status
  if (typeof actualizarGrafica === "function") actualizarGrafica(); // chart, mini charts, Early Warning

  // Carlos's scan wave over the body, in the color of the day
  const dias = historial(tripulanteActual());
  if (dias.length > 0 && typeof ondaEscaneo === "function" && typeof peorDeLista === "function") {
    ondaEscaneo(peorDeLista(evaluarChequeo(dias.at(-1), indicadores)));
  }
  marcarBoton(posicion);
}

// Highlights the selected day button
function marcarBoton(posicion) {
  const total = historialCompleto(tripulanteActual()).length;
  const elegido = posicion === null ? total - 1 : posicion;
  document.querySelectorAll("#timeline-buttons .day-btn[data-dia]").forEach(boton => {
    boton.classList.toggle("active", Number(boton.dataset.dia) === elegido);
  });
}

// Did yesterday's forecasts come true today?
function pronosticosCumplidos(alertasAyer, chequeoHoy) {
  const cumplidos = [];
  for (const a of alertasAyer) {
    const valor = chequeoHoy[a.ind.id];
    if (typeof valor !== "number") continue;
    const colorHoy = clasificar(valor, a.ind);
    if (GRAVEDAD[colorHoy] >= GRAVEDAD[a.colorPrevisto]) {
      cumplidos.push(a.ind.nombre + " → " + ETIQUETAS[colorHoy]);
    }
  }
  return cumplidos;
}

// Puts the "Forecast confirmed" card at the top of the Early Warning panel
function mostrarConfirmacion(cumplidos) {
  const caja = document.getElementById("early-warnings");
  if (!caja || cumplidos.length === 0) return;
  caja.insertAdjacentHTML("afterbegin",
    '<div class="ew-confirm"><strong>✓ Yesterday\'s forecast came true</strong>'
    + "<p>" + cumplidos.join(" · ") + "</p>"
    + "<p>KUXTAL warned about it one day before it turned worse.</p></div>");
}

// ▶ Play: goes through every day of the selected crew member
function reproducirMision() {
  if (reproduciendo) return detenerMision();
  const crew = tripulanteActual();
  const total = historialCompleto(crew).length;
  if (total === 0) return;

  reproduciendo = true;
  const boton = document.getElementById("btn-play");
  if (boton) { boton.textContent = "■ Stop"; boton.classList.add("playing"); }

  let dia = 0;
  let alertasAyer = [];
  const paso = () => {
    mostrarDia(dia);
    letreroMision("▶ CREWMEMBER " + crew + " — DAY " + (dia + 1) + " OF " + total);
    const hoy = historial(crew).at(-1);
    mostrarConfirmacion(pronosticosCumplidos(alertasAyer, hoy));
    alertasAyer = alertasTempranas(crew);

    dia++;
    if (dia < total) {
      temporizador = setTimeout(paso, PAUSA_DIA);
    } else {
      // Last day: leave the full mission on screen
      temporizador = setTimeout(() => detenerMision(true), PAUSA_DIA);
    }
  };
  paso();
}

// ■ Stop (or end of the replay): back to the full mission
function detenerMision(alTerminar) {
  clearTimeout(temporizador);
  reproduciendo = false;
  const boton = document.getElementById("btn-play");
  if (boton) { boton.textContent = "▶ Play mission"; boton.classList.remove("playing"); }
  if (alTerminar !== true) mostrarDia(null);
  else { diaVisible = null; marcarBoton(null); }
  letreroNormal();
}

// Builds the buttons of the timeline bar: ▶ Play + one button per check-in
function crearBotonesDias() {
  const caja = document.getElementById("timeline-buttons");
  if (!caja || typeof historialCompleto !== "function") return;
  const dias = historialCompleto(tripulanteActual());
  let html = '<button type="button" class="day-btn play-btn" id="btn-play">▶ Play mission</button>';
  dias.forEach((c, i) => {
    const esChequeo = Boolean(c.hora);   // saved check-ins have a time; simulated days do not
    const texto = esChequeo ? "Check-in " + c.fecha.slice(5) + " " + c.hora : "Day " + (i + 1) + " · " + c.fecha.slice(5);
    html += '<button type="button" class="day-btn' + (esChequeo ? " is-checkin" : "") + '" data-dia="' + i + '">' + texto + "</button>";
  });
  caja.innerHTML = html;

  document.getElementById("btn-play").addEventListener("click", reproducirMision);
  caja.querySelectorAll(".day-btn[data-dia]").forEach(boton => {
    boton.addEventListener("click", () => {
      if (reproduciendo) detenerMision(true);
      const posicion = Number(boton.dataset.dia);
      mostrarDia(posicion === dias.length - 1 ? null : posicion);
      letreroMision("CREWMEMBER " + tripulanteActual() + " — DAY " + (posicion + 1) + " OF " + dias.length);
    });
  });
  marcarBoton(diaVisible);
  if (!reproduciendo) letreroNormal();
}

// Waits until the data is loaded, then builds the buttons
function esperarMision(intentos) {
  const listo = typeof datosTripulacion !== "undefined" && datosTripulacion.length > 0
    && typeof indicadores !== "undefined" && indicadores.length > 0;
  if (listo) crearBotonesDias();
  else if (intentos < 40) setTimeout(() => esperarMision(intentos + 1), 200);
}

document.addEventListener("DOMContentLoaded", () => {
  esperarMision(0);

  // Another crew member: stop the replay and rebuild the buttons
  const crew = document.getElementById("crew-select");
  if (crew) crew.addEventListener("change", () => {
    if (reproduciendo) detenerMision(true);
    setTimeout(() => { mostrarDia(null); crearBotonesDias(); }, 50);
  });

  // A new check-in always works on the full history (capture phase: runs before app.js)
  document.addEventListener("click", (e) => {
    if (e.target && e.target.id === "btn-evaluar") {
      if (reproduciendo) detenerMision(true);
      diaVisible = null;
    }
  }, true);
  document.addEventListener("kuxtal-evaluado", () => setTimeout(crearBotonesDias, 50));

  // Reset history removes saved check-ins: rebuild the buttons
  const reset = document.getElementById("btn-reset-sim");
  if (reset) reset.addEventListener("click", () => setTimeout(crearBotonesDias, 300));
});
