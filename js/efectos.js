// efectos.js — Animaciones extra de KUXTAL (Carlos)
// Solo cambia cómo se ve la página. No lee ni cambia ningún dato.
//   1. Efecto "viaje" (salto al hiperespacio) al cambiar de ambiente
//   2. Los números de Vital Signs "cuentan" hasta su valor
//   3. Onda de escaneo que sale del astronauta al evaluar
//   5. Globito (tooltip) al pasar el mouse por las zonas del cuerpo
//   7. Planeta detrás del astronauta según el ambiente (Tierra, Luna o Marte)

// ===================== 1. EFECTO "VIAJE" =====================
function efectoViaje() {
  const lienzo = document.createElement("canvas");
  lienzo.className = "kx-viaje";
  lienzo.width = window.innerWidth;
  lienzo.height = window.innerHeight;
  document.body.appendChild(lienzo);
  document.body.classList.add("kx-viajando");

  const pincel = lienzo.getContext("2d");
  const cx = lienzo.width / 2, cy = lienzo.height / 2;
  const color = getComputedStyle(document.body).getPropertyValue("--cyan").trim() || "#5eead4";

  const estrellas = [];
  for (let i = 0; i < 260; i++) {
    estrellas.push({ angulo: Math.random() * Math.PI * 2, dist: Math.random() * 60 + 5, vel: Math.random() * 0.8 + 0.4 });
  }

  const duracion = 1200;
  const inicio = performance.now();

  function cuadro(ahora) {
    const t = Math.min((ahora - inicio) / duracion, 1);
    const fuerza = Math.sin(t * Math.PI);
    pincel.clearRect(0, 0, lienzo.width, lienzo.height);
    pincel.fillStyle = "rgba(0, 0, 0, " + (0.55 * fuerza) + ")";
    pincel.fillRect(0, 0, lienzo.width, lienzo.height);
    pincel.strokeStyle = color;
    pincel.lineCap = "round";

    for (const e of estrellas) {
      e.dist += e.vel * (4 + 60 * fuerza);
      if (e.dist > Math.max(cx, cy) * 1.5) e.dist = Math.random() * 40;
      const largo = 6 + 140 * fuerza * e.vel;
      const x1 = cx + Math.cos(e.angulo) * e.dist, y1 = cy + Math.sin(e.angulo) * e.dist;
      const x2 = cx + Math.cos(e.angulo) * (e.dist + largo), y2 = cy + Math.sin(e.angulo) * (e.dist + largo);
      pincel.globalAlpha = fuerza * 0.9;
      pincel.lineWidth = 1 + e.vel * 1.2;
      pincel.beginPath(); pincel.moveTo(x1, y1); pincel.lineTo(x2, y2); pincel.stroke();
    }
    pincel.globalAlpha = 1;

    if (t < 1) requestAnimationFrame(cuadro);
    else { lienzo.remove(); document.body.classList.remove("kx-viajando"); }
  }
  requestAnimationFrame(cuadro);
}

// ===================== 2. NÚMEROS QUE CUENTAN =====================
const yaEscrito = new WeakMap();
const conteos = new WeakMap();

function contarHasta(elemento, textoFinal) {
  const numeros = textoFinal.match(/\d+(\.\d+)?/g);
  if (!numeros) return;
  cancelAnimationFrame(conteos.get(elemento));

  const duracion = 900;
  const inicio = performance.now();

  function cuadro(ahora) {
    const t = Math.min((ahora - inicio) / duracion, 1);
    const suave = 1 - Math.pow(1 - t, 3);
    const texto = textoFinal.replace(/\d+(\.\d+)?/g, (n) => {
      const decimales = (n.split(".")[1] || "").length;
      return (parseFloat(n) * suave).toFixed(decimales);
    });
    yaEscrito.set(elemento, texto);
    elemento.textContent = texto;
    if (t < 1) conteos.set(elemento, requestAnimationFrame(cuadro));
  }
  conteos.set(elemento, requestAnimationFrame(cuadro));
}

function vigilarNumeros() {
  const vigilante = new MutationObserver((cambios) => {
    for (const cambio of cambios) {
      const elemento = cambio.target.nodeType === 3 ? cambio.target.parentElement : cambio.target;
      if (!elemento || !elemento.matches(".tile-val strong")) continue;
      const texto = elemento.textContent;
      if (yaEscrito.get(elemento) === texto) continue;
      contarHasta(elemento, texto);
    }
  });
  vigilante.observe(document.querySelector(".right-panel") || document.body,
    { childList: true, characterData: true, subtree: true });

  document.querySelectorAll(".tile-val strong").forEach(el => contarHasta(el, el.textContent));
}

