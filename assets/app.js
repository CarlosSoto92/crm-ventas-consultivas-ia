import {
  advanceClock, ageSince, applyAction, followUpAfterCorrection, isCorrectionActive, loadStore, metrics, resetCase, stageOrder, stages
} from './domain.js';

const app = document.querySelector('#app');
const announcement = document.querySelector('#announce');
const storageKey = 'crm-ventas-consultivas-demo-v2';
const longDate = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const labels = {
  need: 'Necesidad', decisionMaker: 'Quién decide', objection: 'Objeción', nextStep: 'Siguiente paso'
};
const verifiedFacts = {
  elena: {
    need: { value: 'Usar una sesión de orientación durante el primer mes', sourceId: 'N1' },
    decisionMaker: { value: 'Elena decide y recibe seguimiento por teléfono', sourceId: 'N1' },
    objection: { value: 'Quiere entender la diferencia entre modalidad anual y mensual', sourceId: 'N2' },
    nextStep: { value: 'Comparar las dos modalidades en la siguiente llamada', sourceId: 'N2' }
  },
  rafa: {
    need: { value: 'Orientación inicial para Rafael', sourceId: 'N2' },
    decisionMaker: { value: 'Rafael decide; Lucía recibe el seguimiento por WhatsApp', sourceId: 'N1' },
    objection: { value: 'Lucía pregunta si hay visitas a domicilio incluidas', sourceId: 'N2' },
    nextStep: { value: 'Verificar la ficha y responder por escrito a Lucía', sourceId: 'N2' }
  }
};
const primaryStages = stageOrder.filter(key => !['lost', 'notRenewed'].includes(key));
const correction = 'Confirmar por escrito si existe servicio a domicilio antes de ofrecerlo.';
let cases, catalog, store, recordings;
let resultMode = 'review';
let aiOpen = false;
let feedback = null;

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value).replace(/[&<>"']/g, char => entities[char]);
const dateLabel = (date, formatter = shortDate) => formatter.format(new Date(date + 'T00:00:00Z'));
const time = (date, formatter) => '<time datetime="' + esc(date) + '">' + dateLabel(date, formatter) + '</time>';

async function json(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error('Archivo no disponible');
  return response.json();
}

function readStorage() {
  try { return localStorage.getItem(storageKey); }
  catch { return null; }
}

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(store)); }
  catch { /* The current session still works when storage is disabled. */ }
}

function current() {
  return {
    scenario: cases.find(item => item.id === store.selected),
    record: store.cases.find(item => item.id === store.selected)
  };
}

function rate(value) {
  return value.total ? Math.round(100 * value.count / value.total) + '%' : 'Sin datos';
}

function metric(label, value, detail = '') {
  return '<article class="metric"><span>' + label + '</span><strong>' + value +
    '</strong>' + (detail ? '<small>' + detail + '</small>' : '') + '</article>';
}

function metricRate(label, value) {
  return metric(label, rate(value), value.total ? value.count + ' de ' + value.total : '');
}

function button(label, action, options = {}) {
  const { emphasis = '', value, disabled } = options;
  return '<button type="button" class="button ' + emphasis + '" data-action="' + action + '"' +
    (value !== undefined ? ' data-value="' + esc(value) + '"' : '') + (disabled ? ' disabled' : '') +
    '>' + label + '</button>';
}

function submit(label) {
  return '<button class="button primary" type="submit">' + label + '</button>';
}

function pill(label, positive = false) {
  return '<span class="pill' + (positive ? ' ok' : '') + '">' + esc(label) + '</span>';
}

function checklist(legend, name, items, checked = []) {
  return '<fieldset><legend>' + legend + '</legend>' +
    items.map(([key, label]) => '<label class="option"><input type="checkbox" name="' +
      name + '" value="' + esc(key) + '"' + (checked.includes(key) ? ' checked' : '') + '> ' + esc(label) + '</label>').join('') +
    '</fieldset>';
}

