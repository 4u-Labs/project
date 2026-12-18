import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const LocalAI = require('../js/local-ai-engine.js');

test('LocalAIEngine.generateProject parses PT renovation prompt with all trades and milestones', () => {
  const prompt = 'Reforma completa de apartamento residencial de 85m² em 45 dias, incluindo demolição, elétrica, porcelanato, gesso, pintura e marcenaria.';
  const res = LocalAI.generateProject(prompt, '2026-11-25', 'BRL', 'pt');

  assert.equal(res.project.currency, 'BRL');
  assert.equal(res.project.startDate, '2026-11-25');
  assert.ok(res.resources.length >= 4);
  assert.ok(res.tasks.length >= 10);

  const summaryCount = res.tasks.filter(t => t.isSummary).length;
  const milestoneCount = res.tasks.filter(t => t.milestone && t.duration === 0).length;
  assert.ok(summaryCount >= 3);
  assert.ok(milestoneCount >= 2);

  const allNames = res.tasks.map(t => t.name.toLowerCase()).join(' | ');
  for (const term of ['demoli', 'elétric', 'gesso', 'porcelanato', 'pintura', 'marcenaria']) {
    assert.ok(allNames.includes(term), `Expected task list to cover "${term}"`);
  }
});

test('LocalAIEngine.generateProject detects English SaaS prompt and scales USD rates', () => {
  const prompt = 'Enterprise SaaS product launch in 120 days with cloud architecture design, core microservices, Stripe billing integration, SOC2 compliance, beta testing and marketing rollout.';
  const res = LocalAI.generateProject(prompt, '2026-12-01', 'USD', 'en');

  assert.equal(res.project.currency, 'USD');
  assert.equal(res.project.startDate, '2026-12-01');
  assert.ok(res.tasks.some(t => /Gateway|Payment|Stripe|Integration|Security|Compliance/i.test(t.name)));
  assert.ok(res.resources.some(r => r.standardRate < 100));
});

test('LocalAIEngine handles solar, industrial, generic fallback, and rejects empty prompt', () => {
  const solar = LocalAI.generateProject('Usina solar fotovoltaica de 75kWp em 30 dias', '2026-11-25', 'BRL', 'pt');
  assert.equal(LocalAI.detectDomain('usina solar fotovoltaica 75kwp'), 'solar');
  assert.ok(solar.tasks.some(t => /solar|módulos|concessionária/i.test(t.name)));

  const generic = LocalAI.generateProject('Organizar feira regional de tecnologia, estandes, palestrantes e transmissão ao vivo em 60 dias', '2026-11-25', 'BRL', 'pt');
  assert.ok(generic.tasks.length >= 8);
  assert.ok(generic.tasks.some(t => /palestrantes|transmissão|estandes/i.test(t.name)));

  assert.throws(() => LocalAI.generateProject('   ', '2026-11-25', 'BRL', 'pt'));
});

