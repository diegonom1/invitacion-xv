/**
 * rsvp.js — formulario de confirmación de asistencia (→ api/rsvp.php).
 *
 * Cada invitado confirma solo por sí mismo: nombre, apellido y un mensaje
 * opcional. La tarjeta #confirmar tiene tres vistas (data-vista):
 *   formulario  campos con validación en vivo.
 *   cerrado     pasó rsvp.fechaLimite (o la API respondió 410).
 *   gracias     después de confirmar, o al volver si este dispositivo ya
 *               confirmó (localStorage 'xv-rsvp'); "Confirmar a otra persona"
 *               regresa al formulario vacío.
 *
 * Validación: la misma regla que el servidor (letras con acentos, espacios
 * y guion; 2–60). Los errores aparecen al salir del campo o al enviar, y
 * desde ahí se corrigen en vivo. Los de la API (422) se muestran en su campo.
 * Errores de red o del servidor: aviso con "Reintentar"; lo escrito no se
 * borra. 429 y 410 muestran el mensaje de la API sin reintentar.
 *
 * Al confirmar, la tarjeta cambia a la vista de gracias (entra con scale,
 * solo transform) y salen mariposas volando (mariposas.js → revolotear).
 * Con movimiento reducido: sin animación ni mariposas.
 */
import { crearReloj } from './tiempo.js';
import { formatoFechaLarga } from './formato.js';
import { revolotear } from './mariposas.js';

const CLAVE_GUARDADO = 'xv-rsvp';
const TIEMPO_MAX = 15000;  // ms antes de dar la red por caída
const NOMBRE_VALIDO = /^[\p{L}\p{M}]+(?:[ -][\p{L}\p{M}]+)*$/u;  // igual que validacion.php
const NOMBRE_LARGO = [2, 60];
const MENSAJE_MAX = 300;
const CAMPOS = ['nombre', 'apellido', 'mensaje'];