function renderSide() {
  const ordered = store.cases.filter(record => record.task).sort((a, b) =>
    Number(b.task.due < store.date) - Number(a.task.due < store.date) ||
    Number(b.stage === 'new') - Number(a.stage === 'new') || a.task.due.localeCompare(b.task.due));
  const cards = cases.map(item => {
    const record = store.cases.find(value => value.id === item.id);
    return '<button class="case-card" type="button" data-action="select" data-value="' + item.id +
      '" aria-pressed="' + (store.selected === item.id) + '"><strong>' + esc(item.title) + '</strong><small>' +
      esc(item.segment) + ' · ' + esc(stages[record.stage]) + ' · ' + ageSince(record.since, store.date) + ' d</small></button>';
  }).join('');
  const queue = ordered.map(record => {
    const scenario = cases.find(item => item.id === record.id);
    const late = record.task.due < store.date;
    return '<li><button type="button" data-action="select" data-value="' + record.id + '"><strong>' +
      esc(scenario.holder) + '</strong><small>' + esc(record.task.label) + '</small><small class="' +
      (late ? 'late' : '') + '">' + (late ? 'Vencida · ' : '') + time(record.task.due) + ' · ' +
      esc(record.task.owner) + '</small></button></li>';
  }).join('');
  return '<aside class="panel cases-panel" aria-labelledby="cases-title">' +
    '<div class="panel-head"><h2 id="cases-title">Cartera de demostración</h2></div>' +
    '<div class="side-section"><h3>Casos disponibles</h3><div class="case-list">' + cards + '</div></div></aside><aside class="panel work-panel" aria-label="Agenda de la cartera">' +
    '<div class="side-section"><h3>Reloj simulado</h3><p class="clock">' + time(store.date, longDate) + '</p>' +
    '<div class="controls">' + button('Un día', 'clock', { value: 1 }) + button('Una semana', 'clock', { value: 7 }) + '</div></div>' +
    '<div class="side-section"><h3>Cola de trabajo</h3>' +
    (queue ? '<ul class="queue">' + queue + '</ul>' : '<p class="meta">La cartera está al día.</p>') + '</div></aside>';
}

function renderStage(record) {
  const strip = primaryStages.map(key => {
    const active = key === record.stage;
    const className = active ? 'current' : record.reached.includes(key) ? 'done' : '';
    return '<li class="' + className + '"' + (active ? ' aria-current="step"' : '') + '>' + stages[key] + '</li>';
  }).join('');
  const last = primaryStages.includes(record.stage) ? '' : '<li class="current" aria-current="step">' + stages[record.stage] + '</li>';
  return '<ol class="stage-strip" aria-label="Etapas de la oportunidad">' + strip + last + '</ol>';
}

function renderNext(record) {
  if (!record.task) return '<p><strong>Sin seguimiento pendiente.</strong>' + (record.result ? ' Motivo: ' + esc(record.result) + '.' : '') + '</p>';
  return '<div class="next-layout"><div><p>' + esc(record.task.label) + '</p><p class="meta">Responsable: ' +
    esc(record.task.owner) + '</p></div><p class="due">' + time(record.task.due, longDate) + '</p></div>';
}

function renderAdvice(scenario, record) {
  if (scenario.id !== 'rafa') return '';
  const canSchedule = ['contacted', 'diagnosed'].includes(record.stage) && !record.verificationPlanned;
  const scheduled = record.verificationPlanned && ['contacted', 'diagnosed', 'proposal'].includes(record.stage);
  const contact = record.noContact ? 'Nadie. Lucía pidió detener el contacto y cancelé el seguimiento pendiente.' :
    'Yo, por WhatsApp a Lucía, cuando termine la verificación. La IA solo ordena notas y prepara un borrador interno.';
  const fact = (term, text, tone = '') => '<div' + (tone ? ' class="' + tone + '"' : '') + '><dt>' + term + '</dt><dd>' + text + '</dd></div>';
  return '<section class="advice" aria-labelledby="advice-title">' +
    '<h3 class="section-title" id="advice-title">La consulta de Lucía</h3>' +
    '<blockquote>“¿La membresía incluye visitas a domicilio para Rafael?”</blockquote>' +
    '<dl class="advice-facts">' +
    fact('Quién decide', 'Rafael. Lucía investiga por él y autorizó que la contactara por WhatsApp.') +
    fact('Confirmado en la ficha', 'Una sesión inicial de orientación.', 'confirmed') +
    fact('Falta verificar', 'Si incluye visitas a domicilio. No lo ofrezco hasta confirmarlo por escrito.', 'pending') +
    fact('Quién contacta', contact) +
    '</dl>' +
    (record.stage === 'new' ? '<div class="controls">' +
      button('Registrar la conversación', 'contact', { emphasis: 'primary' }) +
      button('Detener contacto', 'stop', { emphasis: 'danger' }) + '</div>' : '') +
    (canSchedule ? '<div class="controls">' + button('Agendar verificación y seguimiento', 'planVerification', { emphasis: 'primary' }) +
      (record.stage === 'contacted' ? button('Detener contacto', 'stop', { emphasis: 'danger' }) : '') + '</div>' : '') +
    (scheduled ? '<p class="meta">Verificación agendada. El responsable y la fecha están en Próxima tarea.</p>' : '') + '</section>';
}

