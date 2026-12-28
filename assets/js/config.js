/**
 * config.js — ÚNICA fuente de datos editables de la invitación.
 *
 * Todas las fechas/horas van en ISO 8601 con offset explícito -06:00
 * (America/Mexico_City, sin horario de verano). Nunca escribir fechas u
 * horas en otros archivos: importarlas desde aquí.
 *
 * Los nombres, lugares, fechas y mensajes son datos de ejemplo.
 */

const config = {
  // --- Entorno -------------------------------------------------------------
  // En producción poner en false: desactiva el parámetro ?now=2027-10-16T19:30
  // que simula la hora actual para probar contador e itinerario.
  permitirNowDebug: true, // poner en false antes de publicar

  zonaHoraria: 'America/Mexico_City',
  offset: '-06:00',

  // --- Quinceañera ---------------------------------------------------------
  quinceanera: {
    nombre: 'Valeria',
    iniciales: 'V', // monograma del sello
  },

  // --- Evento --------------------------------------------------------------
  evento: {
    fechaTexto: 'Sábado 16 de octubre de 2027',
    inicio: '2027-10-16T19:00:00-06:00', // inicio de la misa
    // Fin de la fiesta: después de esta hora el contador muestra el agradecimiento.
    fin: '2027-10-17T02:00:00-06:00',
  },

  ubicaciones: {
    misa: {
      nombre: 'Parroquia de Ejemplo',
      hora: '2027-10-16T19:00:00-06:00',
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=parroquia',
    },
    fiesta: {
      nombre: 'Salón Los Jardines',
      hora: '2027-10-16T20:00:00-06:00',
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=salon+de+eventos',
    },
  },

  // --- Cuenta regresiva (contador.js) --------------------------------------
  // Cuenta hacia el inicio del primer evento del itinerario (la misa).
  contador: {
    titulo: 'Cuenta regresiva para mis XV',
    hoy: '¡Hoy es el día!',
    enCurso: 'La celebración está en curso',
    despues: '¡Gracias por venir a mis XV! La pasé increíble con ustedes.',
  },

  // Botón "Agregar a mi calendario": UN solo evento de evento.inicio a
  // evento.fin, en el lugar del primer momento del itinerario. La descripción
  // lista estos momentos (título opcional para cambiar el del itinerario;
  // los que tienen mapsUrl muestran su lugar y su enlace).
  calendario: {
    nombre: 'XV años de Valeria',
    archivo: 'xv-valeria.ics',
    resumen: [
      { id: 'misa' },
      { id: 'recepcion', titulo: 'Fiesta' },
      { id: 'cena' },
      { id: 'vals' },
    ],
  },

  // --- Familia -------------------------------------------------------------
  padres: ['Laura Mendoza', 'Andrés Salinas'],
  padrinos: ['Elena Salinas', 'Tomás Rivera'],
  familia: {
    introPadres: 'Con el cariño y la compañía de mis padres',
    introPadrinos: 'y mis padrinos',
  },

  // --- Detalles ------------------------------------------------------------
  vestimenta: 'Formal / Gala',
  regalos: {
    texto: 'Que vengas ya es un regalo.',
    detalle: 'Si quieres darme un detalle, en la fiesta habrá un buzón para lluvia de sobres.',
  },

  musica: {
    titulo: 'Melodía de ejemplo',
    artista: 'Audio de relleno',
    archivo: 'assets/audio/cancion.mp3',
  },

  mariposas: {
    max: 4,            // en pantalla a la vez (tope 4); todas detrás del contenido
    estallido: 10,     // las que salen del sobre al abrirlo (sobran 6 y se desvanecen)
    estallidoMovil: 7, // en pantallas angostas
    anchoMovil: 400,   // px: por debajo se usa estallidoMovil
    celebracion: 6,     // las que salen volando al confirmar asistencia
    celebracionMovil: 4,
  },

  // --- Confirmación de asistencia (rsvp.js → api/rsvp.php) -----------------
  // Cada invitado confirma solo por sí mismo (no hay acompañantes).
  // {nombre} se reemplaza por el nombre de quien confirmó; {fecha} por la
  // fecha límite ya formateada.
  rsvp: {
    fechaLimite: '2027-10-15T23:59:59-06:00', // también la lee api/rsvp.php
    endpoint: 'api/rsvp.php',
    // GitHub Pages no ejecuta PHP: ahí el formulario simula la respuesta y no envía nada.
    demo: window.location.hostname.endsWith('.github.io'),
    notaDemo: 'Esta es una demostración: lo que escribas no se envía a ningún servidor.',
    texto: 'Quiero celebrar este día contigo. Por favor, confirma tu asistencia aquí.',
    boleto: 'Los boletos para la fiesta se entregarán en la misa.',
    nota: 'Si vienen varias personas, cada una puede confirmar con su nombre.',
    etiquetaMensaje: 'Mensaje para Valeria (opcional)',
    gracias: {
      titulo: '¡Gracias por querer acompañarme, {nombre}! 🦋',
      texto: 'Me da mucho gusto saber que vas a estar conmigo.',
    },
    yaConfirmado: {
      titulo: '¡Ya tenías tu lugar apartado, {nombre}!',
      texto: 'Actualizamos tu confirmación.',
    },
    recordatorioBoleto: 'Tu boleto para la fiesta se entregará en la misa, no olvides recogerlo.',
    otraPersona: 'Confirmar a otra persona',
    cerrado: {
      titulo: 'El registro cerró',
      texto: 'La fecha para confirmar fue el {fecha}. Si tienes alguna duda, comunícate con la familia.',
    },
    errorRed: 'No pudimos conectar. Revisa tu internet e intenta de nuevo; lo que escribiste sigue aquí.',
    errorGeneral: 'Algo salió mal al guardar tu confirmación. Intenta de nuevo en un momento.',
  },

  cierre: {
    texto: 'Gracias por estar en mi vida y por celebrar conmigo un día que voy a recordar siempre.',
    despedida: 'Con cariño,',
  },

  // --- Itinerario ----------------------------------------------------------
  // Campos: id, titulo, inicio (ISO -06:00), fin (opcional, informativo),
  // lugar, mapsUrl (opcional: muestra "Ver ubicación"), icono (iconos.js) y
  // para (opcional: "Faltan 1:30 h para la comida").
  // Un momento está "en curso" desde su inicio hasta que empieza el
  // siguiente; el último, hasta evento.fin.
  itinerario: [
    {
      id: 'misa',
      titulo: 'Misa',
      inicio: '2027-10-16T19:00:00-06:00',
      fin: '2027-10-16T20:00:00-06:00',
      lugar: 'Parroquia de Ejemplo',
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=parroquia',
      icono: 'iglesia',
      para: 'la misa',
    },
    {
      id: 'recepcion',
      titulo: 'Inicio de fiesta',
      inicio: '2027-10-16T20:00:00-06:00',
      lugar: 'Salón Los Jardines',
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=salon+de+eventos',
      icono: 'copas',
      para: 'el inicio de la fiesta',
    },
    {
      id: 'cena',
      titulo: 'Comida',
      inicio: '2027-10-16T20:15:00-06:00',
      lugar: 'Salón Los Jardines',
      icono: 'cena',
      para: 'la comida',
    },
    {
      id: 'vals',
      titulo: 'Vals',
      inicio: '2027-10-16T21:30:00-06:00',
      lugar: 'Salón Los Jardines',
      icono: 'vals',
      para: 'el vals',
    },
    // Aquí se pueden agregar más momentos (brindis, pastel, baile…).
  ],
};

export default config;
