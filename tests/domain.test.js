import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addBusinessDays, addDays, advanceClock, applyAction, createStore, followUpAfterCorrection,
  isCorrectionActive, loadStore, metrics, resetCase } from '../assets/domain.js';

const { catalog, cases } = JSON.parse(readFileSync(new URL('../data/cases.json', import.meta.url)));
const [elena, rafa, ines] = cases;
const demoCases = [elena, rafa, ines];
const inputs = ['need', 'decisionMaker', 'objection', 'nextStep'];
const facts = Object.fromEntries(inputs.map(key => [key, { value: key, sourceId: 'N1' }]));
const operate = (store, item, action, data) => applyAction(store, item, action, data);

function toProposal(store, item = elena) {
  operate(store, item, 'contact');
  operate(store, item, 'diagnose', { checked: inputs, facts });
  return operate(store, item, 'propose', { catalog, termIds: ['CAT-1'] });
}

function toActive(store, item = elena) {
  const record = toProposal(store, item);
  for (const action of ['sign', 'pay', 'contract', 'deliver', 'accept', 'welcome', 'activate', 'begin']) {
    operate(store, item, action);
  }
  return record;
}

test('cadencia: siguiente día hábil y tres intentos con cierre por falta de respuesta', () => {
  const store = createStore(demoCases, '2026-12-04'); // Friday
  const record = store.cases.at(-1);
  assert.equal(record.task.due, '2026-12-07');
  assert.equal(addBusinessDays(store.date, 2), '2026-12-08');
  operate(store, ines, 'attempt');
  assert.equal(record.stage, 'new');
  assert.throws(() => operate(store, ines, 'attempt'), /2026-12-08/);
  advanceClock(store, 4);
  operate(store, ines, 'attempt');
  advanceClock(store, 3);
  operate(store, ines, 'attempt');
  assert.deepEqual(record.attempts, ['2026-12-04', '2026-12-08', '2026-12-11']);
  assert.equal(record.result, 'Sin respuesta');
  assert.equal(record.task, null);
});

test('los retrasos no concentran varios intentos el mismo día ni en fin de semana', () => {
  const store = createStore(demoCases, '2026-12-04');
  operate(store, ines, 'attempt');
  advanceClock(store, 8);
  assert.throws(() => operate(store, ines, 'attempt'), /lunes a viernes/);
  advanceClock(store, 2);
  const record = operate(store, ines, 'attempt');
  assert.equal(record.task.due, '2026-12-15');
  assert.throws(() => operate(store, ines, 'attempt'), /2026-12-15/);
  advanceClock(store, 1);
  operate(store, ines, 'attempt');
  assert.equal(record.result, 'Sin respuesta');
});

test('cancelar contacto elimina tareas y bloquea futuros intentos o borradores', () => {
  const store = createStore(demoCases);
  operate(store, ines, 'attempt');
  const record = operate(store, ines, 'stop');
  assert.equal(record.noContact, true);
  assert.equal(record.task, null);
  assert.throws(() => operate(store, ines, 'attempt'));
  assert.throws(() => operate(store, ines, 'approveDraft', { checked: true, text: 'Hola' }));
  assert.equal(metrics(store).open, 2);
});

test('la propuesta requiere hechos, catálogo respaldado, firma y cobro por separado', () => {
  const store = createStore(demoCases);
  operate(store, elena, 'contact');
  assert.throws(() => operate(store, elena, 'diagnose', { checked: inputs.slice(0, 3) }));
  operate(store, elena, 'diagnose', { checked: inputs, facts });
  assert.throws(() => operate(store, elena, 'propose', { catalog, termIds: ['CAT-99'] }));
  const record = operate(store, elena, 'propose', { catalog, termIds: ['CAT-1'] });
  assert.equal(record.proposal.version, catalog.version);
  assert.equal(record.diagnosis.length, 4);
  assert.ok(record.diagnosis.every(fact => fact.sourceId === 'N1'));
  assert.throws(() => operate(store, elena, 'contract'));
  operate(store, elena, 'sign');
  assert.throws(() => operate(store, elena, 'contract'));
  operate(store, elena, 'pay');
  operate(store, elena, 'contract');
  assert.equal(record.stage, 'contracted');
  assert.deepEqual(metrics(store).conversion, { count: 1, total: 1 });
});

test('posventa debe recibir el expediente y acordar la activación', () => {
  const store = createStore(demoCases);
  const record = toProposal(store);
  for (const action of ['sign', 'pay', 'contract']) operate(store, elena, action);
  assert.throws(() => operate(store, elena, 'accept'));
  operate(store, elena, 'deliver');
  assert.equal(record.task.owner, 'Posventa');
  assert.deepEqual(metrics(store).handoffs, { count: 0, total: 1 });
  operate(store, elena, 'accept');
  operate(store, elena, 'welcome');
  assert.throws(() => operate(store, elena, 'begin'));
  operate(store, elena, 'activate');
  operate(store, elena, 'begin');
  assert.deepEqual(metrics(store).handoffs, { count: 1, total: 1 });
  assert.deepEqual(metrics(store).activation, { count: 1, total: 1 });
});

