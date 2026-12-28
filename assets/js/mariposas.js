/**
 * mariposas.js — mariposas line-art que cruzan la pantalla con GSAP MotionPath.
 *
 * Todas van DETRÁS del contenido (#mariposas). Para que no pasen casi todo
 * el tiempo ocultas tras el vidrio:
 * - Cruzan sobre todo por las franjas vacías entre tarjetas y secciones.
 * - A veces se posan POR FUERA de una tarjeta, sobre su borde superior,
 *   en el hueco libre de encima, donde se ven completas.
 * - De vez en cuando hacen un cruce libre (pasan desenfocadas tras el vidrio).
 * Los recorridos por huecos se anclan al contenido: si se hace scroll, se
 * mueven con él y no terminan escondidas detrás de una tarjeta.
 *
 * Estallido al abrir el sobre (crearBandada → estallar → asentar):
 * - Salen 10 mariposas (7 en pantallas angostas) en abanico desde el sobre,
 *   escalonadas 0.05–0.15 s.
 * - 4 son las PERMANENTES: las mismas mariposas de fondo de siempre. Su capa
 *   sube por encima del sobre mientras dura la apertura; vuelan a franjas
 *   libres (sin tarjetas) y siguen planeando. En asentar() la capa vuelve
 *   detrás del contenido sin que se note, porque ahí no hay nada encima.
 * - Las SOBRANTES van en una capa temporal, se alejan desacelerando, se
 *   desvanecen en 2–4 s y se eliminan del DOM.
 * - Si el celular empieza a perder cuadros, se dejan de lanzar sobrantes:
 *   primero la fluidez, luego la cantidad.
 *
 * Celebración al confirmar asistencia (revolotear): solo sobrantes, sin
 * tocar la bandada de fondo.
 *
 * Los SVG se insertan en línea para que el aleteo (CSS) y los colores
 * (variables de tokens.css) se controlen desde la hoja de estilos.
 *
 * Rendimiento (en móvil van detrás de tarjetas con backdrop-filter):
 * - Solo se anima transform (y opacity en el estallido, que dura segundos).
 *   En los paseos aparecen y desaparecen fuera de pantalla, sin fundido.
 * - El aleteo no anima el SVG por dentro (eso repinta en el hilo principal):
 *   cada ala es una copia del SVG en su propio <div> con will-change, y el
 *   CSS escala ese <div>, que el compositor mueve sin repintar.
 * - Nada lee el layout en cada cuadro. Las cajas del contenido se miden una
 *   vez (offsetTop, sin transforms) en coordenadas del documento y se
 *   vuelven a medir solo tras resize, ScrollTrigger.refresh o un cambio de
 *   tamaño de <main>. El scroll se guarda desde el evento `scroll`.
 * prefers-reduced-motion: sin estallido ni vuelo; las 4 aparecen quietas
 * con un fundido. La pausa al ocultar la pestaña es global (main.js).
 */

const ARCHIVOS_SVG = ['assets/svg/mariposa-1.svg', 'assets/svg/mariposa-2.svg'];

const MAX_MARIPOSAS = 4;
const TAMANO = [32, 44];            // px
const PROB_POSARSE = 0.35;
const PROB_HUECO = 0.8;             // del resto: cruzar por un hueco vs. cruce libre
const VELOCIDAD = [35, 60];         // px/s
const OPACIDAD = [0.6, 0.9];
const DURACION_ALETEO = [0.6, 1.2]; // s
const PAUSA_FUERA = [1.5, 6];       // s fuera de pantalla antes de reaparecer
const TIEMPO_POSADA = [3, 6];       // s

// Estallido
const DESFASE_ESTALLIDO = [0.05, 0.15]; // s entre una mariposa y la siguiente
const TAMANO_SOBRANTE = [28, 42];       // px
const VIDA_SOBRANTE = [2, 4];           // s hasta desvanecerse
const MS_CUADRO_MAX = 26;               // promedio por cuadro (~38 fps) para seguir lanzando