function renderOperation(scenario, record) {
  const stop = button('Detener contacto', 'stop', { emphasis: 'danger' });
  switch (record.stage) {
    case 'new':
      if (scenario.status === 'reached') {
        return '<p>El caso registra una conversación efectiva por ' + esc(scenario.channel) + '.</p><div class="controls">' +
          button('Registrar contacto', 'contact', { emphasis: 'primary' }) + stop + '</div>';
      }
      return '<p>Intentos registrados: ' + record.attempts.length + ' de 3.</p><div class="controls">' +
        button('Registrar intento sin respuesta', 'attempt', { emphasis: 'primary' }) + stop + '</div>';
    case 'contacted': {
      const facts = verifiedFacts[scenario.id];
      const items = Object.entries(labels).map(([key, label]) =>
        [key, label + ' · ' + facts[key].value + ' (' + facts[key].sourceId + ')']);
      return '<form class="operate" data-form="diagnose">' + checklist('Confirma el diagnóstico con las notas', 'checked', items) +
        '<div class="controls">' + submit('Confirmar diagnóstico') + stop + '</div></form>';
    }
    case 'diagnosed': {
      const terms = catalog.terms.map(term => [term.id, term.text]);
      const pending = scenario.id === 'rafa' ? '<p class="meta">Duda abierta: confirmar si existe servicio a domicilio antes de ofrecerlo.</p>' : '';
      return '<form class="operate" data-form="propose">' + checklist('Condiciones de la ficha ' + esc(catalog.version), 'termIds', terms) +
        pending + '<div class="controls">' + submit('Registrar propuesta') + stop + '</div></form>';
    }
    case 'proposal':
      return '<p class="meta">Propuesta ' + record.proposal.revision + ' · Ficha ' + esc(record.proposal.version) + ' · ' + record.proposal.termIds.map(esc).join(', ') + '</p>' +
        (record.proposal.pending.length ? '<p>Duda abierta: ' + record.proposal.pending.map(esc).join(' ') + '</p>' : '') +
        '<div class="controls">' + button(record.signed ? 'Firma registrada' : 'Registrar firma', 'sign', { disabled: record.signed }) +
        button(record.paid ? 'Cobro registrado' : 'Registrar cobro', 'pay', { disabled: record.paid }) +
        button('Confirmar contratación', 'contract', { emphasis: 'primary', disabled: !(record.signed && record.paid) }) + stop + '</div>';
    case 'contracted':
      return '<p>El expediente incluye el diagnóstico, la propuesta y las confirmaciones de firma y cobro.</p><div class="controls">' +
        button('Entregar expediente', 'deliver', { emphasis: record.sent ? '' : 'primary', disabled: record.sent }) +
        button('Aceptar como Posventa', 'accept', { emphasis: record.sent ? 'primary' : '', disabled: !record.sent }) + '</div>';
    case 'handoff':
      return '<div class="controls">' + button('Registrar bienvenida', 'welcome', { disabled: record.welcomed }) +
        button('Registrar primera actividad acordada', 'activate', { disabled: record.activated }) +
        button('Activar membresía', 'begin', { emphasis: 'primary', disabled: !(record.welcomed && record.activated) }) + '</div>';
    case 'active': {
      const gap = ageSince(store.date, record.task.due);
      return '<p>Periodo ' + record.term + ' · Vence el ' + time(record.termEnd, longDate) + '.</p><div class="controls">' +
        button('Ir a la revisión de renovación', 'clock', { value: gap, emphasis: 'primary' }) + '</div>' +
        '<p class="meta">Adelanta el reloj de toda la cartera. Los otros casos pueden quedar con tareas vencidas.</p>';
    }
    case 'renewal':
      return '<form class="operate" data-form="renewal"><label for="renewal-reason">Motivo del resultado</label>' +
        '<select id="renewal-reason" name="reason" required><option value="">Selecciona un motivo</option>' +
        '<optgroup label="Renovada"><option>Continúa usando la membresía</option><option>Prefiere mantener el acompañamiento</option></optgroup>' +
        '<optgroup label="No renovada"><option>Presupuesto</option><option>Cambio de necesidades</option><option>Sin respuesta al renovar</option></optgroup></select>' +
        '<div class="controls"><button class="button primary" type="submit" name="outcome" value="renew">Confirmar renovación</button>' +
        '<button class="button" type="submit" name="outcome" value="decline">Registrar no renovación</button></div></form>';
    default:
      return '<p>Resultado de la oportunidad: ' + esc(record.result || stages[record.stage]) + '.</p>';
  }
}