// ===================== 3. ONDA DE ESCANEO =====================
const COLOR_ONDA = { verde: "#22c55e", amarillo: "#eab308", rojo: "#ef4444" };

function ondaEscaneo(colorSemaforo) {
  const svg = document.getElementById("kuxtal-human-svg");
  if (!svg) return;
  const color = COLOR_ONDA[colorSemaforo] || getComputedStyle(document.body).getPropertyValue("--cyan").trim();
  for (let i = 0; i < 3; i++) {
    const anillo = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    anillo.setAttribute("cx", "200");
    anillo.setAttribute("cy", "250");
    anillo.setAttribute("r", "100");
    anillo.setAttribute("class", "kx-onda");
    anillo.style.stroke = color;
    anillo.style.animationDelay = (i * 0.35) + "s";
    svg.appendChild(anillo);
    setTimeout(() => anillo.remove(), 2200 + i * 350);
  }
}

function peorDeLista(resultados) {
  const orden = { verde: 0, amarillo: 1, rojo: 2 };
  let peor = "verde";
  for (const r of resultados || []) if (orden[r.color] > orden[peor]) peor = r.color;
  return peor;
}

// ===================== 5. GLOBITO SOBRE EL CUERPO =====================
const ESTADO_GLOBITO = {
  "status-green": ["✅", "Normal"],
  "status-yellow": ["⚠️", "Needs attention"],
  "status-red": ["⛔", "Immediate review"],
  "status-none": ["○", "No data yet"]
};

function prepararGlobito() {
  const globito = document.createElement("div");
  globito.className = "kx-globito";
  globito.setAttribute("role", "tooltip");
  document.body.appendChild(globito);

  function llenar(nodo) {
    const partes = (nodo.getAttribute("aria-label") || "").split(":");
    const nombre = partes[0];
    const detalle = (partes[1] || "").trim();
    let estado = ESTADO_GLOBITO["status-none"];
    let clase = "none";
    for (const c in ESTADO_GLOBITO) if (nodo.classList.contains(c)) { estado = ESTADO_GLOBITO[c]; clase = c.replace("status-", ""); }
    globito.innerHTML = "<strong>" + nombre + "</strong>"
      + (detalle ? "<small>" + detalle + "</small>" : "")
      + '<span class="kx-estado kx-' + clase + '">' + estado[0] + " " + estado[1] + "</span>";
    globito.classList.add("visible");
  }
  function mover(x, y) {
    globito.style.left = (x + 16) + "px";
    globito.style.top = (y + 14) + "px";
  }
  function esconder() { globito.classList.remove("visible"); }

  document.querySelectorAll(".body-node").forEach(nodo => {
    nodo.addEventListener("mouseenter", (e) => { llenar(nodo); mover(e.clientX, e.clientY); });
    nodo.addEventListener("mousemove", (e) => mover(e.clientX, e.clientY));
    nodo.addEventListener("mouseleave", esconder);
    nodo.addEventListener("focus", () => {
      const caja = nodo.getBoundingClientRect();
      llenar(nodo); mover(caja.right, caja.top);
    });
    nodo.addEventListener("blur", esconder);
  });
}

// ===================== 7. PLANETA DETRÁS DEL ASTRONAUTA =====================
function ponerPlaneta() {
  const fondo = document.querySelector(".body-stage");
  if (!fondo || fondo.querySelector(".kx-planeta")) return;
  const planeta = document.createElement("div");
  planeta.className = "kx-planeta";
  planeta.innerHTML = '<div class="kx-superficie"></div><div class="kx-nubes"></div><div class="kx-sombra"></div>';
  fondo.appendChild(planeta);
}

// ===================== ARRANQUE =====================
document.addEventListener("DOMContentLoaded", () => {
  ponerPlaneta();
  vigilarNumeros();
  prepararGlobito();

  const ambiente = document.getElementById("mission-env");
  if (ambiente) ambiente.addEventListener("change", efectoViaje);

  const crew = document.getElementById("crew-select");
  if (crew) crew.addEventListener("change", () => ondaEscaneo());
});

document.addEventListener("kuxtal-evaluado", (evento) => {
  ondaEscaneo(peorDeLista(evento.detail && evento.detail.resultados));
});