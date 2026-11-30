export const START_DATE = '2026-11-30';
const DAY = 86_400_000;
const OWNER = { sales: 'Asesoría', service: 'Posventa', renewal: 'Renovaciones' };

export const stages = {
  new: 'Nuevo', contacted: 'Contactado', diagnosed: 'Diagnosticado', proposal: 'Propuesta',
  contracted: 'Contratado', handoff: 'Posventa', active: 'Activo', renewal: 'Renovación',
  lost: 'Cerrado', notRenewed: 'No renovada'
};

export const stageOrder = Object.keys(stages);
const closed = new Set(['lost', 'notRenewed']);
const contactOffsets = [0, 2, 5];

function number(date) {
  return Date.parse(date + 'T00:00:00Z');
}

export function addDays(date, days) {
  return new Date(number(date) + days * DAY).toISOString().slice(0, 10);
}

export function addBusinessDays(date, days) {
  let result = date;
  while (days > 0) {
    result = addDays(result, 1);
    const weekday = new Date(number(result)).getUTCDay();
    if (weekday !== 0 && weekday !== 6) days--;
  }
  return result;
}

export function ageSince(date, now) {
  return Math.floor((number(now) - number(date)) / DAY);
}

function task(label, due, owner, kind = 'operation') {
  return { label, due, owner, kind };
}

function freshCase(item, date) {
  return {
    id: item.id, stage: 'new', since: date, reached: ['new'], owner: item.owner,
    task: task('Realizar el primer intento', addBusinessDays(date, 1), item.owner, 'contact'),
    attempts: [], history: [], noContact: false, diagnosis: [], proposal: null,
    signed: false, paid: false, sent: false, welcomed: false, activated: false,
    termEnd: null, term: 0, renewals: [], correction: null, reviewedDraft: null, verificationPlanned: false, result: null
  };
}

export function createStore(items, date = START_DATE) {
  return { version: 1, date, selected: items[0].id, cases: items.map(item => freshCase(item, date)) };
}

export function loadStore(text, items) {
  if (text) {
    try {
      const parsed = JSON.parse(text);
      if (parsed.version === 1 && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) &&
        Number.isFinite(number(parsed.date)) && Array.isArray(parsed.cases) &&
        parsed.cases.length === items.length && items.every(item => {
          const record = parsed.cases.find(value => value?.id === item.id);
          return record?.id === item.id && stageOrder.includes(record.stage) &&
            Array.isArray(record.history) && Array.isArray(record.reached) && Array.isArray(record.renewals);
        }) && items.some(item => item.id === parsed.selected)) return parsed;
    } catch {
      // An unusable local save starts a fresh synthetic session.
    }
  }
  return createStore(items);
}

function guard(condition, message) {
  if (!condition) throw new Error(message);
}

function find(store, id) {
  const item = store.cases.find(record => record.id === id);
  guard(item, 'La oportunidad no está disponible.');
  return item;
}

function log(item, date, description) {
  item.history.push({ date, description });
}

function stage(item, date, name, nextTask) {
  item.stage = name;
  item.since = date;
  if (!item.reached.includes(name)) item.reached.push(name);
  item.task = nextTask;
  if (nextTask) item.owner = nextTask.owner;
  log(item, date, 'Etapa: ' + stages[name]);
}

function lose(item, date, reason) {
  item.result = reason;
  stage(item, date, 'lost', null);
  log(item, date, 'Motivo: ' + reason);
}

function renewAt(item) {
  return addDays(item.termEnd, -45);
}

function beginTerm(item, date, from) {
  item.term++;
  item.termEnd = addDays(from, 365);
  stage(item, date, 'active', task('Revisar vigencia y preparar renovación', renewAt(item), OWNER.renewal));
}

function openRenewal(item, date) {
  if (item.stage !== 'active' || date < renewAt(item)) return;
  item.renewals.push({ term: item.term, opened: date, outcome: null, reason: null });
  stage(item, date, 'renewal', task('Documentar resultado de la renovación', item.termEnd, OWNER.renewal));
}

export function advanceClock(store, days) {
  guard(Number.isInteger(days) && days >= 1 && days <= 365, 'Elige un avance válido.');
  store.date = addDays(store.date, days);
  for (const record of store.cases) {
    if (record.stage === 'active' && store.date >= renewAt(record)) openRenewal(record, renewAt(record));
  }
}

export function resetCase(store, item) {
  const index = store.cases.findIndex(record => record.id === item.id);
  guard(index >= 0, 'La oportunidad no está disponible.');
  store.cases[index] = freshCase(item, store.date);
}