function renderCorrection(record) {
  if (record.id !== 'rafa') return '';
  const state = record.correction;
  const action = state === 'approved' ? button('Retirar corrección', 'revokeCorrection') :
    state === 'proposed' ? button('Aprobar corrección', 'approveCorrection', { emphasis: 'primary' }) :
    state === 'revoked' ? '' : button('Proponer corrección', 'suggestCorrection');
  const name = { approved: 'Aprobada', proposed: 'Propuesta', revoked: 'Retirada' }[state] || 'Sin revisar';
  return '<div class="box stack" id="correction-box"><div class="controls"><h3 id="correction-title" tabindex="-1">Corrección de una promesa</h3>' +
    pill(name, isCorrectionActive(record)) + '</div><p>Ejemplo de error: afirmar que la visita a domicilio está incluida.</p>' +
    '<p><strong>Regla propuesta.</strong> ' + correction + '</p>' +
    (action ? '<div class="controls">' + action + '</div>' : '') +
    (isCorrectionActive(record) ? '<p>Aplicación en esta demo: la visita queda pendiente de confirmación en el seguimiento.</p>' : '') + '</div>';
}

function renderAgent(scenario, record) {
  const recording = recordings[scenario.id];
  const chosen = recording?.[resultMode];
  const notes = scenario.notes.map(entry => '<p class="note"><strong>' + esc(entry.id) + '</strong> · ' + esc(entry.text) + '</p>').join('');
  let output = '<p>La corrida grabada está temporalmente fuera de alcance. Puedes operar la ficha con las notas.</p>';
  if (chosen) {
    const modelOutput = chosen.output;
    const facts = Object.entries(labels).map(([key, label]) => {
      const fact = modelOutput[key];
      return '<div><dt>' + label + '</dt><dd>' + (fact.value ? esc(fact.value) : 'Por confirmar') +
        (fact.sourceIds.length ? ' <small class="meta">(' + fact.sourceIds.map(esc).join(', ') + ')</small>' : '') + '</dd></div>';
    }).join('');
    const pending = modelOutput.pending.length ? '<ul>' + modelOutput.pending.map(text => '<li>' + esc(text) + '</li>').join('') + '</ul>' : '<p>Sin preguntas pendientes en esta corrida.</p>';
    const claims = modelOutput.claims.length ? '<ul>' + modelOutput.claims.map(claim => '<li>' + esc(claim.text) + ' · <strong>' + esc(claim.sourceId) + '</strong></li>').join('') + '</ul>' : '<p>Sin condiciones afirmadas en esta corrida.</p>';
    output = '<div class="controls">' + pill('Corrida grabada') +
      button('Primer borrador', 'replay', { value: 'draft', disabled: resultMode === 'draft' }) +
      button('Revisión', 'replay', { value: 'review', disabled: resultMode === 'review' }) +
      '<span class="meta">' + esc(recording.model) + ' · ' + esc(recording.date) + '</span></div>' +
      '<dl class="data-grid">' + facts + '</dl><h3>Por confirmar</h3>' + pending +
      '<h3>Qué dice la ficha</h3>' + claims +
      '<h3>Borrador de WhatsApp para revisión interna</h3><p class="draft">' + esc(modelOutput.draft) + '</p>';
    if (scenario.channel !== 'WhatsApp') output += '<p class="meta">El canal autorizado del caso es teléfono. El WhatsApp sirve para comparar salidas.</p>';
    const candidate = followUpAfterCorrection(record, modelOutput.draft);
    if (candidate !== modelOutput.draft) {
      output += '<p class="draft"><strong>Aplicación de la corrección en la demo.</strong> ' + esc(candidate) + '</p>';
    }
    if (!record.noContact && !['lost', 'notRenewed'].includes(record.stage)) {
      output += '<form class="stack box" data-form="approveDraft"><label for="draft-field"><strong>Editar borrador ficticio</strong></label>' +
        '<textarea id="draft-field" name="text" rows="4" required maxlength="1200">' + esc(record.reviewedDraft?.text ?? candidate) +
        '</textarea><label class="option"><input type="checkbox" name="checked" required> Contrasté el texto con la ficha y el canal autorizado</label>' +
        '<div class="controls">' + submit('Guardar borrador revisado') +
        (record.reviewedDraft ? pill('Guardada en este navegador', true) : '') + '</div></form>';
    }
  }
  return '<details id="agent-details"' + (aiOpen ? ' open' : '') + '><summary>Ver cómo ayuda la IA: notas y borrador interno</summary>' +
    '<div class="stack"><div class="box">' + notes + '</div>' + output + renderCorrection(record) + '</div></details>';
}

