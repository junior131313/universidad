'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const toast = $('#toast');
let toastTimer;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

// Segment navigation: each tab opens a complete interface for its audience.
const tabs = $$('.segment-tab');
const panels = $$('.screen-panel');
function switchScreen(name) {
  tabs.forEach(tab => {
    const active = tab.dataset.screen === name;
    tab.classList.toggle('active', active);
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  panels.forEach(panel => {
    const active = panel.dataset.panel === name;
    panel.classList.toggle('active', active);
    panel.hidden = !active;
  });
}
tabs.forEach(tab => tab.addEventListener('click', () => switchScreen(tab.dataset.screen)));

// Defaults use the visitor's local date without hard-coding a past/future date.
const today = new Date();
const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
$('#visitDate').value = localDate;
$('#planDate').value = localDate;

// Quick search and filtering.
const quickFeedback = $('#quickFeedback');
function filterSpaces() {
  const kind = $('#spaceType').value;
  const time = $('#visitTime').value;
  let visible = 0;
  $$('.space-card').forEach(card => {
    const matchesKind = kind === 'all' || card.dataset.kind === kind;
    const matchesTime = time === 'any' || card.dataset.time.split(' ').includes(time);
    const show = matchesKind && matchesTime;
    card.hidden = !show;
    if (show) visible++;
  });
  $('#resultCount').textContent = `${visible} ${visible === 1 ? 'opción disponible' : 'opciones disponibles'} según tus filtros`;
  quickFeedback.textContent = visible ? 'Resultados actualizados. Revisa los detalles antes de reservar.' : 'No encontramos espacios con esos filtros. Prueba otro horario o categoría.';
}
$('#searchSpaces').addEventListener('click', filterSpaces);
$('#spaceType').addEventListener('change', filterSpaces);
$('#visitTime').addEventListener('change', filterSpaces);
$('#clearFilters').addEventListener('click', () => {
  $('#spaceType').value = 'all'; $('#visitTime').value = 'any';
  $$('.space-card').forEach(card => card.hidden = false);
  $('#resultCount').textContent = 'Opciones cerca de ti';
  quickFeedback.textContent = 'Filtros restablecidos.';
});
$('#useLocation').addEventListener('click', () => {
  if (!navigator.geolocation) { quickFeedback.textContent = 'Tu navegador no permite consultar la ubicación. Puedes escribirla manualmente.'; return; }
  quickFeedback.textContent = 'Solicitando permiso de ubicación…';
  navigator.geolocation.getCurrentPosition(
    position => { $('#locationInput').value = `${position.coords.latitude.toFixed(3)}, ${position.coords.longitude.toFixed(3)}`; quickFeedback.textContent = 'Ubicación obtenida en este dispositivo. La búsqueda es una demostración local.'; },
    () => { quickFeedback.textContent = 'No se obtuvo permiso de ubicación. Puedes escribir una zona manualmente.'; },
    { enableHighAccuracy: false, timeout: 7000 }
  );
});

// Accessible dialog helper for details, reservation and guided actions.
const dialog = $('#appDialog');
const dialogTitle = $('#dialogTitle');
const dialogBody = $('#dialogBody');
let dialogAction = null;
function openDialog(title, body, actionLabel = 'Continuar', action = null, symbol = '✳') {
  dialogTitle.textContent = title;
  dialogBody.innerHTML = body;
  $('#confirmDialog').textContent = actionLabel;
  $('#dialogSymbol').textContent = symbol;
  dialogAction = action;
  $('#confirmDialog').hidden = !action;
  $('#cancelDialog').textContent = action ? 'Cancelar' : 'Cerrar';
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}
function closeDialog() { if (dialog.open) dialog.close(); else dialog.removeAttribute('open'); }
$('#closeDialog').addEventListener('click', closeDialog);
$('#cancelDialog').addEventListener('click', closeDialog);
$('#confirmDialog').addEventListener('click', () => { if (dialogAction) dialogAction(); closeDialog(); });
dialog.addEventListener('click', event => { if (event.target === dialog) closeDialog(); });

$$('.reserve-button').forEach(button => button.addEventListener('click', () => {
  const place = button.dataset.place;
  openDialog(place, `<p>Consulta la información del espacio y selecciona un horario disponible. Esta demostración no procesa pagos ni genera una reserva real.</p><div class="dialog-info"><strong>Disponibilidad referencial</strong><p>Hoy · 5:00 p. m. · 6:00 p. m. · 7:00 p. m.</p></div>`, 'Confirmar selección', () => {
    quickFeedback.textContent = `Selección registrada en la demostración: ${place}. No se ha generado una reserva real.`;
    showToast('Selección guardada en esta demostración');
  }, '⌖');
}));

// Group planner: allow local participant additions and live progress.
let participants = [
  { initials: 'LM', name: 'Lucía M.', role: 'Organizadora', status: 'Confirmado', tone: 'mint' },
  { initials: 'AR', name: 'Andrés R.', role: 'Invitado', status: 'Confirmado', tone: 'peach' },
  { initials: 'CV', name: 'Camila V.', role: 'Invitada', status: 'Pendiente', tone: 'lilac' }
];
function renderParticipants() {
  const list = $('#participantsList');
  list.innerHTML = participants.map(person => `<div class="participant"><span class="person-avatar ${person.tone}">${person.initials}</span><span><strong>${escapeHTML(person.name)}</strong><small>${escapeHTML(person.role)}</small></span><span class="${person.status === 'Confirmado' ? 'confirm-status' : 'pending-status'}">${person.status}</span></div>`).join('');
  const confirmed = participants.filter(p => p.status === 'Confirmado').length;
  $('#participantCount').textContent = `${confirmed} / ${participants.length}`;
  $('#participantProgress').style.width = `${Math.round(confirmed / Math.max(participants.length, 1) * 100)}%`;
}
function escapeHTML(value) { return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
$('#addParticipant').addEventListener('click', () => {
  openDialog('Añadir participante', '<p>Escribe el nombre de la persona que quieres invitar al plan.</p><label class="form-label" for="newParticipantName">Nombre</label><input id="newParticipantName" class="full-input" maxlength="40" placeholder="Nombre del participante">', 'Añadir', () => {
    const input = $('#newParticipantName');
    const name = input?.value.trim();
    if (!name) { showToast('Escribe un nombre para continuar'); return; }
    if (participants.length >= 12) { showToast('El prototipo admite hasta 12 participantes'); return; }
    const initials = name.split(/\s+/).slice(0,2).map(part => part[0].toUpperCase()).join('');
    participants.push({ initials, name, role: 'Invitado', status: 'Pendiente', tone: ['mint','peach','lilac'][participants.length % 3] });
    renderParticipants(); $('#groupFeedback').textContent = `${name} se añadió como invitado pendiente.`;
    showToast('Participante añadido al plan');
  }, '＋');
  setTimeout(() => $('#newParticipantName')?.focus(), 0);
});
function getPlanSummary() {
  const date = $('#planDate').value || 'Fecha por definir';
  const place = $('#planPlace').value;
  const time = $('#planTime').value || 'Hora por definir';
  const name = $('#planName').value.trim() || 'Salida de fin de semana';
  return `${name}\nFecha: ${date}\nHora: ${time}\nLugar: ${place}\nParticipantes: ${participants.length}`;
}
$('#copyPlan').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(getPlanSummary()); $('#groupFeedback').textContent = 'Resumen copiado. Puedes pegarlo en tu chat de grupo.'; showToast('Resumen copiado'); }
  catch { $('#groupFeedback').textContent = getPlanSummary().replaceAll('\n', ' · '); showToast('El resumen está disponible en esta sección; copia el texto manualmente.'); }
});
$('#sharePlan').addEventListener('click', async () => {
  const summary = getPlanSummary();
  if (navigator.share) {
    try { await navigator.share({ title: 'Plan de Conecta Parques', text: summary }); $('#groupFeedback').textContent = 'Se abrió la opción de compartir de tu dispositivo.'; }
    catch (error) { if (error.name !== 'AbortError') showToast('No se pudo abrir el menú de compartir.'); }
  } else {
    try { await navigator.clipboard.writeText(summary); $('#groupFeedback').textContent = 'Resumen copiado para compartirlo por mensajería.'; showToast('Resumen copiado para compartir'); }
    catch { $('#groupFeedback').textContent = summary.replaceAll('\n', ' · '); }
  }
});

