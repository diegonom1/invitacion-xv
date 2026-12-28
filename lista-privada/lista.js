/**
 * lista.js — lista de confirmados: buscar y ordenar (solo lectura).
 * Todo en el navegador sobre las filas que ya pintó index.php.
 */
(() => {
  const cuerpo = document.getElementById('filas');
  if (!cuerpo) return;  // aún no hay confirmaciones

  const buscar = document.getElementById('buscar');
  const ordenar = document.getElementById('ordenar');
  const conteo = document.getElementById('conteo');
  const sinResultados = document.getElementById('sin-resultados');
  const filas = [...cuerpo.rows];

  // "María José" → "maria jose": buscar sin importar acentos ni mayúsculas.
  const normalizar = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const textoBusqueda = new Map(filas.map((f) => [
    f, normalizar(`${f.dataset.nombre} ${f.querySelector('.col-mensaje').textContent}`),
  ]));
  const comparadorNombre = new Intl.Collator('es', { sensitivity: 'base' });

  const ORDENES = {
    reciente: (a, b) => b.dataset.fecha.localeCompare(a.dataset.fecha),
    antiguo: (a, b) => a.dataset.fecha.localeCompare(b.dataset.fecha),
    nombre: (a, b) => comparadorNombre.compare(a.dataset.nombre, b.dataset.nombre),
    'nombre-desc': (a, b) => comparadorNombre.compare(b.dataset.nombre, a.dataset.nombre),
  };

  function actualizar() {
    const consulta = normalizar(buscar.value.trim());
    const ordenadas = [...filas].sort(ORDENES[ordenar.value] ?? ORDENES.reciente);
    let visibles = 0;
    ordenadas.forEach((fila) => {
      const coincide = !consulta || textoBusqueda.get(fila).includes(consulta);
      fila.hidden = !coincide;
      if (coincide) visibles += 1;
    });
    cuerpo.append(...ordenadas);
    sinResultados.hidden = visibles > 0;
    const personas = (n) => `${n} ${n === 1 ? 'persona' : 'personas'}`;
    conteo.textContent = consulta ? `${visibles} de ${personas(filas.length)}` : personas(filas.length);
  }

  buscar.addEventListener('input', actualizar);
  ordenar.addEventListener('change', actualizar);
  actualizar();
})();