export function applyAction(store, scenario, action, data = {}) {
  const item = find(store, scenario.id);
  const date = store.date;
  const assertStage = key => guard(item.stage === key, 'Esta acción corresponde a otra etapa.');
  const next = (label, owner, kind) => task(label, addBusinessDays(date, 1), owner, kind);
  switch (action) {
    case 'contact':
      assertStage('new');
      guard(scenario.status === 'reached' && !item.noContact, 'El escenario no tiene contacto efectivo.');
      log(item, date, 'Contacto efectivo mediante ' + scenario.channel);
      stage(item, date, 'contacted', next(scenario.firstTask ?? 'Confirmar diagnóstico y próximo paso', OWNER.sales, 'contact'));
      break;
    case 'attempt': {
      assertStage('new');
      guard(!item.noContact && scenario.status === 'unanswered' && item.attempts.length < contactOffsets.length, 'No se puede registrar otro intento.');
      const weekday = new Date(number(date)).getUTCDay();
      guard(weekday !== 0 && weekday !== 6, 'Registra los intentos de lunes a viernes.');
      const first = item.attempts[0] || date;
      const earliest = item.task.due;
      guard(item.attempts.length === 0 || date >= earliest, 'El siguiente intento comienza el ' + earliest + '.');
      item.attempts.push(date);
      log(item, date, 'Intento #' + item.attempts.length + ' por ' + scenario.channel + ' sin respuesta');
      if (item.attempts.length === contactOffsets.length) lose(item, date, 'Sin respuesta');
      else {
        const schedule = addBusinessDays(first, contactOffsets[item.attempts.length]);
        const nextBusinessDay = addBusinessDays(date, 1);
        item.task = task('Reintentar contacto acordado',
          schedule > nextBusinessDay ? schedule : nextBusinessDay, OWNER.sales, 'contact');
      }
      break;
    }
    case 'stop':
      guard(['new', 'contacted', 'diagnosed', 'proposal'].includes(item.stage), 'La oportunidad ya no tiene tareas de contacto comercial.');
      item.noContact = true;
      lose(item, date, 'Solicitud de detener el contacto');
      break;
    case 'diagnose':
      assertStage('contacted');
      guard(Array.isArray(data.checked) && ['need', 'decisionMaker', 'objection', 'nextStep'].every(key => data.checked.includes(key)),
        'Confirma los cuatro puntos del diagnóstico.');
      const notes = new Set(scenario.notes.map(note => note.id));
      const keys = ['need', 'decisionMaker', 'objection', 'nextStep'];
      guard(keys.every(key => typeof data.facts?.[key]?.value === 'string' && data.facts[key].value.trim() &&
        notes.has(data.facts[key].sourceId)), 'Cada dato confirmado requiere una nota de respaldo.');
      item.diagnosis = keys.map(key => ({ key, ...data.facts[key] }));
      stage(item, date, 'diagnosed', item.verificationPlanned ? item.task : next('Preparar propuesta con ficha vigente', OWNER.sales, 'contact'));
      break;
    case 'planVerification':
      guard(scenario.id === 'rafa' && ['contacted', 'diagnosed'].includes(item.stage) &&
        !item.noContact && !item.verificationPlanned, 'La verificación requiere una conversación registrada y un contacto vigente.');
      item.verificationPlanned = true;
      item.task = next('Verificar la visita a domicilio y retomar con Lucía', OWNER.sales, 'contact');
      log(item, date, 'Asesoría agendó verificar la visita y responder a Lucía por WhatsApp');
      break;
    case 'propose':
      assertStage('diagnosed');
      guard(data.catalog && typeof data.catalog.version === 'string' &&
        Array.isArray(data.termIds) && data.termIds.length > 0 &&
        data.termIds.every(id => data.catalog.terms.some(term => term.id === id)), 'Selecciona una condición respaldada por la ficha.');
      item.proposal = { revision: 1, version: data.catalog.version, date, termIds: data.termIds, pending: data.pending || [] };
      log(item, date, 'Propuesta registrada con ficha ' + item.proposal.version);
      stage(item, date, 'proposal', item.verificationPlanned ? item.task : next('Confirmar firma y cobro simulados', OWNER.sales, 'contact'));
      break;
    case 'sign':
    case 'pay': {
      assertStage('proposal');
      const key = action === 'sign' ? 'signed' : 'paid';
      guard(!item[key], 'Este requisito ya está registrado.');
      item[key] = true;
      log(item, date, action === 'sign' ? 'Firma simulada confirmada' : 'Cobro simulado confirmado');
      break;
    }
    case 'contract':
      assertStage('proposal');
      guard(item.signed && item.paid, 'Faltan firma o cobro simulados.');
      stage(item, date, 'contracted', next('Entregar expediente a posventa', OWNER.sales));
      break;
    case 'deliver':
      assertStage('contracted');
      guard(!item.sent, 'El expediente ya fue entregado.');
      item.sent = true;
      item.owner = OWNER.service;
      item.task = next('Aceptar el expediente de asesoría', OWNER.service);
      log(item, date, 'Asesoría entregó el expediente a Posventa');
      break;
    case 'accept':
      assertStage('contracted');
      guard(item.sent, 'Asesoría debe entregar primero el expediente.');
      log(item, date, 'Posventa aceptó el expediente');
      stage(item, date, 'handoff', next('Dar bienvenida y acordar primera acción', OWNER.service));
      break;
    case 'welcome':
    case 'activate': {
      assertStage('handoff');
      const key = action === 'welcome' ? 'welcomed' : 'activated';
      guard(!item[key], 'Este requisito ya está registrado.');
      item[key] = true;
      log(item, date, action === 'welcome' ? 'Bienvenida registrada' : 'Primera acción de activación acordada');
      break;
    }
    case 'begin':
      assertStage('handoff');
      guard(item.welcomed && item.activated, 'Faltan la bienvenida o la actividad de activación.');
      beginTerm(item, date, date);
      break;
    case 'renew':
    case 'decline': {
      assertStage('renewal');
      const reason = typeof data.reason === 'string' ? data.reason.trim() : '';
      guard(reason, 'Selecciona un motivo para el resultado.');
      guard((action === 'renew' ? ['Continúa usando la membresía', 'Prefiere mantener el acompañamiento'] :
        ['Presupuesto', 'Cambio de necesidades', 'Sin respuesta al renovar']).includes(reason), 'Selecciona un motivo válido.');
      const row = item.renewals.at(-1);
      guard(row?.term === item.term && !row.outcome, 'Este periodo no está abierto para resolver.');
      row.outcome = action === 'renew' ? 'Renovada' : 'No renovada';
      row.reason = reason;
      log(item, date, row.outcome + ': ' + reason);
      if (action === 'renew') {
        const nextTermStart = item.termEnd > date ? item.termEnd : date;
        beginTerm(item, date, nextTermStart);
      } else {
        item.result = reason;
        stage(item, date, 'notRenewed', null);
      }
      break;
    }
    case 'approveDraft': {
      guard(!item.noContact && !closed.has(item.stage), 'El seguimiento del caso está cerrado.');
      const text = typeof data.text === 'string' ? data.text.trim() : '';
      guard(data.checked === true && text && text.length <= 1200, 'Confirma la verificación de fuentes y revisa el borrador.');
      item.reviewedDraft = { text, date };
      log(item, date, 'Asesoría guardó un borrador revisado');
      break;
    }
    case 'suggestCorrection':
      guard(scenario.id === 'rafa' && !item.correction, 'La corrección ya tiene un estado.');
      item.correction = 'proposed';
      log(item, date, 'Corrección propuesta: verificar visitas a domicilio antes de ofrecerlas');
      break;
    case 'approveCorrection':
      guard(item.correction === 'proposed', 'Propón la corrección antes de aprobarla.');
      item.correction = 'approved';
      log(item, date, 'Asesoría aprobó la corrección');
      break;
    case 'revokeCorrection':
      guard(item.correction === 'approved', 'Solo se puede retirar una corrección aprobada.');
      item.correction = 'revoked';
      log(item, date, 'Asesoría retiró la corrección');
      break;
    default:
      throw new Error('La acción no está disponible.');
  }
  return item;
}

export function isCorrectionActive(record) {
  return record.correction === 'approved';
}

export function followUpAfterCorrection(record, draft) {
  if (record.id !== 'rafa' || !isCorrectionActive(record)) return draft;
  return 'Hola, Lucía. La ficha vigente confirma una sesión inicial de orientación. ' +
    'Las visitas a domicilio quedan pendientes de validación. Te confirmaré si aparecen por escrito antes de que Rafael decida.';
}

export function metrics(store) {
  const count = key => store.cases.filter(record => record.reached.includes(key)).length;
  const renewalRows = store.cases.flatMap(record => record.renewals);
  return {
    open: store.cases.filter(record => !closed.has(record.stage)).length,
    late: store.cases.filter(record => record.task && record.task.due < store.date).length,
    conversion: { count: count('contracted'), total: count('proposal') },
    handoffs: { count: count('handoff'), total: count('contracted') },
    activation: { count: count('active'), total: count('handoff') },
    renewals: { count: renewalRows.filter(row => row.outcome === 'Renovada').length, total: renewalRows.length }
  };
}