// AI-like assistant: transparent local simulation, no external model or data transfer.
const assistantReplies = [
  { terms: ['tranquil','gratis','descans','naturaleza'], text: 'Podrías empezar con una caminata tranquila en el Parque de la Arboleda. Está a unos 2 km, el acceso es gratuito y el traslado estimado es de 15 minutos. Revisa las condiciones antes de salir.' },
  { terms: ['ejercicio','deporte','físic','cancha','principiante'], text: 'Una opción es el deporte recreativo en la Cancha Los Álamos. Está a unos 3 km y hay horarios referenciales por la tarde. Puedes revisar el espacio y decidir si se ajusta a tu experiencia.' },
  { terms: ['familia','niñ','grupo','compart'], text: 'Para compartir, puedes organizar una visita al Parque de la Arboleda. Revisa primero el acceso y comparte el plan para que todas las personas tengan la misma información.' },
  { terms: ['bicic','cicl','ruta'], text: 'La Ruta verde del río puede ser una alternativa para recorrer al aire libre. Consulta el estado de la ruta y las condiciones de seguridad antes de desplazarte.' }
];
function assistantReply(query) {
  const normalized = query.toLowerCase();
  const match = assistantReplies.find(item => item.terms.some(term => normalized.includes(term)));
  return match?.text || 'Puedo ayudarte a explorar parques, canchas y ciclovías. Cuéntame si prefieres una actividad tranquila, hacer ejercicio, salir en familia o qué presupuesto y tiempo tienes disponibles.';
}
function appendAssistantMessage(text, kind = 'assistant') {
  const message = document.createElement('div');
  message.className = 'assistant-message';
  message.style.marginLeft = kind === 'user' ? 'auto' : '0';
  message.style.background = kind === 'user' ? '#e4f2e8' : '#fff';
  const paragraph = document.createElement('p'); paragraph.textContent = text;
  message.append(paragraph); $('.assistant-card').insertBefore(message, $('.suggestion-chips'));
}
$('#assistantForm').addEventListener('submit', event => {
  event.preventDefault();
  const input = $('#assistantInput'); const query = input.value.trim();
  if (!query) { input.focus(); return; }
  appendAssistantMessage(query, 'user'); input.value = '';
  setTimeout(() => appendAssistantMessage(assistantReply(query)), 250);
});
$$('.suggestion-chips button').forEach(button => button.addEventListener('click', () => {
  $('#assistantInput').value = button.dataset.prompt;
  $('#assistantForm').requestSubmit();
}));
$('#voiceButton').addEventListener('click', () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { $('#voiceNote').textContent = 'El reconocimiento de voz no está disponible en este navegador. Puedes escribir tu consulta.'; return; }
  const recognition = new SpeechRecognition(); recognition.lang = 'es-PE'; recognition.interimResults = false;
  $('#voiceNote').textContent = 'Escuchando… habla ahora.';
  recognition.onresult = event => { $('#assistantInput').value = event.results[0][0].transcript; $('#voiceNote').textContent = 'Texto reconocido. Revísalo y envíalo cuando estés listo.'; $('#assistantInput').focus(); };
  recognition.onerror = () => { $('#voiceNote').textContent = 'No se pudo reconocer la voz. Puedes escribir tu consulta.'; };
  recognition.onend = () => { if ($('#voiceNote').textContent === 'Escuchando… habla ahora.') $('#voiceNote').textContent = 'No se detectó una frase. Puedes intentarlo de nuevo o escribir.'; };
  recognition.start();
});