// Lo que tapa a las mariposas (o su texto): los huecos son lo que queda libre.
const SELECTOR_OBSTACULOS =
  'main .glass, main h1, main h2, main h3, main p, main li, main a, main button, main img, main table';

const azar = (min, max) => min + Math.random() * (max - min);
const elegir = (lista) => lista[Math.floor(Math.random() * lista.length)];
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const barajar = (lista) => {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  return lista;
};

/**
 * Bandada de fondo. Uso:
 *   const bandada = crearBandada(config);
 *   bandada.estallar({ x, y });  // al abrir el sobre (opcional)
 *   bandada.asentar();           // cuando el sobre ya no está
 * Sin estallido previo, asentar() arranca la bandada normal.
 *
 * @param {object} config  config.js (usa config.mariposas)
 * @param {object} [opciones]
 * @param {HTMLElement} [opciones.capa]          contenedor fijo (#mariposas)
 * @param {string} [opciones.selectorPosar]      dónde pueden posarse
 */
export function crearBandada(config, opciones = {}) {
  const capa = opciones.capa ?? document.getElementById('mariposas');
  const gsap = window.gsap;
  const ajustes = config.mariposas ?? {};
  const total = Math.min(ajustes.max ?? MAX_MARIPOSAS, MAX_MARIPOSAS);
  const reducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const comun = {
    gsap,
    selectorPosar: opciones.selectorPosar ?? '.glass:not(.glass--boton)',
    ocupadas: new Set(), // tarjetas con una mariposa encima
  };
  let mariposas = [];
  let quietas = [];
  vigilarLayout();
  let estallo = false;
  let asentada = false;

  prepararMariposas(); // que el estallido no espere a descargar los SVG

  return {
    /** Estallido desde (x, y). No hace nada con movimiento reducido. */
    async estallar({ x, y }) {
      if (!capa || !gsap || estallo || asentada || reducido()) return;
      estallo = true;
      const marcas = await prepararMariposas();
      if (!marcas) return;

      const cantidad = Math.max(
        total,
        window.innerWidth < (ajustes.anchoMovil ?? 400) ? ajustes.estallidoMovil ?? 7 : ajustes.estallido ?? 10
      );
      capa.classList.add('capa-mariposas--encima');
      const rafaga = crearCapaTemporal();
      const monitor = medirCuadros(gsap);
      const origen = { x, y };
      const destinos = puntosDeLlegada(total, origen);
      const angulos = angulosDeAbanico(cantidad - total);

      // Orden mezclado: las permanentes no salen todas primero ni juntas.
      const turnos = barajar([
        ...destinos.map((destino) => ({ permanente: true, destino })),
        ...angulos.map((angulo) => ({ permanente: false, angulo })),
      ]);
      let retraso = 0;
      let restantes = turnos.length;
      turnos.forEach((turno, i) => {
        gsap.delayedCall(retraso, () => {
          if (turno.permanente) {
            const m = new Mariposa(capa, marcas[i % marcas.length], comun);
            mariposas.push(m);
            m.iniciar(0, () => m.entrarDesde(origen, turno.destino));
          } else if (monitor.fluido()) {
            lanzarSobrante(gsap, rafaga, marcas[i % marcas.length], origen, turno.angulo);
          }
          if (--restantes === 0) monitor.detener();
        });
        retraso += azar(...DESFASE_ESTALLIDO);
      });
      // La capa temporal se borra cuando ya no queda ninguna sobrante.
      gsap.delayedCall(retraso + VIDA_SOBRANTE[1] + 0.5, () => rafaga.remove());
    },

    /** Deja la bandada en su sitio normal (detrás del contenido). */
    async asentar() {
      if (!capa || asentada) return;
      asentada = true;
      if (estallo) {
        capa.classList.remove('capa-mariposas--encima');
        return;
      }
      const marcas = await prepararMariposas();
      if (!marcas || !gsap) return; // sin mariposas, la invitación sigue funcionando
      if (reducido()) {
        quietas = colocarQuietas(capa, marcas, gsap, total);
        return;
      }
      mariposas = Array.from({ length: total }, (_, i) =>
        new Mariposa(capa, marcas[i % marcas.length], comun)
      );
      // Escalonadas para que no aparezcan todas a la vez.
      mariposas.forEach((m, i) => m.iniciar(i * azar(1.5, 3.5)));
    },

    detener() {
      mariposas.forEach((m) => m.detener());
      quietas.forEach((el) => el.remove());
      mariposas = [];
      quietas = [];
    },
  };
}

