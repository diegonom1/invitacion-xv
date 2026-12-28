/**
 * main.js — punto de entrada. Importa config y arranca cada módulo.
 * GSAP y sus plugins llegan como <script defer> antes que este módulo.
 */
import config from './config.js';
import { datosDeConfig, pintarDatos } from './formato.js';
import { pintarIconos } from './iconos.js';
import { iniciarSobre } from './sobre.js';
import { iniciarMusica } from './musica.js';
import { iniciarContador } from './contador.js';
import { montarCalendarios } from './calendario.js';
import { iniciarItinerario } from './itinerario.js';
import { iniciarRsvp } from './rsvp.js';
import { crearBandada } from './mariposas.js';
import { iniciarScroll } from './scroll.js';

const { gsap, ScrollTrigger, MotionPathPlugin } = window;
if (gsap) gsap.registerPlugin(ScrollTrigger, MotionPathPlugin);

pintarDatos(document, datosDeConfig(config));
pintarIconos(document);
pausarAlOcultar();

// Contador, calendarios y formulario van antes del scroll: cambian el alto
// de sus secciones y ScrollTrigger debe medir ya con el estado final.
montarCalendarios(document, config);
iniciarContador(config);
iniciarRsvp(config);

const musica = iniciarMusica(config);
const bandada = crearBandada(config);
const scroll = iniciarScroll(config);
iniciarSobre(config, {
  alAbrir: () => musica.empezar(),            // mismo clic: permite el audio
  alEstallar: (punto) => bandada.estallar(punto), // 10 salen, 4 se quedan
  alTerminar: () => {
    // Hasta aquí no se ve nada flotante (barra, música): ver componentes.css.
    document.documentElement.classList.add('invitacion-abierta');
    bandada.asentar();                        // la bandada vuelve detrás del contenido
    scroll.activarBarra();
  },
});
iniciarItinerario(config);

/** Pausa GSAP y las animaciones CSS mientras la pestaña no se ve. */
function pausarAlOcultar() {
  const actualizar = () => {
    const oculta = document.hidden;
    document.documentElement.classList.toggle('pestana-oculta', oculta);
    if (!gsap) return;
    if (oculta) gsap.globalTimeline.pause();
    else gsap.globalTimeline.resume();
  };
  document.addEventListener('visibilitychange', actualizar);
  actualizar();
}
