/**
 * ProjectClone - Motor de IA Local 100% Gratuito (Client-Side)
 * - Camada 1: IA Local Instantanea (NLP leve + Motor Algoritmico PMI/DCMA/CPM, 0 MB download)
 * - Camada 2: IA Neural Local WebGPU no navegador (@mlc-ai/web-llm sob demanda, sem API/custos)
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LocalAIEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  function getEngine() {
    return root && root.ProjectEngine ? root.ProjectEngine : null;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function parseDate(str) {
    const eng = getEngine();
    if (eng && typeof eng.parseDate === 'function') return eng.parseDate(str);
    if (!str) return new Date();
    const parts = String(str).split('-');
    if (parts.length === 3) {
      return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    }
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }

  function formatDate(d) {
    const eng = getEngine();
    if (eng && typeof eng.formatDate === 'function') return eng.formatDate(d);
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addWorkDays(startDateStr, days) {
    const eng = getEngine();
    if (eng && typeof eng.addWorkDays === 'function') return eng.addWorkDays(startDateStr, days);
    const n = Math.max(0, Number(days) || 0);
    if (n === 0) return startDateStr;
    const d = parseDate(startDateStr);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    let added = 1;
    while (added < n) {
      d.setDate(d.getDate() + 1);
      if (d.getDay() !== 0 && d.getDay() !== 6) added++;
    }
    return formatDate(d);
  }

  function nextWorkDayStr(dateStr, offsetDays = 1) {
    if (offsetDays <= 0) return dateStr;
    const endOfPrev = addWorkDays(dateStr, offsetDays);
    const d = parseDate(endOfPrev);
    d.setDate(d.getDate() + 1);
    const eng = getEngine();
    if (eng && typeof eng.getNextWorkDay === 'function') {
      return formatDate(eng.getNextWorkDay(d));
    }
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return formatDate(d);
  }

  function detectLanguage(promptText, requestedLang) {
    const norm = normalizeText(promptText);
    if (/(\bin english\b|\benglish version\b|\bem ingles\b|\bschedule in english\b)/.test(norm)) return 'en';
    if (/(\bin portuguese\b|\bem portugues\b|\bversao em portugues\b)/.test(norm)) return 'pt';
    const enHits = (norm.match(/\b(the|with|and|days|months|weeks|app|mobile|saas|ecommerce|e-commerce|relocation|office|launch|platform|checkout|dashboard|compliance|cloud)\b/g) || []).length;
    const ptHits = (norm.match(/\b(de|da|do|em|com|para|dias|meses|semanas|reforma|apartamento|obra|galpao|usina|solar|pintura|eletrica|marcenaria|porcelanato|gesso|aplicativo|lancamento)\b/g) || []).length;
    if (enHits > ptHits + 1) return 'en';
    if (ptHits > 0) return 'pt';
    return requestedLang === 'en' ? 'en' : 'pt';
  }

  function extractPromptSpecs(promptText, startDate, currency, requestedLang) {
    const text = String(promptText || '').trim();
    if (!text) {
      throw new Error(requestedLang === 'en' ? 'Please describe the project first.' : 'Por favor, informe a descrição do projeto.');
    }
    const lang = detectLanguage(text, requestedLang);
    const norm = normalizeText(text);

    // Prazo em dias uteis aproximados a partir de dias corridos / semanas / meses / anos
    let targetWorkDays = null;
    const dayMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*(dias|dia|days|day|d\b)/i);
    const weekMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*(semanas|semana|weeks|week)\b/i);
    const monthMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*(meses|mes|months|month)\b/i);
    const yearMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*(anos|ano|years|year)\b/i);

    if (dayMatch) {
      const calDays = Math.max(5, parseFloat(dayMatch[1].replace(',', '.')));
      targetWorkDays = Math.max(5, Math.round(calDays * 0.72));
    } else if (weekMatch) {
      targetWorkDays = Math.max(5, Math.round(parseFloat(weekMatch[1].replace(',', '.')) * 5));
    } else if (monthMatch) {
      targetWorkDays = Math.max(10, Math.round(parseFloat(monthMatch[1].replace(',', '.')) * 21));
    } else if (yearMatch) {
      targetWorkDays = Math.max(20, Math.round(parseFloat(yearMatch[1].replace(',', '.')) * 240));
    }

    const sizeMatch = text.match(/(\d[\d.,]*\s*(?:m²|m2|kwp|mw|hectares|ha|unidades|apartamentos|salas))/i);
    const scaleHint = sizeMatch ? sizeMatch[1].replace(/\s+/g, '') : '';

    const cleanTitle = extractProjectTitle(text, lang);
    const start = startDate || formatDate(new Date());
    const resolvedCurrency = currency || (lang === 'en' ? 'USD' : 'BRL');

    return {
      raw: text,
      norm,
      lang,
      startDate: start,
      currency: resolvedCurrency,
      targetWorkDays,
      scaleHint,
      title: cleanTitle
    };
  }

  function extractProjectTitle(text, lang) {
    let cleaned = text
      .replace(/^(crie|gere|monte|faca|planeje|elabore|create|generate|build|plan)\s+(um|uma|o|a)?\s*(cronograma|projeto|plano|eap|wbs|schedule|project|plan)?\s*(de|da|do|para|of|for)?\s*/i, '')
      .split(/[.\n]/)[0]
      .trim();
    if (!cleaned) {
      cleaned = lang === 'en' ? 'Custom AI Project Schedule' : 'Projeto Gerado por IA Local';
    }
    if (cleaned.length > 72) {
      cleaned = cleaned.slice(0, 69).replace(/\s+\S*$/, '') + '...';
    }
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }

  function detectDomain(norm) {
    if (/(solar|fotovoltaic|kwp|usina.*solar|inversor|modulo.*solar|paineis)/.test(norm)) return 'solar';
    if (/(galpao|warehouse|pre-moldado|pre moldado|terraplanagem|piso usinado|cobertura metalica|industrial)/.test(norm)) return 'industrial';
    if (/(ecommerce|e-commerce|loja virtual|headless|checkout|erp|catalogo)/.test(norm)) return 'ecommerce';
    if (/(relocation|mudanca.*escritorio|escritorio|headquarters|space planning|fit-out|fibra.*ti)/.test(norm)) return 'relocation';
    if (/(reforma|retrofit|remodel|pintura|porcelanato|gesso|marcenaria|demolicao|acabamento|apartamento)/.test(norm) && !/(edificio|fundacao|estaca|concreto armado)/.test(norm)) return 'renovation';
    if (/(casa|construcao|edificio|obra|fundacao|alvenaria|piscina|varanda|laje|terreno)/.test(norm)) return 'construction';
    if (/(app|aplicativo|mobile|ios|android|saas|plataforma|software|sistema|api|backend|frontend|microservic|soc2|web)/.test(norm)) return 'software';
    if (/(marketing|lancamento|campanha|trafego|webinario|funil|anuncios)/.test(norm)) return 'marketing';
    return 'generic';
  }

  function scalePhaseTasks(phases, targetWorkDays) {
    // Soma o caminho sequencial nominal (aproximando fases em sequencia)
    let rawTotal = 0;
    phases.forEach(ph => {
      const seqSum = ph.tasks.reduce((acc, t) => acc + (t.parallel ? 0 : (t.baseDays || 0)), 0);
      rawTotal += Math.max(seqSum, ...ph.tasks.map(t => t.baseDays || 0), 1);
    });
    const desired = targetWorkDays || rawTotal;
    const factor = rawTotal > 0 ? Math.max(0.35, Math.min(3.5, desired / rawTotal)) : 1;

    phases.forEach(ph => {
      ph.tasks.forEach(t => {
        if (t.milestone) {
          t.duration = 0;
        } else {
          t.duration = Math.max(1, Math.round((t.baseDays || 3) * factor));
        }
      });
    });
    return phases;
  }

  function materializeSchedule(specs, domainData) {
    const rateScale = specs.currency === 'USD' ? 0.25 : specs.currency === 'EUR' ? 0.22 : 1;
    const resources = domainData.resources.map((r, idx) => ({
      id: idx + 1,
      name: r.name,
      role: r.role,
      standardRate: Math.max(25, Math.round(r.rate * rateScale)),
      type: 'work'
    }));

    const phases = scalePhaseTasks(domainData.phases, specs.targetWorkDays);
    const tasks = [];
    let nextId = 1;
    let projectCursorOffset = 0; // em dias uteis a partir de specs.startDate (0-based para calculo interno)

    phases.forEach((ph, pIdx) => {
      const summaryId = nextId++;
      const summaryTask = {
        id: summaryId,
        name: `${pIdx + 1}. ${ph.title}`,
        duration: 1,
        start: projectCursorOffset === 0 ? specs.startDate : nextWorkDayStr(specs.startDate, projectCursorOffset),
        end: specs.startDate,
        progress: 0,
        predecessors: '',
        resourceIds: ph.leadRes ? [ph.leadRes] : [1],
        level: 0,
        isSummary: true,
        notes: ph.notes || ''
      };
      tasks.push(summaryTask);

      let prevLeafId = ph.prevPhaseLastId || null;
      let phaseOffset = projectCursorOffset;
      let maxPhaseEndOffset = projectCursorOffset;

      ph.tasks.forEach((tSpec, tIdx) => {
        const taskId = nextId++;
        const startOffset = tSpec.parallel
          ? Math.max(projectCursorOffset, phaseOffset - Math.max(1, Math.floor((tSpec.duration || 2) / 2)))
          : phaseOffset;
        const startStr = startOffset === 0 ? specs.startDate : nextWorkDayStr(specs.startDate, startOffset);

        let pred = '';
        if (tSpec.milestone) {
          pred = prevLeafId ? `${prevLeafId}FS` : '';
        } else if (tSpec.parallel && prevLeafId) {
          pred = `${prevLeafId}SS+1`;
        } else if (tIdx === 0 && ph.prevPhaseMilestoneId) {
          pred = `${ph.prevPhaseMilestoneId}FS`;
        } else if (prevLeafId) {
          pred = `${prevLeafId}FS`;
        }

        const dur = tSpec.milestone ? 0 : Math.max(1, tSpec.duration || 2);
        const endStr = dur === 0 ? startStr : addWorkDays(startStr, dur);

        tasks.push({
          id: taskId,
          name: tSpec.name,
          duration: dur,
          start: startStr,
          end: endStr,
          progress: 0,
          predecessors: pred,
          resourceIds: tSpec.milestone ? [] : (tSpec.res || [1]),
          level: 1,
          isSummary: false,
          milestone: !!tSpec.milestone,
          notes: tSpec.notes || ''
        });

        const finishOffset = startOffset + dur;
        if (finishOffset > maxPhaseEndOffset) maxPhaseEndOffset = finishOffset;
        if (!tSpec.parallel) {
          phaseOffset = finishOffset;
        }
        prevLeafId = taskId;
        if (tSpec.milestone) ph.milestoneId = taskId;
      });

      if (phases[pIdx + 1]) {
        phases[pIdx + 1].prevPhaseMilestoneId = ph.milestoneId || prevLeafId;
      }
      summaryTask.duration = Math.max(1, maxPhaseEndOffset - projectCursorOffset);
      projectCursorOffset = maxPhaseEndOffset;
    });

    const projectObj = {
      name: specs.title,
      startDate: specs.startDate,
      currency: specs.currency,
      showCriticalPath: true,
      zoom: specs.targetWorkDays && specs.targetWorkDays <= 25 ? 'day' : 'week'
    };

    const output = { project: projectObj, resources, tasks };
    const eng = getEngine();
    if (eng && typeof eng.recalculateAll === 'function') {
      eng.recalculateAll(output);
    }
    return output;
  }

  function extractCustomClauses(rawText, existingKeywords) {
    const cleaned = String(rawText || '')
      .replace(/^[^:]+:/, '')
      .replace(/\s+\b(?:em|in|para|within)\s+\d+\s*(?:dias|dia|days|day|semanas|weeks|meses|months|anos|years)\b\.?$/i, '');
    const segs = cleaned
      .split(/[,;+\n]|\be\b|\bwith\b|\bincluding\b|\bincluindo\b|\band\b/i)
      .map(s => s.trim())
      .filter(s => s.length >= 4 && s.length <= 52)
      .filter(s => !/^\d+\s*(dias|days|meses|months|semanas|weeks|m2|m²|kwp)/i.test(s));

    const filtered = segs.filter(seg => {
      const n = normalizeText(seg);
      if (/^(reforma|construcao|desenvolvimento|implantacao|instalacao|projeto|cronograma|apartamento|galpao|aplicativo|usina|organizar\s|planejar\s|criar\s|montar\s)/.test(n)) {
        return false;
      }
      return !existingKeywords.some(kw => n.includes(kw));
    });
    return filtered.slice(0, 4);
  }

  function buildDomainBlueprint(specs) {
    const d = detectDomain(specs.norm);
    const isEn = specs.lang === 'en';
    const n = specs.norm;

    if (d === 'renovation') {
      const scopeTasks = [];
      if (/(demolic|entulho|quebra|retirada)/.test(n)) {
        scopeTasks.push({ name: isEn ? 'Demolition & debris removal' : 'Demolição controlada e retirada de entulho', baseDays: 4, res: [2] });
      }
      if (/(alvenaria|parede|contrapiso|nivelamento|impermeabil)/.test(n)) {
        scopeTasks.push({ name: isEn ? 'Masonry, screed & waterproofing' : 'Alvenaria, contrapiso e impermeabilização', baseDays: 5, res: [2] });
      }
      if (/(eletric|fiacao|quadro|iluminac|tomada)/.test(n)) {
        scopeTasks.push({ name: isEn ? 'Electrical wiring, breaker box & points' : 'Infraestrutura elétrica, fiação e quadro de disjuntores', baseDays: 5, res: [3] });
      }
      if (/(hidraul|encanament|tubulac|agua|esgoto)/.test(n)) {
        scopeTasks.push({ name: isEn ? 'Plumbing & hydraulic rough-in' : 'Instalações hidráulicas e tubulações', baseDays: 4, res: [3], parallel: true });
      }
      if (/(gesso|forro|drywall|sanca)/.test(n)) {
        scopeTasks.push({ name: isEn ? 'Drywall & gypsum ceiling installation' : 'Forro de gesso, tabicas e drywall', baseDays: 4, res: [4] });
      }
      if (/(porcelanato|piso|revestiment|ceramica|azulejo)/.test(n)) {
        scopeTasks.push({ name: isEn ? 'Porcelain tile & flooring installation' : 'Assentamento de porcelanato e revestimentos', baseDays: 6, res: [4] });
      }
      if (/(pintura|massa|tinta|textura)/.test(n)) {
        scopeTasks.push({ name: isEn ? 'Putty, sanding & final painting' : 'Massa corrida, lixamento e pintura final', baseDays: 5, res: [4] });
      }
      if (/(marcenaria|armario|moveis|planejad|porta)/.test(n)) {
        scopeTasks.push({ name: isEn ? 'Custom millwork & cabinetry installation' : 'Instalação de marcenaria planejada e ferragens', baseDays: 6, res: [5] });
      }
      if (!scopeTasks.length) {
        scopeTasks.push(
          { name: isEn ? 'Demolition & rough preparation' : 'Demolição e preparação de infraestrutura', baseDays: 5, res: [2] },
          { name: isEn ? 'MEP installations (Electrical & Plumbing)' : 'Instalações elétricas e hidráulicas', baseDays: 5, res: [3] },
          { name: isEn ? 'Flooring, ceiling & painting finishes' : 'Revestimentos, gesso e pintura', baseDays: 7, res: [4] }
        );
      }

      const midpoint = Math.max(1, Math.ceil(scopeTasks.length / 2));
      const roughTasks = scopeTasks.slice(0, midpoint);
      const finishTasks = scopeTasks.slice(midpoint);
      if (!finishTasks.length) {
        finishTasks.push({ name: isEn ? 'Fine finishing & fixtures installation' : 'Acabamentos finos, louças, metais e luminárias', baseDays: 4, res: [4] });
      }

      return {
        resources: [
          { name: isEn ? 'Renovation Manager' : 'Arquiteto / Gestor da Reforma', role: isEn ? 'Management' : 'Coordenação', rate: 160 },
          { name: isEn ? 'Demolition & Civil Crew' : 'Equipe Civil & Demolição', role: isEn ? 'Civil Works' : 'Obra Bruta', rate: 120 },
          { name: isEn ? 'Electrical & Plumbing Tech' : 'Eletricista e Hidráulica', role: isEn ? 'MEP' : 'Instalações', rate: 130 },
          { name: isEn ? 'Tile, Gypsum & Paint Team' : 'Azulejista, Gesseiro e Pintor', role: isEn ? 'Finishes' : 'Acabamentos', rate: 125 },
          { name: isEn ? 'Custom Carpentry Team' : 'Marcenaria Planejada', role: isEn ? 'Millwork' : 'Marcenaria', rate: 145 }
        ],
        phases: [
          {
            title: isEn ? 'PLANNING, QUOTES & MOBILIZATION' : 'PLANEJAMENTO, COMPRAS E MOBILIZAÇÃO',
            tasks: [
              { name: isEn ? 'Technical survey & executive layout review' : 'Vistoria técnica e compatibilização do projeto', baseDays: 2, res: [1] },
              { name: isEn ? 'Condominium approval & material procurement' : 'Liberação no condomínio e compra de acabamentos', baseDays: 3, res: [1] },
              { name: isEn ? 'Site protection & mobilization' : 'Proteção de áreas comuns e preparação do imóvel', baseDays: 1, res: [2] },
              { name: isEn ? 'Milestone: Site Cleared for Work' : 'Marco: Obra Liberada e Materiais Comprados', milestone: true }
            ]
          },
          {
            title: isEn ? 'DEMOLITION & INFRASTRUCTURE' : 'DEMOLIÇÃO E INFRAESTRUTURA',
            tasks: [
              ...roughTasks,
              { name: isEn ? 'Milestone: Rough-in Inspections Approved' : 'Marco: Infraestrutura Bruta Concluída', milestone: true }
            ]
          },
          {
            title: isEn ? 'FINISHES & INSTALLATIONS' : 'REVESTIMENTOS, ACABAMENTOS E MARCENARIA',
            tasks: [
              ...finishTasks,
              { name: isEn ? 'Fixtures, lighting & hardware commissioning' : 'Instalação de luminárias, louças, tomadas e metais', baseDays: 2, res: [3] }
            ]
          },
          {
            title: isEn ? 'CLEANING, PUNCH LIST & HANDOVER' : 'LIMPEZA PÓS-OBRA E ENTREGA',
            tasks: [
              { name: isEn ? 'Deep post-construction cleaning & touch-ups' : 'Limpeza fina pós-obra e retoques finais', baseDays: 2, res: [4] },
              { name: isEn ? 'Client walkthrough & punch list sign-off' : 'Vistoria final com proprietário e checklist de entrega', baseDays: 1, res: [1] },
              { name: isEn ? 'Milestone: Renovation Handed Over!' : 'Marco: Reforma Entregue e Concluída!', milestone: true }
            ]
          }
        ]
      };
    }

    if (d === 'industrial') {
      return {
        resources: [
          { name: isEn ? 'Lead Structural Engineer' : 'Eng. Estrutural Coordenador', role: isEn ? 'Engineering' : 'Engenharia', rate: 210 },
          { name: isEn ? 'Earthwork & Foundations Crew' : 'Equipe Terraplanagem e Fundações', role: isEn ? 'Civil' : 'Infraestrutura', rate: 240 },
          { name: isEn ? 'Precast & Steel Erection Crew' : 'Montagem Pré-Moldado e Metálica', role: isEn ? 'Structures' : 'Estruturas', rate: 260 },
          { name: isEn ? 'Industrial Flooring Crew' : 'Equipe Piso Usinado', role: isEn ? 'Flooring' : 'Pisos', rate: 190 },
          { name: isEn ? 'MEP & Fire Safety Team' : 'Instalações Industriais e AVCB', role: isEn ? 'MEP/Safety' : 'Utilidades', rate: 175 }
        ],
        phases: [
          {
            title: isEn ? 'ENGINEERING, PERMITS & EARTHWORK' : 'PROJETOS, LICENÇAS E TERRAPLANAGEM',
            tasks: [
              { name: isEn ? 'Soil SPT drilling & structural design' : 'Sondagem SPT e projetos executivos', baseDays: 8, res: [1] },
              { name: isEn ? 'Earthwork, grading & compaction' : 'Terraplanagem, cortes e compactação do terreno', baseDays: 10, res: [2] },
              { name: isEn ? 'Milestone: Grading Approved' : 'Marco: Terreno Nivelado e Liberado', milestone: true }
            ]
          },
          {
            title: isEn ? 'FOUNDATIONS & PRECAST STRUCTURE' : 'FUNDAÇÕES E PRÉ-MOLDADOS',
            tasks: [
              { name: isEn ? 'Deep footings, pile caps & grade beams' : 'Execução de sapatas, blocos e vigas baldrame', baseDays: 14, res: [2] },
              { name: isEn ? 'Precast concrete columns & beams erection' : 'Içamento e montagem de pilares e vigas pré-moldadas', baseDays: 15, res: [3] },
              { name: isEn ? 'Milestone: Main Structure Erected' : 'Marco: Esqueleto Estrutural Concluído', milestone: true }
            ]
          },
          {
            title: isEn ? 'METAL ROOFING & LASER-SCREED FLOOR' : 'COBERTURA METÁLICA E PISO USINADO',
            tasks: [
              { name: isEn ? 'Metallic roof trusses, tiles & cladding' : 'Montagem de cobertura metálica e fechamento lateral', baseDays: 14, res: [3] },
              { name: isEn ? 'Sub-base & laser-screed industrial concrete slab' : 'Sub-base e concretagem de piso industrial usinado', baseDays: 12, res: [4] },
              { name: isEn ? 'Electrical substation, lighting & fire hydrants' : 'Subestação elétrica, iluminação LED e rede de incêndio', baseDays: 10, res: [5], parallel: true }
            ]
          },
          {
            title: isEn ? 'FIRE INSPECTION & COMMISSIONING' : 'VISTORIAS, AVCB E ENTREGA',
            tasks: [
              { name: isEn ? 'Fire department inspection (AVCB) & load tests' : 'Vistoria do Corpo de Bombeiros (AVCB) e comissionamento', baseDays: 6, res: [1, 5] },
              { name: isEn ? 'Final handover & as-built dossier' : 'Entrega técnica e dossiê As-Built', baseDays: 3, res: [1] },
              { name: isEn ? 'Milestone: Warehouse Ready for Operation!' : 'Marco: Galpão Industrial Entregue!', milestone: true }
            ]
          }
        ]
      };
    }

    if (d === 'solar') {
      return {
        resources: [
          { name: isEn ? 'Solar Electrical Engineer' : 'Eng. Eletricista (ART/Projeto)', role: isEn ? 'Engineering' : 'Engenharia', rate: 190 },
          { name: isEn ? 'Procurement & Logistics' : 'Suprimentos e Logística', role: isEn ? 'Supply Chain' : 'Compras', rate: 110 },
          { name: isEn ? 'PV Mounting Crew' : 'Equipe Montagem Fotovoltaica', role: isEn ? 'Installation' : 'Instalação', rate: 140 },
          { name: isEn ? 'Commissioning Technician' : 'Técnico de Proteção & Homologação', role: isEn ? 'QA/Grid' : 'Comissionamento', rate: 150 }
        ],
        phases: [
          {
            title: isEn ? 'TECHNICAL DESIGN & UTILITY FILING' : 'PROJETO EXECUTIVO E PARECER DE ACESSO',
            tasks: [
              { name: isEn ? 'Site survey, shading & structural load audit' : 'Visita técnica, análise de sombreamento e estrutura', baseDays: 2, res: [1] },
              { name: isEn ? 'Electrical single-line design & utility filing' : 'Projeto elétrico (ART) e protocolo na concessionária', baseDays: 4, res: [1] },
              { name: isEn ? 'Procurement of PV modules, inverters & rails' : 'Compra e logística de módulos, inversores e estruturas', baseDays: 5, res: [2], parallel: true },
              { name: isEn ? 'Milestone: Equipment On-Site & Design Approved' : 'Marco: Projeto Aprovado e Kit na Obra', milestone: true }
            ]
          },
          {
            title: isEn ? 'MECHANICAL & ELECTRICAL INSTALLATION' : 'MONTAGEM MECÂNICA E ELÉTRICA',
            tasks: [
              { name: isEn ? 'Mounting rails & photovoltaic module installation' : 'Fixação de trilhos e instalação dos módulos solares', baseDays: 6, res: [3] },
              { name: isEn ? 'DC string wiring, string boxes & inverters' : 'Passagem de cabos DC, String Box e fixação de inversores', baseDays: 4, res: [3] },
              { name: isEn ? 'AC grid tie, grounding & surge protection' : 'Conexão AC no quadro geral, aterramento e DPS', baseDays: 3, res: [4] }
            ]
          },
          {
            title: isEn ? 'TESTING, UTILITY APPROVAL & GO-LIVE' : 'TESTES, VISTORIA E CONEXÃO À REDE',
            tasks: [
              { name: isEn ? 'IV curve, insulation & inverter telemetry tests' : 'Testes de tensão/isolamento e configuração do monitoramento', baseDays: 2, res: [4] },
              { name: isEn ? 'Utility inspection & bidirectional meter swap' : 'Vistoria final da concessionária e troca do medidor', baseDays: 4, res: [1, 4] },
              { name: isEn ? 'Milestone: Solar Plant Generating Clean Energy!' : 'Marco: Usina Solar Conectada e Homologada!', milestone: true }
            ]
          }
        ]
      };
    }

    if (d === 'software' || d === 'ecommerce') {
      const isMobile = /(ios|android|mobile|app|aplicativo|gps)/.test(n);
      const hasPayments = /(pagamento|payment|stripe|checkout|pix)/.test(n);
      const hasCompliance = /(soc2|lgpd|gdpr|seguranca|security|audit)/.test(n);
      const hasErp = /(erp|catalogo|catalog|cdn|seo|painel|dashboard)/.test(n);

      const coreBuild = [];
      coreBuild.push({ name: isEn ? 'Cloud setup, CI/CD pipelines & core database' : 'Setup Cloud, CI/CD e modelagem de banco de dados', baseDays: 4, res: [2] });
      coreBuild.push({ name: isEn ? 'Backend APIs, auth & business rules' : 'Desenvolvimento de APIs REST, autenticação e regras de negócio', baseDays: 10, res: [3] });
      if (hasPayments) {
        coreBuild.push({ name: isEn ? 'Payment gateway & webhook integration' : 'Integração de gateway de pagamentos e webhooks', baseDays: 5, res: [3] });
      }
      if (isMobile) {
        coreBuild.push({ name: isEn ? 'iOS & Android mobile app screens & state' : 'Telas do aplicativo iOS e Android e fluxos em tempo real', baseDays: 12, res: [4], parallel: true });
      } else {
        coreBuild.push({ name: isEn ? 'Frontend web interface & admin workflows' : 'Interface web responsiva e fluxos administrativos', baseDays: 11, res: [4], parallel: true });
      }
      if (hasErp) {
        coreBuild.push({ name: isEn ? 'Dashboard, ERP sync & catalog integrations' : 'Painel gerencial, integrações e módulos operacionais', baseDays: 6, res: [3, 4] });
      }

      const qaTasks = [
        { name: isEn ? 'Automated E2E, integration & load testing' : 'Testes integrados, carga e homologação funcional', baseDays: 6, res: [5] }
      ];
      if (hasCompliance) {
        qaTasks.push({ name: isEn ? 'Security hardening, SEO & compliance audit' : 'Auditoria de segurança, performance e conformidade', baseDays: 5, res: [2, 5] });
      }
      qaTasks.push({ name: isEn ? 'Bug fixing & release candidate freeze' : 'Correções finais e congelamento da versão de lançamento', baseDays: 4, res: [3, 4] });

      return {
        resources: [
          { name: isEn ? 'Product Manager' : 'Product Manager (PM)', role: isEn ? 'Product' : 'Gestão', rate: 150 },
          { name: isEn ? 'Solutions Architect / Tech Lead' : 'Tech Lead / Arquiteto Cloud', role: isEn ? 'Architecture' : 'Arquitetura', rate: 185 },
          { name: isEn ? 'Backend / API Engineer' : 'Engenheiro Backend', role: 'Backend', rate: 155 },
          { name: isEn ? (isMobile ? 'Mobile / Frontend Engineer' : 'Frontend Engineer') : (isMobile ? 'Dev Mobile iOS/Android' : 'Dev Frontend'), role: 'Client App', rate: 145 },
          { name: isEn ? 'QA & Security Engineer' : 'QA & Segurança', role: isEn ? 'Quality' : 'Qualidade', rate: 120 }
        ],
        phases: [
          {
            title: isEn ? 'DISCOVERY, ARCHITECTURE & UI/UX' : 'DISCOVERY, ARQUITETURA E UI/UX',
            tasks: [
              { name: isEn ? 'Requirements, backlog & technical architecture' : 'Especificação técnica, backlog e arquitetura', baseDays: 5, res: [1, 2] },
              { name: isEn ? 'Wireframes & high-fidelity interactive prototype' : 'Design UI/UX e protótipo navegável', baseDays: 6, res: [4], parallel: true },
              { name: isEn ? 'Milestone: Architecture & Prototype Signed Off' : 'Marco: Escopo e Protótipo Aprovados', milestone: true }
            ]
          },
          {
            title: isEn ? 'CORE ENGINEERING & INTEGRATIONS' : 'DESENVOLVIMENTO E INTEGRAÇÕES',
            tasks: [
              ...coreBuild,
              { name: isEn ? 'Milestone: Feature Complete (Beta Ready)' : 'Marco: Funcionalidades Principais Concluídas', milestone: true }
            ]
          },
          {
            title: isEn ? 'QA, PERFORMANCE & HARDENING' : 'QUALIDADE (QA) E SEGURANÇA',
            tasks: qaTasks
          },
          {
            title: isEn ? 'ROLLOUT & GO-LIVE' : 'PUBLICAÇÃO E GO-LIVE',
            tasks: [
              { name: isEn ? 'Production deployment & monitoring alerts' : 'Deploy em produção, lojas/CDN e monitoramento', baseDays: 3, res: [2] },
              { name: isEn ? 'Milestone: Platform Officially Live!' : 'Marco: Plataforma em Produção!', milestone: true }
            ]
          }
        ]
      };
    }

    if (d === 'relocation') {
      return {
        resources: [
          { name: isEn ? 'Workplace Project Manager' : 'Gerente de Facilities', role: isEn ? 'Management' : 'Gestão', rate: 160 },
          { name: isEn ? 'IT & Network Specialist' : 'Especialista de TI & Redes', role: isEn ? 'IT/Fiber' : 'Infra TI', rate: 150 },
          { name: isEn ? 'Interior Fit-Out Crew' : 'Equipe Adequação & Mobiliário', role: 'Facilities', rate: 130 },
          { name: isEn ? 'People & Onboarding Lead' : 'RH / Onboarding', role: isEn ? 'People' : 'Pessoas', rate: 115 }
        ],
        phases: [
          {
            title: isEn ? 'LEASE, SPACE PLANNING & PERMITS' : 'PLANEJAMENTO DE ESPAÇO E CONTRATOS',
            tasks: [
              { name: isEn ? 'Lease finalization & floor space layout' : 'Assinatura contratual e layout de estações/salas', baseDays: 5, res: [1] },
              { name: isEn ? 'Vendor contracts (IT, movers, furniture)' : 'Contratação de links, transportadora e mobiliário', baseDays: 4, res: [1] },
              { name: isEn ? 'Milestone: Floor Plan & Vendors Locked' : 'Marco: Layout e Fornecedores Aprovados', milestone: true }
            ]
          },
          {
            title: isEn ? 'IT INFRASTRUCTURE & INTERIOR FIT-OUT' : 'INFRAESTRUTURA DE TI E ADEQUAÇÃO FÍSICA',
            tasks: [
              { name: isEn ? 'Fiber links, structured cabling & Wi-Fi setup' : 'Instalação de fibra, cabeamento estruturado e Wi-Fi', baseDays: 8, res: [2] },
              { name: isEn ? 'Partitions, acoustics, branding & workstation setup' : 'Divisórias, elétrica, mobiliário e identidade visual', baseDays: 10, res: [3], parallel: true },
              { name: isEn ? 'Milestone: New Office Ready for Migration' : 'Marco: Novo Escritório Pronto para Mudança', milestone: true }
            ]
          },
          {
            title: isEn ? 'DATA MIGRATION, MOVE & ONBOARDING' : 'MIGRAÇÃO, MUDANÇA E ONBOARDING',
            tasks: [
              { name: isEn ? 'Server/data migration & physical asset move' : 'Migração de servidores, backups e mudança física', baseDays: 4, res: [2, 3] },
              { name: isEn ? 'Day-1 connectivity checks & staff onboarding' : 'Testes de conectividade e integração da equipe na nova sede', baseDays: 3, res: [2, 4] },
              { name: isEn ? 'Milestone: Headquarters Operational!' : 'Marco: Nova Sede em Operação!', milestone: true }
            ]
          }
        ]
      };
    }

    if (d === 'marketing') {
      return {
        resources: [
          { name: isEn ? 'Campaign Lead' : 'Head de Marketing', role: isEn ? 'Strategy' : 'Estratégia', rate: 150 },
          { name: isEn ? 'Copy & Content Strategist' : 'Copywriter / Conteúdo', role: isEn ? 'Content' : 'Conteúdo', rate: 100 },
          { name: isEn ? 'Designer & Video Editor' : 'Designer & Vídeo', role: isEn ? 'Creative' : 'Criativos', rate: 115 },
          { name: isEn ? 'Performance Media Buyer' : 'Gestor de Tráfego Pago', role: isEn ? 'Paid Media' : 'Mídia', rate: 135 }
        ],
        phases: [
          {
            title: isEn ? 'STRATEGY & POSITIONING' : 'ESTRATÉGIA E POSICIONAMENTO',
            tasks: [
              { name: isEn ? 'Audience research, offer & KPI targets' : 'Definição de persona, oferta e metas de conversão', baseDays: 3, res: [1] },
              { name: isEn ? 'Editorial & media channel calendar' : 'Cronograma editorial e plano de mídia', baseDays: 2, res: [1, 2] }
            ]
          },
          {
            title: isEn ? 'CREATIVE ASSETS & FUNNEL' : 'CRIATIVOS E FUNIL DE CONVERSÃO',
            tasks: [
              { name: isEn ? 'Ad copy, email sequences & sales script' : 'Textos de anúncios, e-mails e página de vendas', baseDays: 4, res: [2] },
              { name: isEn ? 'Landing page, tracking pixels & video ads' : 'Landing page, pixels de conversão e vídeos', baseDays: 5, res: [3], parallel: true },
              { name: isEn ? 'Milestone: Campaign Assets Ready' : 'Marco: Funil e Criativos Publicados', milestone: true }
            ]
          },
          {
            title: isEn ? 'TRAFFIC, LAUNCH & OPTIMIZATION' : 'TRÁFEGO, EVENTO DE LANÇAMENTO E ESCALA',
            tasks: [
              { name: isEn ? 'Lead capture & paid media optimization' : 'Campanha de captação e otimização de tráfego', baseDays: 7, res: [4] },
              { name: isEn ? 'Live launch event & remarketing push' : 'Evento ao vivo / abertura e campanha de remarketing', baseDays: 4, res: [1, 4] },
              { name: isEn ? 'Milestone: Campaign Target Reached!' : 'Marco: Campanha Concluída e Analisada!', milestone: true }
            ]
          }
        ]
      };
    }

    if (d === 'construction') {
      const hasPool = /(piscina|pool|area gourmet|churrasqueira|deck)/.test(n);
      const finishTasks = [
        { name: isEn ? 'Plastering, gypsum & tiling finishes' : 'Reboco, gesso e assentamento de pisos/porcelanatos', baseDays: 10, res: [4] },
        { name: isEn ? 'Frames, doors, painting & fixtures' : 'Esquadrias, pintura e instalação de louças/metais', baseDays: 8, res: [4] }
      ];
      if (hasPool) {
        finishTasks.push({ name: isEn ? 'Swimming pool & gourmet leisure area' : 'Construção de piscina e área gourmet', baseDays: 9, res: [2, 4], parallel: true });
      }
      return {
        resources: [
          { name: isEn ? 'Lead Civil Engineer' : 'Eng. Civil Responsável', role: isEn ? 'Management' : 'Engenharia', rate: 195 },
          { name: isEn ? 'Structural & Masonry Crew' : 'Equipe Estrutura e Alvenaria', role: isEn ? 'Civil' : 'Obra Bruta', rate: 185 },
          { name: isEn ? 'Electrical & Plumbing Techs' : 'Instalações Elétricas e Hidráulicas', role: 'MEP', rate: 130 },
          { name: isEn ? 'Finishes & Painting Crew' : 'Equipe Acabamentos e Pintura', role: isEn ? 'Finishes' : 'Acabamentos', rate: 125 }
        ],
        phases: [
          {
            title: isEn ? 'PERMITS & SITE MOBILIZATION' : 'PROJETOS, LICENÇAS E CANTEIRO',
            tasks: [
              { name: isEn ? 'Topography, architectural & municipal permits' : 'Levantamento topográfico, projetos e alvará de construção', baseDays: 6, res: [1] },
              { name: isEn ? 'Site setup & temporary utilities' : 'Montagem de canteiro e ligações provisórias', baseDays: 3, res: [2] },
              { name: isEn ? 'Milestone: Site Cleared & Permits Ready' : 'Marco: Alvará e Canteiro Aprovados', milestone: true }
            ]
          },
          {
            title: isEn ? 'FOUNDATION, STRUCTURE & MASONRY' : 'FUNDAÇÃO, ESTRUTURA E ALVENARIA',
            tasks: [
              { name: isEn ? 'Excavation, footings & foundation beams' : 'Escavação, sapatas e baldrames', baseDays: 8, res: [2] },
              { name: isEn ? 'Columns, beams, slabs & roofing' : 'Pilares, vigas, lajes e estrutura de cobertura', baseDays: 12, res: [2] },
              { name: isEn ? 'External & internal masonry walls' : 'Alvenaria de vedação e divisórias internas', baseDays: 8, res: [2] },
              { name: isEn ? 'Milestone: Structural Shell Complete' : 'Marco: Estrutura e Alvenaria Concluídas', milestone: true }
            ]
          },
          {
            title: isEn ? 'MEP ROUGH-IN & FINISHES' : 'INSTALAÇÕES E ACABAMENTOS',
            tasks: [
              { name: isEn ? 'Electrical conduits & plumbing piping' : 'Tubulações hidráulicas, eletrodutos e fiação', baseDays: 7, res: [3] },
              ...finishTasks
            ]
          },
          {
            title: isEn ? 'FINAL INSPECTION & HANDOVER' : 'VISTORIA FINAL E ENTREGA',
            tasks: [
              { name: isEn ? 'Final cleaning, testing & client handover' : 'Limpeza final, testes de sistemas e entrega das chaves', baseDays: 3, res: [1, 4] },
              { name: isEn ? 'Milestone: Property Handed Over!' : 'Marco: Obra Entregue com Habite-se!', milestone: true }
            ]
          }
        ]
      };
    }

    // Generic fallback incorporating extracted deliverables from any prompt
    const customDeliverables = extractCustomClauses(specs.raw, []);
    const execTasks = customDeliverables.length
      ? customDeliverables.map((clause, idx) => ({
          name: isEn ? `Execute: ${clause}` : `Executar: ${clause.charAt(0).toUpperCase() + clause.slice(1)}`,
          baseDays: Math.max(3, 6 - idx),
          res: [idx % 2 === 0 ? 2 : 3],
          parallel: idx > 0 && idx % 2 === 0
        }))
      : [
          { name: isEn ? 'Core deliverables execution (Batch 1)' : 'Execução das entregas principais (Etapa 1)', baseDays: 6, res: [2] },
          { name: isEn ? 'Complementary integrations & setup' : 'Execução complementar e integrações (Etapa 2)', baseDays: 5, res: [3], parallel: true },
          { name: isEn ? 'Consolidation & technical adjustments' : 'Consolidação técnica e ajustes operacionais', baseDays: 4, res: [2] }
        ];

    return {
      resources: [
        { name: isEn ? 'Project Manager (PMP)' : 'Gerente de Projetos', role: isEn ? 'Management' : 'Gestão', rate: 155 },
        { name: isEn ? 'Technical Lead' : 'Especialista Técnico', role: isEn ? 'Execution' : 'Execução', rate: 140 },
        { name: isEn ? 'Operations & QA Analyst' : 'Analista Operacional & QA', role: isEn ? 'Quality' : 'Qualidade', rate: 115 }
      ],
      phases: [
        {
          title: isEn ? 'INITIATION & PLANNING' : 'INICIAÇÃO E PLANEJAMENTO',
          tasks: [
            { name: isEn ? 'Scope definition, stakeholders & kickoff' : 'Definição de escopo, premissas e reunião de kickoff', baseDays: 3, res: [1] },
            { name: isEn ? 'Resource allocation & procurement plan' : 'Alocação de equipe e plano de suprimentos', baseDays: 3, res: [1] },
            { name: isEn ? 'Milestone: Project Plan Approved' : 'Marco: Plano do Projeto Aprovado', milestone: true }
          ]
        },
        {
          title: isEn ? 'EXECUTION & DELIVERABLES' : 'EXECUÇÃO E ENTREGAS',
          tasks: [
            ...execTasks,
            { name: isEn ? 'Milestone: Core Scope Delivered' : 'Marco: Entregas Principais Concluídas', milestone: true }
          ]
        },
        {
          title: isEn ? 'QUALITY VALIDATION & CLOSURE' : 'VALIDAÇÃO E ENCERRAMENTO',
          tasks: [
            { name: isEn ? 'Quality acceptance testing & fine-tuning' : 'Testes de aceitação, validação e ajustes finais', baseDays: 3, res: [3] },
            { name: isEn ? 'Final documentation & lessons learned' : 'Documentação final e termo de encerramento', baseDays: 2, res: [1] },
            { name: isEn ? 'Milestone: Project Formally Closed!' : 'Marco: Projeto Entregue com Sucesso!', milestone: true }
          ]
        }
      ]
    };
  }

  function generateProject(promptText, startDate, currency, lang = 'pt') {
    const specs = extractPromptSpecs(promptText, startDate, currency, lang);
    const blueprint = buildDomainBlueprint(specs);
    return materializeSchedule(specs, blueprint);
  }

  // ---------------------------------------------------------------------------
  // 2. Auditor Preditivo de Riscos PMI / DCMA 14-Point (100% Local)
  // ---------------------------------------------------------------------------
  function auditSchedule(project = {}, tasks = [], lang = 'pt') {
    const isEn = lang === 'en';
    const list = Array.isArray(tasks) ? tasks : [];
    const leafTasks = list.filter(t => !t.isSummary);
    if (!leafTasks.length) {
      throw new Error(isEn ? 'No tasks available in the current schedule to audit.' : 'Nenhuma tarefa encontrada no cronograma atual para auditoria.');
    }

    const todayStr = formatDate(new Date());
    const referencedAsPred = new Set();
    leafTasks.forEach(t => {
      String(t.predecessors || '')
        .split(',')
        .map(s => parseInt(s.trim(), 10))
        .filter(n => !Number.isNaN(n))
        .forEach(id => referencedAsPred.add(id));
    });

    const looseTasks = leafTasks.filter(t => !t.predecessors && !referencedAsPred.has(t.id) && !t.milestone);
    const longTasks = leafTasks.filter(t => !t.milestone && (Number(t.duration) || 0) > 15);
    const overdueTasks = leafTasks.filter(t => t.end && t.end < todayStr && (Number(t.progress) || 0) < 100);
    const criticalTasks = leafTasks.filter(t => t.isCritical && !t.milestone);
    const unassignedTasks = leafTasks.filter(t => !t.milestone && (!Array.isArray(t.resourceIds) || t.resourceIds.length === 0));
    const milestones = list.filter(t => t.milestone);

    const bottlenecks = [];
    let score = 96;

    if (overdueTasks.length > 0) {
      const penalty = Math.min(28, overdueTasks.length * 8);
      score -= penalty;
      const sample = overdueTasks.slice(0, 3).map(t => `#${t.id} ${t.name}`).join(', ');
      bottlenecks.push({
        title: isEn ? `${overdueTasks.length} Overdue Task(s)` : `${overdueTasks.length} Tarefa(s) com Prazo Vencido`,
        severity: 'alta',
        affectedTasks: overdueTasks.map(t => t.name),
        explanation: isEn
          ? `Tasks past their planned finish date (${todayStr}) with <100% progress: ${sample}.`
          : `Atividades com término anterior a hoje (${todayStr}) e progresso abaixo de 100%: ${sample}.`,
        action: isEn
          ? 'Re-baseline dates or prioritize recovery work with assigned resources immediately.'
          : 'Replaneje imediatamente com a equipe ou aloque reforço para recuperar o atraso.'
      });
    }

    if (looseTasks.length > 0) {
      const penalty = Math.min(18, looseTasks.length * 4);
      score -= penalty;
      const sample = looseTasks.slice(0, 3).map(t => `#${t.id} ${t.name}`).join(', ');
      bottlenecks.push({
        title: isEn ? `Missing Dependency Logic (${looseTasks.length} tasks)` : `Lógica Quebrada / Tarefas Soltas (${looseTasks.length})`,
        severity: looseTasks.length >= 3 ? 'alta' : 'media',
        affectedTasks: looseTasks.map(t => t.name),
        explanation: isEn
          ? `DCMA Check #1 violation: tasks with neither predecessors nor successors (${sample}) distort Critical Path dates.`
          : `Falha no critério DCMA #1: tarefas sem predecessora nem sucessora (${sample}) impedem o cálculo confiável do Caminho Crítico.`,
        action: isEn
          ? 'Link each task with FS/SS dependencies to establish end-to-end schedule traceability.'
          : 'Vincule predecessoras/sucessoras (ex: FS ou SS) para fechar a rede de dependências.'
      });
    }

    if (longTasks.length > 0) {
      score -= Math.min(14, longTasks.length * 5);
      const sample = longTasks.slice(0, 3).map(t => `#${t.id} ${t.name} (${t.duration}d)`).join(', ');
      bottlenecks.push({
        title: isEn ? `High-Duration Tasks > 15 Days (${longTasks.length})` : `Pacotes Longos Acima de 15 Dias Úteis (${longTasks.length})`,
        severity: 'media',
        affectedTasks: longTasks.map(t => t.name),
        explanation: isEn
          ? `Long unbroken activities (${sample}) hide early slippage before control checkpoints.`
          : `Atividades muito extensas (${sample}) dificultam o acompanhamento semanal de avanço físico.`,
        action: isEn
          ? 'Break work packages down into 5–10 day deliverables with intermediate milestones.'
          : 'Quebre em entregas menores de 5 a 10 dias úteis com marcos intermediários.'
      });
    }

    const critRatio = leafTasks.length > 0 ? criticalTasks.length / leafTasks.length : 0;
    if (critRatio > 0.65 && leafTasks.length >= 5) {
      score -= 10;
      bottlenecks.push({
        title: isEn ? 'Dense Critical Path (Zero Buffer)' : 'Caminho Crítico Muito Denso (Folga Quase Nula)',
        severity: 'media',
        affectedTasks: criticalTasks.slice(0, 4).map(t => t.name),
        explanation: isEn
          ? `${Math.round(critRatio * 100)}% of tasks sit on the critical path; any single delay pushes out the finish date.`
          : `${Math.round(critRatio * 100)}% das atividades são críticas; qualquer atraso pontual impacta a data final.`,
        action: isEn
          ? 'Run the Local Time Optimizer (Fast-Tracking) to introduce parallel overlap.'
          : 'Use o Otimizador de Prazos para aplicar paralelismo (SS) nas entregas mais longas.'
      });
    }

    if (unassignedTasks.length > 0) {
      score -= Math.min(8, unassignedTasks.length * 2);
      bottlenecks.push({
        title: isEn ? `${unassignedTasks.length} Unassigned Work Package(s)` : `${unassignedTasks.length} Tarefa(s) sem Recurso Atribuído`,
        severity: 'baixa',
        affectedTasks: unassignedTasks.map(t => t.name),
        explanation: isEn
          ? 'Tasks without assigned owners lack clear accountability and distort cost forecasting (EVM).'
          : 'Atividades sem responsável definido prejudicam a cobrança de entrega e o cálculo de custos/Curva S.',
        action: isEn
          ? 'Assign team members and hourly rates in the Resources column.'
          : 'Atribua responsáveis na coluna Recursos para consolidar carga e orçamento.'
      });
    }

    if (!project.baselineSaved || milestones.length === 0) {
      score -= 6;
      bottlenecks.push({
        title: isEn ? 'Governance Check (Baseline / Milestones)' : 'Controle de Linha de Base e Marcos',
        severity: 'baixa',
        affectedTasks: [],
        explanation: isEn
          ? `${!project.baselineSaved ? 'No baseline saved yet. ' : ''}${milestones.length === 0 ? 'No 0-day milestones defined.' : ''}`
          : `${!project.baselineSaved ? 'Linha de Base ainda não foi salva. ' : ''}${milestones.length === 0 ? 'Nenhum marco (0 dias) cadastrado para entregas-chave.' : ''}`,
        action: isEn
          ? 'Save a project baseline under the Project tab and mark major phase gates as 0-day milestones.'
          : 'Salve a Linha de Base na aba Projeto para medir desvios de prazo e custo (SPI/CPI).'
      });
    }

    score = Math.max(15, Math.min(100, score));
    const healthStatus = isEn
      ? (score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : score >= 50 ? 'Attention' : 'Critical')
      : (score >= 85 ? 'Excelente' : score >= 70 ? 'Bom' : score >= 50 ? 'Atenção' : 'Crítico');

    const recommendations = [];
    if (overdueTasks.length) recommendations.push(isEn ? 'Prioritize overdue critical tasks in the next daily stand-up.' : 'Tratar tarefas vencidas em reunião imediata com os responsáveis.');
    if (looseTasks.length) recommendations.push(isEn ? 'Eliminate dangling tasks by wiring FS/SS predecessors.' : 'Conectar todas as tarefas sem vínculo para validar a rede CPM completa.');
    if (longTasks.length) recommendations.push(isEn ? 'Split work packages exceeding 15 business days.' : 'Dividir pacotes acima de 15 dias úteis para melhorar previsibilidade semanal.');
    if (!project.baselineSaved) recommendations.push(isEn ? 'Save a Baseline snapshot to track EVM SPI/CPI.' : 'Salvar a Linha de Base atual antes da execução para monitorar Curva S e EVA.');
    if (!recommendations.length) recommendations.push(isEn ? 'Schedule complies cleanly with PMI / DCMA best practices. Keep weekly progress updated.' : 'Cronograma aderente às boas práticas PMI/DCMA. Mantenha a atualização semanal de % concluído.');

    const summary = isEn
      ? `Analyzed ${leafTasks.length} work tasks and ${milestones.length} milestones for "${project.name || 'Project'}". Health score is ${score}% (${healthStatus}) with ${bottlenecks.length} risk item(s) flagged.`
      : `Análise local concluída para "${project.name || 'Projeto'}" (${leafTasks.length} tarefas e ${milestones.length} marcos). Índice de aderência PMI/DCMA: ${score}% (${healthStatus}), com ${bottlenecks.length} ponto(s) de atenção.`;

    return { healthScore: score, healthStatus, summary, bottlenecks, recommendations };
  }

  // ---------------------------------------------------------------------------
  // 3. Relatorio Executivo WhatsApp & E-mail (100% Local)
  // ---------------------------------------------------------------------------
  function generateStatusReport(project = {}, tasks = [], lang = 'pt', evmStats = null) {
    const isEn = lang === 'en';
    const list = Array.isArray(tasks) ? tasks : [];
    const leafTasks = list.filter(t => !t.isSummary);
    const totalCount = leafTasks.length;
    const completed = leafTasks.filter(t => (Number(t.progress) || 0) >= 100);
    const inProgress = leafTasks.filter(t => (Number(t.progress) || 0) > 0 && (Number(t.progress) || 0) < 100);
    const notStarted = leafTasks.filter(t => (Number(t.progress) || 0) === 0);
    const todayStr = formatDate(new Date());
    const overdue = leafTasks.filter(t => t.end && t.end < todayStr && (Number(t.progress) || 0) < 100);
    const weightedDur = leafTasks.reduce((acc, t) => acc + Math.max(1, Number(t.duration) || 1), 0);
    const doneDur = leafTasks.reduce((acc, t) => acc + (Math.max(1, Number(t.duration) || 1) * ((Number(t.progress) || 0) / 100)), 0);
    const pct = totalCount ? Math.round((doneDur / Math.max(1, weightedDur)) * 100) : 0;

    let minStart = project.startDate || '';
    let maxEnd = '';
    list.forEach(t => {
      if (t.start && (!minStart || t.start < minStart)) minStart = t.start;
      if (t.end && (!maxEnd || t.end > maxEnd)) maxEnd = t.end;
    });

    const upcoming = [...inProgress, ...notStarted].filter(t => !t.milestone).slice(0, 4);
    const highlights = completed.slice(-3).map(t => t.name);
    if (!highlights.length && inProgress.length) {
      highlights.push(...inProgress.slice(0, 2).map(t => `${t.name} (${t.progress}%)`));
    }
    if (!highlights.length) {
      highlights.push(isEn ? 'Baseline schedule structured and ready for execution.' : 'Cronograma estruturado e pronto para início das atividades.');
    }

    const nextSteps = upcoming.map(t => `${t.name} (${t.start || '-'} → ${t.end || '-'})`);
    const alerts = overdue.length
      ? overdue.slice(0, 3).map(t => isEn ? `Overdue: ${t.name} (due ${t.end})` : `Atraso: ${t.name} (previsto ${t.end})`)
      : [isEn ? 'No overdue milestones detected on the current date.' : 'Nenhum atraso crítico identificado na data atual.'];

    const evmLinePt = evmStats
      ? `SPI: ${Number(evmStats.SPI || 1).toFixed(2)} | CPI: ${Number(evmStats.CPI || 1).toFixed(2)}`
      : '';
    const projectName = project.name || (isEn ? 'Project' : 'Projeto');

    const whatsappBody = isEn
      ? [
          `📊 *EXECUTIVE STATUS REPORT — ${projectName}*`,
          `📅 Window: ${minStart || '-'} to ${maxEnd || '-'}`,
          `🚀 *Overall Progress:* ${pct}% (${completed.length}/${totalCount} tasks completed)`,
          evmLinePt ? `📈 ${evmLinePt}` : '',
          '',
          `✅ *Highlights:*`,
          ...highlights.map(h => `• ${h}`),
          '',
          `🎯 *Next Priorities:*`,
          ...(nextSteps.length ? nextSteps.map(s => `• ${s}`) : ['• All planned deliverables finished']),
          '',
          `⚠️ *Attention Points:*`,
          ...alerts.map(a => `• ${a}`)
        ].filter(Boolean).join('\n')
      : [
          `📊 *RELATÓRIO EXECUTIVO DE STATUS — ${projectName}*`,
          `📅 Período: ${minStart || '-'} até ${maxEnd || '-'}`,
          `🚀 *Avanço Geral:* ${pct}% (${completed.length}/${totalCount} atividades concluídas)`,
          evmLinePt ? `📈 Desempenho EVA: ${evmLinePt}` : '',
          '',
          `✅ *Principais Conquistas:*`,
          ...highlights.map(h => `• ${h}`),
          '',
          `🎯 *Próximas Prioridades:*`,
          ...(nextSteps.length ? nextSteps.map(s => `• ${s}`) : ['• Todas as entregas planejadas concluídas']),
          '',
          `⚠️ *Pontos de Atenção:*`,
          ...alerts.map(a => `• ${a}`)
        ].filter(Boolean).join('\n');

    const esc = escapeHtml;
    const emailBody = isEn
      ? `
        <p>Hello Team / Stakeholders,</p>
        <p>Please find below the latest executive status update for <strong>${esc(projectName)}</strong> (${esc(minStart || '-')} to ${esc(maxEnd || '-')}):</p>
        <ul>
          <li><strong>Overall Progress:</strong> ${pct}% (${completed.length} of ${totalCount} tasks completed)</li>
          ${evmLinePt ? `<li><strong>EVM Performance:</strong> ${esc(evmLinePt)}</li>` : ''}
        </ul>
        <p><strong>Key Highlights:</strong></p>
        <ul>${highlights.map(h => `<li>${esc(h)}</li>`).join('')}</ul>
        <p><strong>Next Steps:</strong></p>
        <ul>${(nextSteps.length ? nextSteps : ['Schedule completion review']).map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        <p><strong>Alerts & Risks:</strong></p>
        <ul>${alerts.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
      `.trim()
      : `
        <p>Prezados,</p>
        <p>Segue o boletim atualizado de andamento do projeto <strong>${esc(projectName)}</strong> (${esc(minStart || '-')} a ${esc(maxEnd || '-')}):</p>
        <ul>
          <li><strong>Progresso Físico Geral:</strong> ${pct}% (${completed.length} de ${totalCount} tarefas concluídas)</li>
          ${evmLinePt ? `<li><strong>Indicadores EVA:</strong> ${esc(evmLinePt)}</li>` : ''}
        </ul>
        <p><strong>Destaques Recentes:</strong></p>
        <ul>${highlights.map(h => `<li>${esc(h)}</li>`).join('')}</ul>
        <p><strong>Próximas Entregas Prioritárias:</strong></p>
        <ul>${(nextSteps.length ? nextSteps : ['Revisão final de encerramento']).map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        <p><strong>Pontos de Atenção:</strong></p>
        <ul>${alerts.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
      `.trim();

    return {
      subject: isEn ? `Status Report (${pct}%): ${projectName}` : `Relatório de Status (${pct}%): ${projectName}`,
      overallProgress: `${pct}%`,
      whatsappBody,
      emailBody,
      highlights,
      nextSteps,
      alerts
    };
  }

  // ---------------------------------------------------------------------------
  // 4. Otimizador de Prazos Fast-Tracking & Crashing (100% Local)
  // ---------------------------------------------------------------------------
  function optimizeSchedule(tasks = [], lang = 'pt') {
    const isEn = lang === 'en';
    const list = Array.isArray(tasks) ? tasks : [];
    const criticalLeaves = list.filter(t => t.isCritical && !t.isSummary && !t.milestone && (Number(t.duration) || 0) >= 4);
    const fallbackLeaves = criticalLeaves.length
      ? criticalLeaves
      : list.filter(t => !t.isSummary && !t.milestone && (Number(t.duration) || 0) >= 5);

    const strategies = [];
    let totalSaved = 0;

    fallbackLeaves.forEach((t) => {
      const dur = Number(t.duration) || 0;
      const preds = String(t.predecessors || '').trim();
      const fsMatch = preds.match(/^(\d+)\s*FS$/i);

      if (fsMatch && strategies.length < 4) {
        const predId = fsMatch[1];
        const predTask = list.find(x => String(x.id) === String(predId));
        const predDur = predTask ? Math.max(1, Number(predTask.duration) || 1) : dur;
        const lag = Math.max(1, Math.floor(predDur * 0.45));
        const saved = Math.max(1, predDur - lag);
        const proposedLink = `${predId}SS+${lag}`;

        totalSaved += saved;
        strategies.push({
          type: 'Fast-Tracking',
          taskId: t.id,
          taskName: `#${t.id} ${t.name}`,
          currentLink: preds,
          proposedLink,
          proposedDuration: null,
          daysSaved: saved,
          risk: saved >= 4 ? (isEn ? 'Medium' : 'Médio') : (isEn ? 'Low' : 'Baixo'),
          explanation: isEn
            ? `Start "${t.name}" in parallel ${lag}d after #${predId} starts (${proposedLink}) instead of waiting 100% completion.`
            : `Iniciar "${t.name}" em paralelo após ${lag} dia(s) do início da tarefa #${predId} (${proposedLink}), eliminando espera integral.`
        });
      } else if (dur >= 6 && strategies.length < 5) {
        const reduced = Math.max(3, Math.ceil(dur * 0.7));
        const saved = Math.max(1, dur - reduced);
        totalSaved += saved;
        strategies.push({
          type: 'Crashing',
          taskId: t.id,
          taskName: `#${t.id} ${t.name}`,
          currentLink: `${dur}d`,
          proposedLink: `${reduced}d`,
          proposedDuration: reduced,
          daysSaved: saved,
          risk: isEn ? 'Medium (Cost +)' : 'Médio (Reforço Equipe)',
          explanation: isEn
            ? `Add parallel workforce/shift to compress duration from ${dur}d down to ${reduced}d.`
            : `Dobrar frente de trabalho / turno nesta tarefa crítica reduzindo de ${dur} para ${reduced} dias úteis.`
        });
      }
    });

    const summary = strategies.length
      ? (isEn
          ? `Identified ${strategies.length} compression opportunities across critical activities, saving up to ${totalSaved} workdays.`
          : `Identificadas ${strategies.length} oportunidades de compressão no caminho crítico com ganho potencial de até ${totalSaved} dias úteis.`)
      : (isEn
          ? 'The current critical path already uses compact durations and parallel links.'
          : 'O caminho crítico atual já está enxuto; adicione dependências FS em tarefas acima de 4 dias para destravar mais paralelismo.');

    return {
      estimatedTimeSavedDays: totalSaved,
      strategies,
      summary
    };
  }

  // ---------------------------------------------------------------------------
  // 5. Camada Neural Opcional no Navegador (WebGPU via @mlc-ai/web-llm)
  // ---------------------------------------------------------------------------
  const Neural = {
    engine: null,
    loadingPromise: null,
    modelId: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',

    isWebGpuSupported() {
      return typeof navigator !== 'undefined' && typeof navigator.gpu !== 'undefined';
    },

    async ensureEngine(onProgress) {
      if (!this.isWebGpuSupported()) {
        throw new Error('Navegador/dispositivo sem suporte WebGPU.');
      }
      if (this.engine) return this.engine;
      if (this.loadingPromise) return this.loadingPromise;

      this.loadingPromise = (async () => {
        if (onProgress) onProgress(0.02, 'Carregando motor WebLLM (WebGPU)...');
        const webllm = await import('https://esm.run/@mlc-ai/web-llm');
        const engine = await webllm.CreateMLCEngine(this.modelId, {
          initProgressCallback: (report) => {
            if (onProgress) {
              const pct = typeof report?.progress === 'number' ? report.progress : 0;
              onProgress(pct, report?.text || 'Preparando IA Neural Local...');
            }
          }
        });
        this.engine = engine;
        return engine;
      })().catch((err) => {
        this.loadingPromise = null;
        throw err;
      });

      return this.loadingPromise;
    },

    parseAndRepairJson(rawText, fallbackProject) {
      const text = String(rawText || '').trim();
      const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
      const candidate = (fenced ? fenced[1] : text).trim();
      const firstBrace = candidate.indexOf('{');
      const lastBrace = candidate.lastIndexOf('}');
      if (firstBrace === -1 || lastBrace <= firstBrace) {
        return fallbackProject;
      }
      let parsed;
      try {
        parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      } catch (_) {
        return fallbackProject;
      }
      if (!parsed || !Array.isArray(parsed.tasks) || parsed.tasks.length < 3) {
        return fallbackProject;
      }

      const startDate = fallbackProject.project.startDate;
      const cleanTasks = parsed.tasks.map((t, i) => {
        const dur = t.milestone ? 0 : Math.max(1, parseInt(t.duration, 10) || 3);
        const start = /^\d{4}-\d{2}-\d{2}$/.test(String(t.start || '')) ? t.start : startDate;
        const end = dur === 0 ? start : addWorkDays(start, dur);
        return {
          id: parseInt(t.id, 10) || (i + 1),
          name: String(t.name || `Tarefa ${i + 1}`).slice(0, 120),
          duration: dur,
          start,
          end,
          progress: 0,
          predecessors: typeof t.predecessors === 'string' ? t.predecessors : '',
          resourceIds: Array.isArray(t.resourceIds) ? t.resourceIds : (t.isSummary || t.milestone ? [] : [1]),
          level: Number(t.level) === 1 || Number(t.level) === 2 ? Number(t.level) : 0,
          isSummary: !!t.isSummary,
          milestone: !!t.milestone || dur === 0,
          notes: String(t.notes || '')
        };
      });

      const merged = {
        project: {
          ...fallbackProject.project,
          ...(parsed.project && typeof parsed.project === 'object' ? parsed.project : {}),
          startDate
        },
        resources: Array.isArray(parsed.resources) && parsed.resources.length
          ? parsed.resources.map((r, i) => ({
              id: parseInt(r.id, 10) || (i + 1),
              name: String(r.name || `Recurso ${i + 1}`),
              role: String(r.role || 'Equipe'),
              standardRate: Math.max(20, Number(r.standardRate) || 120),
              type: 'work'
            }))
          : fallbackProject.resources,
        tasks: cleanTasks
      };

      const eng = getEngine();
      if (eng && typeof eng.recalculateAll === 'function') {
        eng.recalculateAll(merged);
      }
      return merged;
    },

    async generateProject(promptText, startDate, currency, lang = 'pt', onProgress) {
      const fallback = generateProject(promptText, startDate, currency, lang);
      const engine = await this.ensureEngine(onProgress);
      const isEn = lang === 'en';
      const systemPrompt = isEn
        ? `Return ONLY valid JSON with {"project":{"name":string,"startDate":"${startDate}","currency":"${currency}","showCriticalPath":true,"zoom":"week"},"resources":[{"id":1,"name":string,"role":string,"standardRate":120,"type":"work"}],"tasks":[{"id":1,"name":string,"duration":5,"start":"${startDate}","end":"${startDate}","progress":0,"predecessors":"","resourceIds":[1],"level":0,"isSummary":true,"milestone":false}]}. Create 3-4 phases (level:0,isSummary:true) and 10-16 tasks (level:1) with logical FS predecessors and 0-day milestones.`
        : `Retorne APENAS JSON valido com {"project":{"name":string,"startDate":"${startDate}","currency":"${currency}","showCriticalPath":true,"zoom":"week"},"resources":[{"id":1,"name":string,"role":string,"standardRate":120,"type":"work"}],"tasks":[{"id":1,"name":string,"duration":5,"start":"${startDate}","end":"${startDate}","progress":0,"predecessors":"","resourceIds":[1],"level":0,"isSummary":true,"milestone":false}]}. Crie 3-4 fases (level:0,isSummary:true) e 10-16 tarefas (level:1) em portugues com predecessoras FS e marcos de 0 dias.`;

      if (onProgress) onProgress(1, isEn ? 'Generating schedule locally on GPU...' : 'Gerando cronograma localmente na GPU...');
      const reply = await engine.chat.completions.create({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: String(promptText) }
        ],
        temperature: 0.25,
        max_tokens: 1800
      });
      const content = reply?.choices?.[0]?.message?.content || '';
      return this.parseAndRepairJson(content, fallback);
    }
  };

  return {
    extractPromptSpecs,
    detectDomain,
    generateProject,
    auditSchedule,
    generateStatusReport,
    optimizeSchedule,
    Neural,
    escapeHtml
  };
});
