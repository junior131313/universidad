// =========================================================
// Conecta Parques - Interacciones y simulaciones de IA
// HCI for UX Design - EB1
// Las funciones de IA son SIMULADAS y siempre se marcan
// como "Sugerido por IA". El usuario puede cambiarlas.
// =========================================================

document.addEventListener('DOMContentLoaded', () => {
  initCommonUI();
  initPantallaEspacios();
  initPantallaGrupo();
  initPantallaExplorar();
});

/* =========================================================
   1. FUNCIONES COMUNES
   ========================================================= */

const PREF_KEY = 'conectaParques.preferencias';
const PREF_DEFAULT = { intereses: [], distancia: '3', letraGrande: false };
let timerStatus = null;

// Mensaje global con role="status" (el contenedor ya existe en el HTML)
function announceStatus(mensaje) {
  const status = document.getElementById('global-status');
  if (!status) return;
  status.textContent = '';
  requestAnimationFrame(() => {
    status.textContent = mensaje;
  });
  clearTimeout(timerStatus);
  timerStatus = setTimeout(() => {
    status.textContent = '';
  }, 6000);
}

// Etiqueta que identifica el contenido generado por IA
function createAIBadge(texto = 'Sugerido por IA') {
  const badge = document.createElement('span');
  badge.className = 'badge badge-ia';
  badge.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-sparkle"/></svg>';
  badge.append(texto);
  return badge;
}

function crearBoton(texto, clase, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = clase;
  btn.textContent = texto;
  btn.addEventListener('click', onClick);
  return btn;
}

function crearParrafo(texto, clase) {
  const p = document.createElement('p');
  if (clase) p.className = clase;
  p.textContent = texto;
  return p;
}

// Ventana de confirmación con resumen (prevención de errores)
function confirmar({ titulo, filas = [], nota = '', textoOk = 'Confirmar', textoCancelar = 'Volver' }) {
  const dlg = document.getElementById('dlg-confirmar');
  const resumen = document.getElementById('dlg-confirmar-resumen');
  const btnOk = document.getElementById('btn-confirmar');
  const btnVolver = document.getElementById('btn-volver');

  document.getElementById('dlg-confirmar-titulo').textContent = titulo;
  document.getElementById('dlg-confirmar-nota').textContent = nota;
  resumen.textContent = '';
  filas.forEach(([clave, valor]) => {
    const fila = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = clave;
    dd.textContent = valor;
    fila.append(dt, dd);
    resumen.append(fila);
  });
  resumen.hidden = filas.length === 0;
  btnOk.textContent = textoOk;
  btnVolver.textContent = textoCancelar;
  btnOk.disabled = false;

  return new Promise((resolve) => {
    let respondido = false;
    const responder = (valor) => {
      if (respondido) return; // evita doble clic
      respondido = true;
      btnOk.disabled = true;
      btnOk.removeEventListener('click', alAceptar);
      btnVolver.removeEventListener('click', alVolver);
      dlg.removeEventListener('cancel', alCancelar);
      dlg.close();
      resolve(valor);
    };
    const alAceptar = () => responder(true);
    const alVolver = () => responder(false);
    const alCancelar = (e) => {
      e.preventDefault();
      responder(false);
    };
    btnOk.addEventListener('click', alAceptar);
    btnVolver.addEventListener('click', alVolver);
    dlg.addEventListener('cancel', alCancelar);
    dlg.showModal();
    btnOk.focus();
  });
}

function cargarPreferencias() {
  try {
    const guardadas = JSON.parse(localStorage.getItem(PREF_KEY));
    return { ...PREF_DEFAULT, ...guardadas };
  } catch (error) {
    return { ...PREF_DEFAULT };
  }
}

function guardarPreferencias(prefs) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch (error) {
    // Si el navegador no permite guardar, se mantiene solo en esta visita
  }
}

function aplicarLetraGrande(activo) {
  document.documentElement.classList.toggle('letra-grande', activo);
}