function renderEvidence(record) {
  if (!record.diagnosis.length) return '';
  const facts = record.diagnosis.map(fact => '<li><strong>' + labels[fact.key] + '.</strong> ' +
    esc(fact.value) + ' (' + esc(fact.sourceId) + ')</li>').join('');
  const proposal = record.proposal;
  return '<section><details><summary>Expediente comercial</summary><div class="stack"><ul>' + facts + '</ul>' +
    (proposal ? '<p>Propuesta ' + proposal.revision + ' · Ficha ' + esc(proposal.version) + ' · ' +
      time(proposal.date) + ' · ' + proposal.termIds.map(esc).join(', ') + '</p>' : '') +
    (proposal?.pending.length ? '<p>Pendiente: ' + proposal.pending.map(esc).join(' ') + '</p>' : '') +
    '<p>Firma: ' + (record.signed ? 'registrada' : 'pendiente') + ' · Cobro: ' +
    (record.paid ? 'registrado' : 'pendiente') + '</p></div></details></section>';
}

function renderHistory(record) {
  if (!record.history.length) return '<p class="meta">Las acciones de la oportunidad aparecerán aquí.</p>';
  return '<ol class="timeline">' + [...record.history].reverse().map(entry =>
    '<li>' + time(entry.date) + ' · ' + esc(entry.description) + '</li>').join('') + '</ol>';
}

function render() {
  const { scenario, record } = current();
  const dashboard = metrics(store);
  const age = ageSince(record.since, store.date);
  const notice = feedback ? '<p class="feedback' + (feedback.isError ? ' error' : '') + '">' + esc(feedback.message) + '</p>' : '';
  const hideOperation = scenario.id === 'rafa' && (record.stage === 'new' || (record.stage === 'contacted' && !record.verificationPlanned && !record.noContact));
  app.innerHTML = '<div class="workspace"><article class="panel case-panel" aria-labelledby="case-title"><header class="detail-head"><div>' +
    '<h2 id="case-title" tabindex="-1">' + esc(scenario.title) + '</h2><p class="meta">' + esc(scenario.holder) + ' · ' +
    esc(scenario.segment) + ' · ' + esc(scenario.channel) + ' · ' + age + (age === 1 ? ' día' : ' días') + ' en etapa</p></div>' +
    button('Reiniciar caso', 'reset') + '</header>' + renderStage(record) + '<div class="detail-body">' + notice +
    renderAdvice(scenario, record) + '<section><h3 class="section-title">Próxima tarea</h3>' + renderNext(record) + '</section>' +
    (hideOperation ? '' :
      '<section><h3 class="section-title">Operar esta etapa</h3><div class="operate">' + renderOperation(scenario, record) + '</div></section>') +
    '<section>' + renderAgent(scenario, record) + '</section>' + renderEvidence(record) +
    '<section><h3 class="section-title">Historial de la oportunidad</h3>' + renderHistory(record) + '</section></div></article>' +
    renderSide() + '</div>' +
    '<section class="metrics-block" aria-labelledby="metrics-title"><h2 id="metrics-title">Indicadores de la cartera</h2>' +
    '<p class="meta">Se calculan con el historial de los tres casos ficticios.</p><div class="metrics">' +
    metric('Oportunidades abiertas', dashboard.open) + metric('Tareas vencidas', dashboard.late) +
    metricRate('Conversión a contrato', dashboard.conversion) + metricRate('Traspasos aceptados', dashboard.handoffs) +
    metricRate('Activaciones', dashboard.activation) + metricRate('Renovaciones', dashboard.renewals) + '</div></section>';
  document.querySelector('#agent-details').addEventListener('toggle', event => { aiOpen = event.currentTarget.open; });
}

