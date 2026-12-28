/**
 * itinerario.js — panel del itinerario en vivo (bottom sheet en móvil,
 * modal en escritorio). Lo abre cualquier [data-accion="itinerario"].
 *
 * Estado de cada momento (calcularEstados, función pura con pruebas en
 * _dev/tests/itinerario.test.html):
 *   sin-estado  antes del día del evento: todo expandido.
 *   completado  colapsado, en lila oscuro y con palomita.
 *   en-curso    desde su inicio hasta que empieza el siguiente (el último,
 *               hasta evento.fin): expandido y resaltado.
 *   siguiente   expandido, con "Faltan 1:30 h para la comida".
 *   proximo     compacto: solo título y hora.
 *
 * Colapsar/expandir anima height con GSAP (permitido aquí: son pocos
 * elementos y solo cuando cambia un estado con el panel abierto). El panel
 * entra y sale con transform. Sin opacity ni filter sobre el vidrio.
 * Se actualiza cada segundo solo mientras está abierto y la pestaña se ve.
 * Cierra con el botón, Escape, tocando fuera o deslizando hacia abajo.
 */
import { crearReloj, inicioDelDia } from './tiempo.js';
import { formatoHora } from './formato.js';
import { iconoSvg } from './iconos.js';

const EXPANDIDOS = new Set(['sin-estado', 'en-curso', 'siguiente']);
const DUR_PLEGAR = 0.45;
const UMBRAL_DESLIZAR = 90;  // px hacia abajo para cerrar (o un gesto rápido)

/* --- Lógica pura --------------------------------------------------------- */

/**
 * @param {{id: string, inicio: number}[]} momentos  ordenados por inicio (ms)
 * @param {number} ahora                            ms
 * @param {{inicioDia: number, fin: number}} limites medianoche del día y fin del evento (ms)
 * @returns {{id: string, estado: string, faltan?: number}[]}
 */
export function calcularEstados(momentos, ahora, { inicioDia, fin }) {
  if (ahora < inicioDia) return momentos.map(({ id }) => ({ id, estado: 'sin-estado' }));
  let actual = -1;  // último que ya empezó
  momentos.forEach((m, i) => { if (m.inicio <= ahora) actual = i; });
  const terminado = ahora >= fin;
  return momentos.map(({ id, inicio }, i) => {
    if (terminado || i < actual) return { id, estado: 'completado' };
    if (i === actual) return { id, estado: 'en-curso' };
    if (i === actual + 1) return { id, estado: 'siguiente', faltan: inicio - ahora };
    return { id, estado: 'proximo' };
  });
}

/**
 * Tiempo restante: "2:00 h" (≥ 1 h), "30 min", y "9:59" en los últimos
 * 10 minutos. Se redondea hacia arriba: con 29:30 restantes aún "faltan 30".
 */