function initCommonUI() {
  const prefs = cargarPreferencias();
  aplicarLetraGrande(prefs.letraGrande);

  const dlg = document.getElementById('dlg-perfil');
  const form = document.getElementById('form-perfil');
  if (!dlg || !form) return;

  const llenarFormulario = (p) => {
    form.querySelectorAll('input[name="interes"]').forEach((chk) => {
      chk.checked = p.intereses.includes(chk.value);
    });
    document.getElementById('pref-distancia').value = p.distancia;
    document.getElementById('pref-letra').checked = p.letraGrande;
  };

  document.querySelectorAll('.btn-perfil').forEach((btn) => {
    btn.addEventListener('click', () => {
      llenarFormulario(cargarPreferencias());
      dlg.showModal();
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const nuevas = {
      intereses: [...form.querySelectorAll('input[name="interes"]:checked')].map((c) => c.value),
      distancia: document.getElementById('pref-distancia').value,
      letraGrande: document.getElementById('pref-letra').checked
    };
    guardarPreferencias(nuevas);
    aplicarLetraGrande(nuevas.letraGrande);
    dlg.close();
    announceStatus('Preferencias guardadas. Las sugerencias de IA las tomarán en cuenta.');
  });

  document.getElementById('btn-pref-restablecer').addEventListener('click', () => {
    guardarPreferencias(PREF_DEFAULT);
    llenarFormulario(PREF_DEFAULT);
    aplicarLetraGrande(false);
    announceStatus('Preferencias restablecidas.');
  });
}

/* =========================================================
   2. PANTALLA 1 - Trabajadores con poco tiempo libre
   Búsqueda en lenguaje natural + reserva con confirmación
   ========================================================= */

const espaciosData = [
  { id: 'cancha-deportiva', nombre: 'Cancha deportiva', tipo: 'canchas', minutos: 10, hora: '7:00 p. m.', dias: ['hoy', 'manana', 'sabado'] },
  { id: 'losa-norte', nombre: 'Losa multiusos Sector Norte', tipo: 'canchas', minutos: 18, hora: '8:00 p. m.', dias: ['manana', 'sabado'] },
  { id: 'parque-palmeras', nombre: 'Parque Zonal Las Palmeras', tipo: 'parques', minutos: 8, hora: '6:00 p. m.', dias: ['hoy', 'manana', 'sabado'] },
  { id: 'area-verde', nombre: 'Área verde comunitaria', tipo: 'parques', minutos: 12, hora: '7:30 p. m.', dias: ['hoy', 'sabado'] }
];

function initPantallaEspacios() {
  const searchForm = document.querySelector('.search-form');
  if (!searchForm) return;

  const searchInput = document.getElementById('input-ubicacion');
  const dateSelect = document.getElementById('select-fecha');
  const filterButtons = document.querySelectorAll('.btn-filter');
  const lista = document.getElementById('lista-espacios');
  const sinResultados = document.getElementById('sin-resultados');
  const iaBox = document.getElementById('ia-busqueda');
  const estadoReserva = document.getElementById('estado-reserva');

  let tipoActual = 'canchas';
  let reserva = null; // reserva confirmada (solo una a la vez)
  let reservaProcesada = false;

  const textoFecha = () => dateSelect.options[dateSelect.selectedIndex].text;

  function marcarFiltro(tipo) {
    tipoActual = tipo;
    filterButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.tipo === tipo));
    });
  }

  function actualizarTarjetaResultado() {
    const resultados = espaciosData
      .filter((e) => e.tipo === tipoActual && e.dias.includes(dateSelect.value))
      .sort((a, b) => a.minutos - b.minutos);

    lista.textContent = '';
    sinResultados.hidden = resultados.length > 0;

    resultados.forEach((espacio) => {
      const yaReservado = reserva && reserva.id === espacio.id && reserva.fecha === dateSelect.value;
      const li = document.createElement('li');
      li.innerHTML = `
        <article class="card space-card">
          <div class="card-header">
            <h3 class="card-title"></h3>
            <span class="badge badge-available">
              <svg class="icon icon-sm" aria-hidden="true"><use href="#i-check"/></svg>
              Disponible
            </span>
          </div>
          <p class="card-meta"></p>
          <button type="button" class="btn-primary btn-reservar"></button>
        </article>`;
      li.querySelector('.card-title').textContent = espacio.nombre;
      li.querySelector('.card-meta').textContent = `A ${espacio.minutos} minutos · ${espacio.hora}`;
      const btn = li.querySelector('.btn-reservar');
      btn.dataset.id = espacio.id;
      btn.textContent = yaReservado ? 'Reservado' : 'Reservar ahora';
      btn.disabled = Boolean(yaReservado);
      lista.append(li);
    });
  }

  // "IA" simulada: interpreta la frase y propone filtros
  function interpretarConsulta(texto) {
    const t = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const criterios = {};
    if (/cancha|futbol|fulbito|voley|basquet|deporte|losa/.test(t)) criterios.tipo = 'canchas';
    else if (/parque|area verde|picnic|pasear|jardin/.test(t)) criterios.tipo = 'parques';
    if (/hoy|ahora|esta noche|despues del trabajo/.test(t)) criterios.fecha = 'hoy';
    else if (/manana/.test(t)) criterios.fecha = 'manana';
    else if (/sabado|fin de semana/.test(t)) criterios.fecha = 'sabado';
    if (/cerca|cercan|al lado/.test(t)) criterios.cerca = true;
    return criterios;
  }

  function mostrarSugerenciaIA(consulta, criterios, anterior) {
    iaBox.textContent = '';
    iaBox.hidden = false;

    const header = document.createElement('div');
    header.className = 'ai-box-header';
    header.append(createAIBadge());

    const entendi = crearParrafo('');
    const strong = document.createElement('strong');
    strong.textContent = 'Entendí: ';
    entendi.append(strong, `«${consulta}»`);

    const chips = document.createElement('ul');
    chips.className = 'ai-criteria';
    chips.setAttribute('aria-label', 'Filtros aplicados por la IA');
    const prefs = cargarPreferencias();
    const etiquetas = [];
    if (criterios.tipo) etiquetas.push(criterios.tipo === 'canchas' ? 'Canchas' : 'Parques');
    if (criterios.fecha) etiquetas.push(dateSelect.querySelector(`option[value="${criterios.fecha}"]`).text);
    if (criterios.cerca) etiquetas.push(`Cerca (hasta ${prefs.distancia} km)`);
    etiquetas.forEach((txt) => {
      const li = document.createElement('li');
      li.textContent = txt;
      chips.append(li);
    });

    const motivo = crearParrafo('Ordené los resultados por cercanía y solo muestro espacios con horario libre. Puedes cambiar los filtros de abajo cuando quieras.', 'hint');

    const acciones = document.createElement('div');
    acciones.className = 'inline-actions';
    acciones.append(
      crearBoton('Deshacer', 'btn-outline btn-sm', () => {
        marcarFiltro(anterior.tipo);
        dateSelect.value = anterior.fecha;
        actualizarTarjetaResultado();
        iaBox.hidden = true;
        announceStatus('Se restauraron tus filtros anteriores.');
        searchInput.focus();
      }),
      crearBoton('Ocultar sugerencia', 'btn-outline btn-sm', () => {
        iaBox.hidden = true;
        searchInput.focus();
      })
    );

    iaBox.append(header, entendi, chips, motivo, acciones);
  }

  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const consulta = searchInput.value.trim();
    if (!consulta) {
      announceStatus('Escribe qué buscas, por ejemplo: «cancha para hoy».');
      searchInput.focus();
      return;
    }
    const criterios = interpretarConsulta(consulta);
    if (!criterios.tipo && !criterios.fecha) {
      iaBox.hidden = false;
      iaBox.textContent = '';
      iaBox.append(
        createAIBadge(),
        crearParrafo('No entendí bien lo que buscas. Prueba con palabras como «cancha», «parque», «hoy» o «mañana», o usa los filtros de abajo.')
      );
      return;
    }
    const anterior = { tipo: tipoActual, fecha: dateSelect.value };
    if (criterios.tipo) marcarFiltro(criterios.tipo);
    if (criterios.fecha) dateSelect.value = criterios.fecha;
    actualizarTarjetaResultado();
    mostrarSugerenciaIA(consulta, criterios, anterior);
    const total = lista.children.length;
    announceStatus(`La IA aplicó los filtros. ${total} ${total === 1 ? 'espacio disponible' : 'espacios disponibles'}.`);
  });

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      marcarFiltro(btn.dataset.tipo);
      actualizarTarjetaResultado();
    });
  });

  dateSelect.addEventListener('change', actualizarTarjetaResultado);

  // Reserva con confirmación
  lista.addEventListener('click', async (e) => {
    const btn = e.target.closest('.btn-reservar');
    if (!btn || btn.disabled) return;

    const espacio = espaciosData.find((x) => x.id === btn.dataset.id);

    if (reserva) {
      announceStatus('Ya tienes una reserva activa. Cancélala si quieres cambiar de espacio.');
      estadoReserva.querySelector('button')?.focus();
      return;
    }

    const ok = await confirmar({
      titulo: 'Confirma tu reserva',
      filas: [
        ['Espacio', espacio.nombre],
        ['Fecha', textoFecha()],
        ['Hora', espacio.hora],
        ['Distancia', `A ${espacio.minutos} minutos`]
      ],
      nota: 'Podrás cancelarla después si lo necesitas.',
      textoOk: 'Confirmar reserva'
    });

    if (!ok) {
      btn.focus();
      return;
    }

    // Corrección: bloqueo contra doble clic
    if (reservaProcesada) return;
    reservaProcesada = true;

    reserva = { id: espacio.id, fecha: dateSelect.value, codigo: `CP-${Math.floor(1000 + Math.random() * 9000)}` };
    actualizarTarjetaResultado();
    mostrarReservaConfirmada(espacio);
  });

  function mostrarReservaConfirmada(espacio) {
    estadoReserva.textContent = '';
    requestAnimationFrame(() => {
      const titulo = document.createElement('p');
      titulo.className = 'status-box-title';
      titulo.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>';
      titulo.append('Reserva confirmada');

      const detalle = crearParrafo(`${espacio.nombre} · ${textoFecha()} · ${espacio.hora} · Código: ${reserva.codigo}`);

      const btnCancelar = crearBoton('Cancelar reserva', 'btn-outline btn-sm', async () => {
        const ok = await confirmar({
          titulo: '¿Cancelar la reserva?',
          filas: [['Espacio', espacio.nombre], ['Código', reserva.codigo]],
          nota: 'El espacio quedará libre para otros vecinos.',
          textoOk: 'Sí, cancelar',
          textoCancelar: 'No, mantener'
        });
        if (!ok) {
          btnCancelar.focus();
          return;
        }
        reserva = null;
        reservaProcesada = false;
        estadoReserva.textContent = '';
        actualizarTarjetaResultado();
        announceStatus('Reserva cancelada. Puedes elegir otro espacio.');
        lista.querySelector('.btn-reservar')?.focus();
      });

      estadoReserva.append(titulo, detalle, btnCancelar);
    });
  }

  actualizarTarjetaResultado();
}