/** Atajo para páginas sin sobre: bandada normal de inmediato. */
export function iniciarMariposas(config, opciones) {
  const bandada = crearBandada(config, opciones);
  bandada.asentar();
  return bandada;
}

/**
 * Celebración (al confirmar asistencia): unas cuantas mariposas salen en
 * abanico desde (x, y), como las sobrantes del sobre, y se desvanecen en
 * 2–4 s. Van en una capa temporal encima de todo y no tocan la bandada de
 * fondo. Si bajan los fps se lanzan menos. Movimiento reducido: nada.
 */
export async function revolotear(config, { x, y }) {
  const gsap = window.gsap;
  if (!gsap || !window.MotionPathPlugin) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const marcas = await prepararMariposas();
  if (!marcas) return;

  const ajustes = config.mariposas ?? {};
  const cantidad = window.innerWidth < (ajustes.anchoMovil ?? 400)
    ? ajustes.celebracionMovil ?? 4
    : ajustes.celebracion ?? 6;
  const capa = crearCapaTemporal();
  const monitor = medirCuadros(gsap);
  let retraso = 0;
  angulosDeAbanico(cantidad).forEach((angulo, i) => {
    gsap.delayedCall(retraso, () => {
      if (i === 0 || monitor.fluido()) lanzarSobrante(gsap, capa, marcas[i % marcas.length], { x, y }, angulo);
    });
    retraso += azar(...DESFASE_ESTALLIDO);
  });
  gsap.delayedCall(retraso + VIDA_SOBRANTE[1] + 0.5, () => {
    monitor.detener();
    capa.remove();
  });
}

let marcasPromesa = null;

/** Descarga los SVG una sola vez. Devuelve null si fallan. */
function prepararMariposas() {
  marcasPromesa ??= Promise.all(ARCHIVOS_SVG.map(cargarSvg)).catch(() => null);
  return marcasPromesa;
}

async function cargarSvg(url) {
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error(`No se pudo cargar ${url}`);
  return respuesta.text();
}

/** Ala izquierda, ala derecha y cuerpo: tres copias del SVG (el CSS oculta lo que sobra). */
function crearElemento(capa, marcaSvg, tam) {
  const el = document.createElement('div');
  el.className = 'mariposa';
  el.style.setProperty('--tam', `${Math.round(tam)}px`);
  el.style.setProperty('--aleteo-dur', `${azar(...DURACION_ALETEO).toFixed(2)}s`);
  el.style.setProperty('--aleteo-retraso', `${(-Math.random()).toFixed(2)}s`);
  const parte = (tipo) => `<div class="mariposa__parte mariposa__parte--${tipo}">${marcaSvg}</div>`;
  el.innerHTML =
    `<div class="mariposa__vuelo"><div class="mariposa__vaiven">${parte('izq')}${parte('der')}${parte('cuerpo')}</div></div>`;
  capa.append(el);
  return el;
}

function crearCapaTemporal() {
  const capa = document.createElement('div');
  capa.className = 'capa-mariposas capa-mariposas--rafaga';
  capa.setAttribute('aria-hidden', 'true');
  document.body.append(capa);
  return capa;
}

/** Promedio de los últimos cuadros: ¿vamos fluidos? */
function medirCuadros(gsap) {
  const tiempos = [];
  let anterior = performance.now();
  const tic = () => {
    const ahora = performance.now();
    tiempos.push(ahora - anterior);
    anterior = ahora;
    if (tiempos.length > 10) tiempos.shift();
  };
  gsap.ticker.add(tic);
  return {
    fluido: () =>
      tiempos.length < 5 || tiempos.reduce((a, b) => a + b, 0) / tiempos.length < MS_CUADRO_MAX,
    detener: () => gsap.ticker.remove(tic),
  };
}