function change(action, data) {
  const { scenario } = current();
  if (action === 'clock') {
    advanceClock(store, Number(data.value));
    return 'Fecha simulada: ' + dateLabel(store.date, longDate);
  }
  if (action === 'reset') {
    resetCase(store, scenario);
    aiOpen = false;
    return 'Se reinició este caso ficticio.';
  }
  if (action === 'replay') {
    resultMode = data.value;
    return 'Corrida grabada seleccionada.';
  }
  const result = applyAction(store, scenario, action, data);
  return result.history.at(-1).description;
}

function transact(action, data) {
  try { feedback = { message: change(action, data), isError: false }; }
  catch (error) { feedback = { message: error.message, isError: true }; }
  persist();
  render();
  announcement.textContent = feedback.message;
  const preserveForm = feedback.isError && action === 'diagnose';
  if (preserveForm) {
    for (const element of app.querySelectorAll('input[name="checked"]')) element.checked = data.checked.includes(element.value);
  }
  const next = [...app.querySelectorAll('[data-action]')].find(element =>
    element.dataset.action === action && element.dataset.value === data.value && !element.disabled);
  const inPanel = { approveDraft: '#draft-field', suggestCorrection: '#correction-box [data-action]',
    approveCorrection: '#correction-box [data-action]', revokeCorrection: '#correction-title' }[action];
  const primary = app.querySelector(inPanel || '.detail-body .button.primary:not([disabled])');
  const target = next || primary;
  if (target && !feedback.isError) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
  } else (next || app.querySelector('#case-title')).focus({ preventScroll: Boolean(next) });
}

app.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (!control) return;
  const { action, value } = control.dataset;
  if (action === 'select') {
    if (!cases.some(item => item.id === value)) return;
    store.selected = value;
    feedback = null;
    resultMode = 'review';
    aiOpen = false;
    persist();
    const url = new URL(location.href);
    url.searchParams.set('caso', value);
    history.replaceState(null, '', url);
    render();
    app.querySelector('#case-title').focus();
  } else transact(action, { value });
});

app.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  if (form.dataset.form === 'diagnose') {
    transact('diagnose', { checked: data.getAll('checked'), facts: verifiedFacts[current().scenario.id] });
  } else if (form.dataset.form === 'propose') {
    const { scenario } = current();
    const pending = scenario.id === 'rafa' ? ['Verificar si existe servicio a domicilio.'] : [];
    transact('propose', { catalog, termIds: data.getAll('termIds'), pending });
  } else if (form.dataset.form === 'approveDraft') {
    transact('approveDraft', { text: data.get('text'), checked: data.has('checked') });
  } else if (form.dataset.form === 'renewal' && event.submitter?.value) {
    transact(event.submitter.value, { reason: data.get('reason') });
  }
});

async function start() {
  const fixture = await json('../data/cases.json');
  catalog = fixture.catalog;
  cases = ['rafa', 'elena', 'ines'].map(id => fixture.cases.find(item => item.id === id));
  store = loadStore(readStorage(), cases);
  const requested = new URLSearchParams(location.search).get('caso');
  if (cases.some(item => item.id === requested)) store.selected = requested;
  const replayPairs = await Promise.all(cases.map(async item => {
    try { return [item.id, await json('../eval/recorded/' + item.id + '.json')]; }
    catch { return [item.id, null]; }
  }));
  recordings = Object.fromEntries(replayPairs);
  render();
  if (location.hash === '#case-title') app.querySelector('#case-title').focus();
}

start().catch(() => {
  app.replaceChildren();
  const message = document.createElement('p');
  message.textContent = 'No se pudo abrir la cartera. Recarga la página desde un servidor web local o GitHub Pages.';
  message.className = 'feedback error';
  app.append(message);
});