/* =========================================================
   3. PANTALLA 2 - Familias y grupos organizadores
   Asistente de planificación + compartir plan actualizado
   ========================================================= */

const parquesSugeridos = [
  {
    nombre: 'Parque Zonal Las Palmeras',
    motivos: ['Admite grupos de hasta 20 personas', 'Abre el sábado desde las 7:00 a. m.', 'No tiene restricciones de edad'],
    restringido: false,
    requisitos: [['ok', 'Acceso permitido'], ['info', 'Sin restricciones para el grupo']]
  },
  {
    nombre: 'Complejo Recreativo Municipal',
    motivos: ['Tiene losas deportivas y juegos', 'Abre el sábado de 8:00 a. m. a 6:00 p. m.'],
    restringido: false,
    requisitos: [['ok', 'Acceso permitido'], ['info', 'Menores de 12 años deben ir con un adulto']]
  },
  {
    nombre: 'Parque Ecológico La Loma',
    motivos: ['Tiene zona de picnic y senderos', 'Está a 12 minutos del punto de encuentro'],
    restringido: true,
    requisitos: [['alerta', 'Requiere inscripción previa'], ['alerta', 'Máximo 4 personas por grupo: el tuyo tiene 5']]
  }
];

const participantes = [
  { nombre: 'Ana', confirmado: true },
  { nombre: 'Luis', confirmado: true },
  { nombre: 'Carla', confirmado: true },
  { nombre: 'Pedro', confirmado: false },
  { nombre: 'Sofía', confirmado: false }
];