/** Ángulos (grados, 0 = derecha, -90 = arriba) repartidos en abanico, con variación. */
function angulosDeAbanico(cantidad) {
  const desde = -200;
  const hasta = 20;
  return barajar(Array.from({ length: cantidad }, (_, i) => {
    const t = cantidad > 1 ? i / (cantidad - 1) : 0.5;
    return desde + (hasta - desde) * t + azar(-9, 9);
  }));
}

/**
 * Dónde terminan el estallido las permanentes: en franjas sin contenido
 * (p. ej. arriba y abajo de la tarjeta del hero), repartidas a lo ancho.
 * <main> sigue oculto pero ya tiene su lugar, así que se puede medir.
 */
function puntosDeLlegada(cantidad, origen) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const franjas = franjasLibres().filter((f) => f.fin - f.inicio >= 56);
  return Array.from({ length: cantidad }, (_, i) => {
    const x = w * (0.14 + (0.72 * i) / Math.max(1, cantidad - 1)) + azar(-20, 20);
    if (!franjas.length) {
      return { x: x < origen.x ? w * 0.08 : w * 0.92, y: azar(0.15, 0.85) * h };
    }
    const f = franjas[i % franjas.length];
    const margen = 28;
    return { x, y: azar(f.inicio + margen, Math.max(f.inicio + margen, f.fin - margen)), franja: f };
  });
}

// --- Medidas del contenido (caché) ------------------------------------------

let scrollY = window.scrollY;
let medidas = null; // { obstaculos: [[top, bottom]], tarjetas: Map<selector, caja[]> } en coords. de documento
let vigilando = false;

/** Mantiene scrollY al día e invalida las medidas cuando cambia el layout. */
function vigilarLayout() {
  if (vigilando) return;
  vigilando = true;
  const invalidar = () => { medidas = null; };
  window.addEventListener('scroll', () => { scrollY = window.scrollY; }, { passive: true });
  window.addEventListener('resize', invalidar);
  window.ScrollTrigger?.addEventListener('refresh', invalidar);
  const main = document.querySelector('main');
  if (main && 'ResizeObserver' in window) new ResizeObserver(invalidar).observe(main);
}

/** Caja del elemento en el documento, sin transforms (no le afecta el zoom del scroll). */
function cajaDocumento(el) {
  let top = 0;
  let left = 0;
  for (let n = el; n; n = n.offsetParent) {
    top += n.offsetTop;
    left += n.offsetLeft;
  }
  return { el, top, left, width: el.offsetWidth, height: el.offsetHeight };
}

function medir() {
  if (!medidas) {
    scrollY = window.scrollY;
    medidas = {
      obstaculos: [...document.querySelectorAll(SELECTOR_OBSTACULOS)]
        .map(cajaDocumento)
        .filter((c) => c.height > 2) // fuera: ocultos y títulos solo para lectores de pantalla
        .map((c) => [c.top, c.top + c.height])
        .sort((a, b) => a[0] - b[0]),
      tarjetas: new Map(),
    };
  }
  return medidas;
}

function tarjetasMedidas(selector) {
  const m = medir();
  if (!m.tarjetas.has(selector)) {
    // Solo las del contenido: la barra flotante también es .glass, pero es fija.
    const tarjetas = [...document.querySelectorAll(selector)].filter((t) => t.closest('main'));
    m.tarjetas.set(selector, tarjetas.map(cajaDocumento));
  }
  return m.tarjetas.get(selector);
}

