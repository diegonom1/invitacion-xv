/**
 * musica.js — canción de fondo y botón flotante para pausar/reanudar.
 *
 * - El archivo no se pide hasta abrir el sobre (el <audio> se crea en
 *   empezar(), con preload="none").
 * - empezar() debe llamarse dentro del clic que abre el sobre: es el gesto
 *   que permite reproducir con sonido.
 * - Fade-in con Web Audio (GainNode): en iOS `audio.volume` es de solo
 *   lectura. Sin Web Audio se anima `volume`.
 * - Preferencia recordada en localStorage ("off" si la pausaron a mano).
 * - Se pausa al ocultar la pestaña y retoma al volver si estaba sonando.
 * - Si la canción no carga, el botón se oculta y todo lo demás sigue igual.
 */

const CLAVE_PREFERENCIA = 'xv-musica';
const FADE_INICIO = 2;     // s
const FADE_REANUDAR = 0.8; // s
const FADE_PAUSA = 0.3;    // s

function leerPreferencia() {
  try { return localStorage.getItem(CLAVE_PREFERENCIA); } catch { return null; }
}
function guardarPreferencia(valor) {
  try { localStorage.setItem(CLAVE_PREFERENCIA, valor); } catch { /* modo privado, etc. */ }
}

/**
 * @returns {{ empezar: Function }}
 */
export function iniciarMusica(config) {
  const boton = document.getElementById('musica');
  let audio = null;
  let contexto = null;
  let ganancia = null;
  let sonando = false;
  let fallo = false;
  let pausadaPorOcultar = false;
  let temporizadorPausa = null;

  function actualizarBoton() {
    if (!boton) return;
    boton.classList.toggle('musica--sonando', sonando);
    boton.setAttribute('aria-pressed', String(sonando));
  }

  function ocultarPorError() {
    fallo = true;
    sonando = false;
    if (boton) boton.hidden = true;
  }

  /** Crea el <audio> y, si se puede, la cadena de Web Audio para el volumen. */
  function crearAudio() {
    audio = new Audio();
    audio.preload = 'none';
    audio.loop = true;
    audio.src = config.musica.archivo;
    audio.addEventListener('error', ocultarPorError);

    const Contexto = window.AudioContext || window.webkitAudioContext;
    if (!Contexto) return;
    try {
      contexto = new Contexto();
      ganancia = contexto.createGain();
      ganancia.gain.value = 0;
      contexto.createMediaElementSource(audio).connect(ganancia).connect(contexto.destination);
    } catch {
      contexto = null;
      ganancia = null;
    }
  }

  /** Lleva el volumen a `destino` en `segundos`. */
  function rampa(destino, segundos) {
    if (ganancia && contexto) {
      const ahora = contexto.currentTime;
      ganancia.gain.cancelScheduledValues(ahora);
      ganancia.gain.setValueAtTime(ganancia.gain.value, ahora);
      ganancia.gain.linearRampToValueAtTime(destino, ahora + segundos);
    } else if (window.gsap) {
      window.gsap.to(audio, { volume: destino, duration: segundos, ease: 'none', overwrite: true });
    } else {
      audio.volume = destino;
    }
  }

  function reproducir(fade) {
    if (!audio || fallo) return;
    clearTimeout(temporizadorPausa);
    if (contexto?.state === 'suspended') contexto.resume();
    if (!ganancia) audio.volume = 0;
    else ganancia.gain.value = 0;

    const promesa = audio.play();
    sonando = true;
    actualizarBoton();
    rampa(1, fade);
    // Bloqueado por el navegador o sin red: queda en pausa; el botón la retoma.
    promesa?.catch?.(() => {
      if (fallo) return;
      sonando = false;
      actualizarBoton();
    });
  }

  function pausar() {
    if (!audio) return;
    sonando = false;
    actualizarBoton();
    rampa(0, FADE_PAUSA);
    temporizadorPausa = setTimeout(() => audio.pause(), FADE_PAUSA * 1000);
  }

  boton?.addEventListener('click', () => {
    if (sonando) {
      pausar();
      guardarPreferencia('off');
    } else {
      reproducir(FADE_REANUDAR);
      guardarPreferencia('on');
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!audio || fallo) return;
    if (document.hidden && sonando) {
      pausadaPorOcultar = true;
      clearTimeout(temporizadorPausa);
      audio.pause();
      sonando = false;
      actualizarBoton();
    } else if (!document.hidden && pausadaPorOcultar) {
      pausadaPorOcultar = false;
      reproducir(FADE_REANUDAR);
    }
  });

  return {
    /** Llamar en el clic que abre el sobre. */
    empezar() {
      if (audio || !config.musica?.archivo) return;
      crearAudio();
      if (boton) boton.hidden = false;
      if (leerPreferencia() === 'off') {
        actualizarBoton(); // en pausa; el archivo se pide al tocar el botón
        return;
      }
      reproducir(FADE_INICIO);
    },
  };
}
