/**
 * scroll.js — animaciones ligadas al scroll (GSAP + ScrollTrigger con scrub)
 * y barra de accesos rápidos.
 *
 * Bloques [data-revelar] (ver index.html). SOLO zoom (transform):
 *   entrada  su primer hijo pasa de scale 0.92 a 1 mientras el borde superior
 *            del bloque sube del fondo de la pantalla al 65 %.
 *   salida   el bloque crece de 1 a 1.04 mientras su borde inferior sube del
 *            30 % de la pantalla al borde superior.
 *   [data-revelar="salida"] (hero): solo salida.
 * Entrada y salida van en elementos distintos (hijo / bloque) para que nunca
 * se pisen. Con scrub, subir recorre exactamente lo mismo al revés.
 *
 * Rendimiento (el vidrio usa backdrop-filter, que la GPU recalcula cada vez
 * que cambia lo que hay detrás o la caja de la tarjeta):
 * - Nada de opacity ni filter en los bloques: en un ancestro del vidrio
 *   obligan a pintar la tarjeta en una superficie aparte cada cuadro.
 * - will-change: transform solo mientras el bloque está en su tramo animado.
 * - Parallax del fondo solo en pantallas ≥ 768 px.
 * prefers-reduced-motion: sin zoom ni parallax.
 */

const SCRUB = 0.6;          // s de suavizado al seguir el scroll
const ESCALA_ENTRADA = 0.92;
const ESCALA_SALIDA = 1.04;
const PARALLAX = { lenta: 0.08, rapida: 0.18 }; // fracción del alto de pantalla en todo el recorrido

/**
 * @returns {{ activarBarra: Function }} llamar cuando el sobre ya se abrió.
 */
export function iniciarScroll(config) {
  const barra = prepararBarra();
  iniciarEnlacesInternos();

  const { gsap, ScrollTrigger } = window;
  if (gsap && ScrollTrigger) {
    gsap.matchMedia().add({
      animado: '(prefers-reduced-motion: no-preference)',
      parallax: '(prefers-reduced-motion: no-preference) and (min-width: 768px)',
    }, ({ conditions }) => {
      if (conditions.animado) {
        animarBloques(gsap);
        ocultarIndicador(gsap);
      }
      if (conditions.parallax) parallaxFondo(gsap);
    });

    // Las tipografías cambian la altura de los bloques: volver a medir.
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
  }
  // Sin GSAP todo queda visible y quieto.

  return { activarBarra: barra.activar };
}

/** Entrada y salida de cada bloque (solo scale). */
function animarBloques(gsap) {
  gsap.utils.toArray('[data-revelar]').forEach((bloque) => {
    const interior = bloque.firstElementChild;
    if (interior && bloque.dataset.revelar !== 'salida') {
      gsap.fromTo(interior, { scale: ESCALA_ENTRADA }, {
        scale: 1,
        ease: 'power1.out',
        scrollTrigger: {
          trigger: bloque,
          start: 'top bottom',
          end: 'clamp(top 65%)',
          scrub: SCRUB,
          onToggle: (st) => capaTemporal(gsap, interior, st.isActive),
        },
      });
    }

    gsap.to(bloque, {
      scale: ESCALA_SALIDA,
      ease: 'power1.in',
      scrollTrigger: {
        trigger: bloque,
        start: 'clamp(bottom 30%)',
        end: 'bottom top',
        scrub: SCRUB,
        onToggle: (st) => capaTemporal(gsap, bloque, st.isActive),
      },
    });
  });
}

/**
 * will-change solo mientras el tramo está activo. Al salir se quita cuando
 * termina el suavizado del scrub (y solo si no volvió a activarse).
 */
const quitasPendientes = new WeakMap();

function capaTemporal(gsap, el, activa) {
  quitasPendientes.get(el)?.kill();
  if (activa) {
    el.style.willChange = 'transform';
  } else {
    quitasPendientes.set(el, gsap.delayedCall(SCRUB + 0.1, () => { el.style.willChange = ''; }));
  }
}

/** "Desliza" se desvanece en cuanto empieza el scroll (no tiene vidrio). */
function ocultarIndicador(gsap) {
  const indicador = document.querySelector('.hero__deslizar');
  if (!indicador) return;
  gsap.to(indicador, {
    opacity: 0,
    ease: 'none',
    scrollTrigger: { start: 0, end: () => window.innerHeight * 0.15, scrub: true },
  });
}

/** Cada capa del fondo sube una fracción de la pantalla durante todo el scroll. */
function parallaxFondo(gsap) {
  document.querySelectorAll('.fondo__capa').forEach((capa) => {
    const fraccion = PARALLAX[capa.dataset.velocidad] ?? PARALLAX.lenta;
    gsap.to(capa, {
      y: () => -window.innerHeight * fraccion,
      ease: 'none',
      scrollTrigger: { start: 0, end: 'max', scrub: true, invalidateOnRefresh: true },
    });
  });
}

/**
 * Barra de accesos: oculta e inerte (sin foco, clics ni lectores de
 * pantalla) hasta que el sobre termina de abrirse; desde ahí aparece cuando
 * el hero deja el 30 % superior de la pantalla.
 */
function prepararBarra() {
  const nav = document.getElementById('barra');
  const raiz = document.documentElement;
  const mostrar = (visible) => {
    raiz.classList.toggle('barra-visible', visible);
    if (!nav) return;
    nav.inert = !visible;
    if (visible) nav.removeAttribute('aria-hidden');
    else nav.setAttribute('aria-hidden', 'true');
  };
  mostrar(false);

  let activa = false;
  return {
    activar() {
      if (activa) return;
      activa = true;
      const hero = document.getElementById('hero');
      if (!hero || !('IntersectionObserver' in window)) {
        mostrar(true);
        return;
      }
      new IntersectionObserver(([entrada]) => mostrar(!entrada.isIntersecting), {
        rootMargin: '0px 0px -70% 0px',
      }).observe(hero);
    },
  };
}

/**
 * Enlaces "#seccion" de la barra: scroll suave (sin CSS scroll-behavior, que
 * interfiere con ScrollTrigger) y foco en la sección destino.
 */
function iniciarEnlacesInternos() {
  document.querySelectorAll('.barra a[href^="#"]').forEach((enlace) => {
    enlace.addEventListener('click', (e) => {
      const destino = document.querySelector(enlace.getAttribute('href'));
      if (!destino) return;
      e.preventDefault();
      const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      destino.scrollIntoView({ behavior: reducido ? 'auto' : 'smooth', block: 'start' });
      destino.focus({ preventScroll: true });
    });
  });
}