/** Franjas horizontales sin contenido que se ven en pantalla ahora mismo. */
function franjasLibres() {
  const h = window.innerHeight;
  const ocupado = medir().obstaculos
    .map(([top, bottom]) => [top - scrollY, bottom - scrollY])
    .filter(([top, bottom]) => bottom > 0 && top < h)
    .map(([top, bottom]) => [Math.max(0, top), Math.min(h, bottom)]);

  const franjas = [];
  let cursor = 0;
  for (const [inicio, fin] of ocupado) {
    if (inicio > cursor) franjas.push({ inicio: cursor, fin: inicio });
    cursor = Math.max(cursor, fin);
  }
  if (cursor < h) franjas.push({ inicio: cursor, fin: h });
  return franjas;
}

/** Una sobrante: sale en `angulo`, se aleja desacelerando y se desvanece. */
function lanzarSobrante(gsap, capa, marcaSvg, origen, angulo) {
  const tam = azar(...TAMANO_SOBRANTE);
  const el = crearElemento(capa, marcaSvg, tam);
  const vuelo = el.firstElementChild;
  const rad = (angulo * Math.PI) / 180;
  const dir = { x: Math.cos(rad), y: Math.sin(rad) };
  const normal = { x: -dir.y, y: dir.x };
  const diagonal = Math.hypot(window.innerWidth, window.innerHeight);
  const lejos = diagonal * azar(0.35, 0.75); // algunas salen de pantalla, otras se apagan antes
  const curva = azar(-0.18, 0.18) * lejos;
  const punto = (d, c) => ({ x: origen.x + dir.x * d + normal.x * c, y: origen.y + dir.y * d + normal.y * c });
  const vida = azar(...VIDA_SOBRANTE);
  const opacidad = azar(...OPACIDAD);

  gsap.set(vuelo, {
    xPercent: -50, yPercent: -50, x: origen.x, y: origen.y,
    opacity: 0, scale: 0.5, rotation: limitar(dir.x * 35, -35, 35),
  });
  gsap.timeline({ onComplete: () => el.remove() })
    .to(vuelo, { opacity: opacidad, scale: 1, duration: 0.3, ease: 'power1.out' }, 0)
    .to(vuelo, {
      motionPath: { path: [origen, punto(lejos * 0.4, curva * 0.6), punto(lejos, curva)], curviness: 1.2 },
      duration: vida,
      ease: 'power2.out',
    }, 0)
    .to(vuelo, { opacity: 0, duration: vida * azar(0.45, 0.6), ease: 'power1.in' }, vida * azar(0.35, 0.5));
}

/** Movimiento reducido: mariposas quietas en esquinas, solo fundido. */
function colocarQuietas(capa, marcas, gsap, cantidad) {
  const lugares = [
    { x: 0.86, y: 0.12, rot: 14 },
    { x: 0.12, y: 0.82, rot: -10 },
    { x: 0.1, y: 0.2, rot: -16 },
    { x: 0.9, y: 0.74, rot: 8 },
  ].slice(0, cantidad);
  return lugares.map((lugar, i) => {
    const el = crearElemento(capa, marcas[i % marcas.length], 36);
    const vuelo = el.firstElementChild;
    gsap.set(vuelo, {
      xPercent: -50,
      yPercent: -50,
      x: () => window.innerWidth * lugar.x,
      y: () => window.innerHeight * lugar.y,
      rotation: lugar.rot,
    });
    gsap.to(vuelo, { opacity: 0.7, duration: 1.2, delay: 0.3 + i * 0.3 });
    return el;
  });
}

class Mariposa {
  constructor(capa, marcaSvg, { gsap, selectorPosar, ocupadas }) {
    this.gsap = gsap;
    this.selectorPosar = selectorPosar;
    this.ocupadas = ocupadas;
    this.tam = azar(...TAMANO);
    this.el = crearElemento(capa, marcaSvg, this.tam);
    this.vuelo = this.el.querySelector('.mariposa__vuelo');
    this.vaiven = this.el.querySelector('.mariposa__vaiven');
    this.opacidad = azar(...OPACIDAD);
    this.activa = false;
    this.inclinacion = 0;
    this.ancla = null; // scrollY al anclar: el recorrido sigue al contenido desde ahí
    this.desfase = 0;  // px que se ha corrido el contenido desde que se ancló

    gsap.set(this.vuelo, { xPercent: -50, yPercent: -50, x: -200, y: -200 });
    this.seguirAncla = this.seguirAncla.bind(this);
  }

