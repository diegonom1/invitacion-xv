/**
 * calendario.js — botón "Agregar a mi calendario" (contador y tarjeta de
 * agradecimiento del formulario).
 *
 * Un solo evento (evento.inicio → evento.fin) con el itinerario resumido en
 * la descripción. El botón despliega dos opciones que lo usan igual:
 * Google Calendar y el .ics (Apple y otros).
 *
 * En el HTML: <div class="calendario" data-calendario></div> → montarCalendarios()
 * pone el botón y las opciones dentro.
 */
import { formatoHora } from './formato.js';
import { iconoSvg } from './iconos.js';

let contador = 0;

/** Monta todos los [data-calendario] de `raiz`. */
export function montarCalendarios(raiz, config) {
  const evento = eventoCalendario(config);
  const google = urlGoogle(config, evento);
  const ics = `data:text/calendar;charset=utf-8,${encodeURIComponent(crearIcs(evento))}`;
  raiz.querySelectorAll('[data-calendario]').forEach((el) => montar(el, config, google, ics));
}

function montar(el, config, google, ics) {
  const id = `calendario-opciones-${++contador}`;
  el.innerHTML = `
    <button type="button" class="glass glass--boton calendario__boton" aria-expanded="false" aria-controls="${id}">
      <span class="icono">${iconoSvg('calendario')}</span>
      Agregar a mi calendario
    </button>
    <div class="calendario__opciones" id="${id}" hidden>
      <a class="glass glass--boton calendario__opcion" target="_blank" rel="noopener noreferrer">
        Google Calendar<span class="visualmente-oculto"> (se abre en otra pestaña)</span>
      </a>
      <a class="glass glass--boton calendario__opcion">Apple / otros (.ics)</a>
    </div>`;
  const boton = el.querySelector('.calendario__boton');
  const opciones = el.querySelector('.calendario__opciones');
  const [enlaceGoogle, enlaceIcs] = opciones.querySelectorAll('a');
  enlaceGoogle.href = google;
  enlaceIcs.href = ics;
  // iOS Safari abre el data: directo en "Agregar al calendario"; con
  // `download` solo lo guardaría en Archivos.
  if (!esIos()) enlaceIcs.download = config.calendario.archivo;

  boton.addEventListener('click', () => {
    const abrir = opciones.hidden;
    opciones.hidden = !abrir;
    boton.setAttribute('aria-expanded', String(abrir));
    window.ScrollTrigger?.refresh();
  });
}

function esIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** El evento único: horario de config.evento, lugar donde empieza. */
function eventoCalendario(config) {
  const { itinerario, evento, calendario } = config;
  const inicio = Date.parse(evento.inicio);
  const primero = itinerario.find((e) => Date.parse(e.inicio) === inicio) ?? itinerario[0];
  return {
    id: 'xv',
    titulo: calendario.nombre,
    inicio,
    fin: Date.parse(evento.fin),
    lugar: primero.lugar,
    descripcion: descripcion(config),
  };
}

/**
 * Itinerario resumido, enlaces de Maps y vestimenta:
 *   Misa · 7:00 p.m. · Parroquia de Ejemplo
 *   Comida · 8:15 p.m.
 */
function descripcion(config) {
  const momentos = config.calendario.resumen.map(({ id, titulo }) => {
    const item = config.itinerario.find((e) => e.id === id);
    return { ...item, titulo: titulo ?? item.titulo };
  });
  const lineas = momentos.map((m) => [
    m.titulo, formatoHora(m.inicio, config.zonaHoraria), m.mapsUrl && m.lugar,
  ].filter(Boolean).join(' · '));
  const mapas = momentos.filter((m) => m.mapsUrl).map((m) => `${m.titulo}: ${m.mapsUrl}`);
  return [
    'Itinerario:', ...lineas,
    '', 'Ubicaciones:', ...mapas,
    '', `Vestimenta: ${config.vestimenta}`,
  ].join('\n');
}

/** 20271017T010000Z (UTC: no hace falta VTIMEZONE). */
function fechaUtc(ms) {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function crearIcs(ev) {
  const texto = (s) => s.replace(/\\/g, '\\\\').replace(/[;,]/g, '\\$&').replace(/\n/g, '\\n');
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Invitacion XV//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.id}-${fechaUtc(ev.inicio)}@invitacion-xv`,
    `DTSTAMP:${fechaUtc(Date.now())}`,
    `DTSTART:${fechaUtc(ev.inicio)}`,
    `DTEND:${fechaUtc(ev.fin)}`,
    `SUMMARY:${texto(ev.titulo)}`,
    `LOCATION:${texto(ev.lugar)}`,
    `DESCRIPTION:${texto(ev.descripcion)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lineas.map(plegar).join('\r\n') + '\r\n';
}

/** RFC 5545: líneas de máx. 75 bytes; las siguientes empiezan con espacio. */
function plegar(linea) {
  const codificador = new TextEncoder();
  const partes = [];
  let actual = '';
  let bytes = 0;
  for (const caracter of linea) {
    const n = codificador.encode(caracter).length;
    if (bytes + n > (partes.length ? 74 : 75)) {
      partes.push(actual);
      actual = '';
      bytes = 0;
    }
    actual += caracter;
    bytes += n;
  }
  partes.push(actual);
  return partes.join('\r\n ');
}

function urlGoogle(config, ev) {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.titulo,
    dates: `${fechaUtc(ev.inicio)}/${fechaUtc(ev.fin)}`,
    details: ev.descripcion,
    location: ev.lugar,
    ctz: config.zonaHoraria,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}