test('LocalAIEngine.auditSchedule detects overdue, loose logic, >15d tasks, and scores clean project higher', () => {
  const riskyTasks = [
    { id: 1, name: 'Fase 1', duration: 20, start: '2025-01-01', end: '2025-01-28', progress: 0, isSummary: true, isCritical: true },
    { id: 2, name: 'Tarefa Solta Longa', duration: 20, start: '2025-01-01', end: '2025-01-28', progress: 20, predecessors: '', resourceIds: [], isSummary: false, isCritical: true },
    { id: 3, name: 'Tarefa Sem Recurso', duration: 5, start: '2025-01-01', end: '2025-01-07', progress: 0, predecessors: '', resourceIds: [], isSummary: false, isCritical: true }
  ];
  const riskyAudit = LocalAI.auditSchedule({ name: 'Obra Atrasada', baselineSaved: false }, riskyTasks, 'pt');
  assert.ok(riskyAudit.healthScore < 65);
  assert.ok(riskyAudit.bottlenecks.length >= 4);

  const healthyTasks = [
    { id: 1, name: '1. Execucao', duration: 10, start: '2099-01-01', end: '2099-01-14', progress: 50, isSummary: true },
    { id: 2, name: 'Etapa A', duration: 5, start: '2099-01-01', end: '2099-01-07', progress: 100, predecessors: '', resourceIds: [1], isSummary: false, isCritical: true },
    { id: 3, name: 'Etapa B', duration: 5, start: '2099-01-08', end: '2099-01-14', progress: 0, predecessors: '2FS', resourceIds: [1], isSummary: false, isCritical: false },
    { id: 4, name: 'Marco Final', duration: 0, start: '2099-01-14', end: '2099-01-14', progress: 0, predecessors: '3FS', resourceIds: [], isSummary: false, milestone: true }
  ];
  const healthyAudit = LocalAI.auditSchedule({ name: 'Projeto Saudável', baselineSaved: true }, healthyTasks, 'pt');
  assert.ok(healthyAudit.healthScore >= 85);
});

test('LocalAIEngine.generateStatusReport escapes HTML and builds WhatsApp/Email output', () => {
  const tasks = [
    { id: 1, name: 'Preparação', duration: 4, start: '2026-11-25', end: '2026-11-30', progress: 100, isSummary: false },
    { id: 2, name: 'Acabamento <script>alert(1)</script>', duration: 6, start: '2026-12-01', end: '2026-12-08', progress: 50, isSummary: false }
  ];
  const rep = LocalAI.generateStatusReport({ name: 'Obra <img src=x onerror=alert(1)>' }, tasks, 'pt', { SPI: 1.05, CPI: 0.98 });

  assert.equal(rep.overallProgress, '70%');
  assert.ok(rep.whatsappBody.includes('70%'));
  assert.ok(rep.whatsappBody.includes('SPI: 1.05'));
  assert.ok(!rep.emailBody.includes('<script>'));
  assert.ok(rep.emailBody.includes('&lt;script&gt;'));
});

test('LocalAIEngine.optimizeSchedule proposes Fast-Tracking and Crashing with saved days', () => {
  const tasks = [
    { id: 1, name: 'Demolição', duration: 6, isSummary: false, isCritical: true, predecessors: '' },
    { id: 2, name: 'Elétrica', duration: 8, isSummary: false, isCritical: true, predecessors: '1FS' },
    { id: 3, name: 'Acabamento', duration: 10, isSummary: false, isCritical: true, predecessors: '2FS' }
  ];
  const opt = LocalAI.optimizeSchedule(tasks, 'pt');
  assert.ok(opt.estimatedTimeSavedDays >= 5);
  assert.ok(opt.strategies.some(s => s.type === 'Fast-Tracking' && s.proposedLink.includes('SS+')));
  assert.ok(opt.strategies.some(s => s.type === 'Crashing' && s.proposedDuration < 6));
});

test('LocalAIEngine.Neural.parseAndRepairJson extracts fenced JSON and falls back cleanly on malformed output', () => {
  const fallback = LocalAI.generateProject('App delivery em 30 dias', '2026-11-25', 'BRL', 'pt');
  const rawGood = 'Here is your JSON:\n```json\n{"project":{"name":"App WebLLM"},"tasks":[{"id":1,"name":"Fase 1","duration":5,"level":0,"isSummary":true},{"id":2,"name":"API","duration":4,"level":1,"predecessors":""},{"id":3,"name":"Entrega","duration":0,"level":1,"milestone":true,"predecessors":"2FS"}]}\n```';
  const repaired = LocalAI.Neural.parseAndRepairJson(rawGood, fallback);
  assert.equal(repaired.project.name, 'App WebLLM');
  assert.equal(repaired.tasks.length, 3);

  const malformed = LocalAI.Neural.parseAndRepairJson('not valid json at all', fallback);
  assert.deepEqual(malformed, fallback);
});