  /**
   * Arranca el ciclo de paseos. `entrada` (opcional) es un primer recorrido
   * especial, p. ej. salir del estallido del sobre.
   */
  async iniciar(retraso = 0, entrada = null) {
    this.activa = true;
    this.oscilar();
    await this.esperar(retraso);
    if (entrada) {
      await entrada();
      this.gsap.set(this.vuelo, { opacity: 0 });
      if (this.activa) await this.esperar(azar(...PAUSA_FUERA));
    }

    while (this.activa) {
      await this.paseo();
      if (!this.activa) break;
      await this.esperar(azar(...PAUSA_FUERA));
    }
  }

  detener() {
    this.activa = false;
    this.soltarAncla();
    this.gsap.killTweensOf([this.vuelo, this.vaiven, this.el]);
    this.el.remove();
  }

  // --- Recorridos ----------------------------------------------------------

  /**
   * Sale disparada del sobre hasta `destino` (una franja libre) y, sin
   * detenerse, sigue planeando por esa franja hasta salir por el costado
   * hacia el que ya iba.
   */
  async entrarDesde(origen, destino) {
    const { gsap } = this;
    const w = window.innerWidth;
    const m = this.tam * 1.5;
    const haciaIzq = destino.x < origen.x;
    const medio = {
      x: origen.x + (destino.x - origen.x) * 0.45 + azar(-30, 30),
      y: origen.y + (destino.y - origen.y) * 0.45 + azar(-30, 30),
    };

    gsap.set(this.vuelo, { x: origen.x, y: origen.y, scale: 0.5, opacity: 0 });
    gsap.to(this.vuelo, { scale: 1, opacity: this.opacidad, duration: 0.4, ease: 'power1.out' });
    await this.volar([origen, medio, destino], { ease: 'power2.out', duracion: azar(1.3, 1.7), aparecer: false });

    const f = destino.franja;
    const y = () => (f ? azar(f.inicio + 24, Math.max(f.inicio + 24, f.fin - 24)) : destino.y + azar(-30, 30));
    const salida = { x: haciaIzq ? -m : w + m, y: y() };
    const paso = { x: (destino.x + salida.x) / 2, y: y() };
    await this.volar([destino, paso, salida], { ease: 'sine.in', aparecer: false, curviness: 1 });
  }

  /** Elige qué hacer: posarse, cruzar por un hueco o cruce libre. */
  async paseo() {
    const zonas = this.zonasLibres();
    const tarjeta = Math.random() < PROB_POSARSE ? this.buscarTarjeta(zonas) : null;
    const hueco = !tarjeta && Math.random() < PROB_HUECO ? this.elegirHueco(zonas) : null;

    if (tarjeta) {
      this.anclar();
      await this.posarseEn(tarjeta);
    } else if (hueco) {
      this.anclar();
      await this.cruzarHueco(hueco);
    } else {
      await this.cruzarLibre();
    }
    this.soltarAncla();
    this.gsap.set(this.vuelo, { opacity: 0 });
  }

  /** De un borde al opuesto por cualquier parte (pasa tras el vidrio). */
  async cruzarLibre() {
    const desde = this.puntoFuera();
    const hasta = this.puntoFuera(desde);
    await this.volar([desde, ...this.puntosIntermedios(desde, hasta, 2), hasta], { ease: 'none' });
  }

  /** Cruza de lado a lado dentro de una franja vacía entre tarjetas. */
  async cruzarHueco(hueco) {
    const w = window.innerWidth;
    const m = this.tam * 1.5;
    const centro = (hueco.inicio + hueco.fin) / 2;
    const amplitud = Math.max(0, (hueco.fin - hueco.inicio) / 2 - this.tam * 0.5);
    const y = () => centro + azar(-amplitud, amplitud);
    const deIzq = Math.random() < 0.5;
    const [x0, x1] = deIzq ? [-m, w + m] : [w + m, -m];

    const puntos = [{ x: x0, y: y() }];
    for (const t of [0.3, 0.65]) puntos.push({ x: x0 + (x1 - x0) * t, y: y() });
    puntos.push({ x: x1, y: y() });
    await this.volar(puntos, { ease: 'none', curviness: 1 });
  }