function initPantallaGrupo() {
  const asistente = document.getElementById('asistente-grupo');
  if (!asistente) return;

  const parqueNombre = document.getElementById('parque-nombre');
  const listaRequisitos = document.getElementById('lista-requisitos');
  const btnInvitar = document.getElementById('btn-invitar');
  const formInvitar = document.getElementById('form-invitar');
  const inputInvitado = document.getElementById('input-nombre-invitado');
  const errorInvitado = document.getElementById('error-invitado');
  const btnCompartir = document.getElementById('btn-compartir');
  const estadoCompartir = document.getElementById('estado-compartir');

  let idxSeleccionado = 0; // parque elegido por el usuario
  let idxVista = 0; // parque que muestra el asistente
  let version = 1;
  let simulacionHecha = false;

  const iconos = { ok: 'i-check', info: 'i-info', alerta: 'i-alert' };

  function renderRequisitos(parque) {
    listaRequisitos.textContent = '';
    parque.requisitos.forEach(([tipo, texto]) => {
      const li = document.createElement('li');
      li.className = `status-item ${tipo === 'alerta' ? 'status-warning' : tipo === 'ok' ? 'status-ok' : 'status-info'}`;
      li.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#${iconos[tipo]}"/></svg>`;
      const span = document.createElement('span');
      span.textContent = texto;
      li.append(span);
      listaRequisitos.append(li);
    });
  }

  function renderSugerenciaParque() {
    const parque = parquesSugeridos[idxVista];
    const esElElegido = idxVista === idxSeleccionado;
    asistente.textContent = '';

    const header = document.createElement('div');
    header.className = 'ai-box-header';
    const titulo = document.createElement('strong');
    titulo.textContent = 'Asistente de planificación';
    header.append(titulo, createAIBadge());

    const texto = crearParrafo('');
    texto.append(esElElegido ? 'Elegí ' : 'Otra opción: ');
    const nombre = document.createElement('strong');
    nombre.textContent = parque.nombre;
    texto.append(nombre, ' para 5 personas el sábado a las 9:00 a. m.');

    const porQue = document.createElement('details');
    porQue.className = 'ai-why';
    const summary = document.createElement('summary');
    summary.textContent = '¿Por qué lo sugiero?';
    const ul = document.createElement('ul');
    parque.motivos.forEach((m) => {
      const li = document.createElement('li');
      li.textContent = m;
      ul.append(li);
    });
    porQue.append(summary, ul);

    asistente.append(header, texto, porQue);

    if (parque.restringido) {
      const aviso = document.createElement('p');
      aviso.className = 'ai-warning';
      aviso.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-alert"/></svg>';
      aviso.append('Este parque tiene restricciones de acceso para tu grupo. Revisa los requisitos antes de elegirlo.');
      asistente.append(aviso);
    }

    const acciones = document.createElement('div');
    acciones.className = 'inline-actions';
    if (!esElElegido) {
      acciones.append(crearBoton('Usar este parque', 'btn-secondary btn-sm', () => aceptarParque(idxVista)));
    }
    acciones.append(crearBoton(esElElegido ? 'Ver otra opción' : 'Siguiente opción', 'btn-outline btn-sm', () => {
      idxVista = (idxVista + 1) % parquesSugeridos.length;
      renderSugerenciaParque();
    }));
    if (!esElElegido) {
      acciones.append(crearBoton('Mantener el actual', 'btn-outline btn-sm', () => {
        idxVista = idxSeleccionado;
        renderSugerenciaParque();
      }));
    }
    asistente.append(acciones);
  }

  function aceptarParque(idx) {
    idxSeleccionado = idx;
    idxVista = idx;
    const parque = parquesSugeridos[idx];
    parqueNombre.textContent = parque.nombre;
    renderRequisitos(parque);
    renderSugerenciaParque();
    version += 1;
    announceStatus(parque.restringido
      ? `Elegiste ${parque.nombre}. Atención: tiene restricciones para tu grupo.`
      : `Elegiste ${parque.nombre}. Requisitos actualizados.`);
  }

  function actualizarProgresoGrupo() {
    const total = participantes.length;
    const confirmados = participantes.filter((p) => p.confirmado).length;
    const progreso = document.getElementById('progreso-confirmacion');
    const badge = document.getElementById('badge-participantes');

    document.getElementById('txt-confirmados').textContent = `${confirmados} de ${total} confirmados`;
    document.getElementById('txt-total-participantes').textContent = `${total} participantes`;
    progreso.max = total;
    progreso.value = confirmados;
    progreso.textContent = `${confirmados} de ${total}`;

    const completo = confirmados === total;
    badge.textContent = completo ? 'Completo' : 'Pendiente';
    badge.className = `badge ${completo ? 'badge-complete' : 'badge-pending'}`;

    const lista = document.getElementById('lista-participantes');
    lista.textContent = '';
    participantes.forEach((p) => {
      const li = document.createElement('li');
      const nombre = document.createElement('span');
      nombre.textContent = p.nombre;
      const estado = document.createElement('span');
      estado.className = `badge ${p.confirmado ? 'badge-available' : 'badge-pending'}`;
      estado.textContent = p.confirmado ? 'Confirmado' : 'Pendiente';
      li.append(nombre, estado);
      lista.append(li);
    });
  }

  // Invitar participantes con validación
  function mostrarError(mensaje) {
    errorInvitado.textContent = mensaje;
    errorInvitado.hidden = !mensaje;
    inputInvitado.setAttribute('aria-invalid', String(Boolean(mensaje)));
  }

  function cerrarInvitar() {
    formInvitar.hidden = true;
    btnInvitar.setAttribute('aria-expanded', 'false');
    inputInvitado.value = '';
    mostrarError('');
    btnInvitar.focus();
  }

  btnInvitar.addEventListener('click', () => {
    const abrir = formInvitar.hidden;
    if (!abrir) {
      cerrarInvitar();
      return;
    }
    formInvitar.hidden = false;
    btnInvitar.setAttribute('aria-expanded', 'true');
    inputInvitado.focus();
  });

  document.getElementById('btn-cancelar-invitar').addEventListener('click', cerrarInvitar);

  formInvitar.addEventListener('submit', (e) => {
    e.preventDefault();
    const nombre = inputInvitado.value.trim();
    if (nombre.length < 2) {
      mostrarError('Escribe un nombre de al menos 2 letras.');
      inputInvitado.focus();
      return;
    }
    if (participantes.some((p) => p.nombre.toLowerCase() === nombre.toLowerCase())) {
      mostrarError(`${nombre} ya está en el grupo.`);
      inputInvitado.focus();
      return;
    }
    participantes.push({ nombre, confirmado: false });
    actualizarProgresoGrupo();
    version += 1;
    cerrarInvitar();
    announceStatus(`Invitación enviada a ${nombre}. Aparece como pendiente.`);
  });

  inputInvitado.addEventListener('input', () => {
    if (inputInvitado.getAttribute('aria-invalid') === 'true') mostrarError('');
  });

  // Compartir con resumen antes de confirmar
  btnCompartir.addEventListener('click', async () => {
    const parque = parquesSugeridos[idxSeleccionado];
    const confirmados = participantes.filter((p) => p.confirmado).length;
    const hora = new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });

    const ok = await confirmar({
      titulo: 'Revisa el plan antes de compartir',
      filas: [
        ['Actividad', 'Salida de fin de semana'],
        ['Fecha', 'Sábado · 9:00 a. m.'],
        ['Parque', parque.nombre],
        ['Participantes', `${confirmados} de ${participantes.length} confirmados`],
        ['Acceso', parque.restringido ? 'Con restricciones' : 'Permitido'],
        ['Actualizado', `Hoy, ${hora}`]
      ],
      nota: parque.restringido
        ? 'Atención: el parque tiene restricciones para tu grupo. Puedes volver y elegir otro.'
        : 'El enlace siempre mostrará la versión más reciente del plan.',
      textoOk: 'Compartir'
    });

    if (!ok) {
      btnCompartir.focus();
      return;
    }

    const enlace = `https://conectaparques.pe/plan/salida-fin-de-semana?v=${version}`;
    let copiado = false;
    try {
      await navigator.clipboard.writeText(enlace);
      copiado = true;
    } catch (error) {
      copiado = false;
    }

    estadoCompartir.textContent = '';
    requestAnimationFrame(() => {
      const titulo = document.createElement('p');
      titulo.className = 'status-box-title';
      titulo.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>';
      titulo.append(copiado ? 'Enlace copiado' : 'Enlace listo para compartir');
      const link = crearParrafo(enlace, 'status-link');
      const nota = crearParrafo(`Versión ${version} (actualizado hoy, ${hora}). Si cambias el plan, el enlace se actualiza solo.`, 'hint');
      estadoCompartir.append(titulo, link, nota);
    });
    announceStatus(copiado ? 'Enlace del plan copiado.' : 'Enlace del plan generado.');

    // Simulación: un participante confirma después de recibir el plan
    if (!simulacionHecha) {
      simulacionHecha = true;
      setTimeout(() => {
        const pendiente = participantes.find((p) => !p.confirmado);
        if (!pendiente) return;
        pendiente.confirmado = true;
        actualizarProgresoGrupo();
        const confirmadosAhora = participantes.filter((p) => p.confirmado).length;
        announceStatus(`${pendiente.nombre} confirmó su asistencia (${confirmadosAhora} de ${participantes.length}).`);
      }, 4000);
    }
  });

  renderRequisitos(parquesSugeridos[0]);
  renderSugerenciaParque();
  actualizarProgresoGrupo();
}

