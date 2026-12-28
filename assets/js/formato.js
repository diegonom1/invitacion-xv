/**
 * formato.js — textos listos para mostrar, derivados de config.js.
 *
 * Las fechas y horas se formatean SIEMPRE en la zona horaria del evento
 * (config.zonaHoraria), nunca en la del dispositivo.
 * En el HTML: <span data-dato="nombre"></span> → pintarDatos() lo llena.
 * Si el dato es una lista, el elemento (un <ul>) se llena con un <li> por valor.
 * Los enlaces usan <a data-enlace="mapsMisa"> → pintarDatos() pone el href.
 */

export function formatoHora(iso, zona) {
  return new Intl.DateTimeFormat('es-MX', {
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: zona,
  }).format(new Date(iso));
}

/** "16 · octubre · 2027" */
function formatoFechaCorta(iso, zona) {
  const partes = new Intl.DateTimeFormat('es-MX', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: zona,
  }).formatToParts(new Date(iso));
  const parte = (tipo) => partes.find((p) => p.type === tipo).value;
  return `${parte('day')} · ${parte('month')} · ${parte('year')}`;
}

/** "15 de octubre de 2027" */
export function formatoFechaLarga(iso, zona) {
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: zona,
  }).format(new Date(iso));
}

/** Todos los textos que las páginas pintan con data-dato. */
export function datosDeConfig(config) {
  const zona = config.zonaHoraria;
  const { misa, fiesta } = config.ubicaciones;
  return {
    nombre: config.quinceanera.nombre,
    iniciales: config.quinceanera.iniciales,
    fechaTexto: config.evento.fechaTexto,
    fechaCorta: formatoFechaCorta(config.evento.inicio, zona),
    horaMisa: formatoHora(misa.hora, zona),
    lugarMisa: misa.nombre,
    horaFiesta: formatoHora(fiesta.hora, zona),
    lugarFiesta: fiesta.nombre,
    cancion: `“${config.musica.titulo}” — ${config.musica.artista}`,
    vestimenta: config.vestimenta,
    regalos: config.regalos.detalle,
    regalosTexto: config.regalos.texto,
    padres: config.padres,
    padrinos: config.padrinos,
    introPadres: config.familia.introPadres,
    introPadrinos: config.familia.introPadrinos,
    mapsMisa: misa.mapsUrl,
    mapsFiesta: fiesta.mapsUrl,
    rsvpTexto: config.rsvp.texto,
    rsvpBoleto: config.rsvp.boleto,
    rsvpNota: config.rsvp.nota,
    rsvpEtiquetaMensaje: config.rsvp.etiquetaMensaje,
    fechaLimite: formatoFechaLarga(config.rsvp.fechaLimite, zona),
    cierre: config.cierre.texto,
    despedida: config.cierre.despedida,
  };
}

/** Llena cada [data-dato] dentro de `raiz` con su texto y cada [data-enlace] con su href. */
export function pintarDatos(raiz, datos) {
  raiz.querySelectorAll('[data-enlace]').forEach((el) => {
    const url = datos[el.dataset.enlace];
    if (url) el.href = url;
  });
  raiz.querySelectorAll('[data-dato]').forEach((el) => {
    const valor = datos[el.dataset.dato];
    if (Array.isArray(valor)) {
      el.replaceChildren(...valor.map((texto) => {
        const li = document.createElement('li');
        li.textContent = texto;
        return li;
      }));
    } else if (valor !== undefined) {
      el.textContent = valor;
    }
  });
}