  /** Entra por el hueco sobre la tarjeta, se posa por fuera en su borde y se va. */
  async posarseEn(tarjeta) {
    this.ocupadas.add(tarjeta.el);
    const rect = { top: tarjeta.top - scrollY, left: tarjeta.left, width: tarjeta.width };
    const w = window.innerWidth;
    const m = this.tam * 1.5;
    const deDer = Math.random() < 0.5;
    // La caja de la mariposa queda entera encima del borde: se ve completa.
    const y = rect.top - this.tam * 0.5;
    const destino = {
      x: rect.left + rect.width * (deDer ? azar(0.62, 0.88) : azar(0.12, 0.38)),
      y,
    };
    const desde = { x: deDer ? w + m : -m, y: y - azar(0, this.tam * 0.3) };
    const medio = { x: (desde.x + destino.x) / 2, y: y - azar(0, this.tam * 0.25) };

    await this.volar([desde, medio, destino], { ease: 'sine.out', curviness: 1 });

    // Posada: deja de oscilar, se endereza y aletea despacio.
    this.el.classList.add('mariposa--posada');
    this.gsap.to(this.vaiven, { y: 0, duration: 0.4, overwrite: true });
    this.gsap.to(this.vuelo, { rotation: azar(-10, 10), duration: 0.6, ease: 'sine.out' });
    this.inclinacion = 0;
    await this.esperar(azar(...TIEMPO_POSADA));

    // Despega hacia el lado por el que llegó, por el mismo hueco.
    this.el.classList.remove('mariposa--posada');
    this.oscilar();
    const aqui = this.posicion();
    const salida = { x: deDer ? w + m : -m, y: aqui.y - azar(0, this.tam * 0.3) };
    await this.volar([aqui, { x: (aqui.x + salida.x) / 2, y: salida.y }, salida], {
      ease: 'sine.in',
      curviness: 1,
    });
    this.ocupadas.delete(tarjeta.el);
  }

  /** Recorre los puntos con MotionPath, inclinándose hacia donde avanza. */
  volar(puntos, { ease, curviness = 1.4, duracion = null, aparecer = true }) {
    const { gsap } = this;
    const largo = puntos.reduce(
      (suma, p, i) => (i ? suma + Math.hypot(p.x - puntos[i - 1].x, p.y - puntos[i - 1].y) : 0),
      0
    );
    duracion ??= largo / azar(...VELOCIDAD);
    let anterior = puntos[0];

    // Los paseos empiezan fuera de pantalla: aparece de golpe, sin animar opacity.
    gsap.set(this.vuelo, { x: puntos[0].x, y: puntos[0].y, ...(aparecer ? { opacity: this.opacidad } : {}) });

    return gsap.to(this.vuelo, {
      motionPath: { path: puntos, curviness },
      duration: duracion,
      ease,
      onUpdate: () => {
        const x = gsap.getProperty(this.vuelo, 'x');
        const y = gsap.getProperty(this.vuelo, 'y');
        const dx = x - anterior.x;
        const d = Math.hypot(dx, y - anterior.y);
        if (d > 0.01) {
          // Cabeza casi siempre hacia arriba; se ladea según el avance lateral.
          const objetivo = limitar((dx / d) * 35, -35, 35);
          this.inclinacion += (objetivo - this.inclinacion) * 0.06;
          gsap.set(this.vuelo, { rotation: this.inclinacion });
        }
        anterior = { x, y };
      },
    });
  }

  /** Vaivén vertical suave mientras vuela. */
  oscilar() {
    this.gsap.fromTo(
      this.vaiven,
      { y: -4 },
      { y: 4, duration: azar(0.7, 1.1), ease: 'sine.inOut', yoyo: true, repeat: -1, overwrite: true }
    );
  }