export function iniciarRsvp(config) {
  const tarjeta = document.querySelector('.confirmar');
  const form = document.getElementById('rsvp');
  if (!tarjeta || !form) return;

  const textos = config.rsvp;
  const ahora = crearReloj(config);
  const limite = Date.parse(textos.fechaLimite);
  const reducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const control = (nombre) => form.elements[nombre];
  const aviso = form.querySelector('.rsvp__aviso');
  const avisoTexto = aviso.querySelector('.rsvp__aviso-texto');
  const reintentar = aviso.querySelector('.rsvp__reintentar');
  const enviar = form.querySelector('.rsvp__enviar');
  const enviarTexto = enviar.querySelector('.rsvp__enviar-texto');
  const textoBoton = enviarTexto.textContent;
  const cuenta = document.getElementById('rsvp-mensaje-cuenta');
  const tocados = new Set();
  let enviando = false;

  poner('cerrado-titulo', textos.cerrado.titulo);
  poner('cerrado-texto', textos.cerrado.texto.replace('{fecha}', formatoFechaLarga(textos.fechaLimite, config.zonaHoraria)));
  poner('otra-persona', textos.otraPersona);
  if (textos.demo) tarjeta.querySelector('[data-dato="rsvpNota"]').textContent = textos.notaDemo;

  const guardado = leerGuardado();
  if (guardado) mostrarGracias(guardado, false);
  else if (ahora() > limite) mostrarVista('cerrado');

  // --- Validación en vivo ----------------------------------------------------

  CAMPOS.forEach((nombre) => {
    const el = control(nombre);
    el.addEventListener('input', () => {
      if (nombre === 'mensaje') actualizarCuenta();
      if (tocados.has(nombre)) mostrarError(nombre, validar(nombre));
    });
    el.addEventListener('blur', () => {
      if (!el.value.trim() && !tocados.has(nombre)) return;  // no regañar por pasar de largo
      tocados.add(nombre);
      mostrarError(nombre, validar(nombre));
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    enviarConfirmacion();
  });
  reintentar.addEventListener('click', enviarConfirmacion);

  tarjeta.querySelector('.confirmar__otra').addEventListener('click', () => {
    form.reset();
    tocados.clear();
    CAMPOS.forEach((nombre) => mostrarError(nombre, ''));
    actualizarCuenta();
    ocultarAviso();
    if (ahora() > limite) {
      mostrarVista('cerrado', true);
      return;
    }
    mostrarVista('formulario');
    control('nombre').focus();
  });

  /** '' si está bien; si no, el mensaje para la persona. */
  function validar(nombre) {
    if (nombre === 'mensaje') {
      return [...control('mensaje').value.trim()].length > MENSAJE_MAX
        ? `El mensaje puede tener hasta ${MENSAJE_MAX} caracteres.`
        : '';
    }
    const valor = limpiar(control(nombre).value);
    const cual = nombre === 'nombre' ? 'tu nombre' : 'tu apellido';
    const largo = [...valor].length;
    if (!valor) return `Escribe ${cual}, por favor.`;
    if (largo < NOMBRE_LARGO[0]) return `Escribe ${cual} completo (al menos ${NOMBRE_LARGO[0]} letras).`;
    if (largo > NOMBRE_LARGO[1]) return `Usa máximo ${NOMBRE_LARGO[1]} letras.`;
    if (!NOMBRE_VALIDO.test(valor)) return 'Usa solo letras, espacios o guiones (sin números ni símbolos).';
    return '';
  }

  function mostrarError(nombre, mensaje) {
    const el = control(nombre);
    const error = document.getElementById(`rsvp-${nombre}-error`);
    error.textContent = mensaje;
    if (mensaje) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
    el.closest('.campo').classList.toggle('campo--error', Boolean(mensaje));
  }

  function actualizarCuenta() {
    cuenta.textContent = `${[...control('mensaje').value].length} / ${MENSAJE_MAX}`;
  }

  // --- Envío -----------------------------------------------------------------

  async function enviarConfirmacion() {
    if (enviando) return;
    ocultarAviso();

    CAMPOS.forEach((nombre) => {
      tocados.add(nombre);
      mostrarError(nombre, validar(nombre));
    });
    const primero = CAMPOS.find((nombre) => validar(nombre));
    if (primero) {
      control(primero).focus();
      return;
    }
    if (ahora() > limite) {
      mostrarVista('cerrado', true);
      return;
    }

    const datos = {
      nombre: limpiar(control('nombre').value),
      apellido: limpiar(control('apellido').value),
      mensaje: control('mensaje').value.trim(),
      sitio_web: control('sitio_web').value,
    };

    ponerEnviando(true);
    let respuesta;
    let cuerpo = null;
    try {
      const corte = new AbortController();
      const temporizador = setTimeout(() => corte.abort(), TIEMPO_MAX);
      respuesta = textos.demo ? await respuestaDemo(datos) : await fetch(textos.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(datos),
        signal: corte.signal,
      });
      clearTimeout(temporizador);
      cuerpo = await respuesta.json().catch(() => null);
    } catch {
      ponerEnviando(false);
      mostrarAviso(textos.errorRed, true);
      return;
    }
    ponerEnviando(false);

    if (respuesta.ok && cuerpo?.ok) {
      const confirmacion = { nombre: cuerpo.nombre || datos.nombre, actualizado: Boolean(cuerpo.actualizado) };
      guardar(confirmacion);
      mostrarGracias(confirmacion, true);
      return;
    }

    const error = cuerpo?.error || textos.errorGeneral;
    if (respuesta.status === 410) {
      mostrarVista('cerrado', true);
    } else if (respuesta.status === 422) {
      const delServidor = cuerpo?.campos ?? {};
      CAMPOS.forEach((nombre) => { if (delServidor[nombre]) mostrarError(nombre, delServidor[nombre]); });
      mostrarAviso(error, false);
      const conError = CAMPOS.find((nombre) => delServidor[nombre]);
      if (conError) control(conError).focus();
    } else if (respuesta.status === 429) {
      mostrarAviso(error, false);  // reintentar ya no serviría hasta que pase el tiempo
    } else {
      mostrarAviso(error, true);
    }
  }

  function ponerEnviando(activo) {
    enviando = activo;
    enviar.disabled = activo;
    reintentar.disabled = activo;
    form.classList.toggle('rsvp--enviando', activo);
    form.setAttribute('aria-busy', String(activo));
    enviarTexto.textContent = activo ? 'Enviando…' : textoBoton;
  }

  function mostrarAviso(texto, conReintentar) {
    avisoTexto.textContent = texto;
    reintentar.hidden = !conReintentar;
    aviso.hidden = false;
    window.ScrollTrigger?.refresh();
    // El botón se deshabilitó al enviar y el foco quedó en <body>: devolverlo.
    if (!form.contains(document.activeElement)) (conReintentar ? reintentar : enviar).focus();
  }

  function ocultarAviso() {
    if (aviso.hidden) return;
    aviso.hidden = true;
    window.ScrollTrigger?.refresh();
  }

  // --- Vistas ----------------------------------------------------------------

  function mostrarVista(vista, enfocar = false) {
    tarjeta.dataset.vista = vista;
    tarjeta.querySelectorAll('[data-vista-de]').forEach((el) => {
      el.hidden = el.dataset.vistaDe !== vista;
    });
    window.ScrollTrigger?.refresh();  // la tarjeta cambió de alto
    if (enfocar) {
      tarjeta.querySelector(`[data-vista-de="${vista}"] h2`)?.focus({ preventScroll: true });
      tarjeta.scrollIntoView({ block: 'center', behavior: reducido() ? 'auto' : 'smooth' });
    }
  }

  function mostrarGracias({ nombre, actualizado }, celebrar) {
    const t = actualizado ? textos.yaConfirmado : textos.gracias;
    poner('gracias-titulo', t.titulo.replace('{nombre}', nombre));
    poner('gracias-texto', t.texto);
    poner('gracias-boleto', textos.recordatorioBoleto);
    mostrarVista('gracias', celebrar);
    if (!celebrar || reducido()) return;

    const vista = tarjeta.querySelector('[data-vista-de="gracias"]');
    window.gsap?.fromTo(vista, { scale: 0.94, y: 12 }, {
      scale: 1, y: 0, duration: 0.6, ease: 'power3.out', clearProps: 'transform',
    });
    // Las mariposas salen del ícono cuando el scroll suave ya dejó la tarjeta en su lugar.
    setTimeout(() => {
      const r = tarjeta.querySelector('.confirmar__mariposa').getBoundingClientRect();
      revolotear(config, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    }, 450);
  }

  function poner(clave, texto) {
    const el = tarjeta.querySelector(`[data-texto="${clave}"]`);
    if (el) el.textContent = texto;
  }
}

/** Demo sin servidor: la misma respuesta que daría la API a una confirmación nueva. */
async function respuestaDemo({ nombre }) {
  await new Promise((listo) => setTimeout(listo, 700));
  return new Response(JSON.stringify({ ok: true, actualizado: false, nombre }), { status: 201 });
}

/** Espacios simples y sin orillas, como el servidor. */
function limpiar(texto) {
  return texto.replace(/\s+/g, ' ').trim();
}

function leerGuardado() {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE_GUARDADO));
    return typeof datos?.nombre === 'string' && datos.nombre
      ? { nombre: datos.nombre, actualizado: Boolean(datos.actualizado) }
      : null;
  } catch {
    return null;
  }
}

function guardar({ nombre, actualizado }) {
  try {
    localStorage.setItem(CLAVE_GUARDADO, JSON.stringify({ nombre, actualizado, fecha: new Date().toISOString() }));
  } catch {
    // Sin almacenamiento (modo privado): solo no se recordará al volver.
  }
}
