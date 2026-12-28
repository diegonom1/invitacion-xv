/**
 * iconos.js — iconos de línea minimalistas (24×24, trazo con currentColor).
 *
 * En el HTML: <span class="icono" data-icono="iglesia"></span> → pintarIconos()
 * inserta el SVG. Son decorativos (aria-hidden): el texto de al lado da el
 * significado. El itinerario (fase 5) usa los mismos nombres que config.js.
 */

const TRAZOS = {
  // Iglesia: cruz, tejado a dos aguas, rosetón y puerta en arco.
  iglesia: `
    <path d="M12 2.5v4M10.4 4.1h3.2"/>
    <path d="M6.5 21v-9.5L12 6.5l5.5 5v9.5"/>
    <path d="M3.5 21h17"/>
    <circle cx="12" cy="11.6" r="1.3"/>
    <path d="M10.2 21v-3.3a1.8 1.8 0 0 1 3.6 0V21"/>`,

  // Dos copas que brindan.
  copas: `
    <g transform="rotate(-14 8 12)">
      <path d="M5.8 4h4.4l-.5 5a1.7 1.7 0 0 1-3.4 0z"/>
      <path d="M8 10.7v7.8M5.9 18.5h4.2"/>
    </g>
    <g transform="rotate(14 16 12)">
      <path d="M13.8 4h4.4l-.5 5a1.7 1.7 0 0 1-3.4 0z"/>
      <path d="M16 10.7v7.8M13.9 18.5h4.2"/>
    </g>
    <path d="M12 1.8v1.6M10.3 2.6l.7.9M13.7 2.6l-.7.9"/>`,

  // Vestido de gala: tirantes, corpiño ceñido y falda amplia.
  vestido: `
    <path d="M9.7 2.8 10.2 7M14.3 2.8 13.8 7"/>
    <path d="M10.2 7h3.6l.5 3.2H9.7z"/>
    <path d="M9.7 10.2 5.2 21h13.6l-4.5-10.8"/>
    <path d="M12 12.5c-.4 3-.9 5.6-2 8.5M13.6 13.5c.3 2.6.8 5 1.6 7.5"/>`,

  // Corbata de moño.
  monio: `
    <path d="M10.6 10.4 4 7v10l6.6-3.4"/>
    <path d="M13.4 10.4 20 7v10l-6.6-3.4"/>
    <rect x="10.6" y="10" width="2.8" height="4" rx=".8"/>`,

  // Sobre con un corazón en la punta de la solapa.
  sobre: `
    <rect x="3" y="6" width="18" height="12.5" rx="1.2"/>
    <path d="M3.3 6.5 12 13.2l8.7-6.7"/>
    <path d="M12 15.6c-.9-.7-1.8-1.3-1.8-2.1a.9.9 0 0 1 1.8-.4.9.9 0 0 1 1.8.4c0 .8-.9 1.4-1.8 2.1z"/>`,

  // Plato con tenedor y cuchillo.
  cena: `
    <circle cx="12" cy="12" r="5"/>
    <circle cx="12" cy="12" r="2.6"/>
    <path d="M3.6 4v4.6a1.4 1.4 0 0 0 2.8 0V4M5 9.9V20"/>
    <path d="M20.4 20V4c-1.5.8-2.4 2.8-2.4 5.2v3.6h2.4"/>`,

  // Dos notas musicales unidas.
  vals: `
    <path d="M9.2 17.6V6.4l9.6-2.2v11.2"/>
    <path d="M9.2 9.6l9.6-2.2"/>
    <ellipse cx="6.9" cy="17.7" rx="2.3" ry="1.9"/>
    <ellipse cx="16.5" cy="15.5" rx="2.3" ry="1.9"/>`,

  // Boleto con muescas y línea punteada (recordatorio de la misa).
  boleto: `
    <path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5v2a2.5 2.5 0 0 0 0 5v2A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5v-2a2.5 2.5 0 0 0 0-5z"/>
    <path d="M15 6.5v1.5M15 10.5v1M15 13v1M15 16v1.5"/>`,

  // Mariposa de línea (tarjeta de agradecimiento).
  mariposa: `
    <path d="M12 7.5v11"/>
    <path d="M12 9.5C10.5 6 7 4 4.5 4.6 3 5 3.3 8 5 9.8c1.3 1.4 3.7 2 7 2.2"/>
    <path d="M12 9.5c1.5-3.5 5-5.5 7.5-4.9 1.5.4 1.2 3.4-.5 5.2-1.3 1.4-3.7 2-7 2.2"/>
    <path d="M12 12.5c-2.6.2-5.3 1.3-5.8 3.4-.3 1.6 1.2 2.7 2.8 2.2 1.4-.5 2.5-2.3 3-4.4"/>
    <path d="M12 12.5c2.6.2 5.3 1.3 5.8 3.4.3 1.6-1.2 2.7-2.8 2.2-1.4-.5-2.5-2.3-3-4.4"/>
    <path d="M12 7.5 10.6 5M12 7.5 13.4 5"/>`,

  // Palomita (momento terminado en el itinerario).
  hecho: `
    <path d="m5.5 12.5 4 4 9-9"/>`,

  // Cerrar (×).
  cerrar: `
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>`,

  // Calendario con un día marcado (contador → "Agregar a mi calendario").
  calendario: `
    <rect x="3.5" y="5" width="17" height="15.5" rx="1.6"/>
    <path d="M3.5 9.5h17M8 3v3.6M16 3v3.6"/>
    <circle cx="15.3" cy="15.3" r="1.6"/>`,

  // Barra flotante
  ubicacion: `
    <path d="M12 21s-6.2-5.6-6.2-10.6a6.2 6.2 0 0 1 12.4 0C18.2 15.4 12 21 12 21z"/>
    <circle cx="12" cy="10.3" r="2.2"/>`,
  itinerario: `
    <circle cx="12" cy="12" r="8.5"/>
    <path d="M12 7.3V12l3.2 2"/>`,
  confirmar: `
    <circle cx="12" cy="12" r="8.5"/>
    <path d="m8.4 12.3 2.4 2.4 4.8-5"/>`,
};

export function iconoSvg(nombre) {
  const trazo = TRAZOS[nombre];
  if (!trazo) return '';
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${trazo}</svg>`;
}

/** Llena cada [data-icono] dentro de `raiz` con su SVG. */
export function pintarIconos(raiz) {
  raiz.querySelectorAll('[data-icono]').forEach((el) => {
    el.innerHTML = iconoSvg(el.dataset.icono);
  });
}
