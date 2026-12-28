/**
 * sobre.js — pantalla del sobre de apertura.
 *
 * Mientras está cerrado: el <html> tiene .sobre-cerrado (lo pone el <script>
 * del <head>), así que el scroll está bloqueado y <main> oculto e inerte.
 *
 * Al tocar (GSAP timeline, ~2.4 s):
 *   0.00  el sello se parte en dos y cae desvaneciéndose
 *   0.30  la solapa gira en 3D (rotateX) y queda detrás de la tarjeta
 *   0.80  la tarjeta sale hacia arriba; estallan mariposas del sobre (alEstallar)
 *   1.30  la tarjeta crece hasta llenar la pantalla; el sobre se va
 *   1.85  la tarjeta se funde en el hero, que aparece en su lugar
 * Con prefers-reduced-motion: solo fundidos (~1 s), sin 3D, zoom ni vuelo.
 *
 * La música debe arrancar dentro del mismo clic (política de autoplay), por
 * eso `alAbrir` se llama de forma síncrona en el manejador.
 */

const RUTA_SELLO = 'assets/svg/sello.svg';

/**
 * @param {object} config
 * @param {object} [eventos]
 * @param {Function} [eventos.alAbrir]     en el mismo clic (arrancar música)
 * @param {Function} [eventos.alEstallar]  ({x, y}) punto del que salen las mariposas
 * @param {Function} [eventos.alTerminar]  cuando el hero ya está a la vista
 */
export function iniciarSobre(config, { alAbrir = () => {}, alEstallar = () => {}, alTerminar = () => {} } = {}) {
  const sobre = document.getElementById('sobre');
  const boton = document.getElementById('sobre-boton');
  const raiz = document.documentElement;
  const main = document.querySelector('main');

  if (!sobre || !boton || !raiz.classList.contains('sobre-cerrado')) {
    alTerminar();
    return;
  }

  const { nombre, iniciales } = config.quinceanera;
  // Nombre accesible = texto visible + complemento oculto (sin aria-label,
  // que no coincidiría con lo que se ve: "Mis XV años … Toca para abrir").
  const complemento = boton.querySelector('.sobre__toca .visualmente-oculto');
  if (complemento) complemento.textContent = ` la invitación de ${nombre}`;
  if (main) main.inert = true;
  insertarSello(sobre.querySelector('.sobre__sello'), iniciales);

  let abierto = false;
  boton.addEventListener('click', () => {
    if (abierto) return;
    abierto = true;
    alAbrir();

    const gsap = window.gsap;
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const terminar = () => {
      raiz.classList.remove('sobre-cerrado', 'sobre-abriendo');
      sobre.remove();
      if (main) main.inert = false;
      document.getElementById('hero-nombre')?.focus({ preventScroll: true });
      alTerminar();
    };

    sobre.classList.add('sobre--abriendo');
    if (!gsap) terminar();
    else if (reducido) abrirConFundido(gsap, sobre, terminar);
    else abrirAnimado(gsap, sobre, terminar, alEstallar);
  });
}

/** Inserta sello.svg y escribe las iniciales. Si falla, queda solo la cera. */
async function insertarSello(contenedor, iniciales) {
  if (!contenedor) return;
  try {
    const respuesta = await fetch(RUTA_SELLO);
    if (!respuesta.ok) return;
    contenedor.innerHTML = await respuesta.text();
    const texto = contenedor.querySelector('#sello-inicial');
    if (texto) texto.textContent = iniciales;
  } catch {
    // sin sello el sobre sigue funcionando
  }
}

function heroTarjeta() {
  return document.querySelector('#hero .hero__tarjeta');
}

function abrirAnimado(gsap, sobre, terminar, alEstallar) {
  const $ = (sel) => sobre.querySelector(sel);
  const envoltura = $('.sobre__envoltura');
  const tarjeta = $('.sobre__tarjeta');
  const solapa = $('.sobre__solapa');
  const hero = heroTarjeta();

  const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, onComplete: terminar });

  // 1. El sello se parte y cae.
  tl.to($('.sello__mitad--izq'), { x: -12, y: 14, rotation: -22, opacity: 0, duration: 0.45, ease: 'power2.in' }, 0)
    .to($('.sello__mitad--der'), { x: 12, y: 16, rotation: 18, opacity: 0, duration: 0.45, ease: 'power2.in' }, 0)
    .to([$('.sobre__etiqueta'), $('.sobre__toca')], { opacity: 0, duration: 0.3 }, 0);

  // 2. La solapa gira; a la mitad muestra su cara interior y pasa detrás de la tarjeta.
  tl.to(solapa, { rotationX: 180, duration: 0.55 }, 0.3)
    .call(() => solapa.classList.add('sobre__solapa--abierta'), null, 0.575)
    .set(solapa, { zIndex: 1 }, 0.575);

  // 3. La tarjeta sale del sobre; estallan las mariposas desde su boca.
  tl.to(tarjeta, { yPercent: -62, duration: 0.55, ease: 'power2.out' }, 0.8)
    .call(() => {
      const r = envoltura.getBoundingClientRect();
      alEstallar({ x: r.left + r.width / 2, y: r.top + r.height * 0.3 });
    }, null, 0.95);

  // 4. Zoom: la tarjeta crece desde donde quedó hasta cubrir la pantalla.
  //    Los valores se miden al empezar este paso (funciones).
  const medida = () => tarjeta.getBoundingClientRect();
  tl.set(tarjeta, { zIndex: 10 }, 1.3)
    .to(tarjeta, {
      x: () => window.innerWidth / 2 - (medida().left + medida().width / 2),
      y: () => `+=${window.innerHeight / 2 - (medida().top + medida().height / 2)}`,
      scale: () => Math.max(window.innerWidth / medida().width, window.innerHeight / medida().height) * 1.15,
      duration: 0.55,
      ease: 'power2.in',
    }, 1.3)
    .to([$('.sobre__fondo'), $('.sobre__bolsillo'), $('.sobre__destinatario'), solapa],
      { y: 40, opacity: 0, duration: 0.45, ease: 'power2.in' }, 1.3)
    .to(tarjeta.children, { opacity: 0, duration: 0.3 }, 1.4);

  // 5. La tarjeta (ya pantalla completa) se funde y aparece el hero.
  tl.call(() => document.documentElement.classList.add('sobre-abriendo'), null, 1.85);
  if (hero) tl.fromTo(hero, { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.55, ease: 'power2.out', clearProps: 'transform,opacity' }, 1.9);
  tl.to(tarjeta, { opacity: 0, duration: 0.5, ease: 'power1.out' }, 1.9);
}

function abrirConFundido(gsap, sobre, terminar) {
  const hero = heroTarjeta();
  const tl = gsap.timeline({ onComplete: terminar });
  tl.to(sobre, { opacity: 0, duration: 0.6, ease: 'power1.out' }, 0)
    .call(() => document.documentElement.classList.add('sobre-abriendo'), null, 0.3);
  if (hero) tl.fromTo(hero, { opacity: 0 }, { opacity: 1, duration: 0.6, clearProps: 'opacity' }, 0.3);
}