  esperar(segundos) {
    return new Promise((resolver) => this.gsap.delayedCall(segundos, resolver));
  }

  // --- Seguir el scroll del contenido --------------------------------------

  anclar() {
    this.ancla = scrollY;
    this.desfase = 0;
    this.gsap.ticker.add(this.seguirAncla);
  }

  /** Mueve .mariposa lo que se ha hecho scroll desde que se ancló (sin leer el layout). */
  seguirAncla() {
    if (this.ancla === null) return;
    const desfase = this.ancla - scrollY;
    if (desfase === this.desfase) return;
    this.desfase = desfase;
    this.gsap.set(this.el, { y: desfase });
  }

  /** Pasa la corrección acumulada al elemento de vuelo y la reinicia. */
  soltarAncla() {
    this.gsap.ticker.remove(this.seguirAncla);
    if (this.ancla === null) return;
    if (this.desfase) {
      this.gsap.set(this.el, { y: 0 });
      this.gsap.set(this.vuelo, { y: this.gsap.getProperty(this.vuelo, 'y') + this.desfase });
    }
    this.ancla = null;
    this.desfase = 0;
  }

  // --- Geometría -----------------------------------------------------------

  posicion() {
    return {
      x: this.gsap.getProperty(this.vuelo, 'x'),
      y: this.gsap.getProperty(this.vuelo, 'y'),
    };
  }

  /** Punto fuera de pantalla; si se da `opuestoA`, en el lado contrario. */
  puntoFuera(opuestoA) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const m = this.tam * 1.5;
    let lado;
    if (opuestoA) {
      lado = Math.random() < 0.8 ? (opuestoA.x < w / 2 ? 'der' : 'izq') : elegir(['arr', 'aba']);
    } else {
      lado = Math.random() < 0.8 ? elegir(['izq', 'der']) : elegir(['arr', 'aba']);
    }
    switch (lado) {
      case 'izq': return { x: -m, y: azar(0.1, 0.9) * h };
      case 'der': return { x: w + m, y: azar(0.1, 0.9) * h };
      case 'arr': return { x: azar(0.15, 0.85) * w, y: -m };
      default:    return { x: azar(0.15, 0.85) * w, y: h + m };
    }
  }

  /** Puntos al azar entre `a` y `b`, desviados para que la curva ondule. */
  puntosIntermedios(a, b, cantidad) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    return Array.from({ length: cantidad }, (_, i) => {
      const t = (i + 1) / (cantidad + 1);
      return {
        x: limitar(a.x + (b.x - a.x) * t + azar(-0.2, 0.2) * w, 0.08 * w, 0.92 * w),
        y: limitar(a.y + (b.y - a.y) * t + azar(-0.25, 0.25) * h, 0.08 * h, 0.92 * h),
      };
    });
  }

  /** Franjas horizontales sin contenido que se ven en pantalla ahora mismo. */
  zonasLibres() {
    return { huecos: franjasLibres() };
  }

  /** Un hueco donde la mariposa quepa entera; prefiere los más altos. */
  elegirHueco({ huecos }) {
    const validos = huecos.filter((g) => g.fin - g.inicio >= this.tam * 1.1);
    if (!validos.length) return null;
    validos.sort((a, b) => (b.fin - b.inicio) - (a.fin - a.inicio));
    return elegir(validos.slice(0, 3));
  }

  /** Tarjeta libre, con el borde superior a la vista y espacio vacío encima. */
  buscarTarjeta({ huecos }) {
    const h = window.innerHeight;
    const candidatas = tarjetasMedidas(this.selectorPosar).filter((t) => {
      if (this.ocupadas.has(t.el)) return false;
      const top = t.top - scrollY;
      if (t.width < 120 || top < h * 0.15 || top > h * 0.8) return false;
      return huecos.some((g) => Math.abs(g.fin - top) < 2 && g.fin - g.inicio >= this.tam);
    });
    return candidatas.length ? elegir(candidatas) : null;
  }
}
