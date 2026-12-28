/**
 * contador.js — cuenta regresiva a la misa (el botón "Agregar a mi
 * calendario" de la sección lo monta calendario.js).
 *
 * Estados (data-estado en #contador; componentes.css muestra lo de cada uno):
 *   antes     hasta la medianoche del día (hora del evento): días/h/min/s.
 *   hoy       el día, antes de la misa: "¡Hoy es el día!" + h/min/s.
 *   en-curso  de la misa a evento.fin: mensaje + botón del itinerario.
 *   despues   agradecimiento.
 * Todo con timestamps absolutos (tiempo.js), así que da igual la zona
 * horaria del dispositivo; respeta ?now= para probar los estados.
 *
 * Tic alineado al segundo con setTimeout (no setInterval, que se desfasa).
 * Con la pestaña oculta no hay tics; al volver se pinta el valor actual de
 * golpe, sin animar los segundos perdidos.
 *
 * Cifras: cada dígito en su propia ranura de ancho fijo; al cambiar, la
 * vieja baja y la nueva entra desde arriba. Solo transform (Web Animations),
 * recortado por overflow: nada de opacity ni filter cerca del vidrio.
 * prefers-reduced-motion: cambian sin animación.
 */
import { crearReloj, inicioDelDia } from './tiempo.js';

const DUR_CIFRA = 500;
const EASE_CIFRA = 'cubic-bezier(0.22, 1, 0.36, 1)';  // --ease-suave
const NOMBRES = {
  dias: ['día', 'días'],
  horas: ['hora', 'horas'],
  minutos: ['minuto', 'minutos'],
  segundos: ['segundo', 'segundos'],
};

export function iniciarContador(config) {
  const seccion = document.getElementById('contador');
  if (!seccion) return;

  const ahora = crearReloj(config);
  const misa = config.itinerario.find((e) => e.id === 'misa') ?? config.itinerario[0];
  const objetivo = Date.parse(misa.inicio);
  const diaDelEvento = inicioDelDia(misa.inicio, config);
  const fin = Date.parse(config.evento.fin);
  const textos = config.contador;
  const titulo = seccion.querySelector('.contador__titulo');
  const cajas = [...seccion.querySelectorAll('[data-unidad]')].map(crearCaja);
  const reducido = window.matchMedia('(prefers-reduced-motion: reduce)');

  seccion.hidden = false;

  let estado = null;
  let temporizador = 0;

  function pintar(animar) {
    const t = ahora();
    const nuevo = t < diaDelEvento ? 'antes' : t < objetivo ? 'hoy' : t < fin ? 'en-curso' : 'despues';
    if (nuevo !== estado) {
      const habia = estado;
      estado = nuevo;
      seccion.dataset.estado = nuevo;
      titulo.textContent = {
        antes: textos.titulo, hoy: textos.hoy, 'en-curso': textos.enCurso, despues: textos.despues,
      }[nuevo];
      animar = false;
      // Cambió el alto de la sección: volver a medir el scroll.
      if (habia) window.ScrollTrigger?.refresh();
    }
    if (nuevo !== 'antes' && nuevo !== 'hoy') return;

    const s = Math.ceil((objetivo - t) / 1000);  // 0.4 s restantes se ven como 1
    const valores = {
      dias: Math.floor(s / 86400),
      horas: Math.floor((s % 86400) / 3600),
      minutos: Math.floor((s % 3600) / 60),
      segundos: s % 60,
    };
    const conMovimiento = animar && !reducido.matches;
    cajas.forEach((caja) => caja.poner(valores[caja.unidad], conMovimiento));
  }

  /** Siguiente tic justo después del cambio de segundo de la cuenta. */
  function programar() {
    clearTimeout(temporizador);
    if (document.hidden || estado === 'despues') return;
    const resto = ((objetivo - ahora()) % 1000 + 1000) % 1000;
    temporizador = setTimeout(() => {
      pintar(true);
      programar();
    }, (resto || 1000) + 15);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(temporizador);
    } else {
      pintar(false);
      programar();
    }
  });

  pintar(false);
  programar();
}

/** Una cajita: sus ranuras de dígitos y el texto para lectores de pantalla. */
function crearCaja(el) {
  const unidad = el.dataset.unidad;
  const contenedor = el.querySelector('.contador__cifras');
  const oculto = el.querySelector('.visualmente-oculto');
  let ranuras = [];
  let actual = null;

  return {
    unidad,
    poner(valor, animar) {
      if (valor === actual) return;
      actual = valor;
      const texto = String(valor).padStart(2, '0');
      if (texto.length !== ranuras.length) {
        // Solo pasa al cruzar 100 días: se rehace sin animar.
        ranuras = [...texto].map(crearRanura);
        contenedor.replaceChildren(...ranuras.map((r) => r.el));
        animar = false;
      }
      [...texto].forEach((cifra, i) => ranuras[i].poner(cifra, animar));
      oculto.textContent = `${valor} ${NOMBRES[unidad][valor === 1 ? 0 : 1]}`;
    },
  };
}

function crearRanura() {
  const el = document.createElement('span');
  el.className = 'contador__ranura';
  let cifra = null;
  let valor = null;

  const nuevaCifra = (texto) => {
    const span = document.createElement('span');
    span.className = 'contador__cifra';
    span.textContent = texto;
    return span;
  };

  return {
    el,
    poner(texto, animar) {
      if (texto === valor) return;
      valor = texto;
      const vieja = cifra;
      cifra = nuevaCifra(texto);
      if (!animar || !vieja || !cifra.animate) {
        el.replaceChildren(cifra);
        return;
      }
      el.replaceChildren(vieja, cifra);  // descarta restos de un cambio anterior
      const opciones = { duration: DUR_CIFRA, easing: EASE_CIFRA };
      vieja.animate(
        [{ transform: 'translateY(0)' }, { transform: 'translateY(100%)' }],
        { ...opciones, fill: 'forwards' },
      ).onfinish = () => vieja.remove();
      cifra.animate([{ transform: 'translateY(-100%)' }, { transform: 'translateY(0)' }], opciones);
    },
  };
}