test('renovación abre en D-45, pide motivo y registra dos periodos distintos', () => {
  const store = createStore(demoCases);
  const record = toActive(store);
  const firstEnd = record.termEnd;
  advanceClock(store, 319);
  assert.equal(record.stage, 'active');
  advanceClock(store, 1);
  assert.equal(record.stage, 'renewal');
  assert.equal(record.since, addDays(firstEnd, -45));
  assert.throws(() => operate(store, elena, 'renew', { reason: 'Presupuesto' }));
  operate(store, elena, 'renew', { reason: 'Continúa usando la membresía' });
  assert.equal(record.stage, 'active');
  assert.equal(record.termEnd, addDays(firstEnd, 365));
  advanceClock(store, 365);
  assert.equal(record.renewals.length, 2);
  operate(store, elena, 'decline', { reason: 'Presupuesto' });
  assert.equal(record.stage, 'notRenewed');
  assert.equal(record.task, null);
  assert.deepEqual(metrics(store).renewals, { count: 1, total: 2 });
});

test('la corrección cambia una salida exclusivamente con aprobación', () => {
  const store = createStore(demoCases);
  const original = 'Borrador grabado';
  const record = operate(store, rafa, 'suggestCorrection');
  assert.equal(isCorrectionActive(record), false);
  assert.equal(followUpAfterCorrection(record, original), original);
  operate(store, rafa, 'approveCorrection');
  assert.equal(isCorrectionActive(record), true);
  assert.match(followUpAfterCorrection(record, original), /pendientes de validación/);
  operate(store, rafa, 'revokeCorrection');
  assert.equal(followUpAfterCorrection(record, original), original);
  assert.throws(() => operate(store, rafa, 'approveCorrection'));
});

test('registrar una duda de Lucía deja próxima tarea y conserva el compromiso tras el diagnóstico', () => {
  const store = createStore(demoCases);
  assert.throws(() => operate(store, rafa, 'planVerification'), /conversación registrada/);
  const contacted = operate(store, rafa, 'contact');
  assert.equal(contacted.task.label, 'Agendar la verificación de visitas a domicilio');
  const record = operate(store, rafa, 'planVerification');
  assert.equal(record.stage, 'contacted');
  assert.match(record.task.label, /retomar con Lucía/);
  assert.equal(record.task.owner, 'Asesoría');
  assert.equal(record.task.due, addBusinessDays(store.date, 1));
  const verification = record.task;
  assert.throws(() => operate(store, rafa, 'planVerification'));
  operate(store, rafa, 'diagnose', { checked: inputs, facts });
  assert.equal(record.task, verification);
  operate(store, rafa, 'propose', { catalog, termIds: ['CAT-1'] });
  assert.equal(record.task, verification);
  operate(store, rafa, 'stop');
  assert.equal(record.task, null);
});

test('la nueva portada conserva una sesión local grabada con el orden anterior', () => {
  const old = createStore(demoCases);
  operate(old, elena, 'contact');
  const restored = loadStore(JSON.stringify(old), [rafa, elena, ines]);
  assert.equal(restored.selected, 'elena');
  assert.equal(restored.cases.find(record => record.id === 'elena').stage, 'contacted');
  assert.equal(loadStore(null, [rafa, elena, ines]).selected, 'rafa');
});

test('guardar un borrador exige confirmar fuentes y conserva la etapa', () => {
  const store = createStore(demoCases);
  assert.throws(() => operate(store, rafa, 'approveDraft', { text: 'Pendiente' }));
  const record = operate(store, rafa, 'approveDraft', { text: 'Pendiente', checked: true });
  assert.equal(record.stage, 'new');
  assert.equal(record.reviewedDraft.text, 'Pendiente');
  assert.equal(record.history.at(-1).description, 'Asesoría guardó un borrador revisado');
});

test('reinicio limpia solo el caso seleccionado y el tablero deriva sus conteos', () => {
  const store = createStore(demoCases);
  const activeThroughout = toActive(store);
  operate(store, rafa, 'contact');
  advanceClock(store, 4);
  assert.equal(metrics(store).late, 2);
  assert.deepEqual(loadStore(JSON.stringify(store), demoCases), store);
  resetCase(store, rafa);
  assert.equal(store.cases[0], activeThroughout);
  assert.equal(store.cases[1].history.length, 0);
  assert.equal(store.cases[1].since, store.date);
  assert.equal(metrics(store).late, 1);
  assert.equal(loadStore('malformado', demoCases).cases.length, 3);
});

test('todos los casos de evaluación tienen dos corridas conservadas', () => {
  for (const item of cases) {
    const path = new URL('../eval/recorded/' + item.id + '.json', import.meta.url);
    const recording = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(recording.caseId, item.id);
    assert.ok(recording.model && recording.date);
    for (const condition of ['draft', 'review']) {
      assert.ok(recording[condition].durationMs > 0);
      assert.ok(recording[condition].output.draft.length > 0);
    }
  }
});