/* =========================================================
   4. PANTALLA 3 - Exploradores y baja familiaridad tecnológica
   Asistente multimodal (texto + voz simulada) y ayuda
   ========================================================= */

const recomendacionesIA = [
  {
    titulo: 'Parque recreativo',
    meta: 'A 15 min · Acceso gratuito',
    categoria: 'Recreación',
    icono: 'i-tree',
    distancia: '2 km',
    costo: 'Gratuito',
    traslado: '15 min',
    motivo: 'es al aire libre, no tiene costo y está cerca de ti',
    horario: '6:00 a. m. a 8:00 p. m.',
    condiciones: 'Juegos, bancas con sombra, baños y acceso para silla de ruedas',
    llegar: 'Buses 12 o 15, paradero Av. Principal'
  },
  {
    titulo: 'Circuito de ciclovía',
    meta: 'A 10 min · Acceso gratuito',
    categoria: 'Deportes',
    icono: 'i-route',
    distancia: '1.5 km',
    costo: 'Gratuito',
    traslado: '10 min',
    motivo: 'es una actividad física distinta, gratuita y con préstamo de bicicletas',
    horario: '5:00 a. m. a 9:00 p. m.',
    condiciones: 'Préstamo de bicicletas con DNI, casco obligatorio, ruta plana',
    llegar: 'A 2 cuadras del mercado central'
  },
  {
    titulo: 'Caminata en el bosque urbano',
    meta: 'A 25 min · S/ 3 de ingreso',
    categoria: 'Naturaleza',
    icono: 'i-compass',
    distancia: '4 km',
    costo: 'S/ 3 por persona',
    traslado: '25 min',
    motivo: 'es tranquila, al aire libre y en contacto con la naturaleza',
    horario: '7:00 a. m. a 5:00 p. m.',
    condiciones: 'Senderos señalizados, guía los sábados, llevar agua',
    llegar: 'Bus 20, paradero Bosque Municipal'
  }
];

