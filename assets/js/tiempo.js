/**
 * tiempo.js — hora actual para contador e itinerario.
 *
 * Todo se compara con timestamps absolutos (ms desde epoch): da igual la zona
 * horaria del dispositivo. Las fechas de config.js llevan offset -06:00.
 *
 * Depuración: ?now=2027-10-16T19:30 simula la hora actual (en hora del
 * evento si no trae offset) y el reloj sigue avanzando desde ahí.
 * Solo funciona con config.permitirNowDebug = true.
 */

/** @returns {() => number} función que da el "ahora" en ms. */
export function crearReloj(config) {
  const simulado = config.permitirNowDebug ? leerNow(config) : null;
  if (simulado === null) return () => Date.now();
  const desfase = simulado - Date.now();
  console.info('[tiempo] ?now= activo:', new Date(simulado).toISOString());
  return () => Date.now() + desfase;
}

/** "2027-10-16T19:30" | "2027-10-16" | con offset/Z → ms, o null si no es válido. */
function leerNow(config) {
  let valor = new URLSearchParams(window.location.search).get('now');
  if (!valor) return null;
  valor = valor.trim().replace(' ', '+');  // un "+06:00" sin codificar llega como espacio
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) valor += 'T00:00';
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(valor)) valor += config.offset;
  const ms = Date.parse(valor);
  return Number.isNaN(ms) ? null : ms;
}

/** Medianoche (hora del evento) del día en que cae `iso`, en ms. */
export function inicioDelDia(iso, config) {
  return Date.parse(`${iso.slice(0, 10)}T00:00:00${config.offset}`);
}