export function formatoFalta(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const dos = (n) => String(n).padStart(2, '0');
  if (s <= 600) return `${Math.floor(s / 60)}:${dos(s % 60)}`;
  const min = Math.ceil(s / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}:${dos(min % 60)} h`;
}

/* --- Panel ---------------------------------------------------------------- */

export function iniciarItinerario(config) {
  const dialogo = document.getElementById('itinerario');
  if (!dialogo) return;

  // Sin <dialog> (iOS < 15.4): los botones llevan a la sección de eventos.
  if (typeof dialogo.showModal !== 'function') {
    alPedirlo(() => document.getElementById('eventos')?.scrollIntoView({ block: 'start' }));
    return;
  }

  const panel = dialogo.querySelector('.itinerario__panel');
  const lista = dialogo.querySelector('.itinerario__lista');
  const titulo = dialogo.querySelector('#itinerario-titulo');
  const raiz = document.documentElement;
  const gsap = window.gsap;
  const reducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  const animado = () => Boolean(gsap) && !reducido.matches;

  const ahora = crearReloj(config);
  const momentos = config.itinerario
    .map((m) => ({ ...m, ms: Date.parse(m.inicio) }))
    .sort((a, b) => a.ms - b.ms);
  const limites = {
    inicioDia: inicioDelDia(momentos[0].inicio, config),
    fin: Date.parse(config.evento.fin),
  };
  const filas = momentos.map((m) => crearFila(m, config, gsap));
  lista.replaceChildren(...filas.map((f) => f.el));

  let temporizador = 0;
  let abridor = null;
  let cerrando = false;

  function pintar(animar) {
    const estados = calcularEstados(
      momentos.map((m) => ({ id: m.id, inicio: m.ms })), ahora(), limites,
    );
    estados.forEach((e, i) => filas[i].poner(e, animar && animado()));
  }

  function programar() {
    clearTimeout(temporizador);
    if (!dialogo.open || document.hidden) return;
    temporizador = setTimeout(() => {
      pintar(true);
      programar();
    }, 1000 - (ahora() % 1000) + 15);
  }

  function abrir(boton) {
    if (dialogo.open) return;
    abridor = boton;
    pintar(false);
    dialogo.showModal();
    raiz.classList.add('itinerario-abierto');
    titulo.focus({ preventScroll: true });
    // Que se vea lo que importa ahora: el momento en curso o el siguiente.
    const foco = lista.querySelector('[data-estado="en-curso"], [data-estado="siguiente"]');
    lista.scrollTop = foco ? foco.offsetTop - 8 : 0;
    if (animado()) {
      gsap.fromTo(panel, { y: () => fueraDePantalla(0) }, { y: 0, duration: 0.55, ease: 'power3.out' });
    }
    programar();
  }

  function cerrar() {
    if (!dialogo.open || cerrando) return;
    cerrando = true;
    clearTimeout(temporizador);
    dialogo.classList.add('itinerario--cerrando');
    const terminar = () => {
      dialogo.close();
      dialogo.classList.remove('itinerario--cerrando');
      if (gsap) gsap.set(panel, { clearProps: 'transform' });
      raiz.classList.remove('itinerario-abierto');
      cerrando = false;
      abridor?.focus({ preventScroll: true });
    };
    if (!animado()) return terminar();
    gsap.to(panel, {
      y: fueraDePantalla(gsap.getProperty(panel, 'y')),
      duration: 0.35,
      ease: 'power2.in',
      onComplete: terminar,
    });
  }

  /** y que deja el panel justo debajo del borde inferior de la pantalla. */
  function fueraDePantalla(yActual) {
    return yActual + window.innerHeight - panel.getBoundingClientRect().top;
  }

  alPedirlo(abrir);
  dialogo.querySelector('.itinerario__cerrar').addEventListener('click', cerrar);
  // Escape: cierre animado en vez del cierre seco del <dialog>.
  dialogo.addEventListener('cancel', (e) => {
    e.preventDefault();
    cerrar();
  });
  // El <dialog> ocupa la pantalla: un clic fuera del panel cae en él.
  dialogo.addEventListener('click', (e) => {
    if (e.target === dialogo) cerrar();
  });
  document.addEventListener('visibilitychange', () => {
    if (!dialogo.open) return;
    if (document.hidden) {
      clearTimeout(temporizador);
    } else {
      pintar(false);
      programar();
    }
  });
  if (gsap) deslizarParaCerrar(panel, lista, gsap, cerrar);
}

/** Clic en cualquier [data-accion="itinerario"] (también los que se creen después). */
function alPedirlo(accion) {
  document.addEventListener('click', (e) => {
    const boton = e.target.closest('[data-accion="itinerario"]');
    if (boton) accion(boton);
  });
}

/**
 * Arrastrar hacia abajo: desde la cabecera siempre, desde la lista solo si
 * ya está arriba del todo (si no, es scroll normal de la lista).
 */
function deslizarParaCerrar(panel, lista, gsap, cerrar) {
  let inicioY = 0;
  let inicioT = 0;
  let arrastre = 0;
  let activo = false;

  panel.addEventListener('touchstart', (e) => {
    const enCabecera = Boolean(e.target.closest('.itinerario__cabecera'));
    activo = enCabecera || lista.scrollTop <= 0;
    inicioY = e.touches[0].clientY;
    inicioT = performance.now();
    arrastre = 0;
  }, { passive: true });

  panel.addEventListener('touchmove', (e) => {
    if (!activo) return;
    const dy = e.touches[0].clientY - inicioY;
    if (arrastre === 0 && dy < 0) {  // empezó hacia arriba: es scroll
      activo = false;
      return;
    }
    e.preventDefault();
    arrastre = Math.max(0, dy);
    gsap.set(panel, { y: arrastre });
  }, { passive: false });

  const soltar = () => {
    if (!activo || arrastre === 0) return;
    activo = false;
    const velocidad = arrastre / (performance.now() - inicioT);  // px/ms
    if (arrastre > UMBRAL_DESLIZAR || velocidad > 0.6) cerrar();
    else gsap.to(panel, { y: 0, duration: 0.3, ease: 'power2.out' });
  };
  panel.addEventListener('touchend', soltar);
  panel.addEventListener('touchcancel', soltar);
}

/* --- Filas ----------------------------------------------------------------- */

function crearFila(m, config, gsap) {
  const el = document.createElement('li');
  el.className = 'momento';
  el.innerHTML = `
    <span class="momento__punto" aria-hidden="true">${iconoSvg('hecho')}</span>
    <div class="momento__contenido">
      <div class="momento__cabeza">
        <span class="icono momento__icono">${iconoSvg(m.icono)}</span>
        <h3 class="momento__titulo"><span></span><span class="visualmente-oculto"></span></h3>
        <time class="momento__hora"></time>
      </div>
      <div class="momento__detalle">
        <div class="momento__detalle-interior">
          <span class="momento__en-curso">En curso</span>
          <p class="momento__falta"></p>
          <p class="momento__lugar"></p>
        </div>
      </div>
    </div>`;
  const [nombre, estadoOculto] = el.querySelectorAll('.momento__titulo span');
  nombre.textContent = m.titulo;
  const hora = el.querySelector('.momento__hora');
  hora.dateTime = m.inicio;
  hora.textContent = formatoHora(m.inicio, config.zonaHoraria);
  el.querySelector('.momento__lugar').textContent = m.lugar ?? '';
  const interior = el.querySelector('.momento__detalle-interior');
  if (m.mapsUrl) interior.append(botonUbicacion(m));
  const detalle = el.querySelector('.momento__detalle');
  const falta = el.querySelector('.momento__falta');

  let estado = null;
  let expandido = null;
  return {
    el,
    poner({ estado: nuevo, faltan }, animar) {
      if (nuevo === 'siguiente') {
        falta.textContent = `Faltan ${formatoFalta(faltan)}${m.para ? ` para ${m.para}` : ''}`;
      }
      if (nuevo === estado) return;
      estado = nuevo;
      el.dataset.estado = nuevo;
      estadoOculto.textContent = nuevo === 'completado' ? ', terminado' : '';
      const abrir = EXPANDIDOS.has(nuevo);
      if (abrir !== expandido) {
        // La primera vez (expandido === null) nunca se anima.
        plegar(detalle, abrir, animar && expandido !== null, gsap);
        expandido = abrir;
      }
    },
  };
}

function botonUbicacion(m) {
  const a = document.createElement('a');
  a.className = 'glass glass--boton momento__ubicacion';
  a.href = m.mapsUrl;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.innerHTML = `<span class="icono">${iconoSvg('ubicacion')}</span>Ver ubicación`;
  const oculto = document.createElement('span');
  oculto.className = 'visualmente-oculto';
  oculto.textContent = `: ${m.titulo} (se abre en otra pestaña)`;
  a.append(oculto);
  return a;
}

/** Abre o cierra el detalle animando su alto (overflow: hidden en el CSS). */
function plegar(detalle, abrir, animar, gsap) {
  if (gsap) gsap.killTweensOf(detalle);
  if (!animar) {
    detalle.hidden = !abrir;
    detalle.style.height = '';
    return;
  }
  if (abrir) {
    detalle.hidden = false;
    gsap.fromTo(detalle, { height: 0 }, {
      height: 'auto', duration: DUR_PLEGAR, ease: 'power2.inOut', clearProps: 'height',
    });
  } else {
    gsap.to(detalle, {
      height: 0,
      duration: DUR_PLEGAR,
      ease: 'power2.inOut',
      onComplete: () => {
        detalle.hidden = true;
        gsap.set(detalle, { clearProps: 'height' });
      },
    });
  }
}