// Corrección: armar la respuesta sin innerHTML (evita XSS)
function renderizarRespuestaSegura(contenedor, consultaUsuario, tituloSugerido) {
  contenedor.textContent = '';
  const em = document.createElement('em');
  em.textContent = `"${consultaUsuario}"`;
  const strong = document.createElement('strong');
  strong.textContent = tituloSugerido;
  contenedor.append('Para tu interés en ', em, ', te sugiero ', strong, '.');
}

function initPantallaExplorar() {
  const assistantForm = document.querySelector('.assistant-form');
  if (!assistantForm) return;

  const input = document.getElementById('input-asistente');
  const btnVoz = document.querySelector('.btn-voice');
  const btnVozTexto = btnVoz.querySelector('.btn-voice-text');
  const estadoVoz = document.getElementById('estado-voz');
  const vozConfirmacion = document.getElementById('voz-confirmacion');
  const respuesta = document.getElementById('respuesta-ia');
  const manual = document.getElementById('busqueda-manual');
  const origen = document.getElementById('origen-recomendacion');
  const btnDetalles = document.getElementById('btn-detalles');
  const detalles = document.getElementById('detalles-actividad');

  let idxReco = 0;
  let timerVoz = null;
  let escuchando = false;

  function elegirSegunConsulta(texto) {
    const t = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (/deporte|bici|correr|ejercicio|activo/.test(t)) return 1;
    if (/tranquil|caminar|naturaleza|bosque|aire libre|relaj/.test(t)) return 2;
    if (/familia|ninos|gratis|juegos|parque/.test(t)) return 0;
    // Si no hay pistas, se usa la preferencia guardada
    const prefs = cargarPreferencias();
    const idx = recomendacionesIA.findIndex((r) => prefs.intereses.includes(r.categoria));
    return idx >= 0 ? idx : 0;
  }

  // Actualiza la tarjeta recomendada y "Antes de visitar"
  function aplicarActividad(item, porIA) {
    document.getElementById('actividad-titulo').textContent = item.titulo;
    document.getElementById('actividad-meta').textContent = item.meta;
    document.querySelector('.activity-icon use').setAttribute('href', `#${item.icono}`);
    document.getElementById('det-horario').textContent = item.horario;
    document.getElementById('det-condiciones').textContent = item.condiciones;
    document.getElementById('det-llegar').textContent = item.llegar;
    document.getElementById('info-distancia').textContent = item.distancia;
    document.getElementById('info-costo').textContent = item.costo;
    document.getElementById('info-traslado').textContent = item.traslado;
    origen.hidden = !porIA;
  }

  function mostrarRecomendacionIA(consultaUsuario) {
    const item = recomendacionesIA[idxReco];
    respuesta.hidden = false;
    respuesta.textContent = '';

    const header = document.createElement('div');
    header.className = 'ai-box-header';
    header.append(createAIBadge('Respuesta generada por IA'));

    const texto = document.createElement('p');
    renderizarRespuestaSegura(texto, consultaUsuario, item.titulo);

    const motivo = crearParrafo(`Te lo sugiero porque ${item.motivo}. Puede no ser perfecto: revisa los datos antes de ir.`, 'hint');

    const acciones = document.createElement('div');
    acciones.className = 'inline-actions';
    acciones.append(
      crearBoton('Me sirve', 'btn-secondary btn-sm', () => {
        aplicarActividad(item, true);
        respuesta.hidden = true;
        announceStatus(`Listo: ${item.titulo}. Revisa distancia, costo y tiempo antes de ir.`);
        document.getElementById('heading-recomendadas').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }),
      crearBoton('Otra opción', 'btn-outline btn-sm', () => {
        idxReco = (idxReco + 1) % recomendacionesIA.length;
        mostrarRecomendacionIA(consultaUsuario);
      }),
      crearBoton('Prefiero buscar yo', 'btn-outline btn-sm', () => {
        respuesta.hidden = true;
        manual.hidden = false;
        manual.querySelector('.chip').focus();
        announceStatus('Búsqueda manual activada. Elige una categoría.');
      })
    );

    respuesta.append(header, texto, motivo, acciones);
  }

  function consultarAsistente(consulta) {
    idxReco = elegirSegunConsulta(consulta);
    vozConfirmacion.hidden = true;
    mostrarRecomendacionIA(consulta);
  }

  assistantForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const consulta = input.value.trim();
    if (!consulta) {
      announceStatus('Escribe qué te gustaría hacer o usa uno de los ejemplos.');
      input.focus();
      return;
    }
    consultarAsistente(consulta);
  });

  document.querySelectorAll('.chip[data-consulta]').forEach((chip) => {
    chip.addEventListener('click', () => {
      input.value = chip.dataset.consulta;
      consultarAsistente(chip.dataset.consulta);
    });
  });

  // Búsqueda manual por categoría (sin IA)
  manual.querySelectorAll('.chip[data-categoria]').forEach((chip) => {
    chip.addEventListener('click', () => {
      manual.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', 'false'));
      chip.setAttribute('aria-pressed', 'true');
      const item = recomendacionesIA.find((r) => r.categoria === chip.dataset.categoria);
      aplicarActividad(item, false);
      announceStatus(`Mostrando ${item.titulo} (${item.categoria}).`);
    });
  });

  // Voz simulada: se puede detener y corregir
  function iniciarEscucha() {
    escuchando = true;
    btnVoz.setAttribute('aria-pressed', 'true');
    btnVozTexto.textContent = 'Detener';
    estadoVoz.hidden = false;
    vozConfirmacion.hidden = true;
    announceStatus('Escuchando. Toca «Detener» cuando quieras.');
    timerVoz = setTimeout(() => finalizarEscuchaSimulada(true), 3000);
  }

  function finalizarEscuchaSimulada(completa) {
    clearTimeout(timerVoz);
    escuchando = false;
    btnVoz.setAttribute('aria-pressed', 'false');
    btnVozTexto.textContent = 'Hablar';
    estadoVoz.hidden = true;

    if (!completa) {
      announceStatus('Escucha detenida. No se envió nada.');
      return;
    }

    const entendido = 'quiero caminar al aire libre';
    input.value = entendido;
    announceStatus('Te escuché. Revisa si entendí bien antes de buscar.');
    vozConfirmacion.hidden = false;
    vozConfirmacion.textContent = '';

    const header = document.createElement('div');
    header.className = 'ai-box-header';
    header.append(createAIBadge('Voz interpretada por IA'));

    const texto = crearParrafo('');
    texto.append('Entendí: ');
    const strong = document.createElement('strong');
    strong.textContent = `«${entendido}»`;
    texto.append(strong, '. ¿Es correcto?');

    const acciones = document.createElement('div');
    acciones.className = 'inline-actions';
    acciones.append(
      crearBoton('Sí, buscar', 'btn-secondary btn-sm', () => consultarAsistente(input.value.trim() || entendido)),
      crearBoton('Corregir', 'btn-outline btn-sm', () => {
        vozConfirmacion.hidden = true;
        input.focus();
        input.select();
      })
    );
    vozConfirmacion.append(header, texto, acciones);
    acciones.querySelector('button').focus();
  }

  btnVoz.addEventListener('click', () => {
    if (escuchando) finalizarEscuchaSimulada(false);
    else iniciarEscucha();
  });

  // Ver detalles (revelación progresiva)
  btnDetalles.addEventListener('click', () => {
    const abrir = detalles.hidden;
    detalles.hidden = !abrir;
    btnDetalles.setAttribute('aria-expanded', String(abrir));
    btnDetalles.textContent = abrir ? 'Ocultar detalles' : 'Ver detalles';
  });

  // Necesito ayuda: guía paso a paso
  const dlgAyuda = document.getElementById('dlg-ayuda');
  const chkLetra = document.getElementById('ayuda-letra');

  document.querySelector('.btn-help').addEventListener('click', () => {
    chkLetra.checked = cargarPreferencias().letraGrande;
    dlgAyuda.showModal();
  });

  document.getElementById('btn-cerrar-guia').addEventListener('click', () => {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    dlgAyuda.close();
  });

  chkLetra.addEventListener('change', () => {
    const prefs = cargarPreferencias();
    prefs.letraGrande = chkLetra.checked;
    guardarPreferencias(prefs);
    aplicarLetraGrande(prefs.letraGrande);
  });

  document.getElementById('btn-leer-guia').addEventListener('click', () => {
    if (!('speechSynthesis' in window)) {
      announceStatus('Tu navegador no puede leer en voz alta. Sigue los pasos escritos.');
      return;
    }
    speechSynthesis.cancel();
    const pasos = [...document.querySelectorAll('#pasos-ayuda li')].map((li, i) => `Paso ${i + 1}. ${li.textContent}`).join(' ');
    const voz = new SpeechSynthesisUtterance(pasos);
    voz.lang = 'es-PE';
    speechSynthesis.speak(voz);
  });
}