$$('.detail-button').forEach(button => button.addEventListener('click', () => {
  const activity = button.dataset.activity;
  const details = activity.includes('Caminata')
    ? '<p>Una opción recreativa y tranquila para disfrutar de áreas verdes.</p><div class="dialog-info"><strong>Distancia:</strong> 2 km<br><strong>Traslado estimado:</strong> 15 min<br><strong>Costo:</strong> Gratuito<br><strong>Recomendación:</strong> verifica el horario y las condiciones del parque.</div>'
    : '<p>Una alternativa de actividad física recreativa. No necesitas experiencia previa para consultar disponibilidad.</p><div class="dialog-info"><strong>Distancia:</strong> 3 km<br><strong>Traslado estimado:</strong> 20 min<br><strong>Costo referencial:</strong> Desde S/ 12<br><strong>Recomendación:</strong> revisa los horarios y la disponibilidad.</div>';
  openDialog(activity, details, 'Entendido', () => showToast('Puedes comparar esta opción con otras actividades'), '♧');
}));
$('#guidedHelp').addEventListener('click', () => openDialog('Te acompañamos paso a paso', '<p>1. Elige una actividad.<br>2. Revisa distancia, tiempo y costo.<br>3. Consulta las condiciones de acceso.<br>4. Decide si deseas visitar el espacio.</p><p>No se realiza ninguna gestión sin tu confirmación.</p>', 'Entendido', () => showToast('Puedes continuar a tu propio ritmo'), '♡'));
$('#profileButton').addEventListener('click', () => openDialog('Tu perfil', '<p>Esta es una vista demostrativa. Las preferencias y los datos de cuenta no se guardan ni se envían a ningún servidor.</p><div class="dialog-info"><strong>Preferencias</strong><br>Actividades al aire libre<br>Notificaciones: desactivadas en el prototipo</div>', 'Cerrar', null, '◉'));

// Make generated modal content visually consistent with the application.
const extraStyle = document.createElement('style');
extraStyle.textContent = '.dialog-info{background:#f4f8f4;border:1px solid #e4eee6;border-radius:11px;padding:12px;font-size:11px;line-height:1.8;color:#52675a;margin-top:12px}.dialog-info strong{color:#1d4933}';
document.head.append(extraStyle);
