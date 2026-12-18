/**
 * ProjectClone - Assistente de Inteligência Artificial Integrado
 * 100% Gratuito por padrão usando IA Local no computador do usuário:
 * - ⚡ Local Instantânea (NLP leve + CPM/PMI/DCMA em JS puro, offline)
 * - 🧠 IA Neural Local (WebGPU / @mlc-ai/web-llm sob demanda no navegador)
 * - ☁️ API em Nuvem (Opcional com fallback automático para IA Local)
 */

const AIAssistant = {
  isProcessing: false,
  storageKey: 'projectclone_ai_engine',
  lastOptimization: null,

  init() {
    this.ensureEngineUi();
    this.bindEvents();
    const dateInput = document.getElementById('aiStartDate');
    if (dateInput && !dateInput.value) {
      dateInput.value = ProjectEngine.formatDate(new Date());
    }
    this.syncEngineSelects(this.getEngineMode());
  },

  getEngineMode() {
    const saved = localStorage.getItem(this.storageKey);
    if (saved === 'local-fast' || saved === 'cloud') {
      return saved;
    }
    return 'local-fast';
  },

  setEngineMode(mode) {
    const allowed = ['local-fast', 'cloud'];
    const next = allowed.includes(mode) ? mode : 'local-fast';
    localStorage.setItem(this.storageKey, next);
    this.syncEngineSelects(next);
  },

  ensureEngineUi() {
    const isEn = this.getLang() === 'en';

    const makeOptionsHtml = () => `
      <option value="local-fast">${isEn ? '⚡ Fast Local AI (Free / Offline)' : '⚡ IA Local Rápida (Grátis / Offline)'}</option>
      <option value="cloud">${isEn ? '☁️ Cloud AI — Groq (Free / Fast)' : '☁️ IA na Nuvem — Groq (Grátis / Rápida)'}</option>
    `;

    const primarySelect = document.getElementById('aiEngineSelect');
    if (primarySelect && primarySelect.options.length === 0) {
      primarySelect.innerHTML = makeOptionsHtml();
    }

    ['modalAiAudit', 'modalAiReport', 'modalAiOptimize'].forEach((modalId) => {
      const modal = document.getElementById(modalId);
      const body = modal ? modal.querySelector('.modal-body') : null;
      if (!body || body.querySelector('.ai-mode-badge-row')) return;
      const bar = document.createElement('div');
      bar.className = 'ai-mode-badge-row';
      bar.innerHTML = `
        <span class="ai-free-pill" data-ai-pill>⚡ IA Local Rápida (Grátis / Offline)</span>
        <select class="ai-engine-select ai-engine-select-compact" aria-label="Modo da IA">
          <option value="local-fast">${isEn ? '⚡ Fast Local AI (Free)' : '⚡ IA Local Rápida (Grátis)'}</option>
          <option value="cloud">${isEn ? '☁️ Cloud AI — Groq' : '☁️ IA na Nuvem — Groq'}</option>
        </select>
      `;
      body.prepend(bar);
    });
  },

  syncEngineSelects(mode) {
    const isEn = this.getLang() === 'en';
    const resolved = mode === 'cloud' ? 'cloud' : 'local-fast';
    document.querySelectorAll('#aiEngineSelect, .ai-engine-select').forEach((sel) => {
      if (sel.querySelector(`option[value="${resolved}"]`)) {
        sel.value = resolved;
      } else {
        sel.value = 'local-fast';
      }
    });

    const hintEl = document.getElementById('aiEngineHint');
    if (hintEl) {
      if (resolved === 'local-fast') {
        hintEl.textContent = isEn
          ? '100% free & offline: runs instantly on your computer with zero API keys or limits.'
          : '100% gratuito e offline: roda na hora no seu computador sem API, sem login e sem limites.';
      } else {
        hintEl.textContent = isEn
          ? 'Uses Groq Cloud AI (fast & free, with automatic Fast Local AI fallback if unavailable).'
          : 'Usa a IA Groq Cloud (rápida e gratuita, com fallback automático para IA Local Rápida se falhar).';
      }
    }

    document.querySelectorAll('[data-ai-pill]').forEach((pill) => {
      if (resolved === 'cloud') {
        pill.textContent = isEn ? '☁️ Groq Cloud AI (Free)' : '☁️ IA Groq Cloud (Grátis)';
        pill.classList.add('is-cloud');
      } else {
        pill.textContent = isEn ? '⚡ Fast Local AI (Free / Offline)' : '⚡ IA Local Rápida (Grátis / Offline)';
        pill.classList.remove('is-cloud');
      }
    });
  },

  bindEvents() {
    document.addEventListener('change', (e) => {
      if (e.target && (e.target.id === 'aiEngineSelect' || e.target.classList.contains('ai-engine-select'))) {
        this.setEngineMode(e.target.value);
      }
    });

    // Sugestões de Prompt Rápido e Ações Dinâmicas
    document.addEventListener('click', (e) => {
      const chip = e.target.closest('.ai-prompt-chip');
      if (chip) {
        const promptInput = document.getElementById('aiPromptInput');
        if (promptInput) {
          promptInput.value = chip.getAttribute('data-prompt');
          promptInput.focus();
        }
        return;
      }

      const applyBtn = e.target.closest('.btn-apply-opt');
      if (applyBtn) {
        const idx = parseInt(applyBtn.getAttribute('data-opt-index'), 10);
        this.applyOptimization(idx, applyBtn);
        return;
      }

      if (e.target.id === 'btnCopyWhatsAppReport') {
        const text = document.getElementById('aiReportWhatsAppText')?.value;
        if (text) {
          navigator.clipboard.writeText(text).then(() => {
            App.showToast('✅ Relatório copiado para a área de transferência!');
          });
        }
      }

      if (e.target.id === 'btnCopyEmailReport') {
        const text = document.getElementById('aiReportEmailHtml')?.innerText;
        if (text) {
          navigator.clipboard.writeText(text).then(() => {
            App.showToast('✅ E-mail copiado para a área de transferência!');
          });
        }
      }
    });

    const formGenerate = document.getElementById('formAiGenerate');
    if (formGenerate) {
      formGenerate.addEventListener('submit', (e) => {
        e.preventDefault();
        const prompt = document.getElementById('aiPromptInput').value.trim();
        const startDate = document.getElementById('aiStartDate').value || ProjectEngine.formatDate(new Date());
        const currency = document.getElementById('aiCurrency').value || 'BRL';

        if (!prompt) return;
        this.generateProject(prompt, startDate, currency);
      });
    }

    const btnRunAudit = document.getElementById('btnRunAiAudit');
    if (btnRunAudit) {
      btnRunAudit.addEventListener('click', () => this.auditSchedule());
    }

    const btnRunReport = document.getElementById('btnRunAiReport');
    if (btnRunReport) {
      btnRunReport.addEventListener('click', () => this.generateStatusReport());
    }

    const btnRunOptimize = document.getElementById('btnRunAiOptimize');
    if (btnRunOptimize) {
      btnRunOptimize.addEventListener('click', () => this.optimizeSchedule());
    }
  },

  getAiHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    if (window.GoogleAuth && GoogleAuth.token) {
      headers['Authorization'] = `Bearer ${GoogleAuth.token}`;
    }
    return headers;
  },

  getLang() {
    if (typeof I18N !== 'undefined' && I18N.currentLang) return I18N.currentLang;
    return localStorage.getItem('projectclone_lang') || localStorage.getItem('officeclone_lang') || 'pt';
  },

  async parseApiJsonSafe(response) {
    const raw = await response.text();
    const trimmed = String(raw || '').trim();
    if (!trimmed || trimmed.startsWith('<')) {
      throw new Error(`Servidor retornou resposta HTML (HTTP ${response.status}).`);
    }
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (_) {
      throw new Error(`Resposta inválida da API (HTTP ${response.status}).`);
    }
    if (!response.ok && !parsed.error) {
      throw new Error(`Erro HTTP ${response.status} na API.`);
    }
    return parsed;
  },

  updateNeuralProgress(modalId, progress, text) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    let barWrap = modal.querySelector('.ai-neural-progress');
    if (!barWrap) {
      const loader = modal.querySelector('.ai-modal-loader');
      if (!loader) return;
      barWrap = document.createElement('div');
      barWrap.className = 'ai-neural-progress';
      barWrap.innerHTML = `<div class="ai-neural-bar"><div class="ai-neural-fill"></div></div><div class="ai-neural-status"></div>`;
      loader.appendChild(barWrap);
    }
    barWrap.style.display = 'block';
    const pct = Math.max(0, Math.min(100, Math.round((progress || 0) * 100)));
    const fill = barWrap.querySelector('.ai-neural-fill');
    const status = barWrap.querySelector('.ai-neural-status');
    if (fill) fill.style.width = `${pct}%`;
    if (status) status.textContent = text ? `${pct}% — ${text}` : `${pct}%`;
  },

  hideNeuralProgress(modalId) {
    const barWrap = document.getElementById(modalId)?.querySelector('.ai-neural-progress');
    if (barWrap) barWrap.style.display = 'none';
  },

  // 1. Gerar Cronograma Completo por Prompt (100% Gratuito no Cliente por padrão)
  async generateProject(promptText, startDate, currency) {
    if (this.isProcessing) return;
    const mode = this.getEngineMode();
    const isEn = this.getLang() === 'en';

    const loadingMsg = mode === 'cloud'
      ? (isEn ? '☁️ Generating WBS & Gantt via Groq Cloud...' : '☁️ Gerando EAP e Gantt com Groq Cloud...')
      : (isEn ? '⚡ Building WBS & Gantt locally...' : '⚡ Gerando Estrutura EAP e Gantt localmente...');

    this.setLoading(true, 'modalAiGenerate', loadingMsg);

    try {
      let projectData = null;
      let usedFallback = false;
      let fallbackReason = '';

      if (mode === 'cloud') {
        try {
          const response = await fetch('api/ai.php', {
            method: 'POST',
            headers: this.getAiHeaders(),
            body: JSON.stringify({
              action: 'generate',
              prompt: promptText,
              startDate,
              currency,
              lang: this.getLang(),
              user: window.GoogleAuth ? GoogleAuth.currentUser : null
            })
          });
          const res = await this.parseApiJsonSafe(response);
          if (!res.success || !res.data) {
            throw new Error(res.error || 'Falha na API em nuvem.');
          }
          projectData = res.data;
        } catch (cloudErr) {
          usedFallback = true;
          fallbackReason = cloudErr.message;
          projectData = window.LocalAIEngine.generateProject(promptText, startDate, currency, this.getLang());
        }
      } else {
        projectData = window.LocalAIEngine.generateProject(promptText, startDate, currency, this.getLang());
      }

      State.loadProject(projectData, true);
      App.closeAllModals();
      if (usedFallback) {
        App.showToast(
          isEn
            ? `⚡ Generated free locally (fallback: ${fallbackReason})`
            : `⚡ Cronograma gerado grátis com IA Local (fallback: ${fallbackReason})`
        );
      } else {
        App.showToast(
          isEn
            ? '🚀 Schedule generated successfully (100% Free Local AI)!'
            : '🚀 Cronograma gerado com IA Local Gratuita!'
        );
      }
      App.switchView('gantt');
    } catch (err) {
      alert((isEn ? 'AI Error: ' : 'Erro na IA: ') + err.message);
    } finally {
      this.hideNeuralProgress('modalAiGenerate');
      this.setLoading(false, 'modalAiGenerate');
    }
  },

  // 2. Auditoria de Riscos e Gargalos
  async auditSchedule() {
    if (this.isProcessing) return;
    const mode = this.getEngineMode();
    const isEn = this.getLang() === 'en';
    this.setLoading(
      true,
      'modalAiAudit',
      isEn ? '🛡️ Auditing PMI / DCMA risks locally...' : '🛡️ Auditando riscos PMI/DCMA e folgas localmente...'
    );

    try {
      let audit = null;
      let usedFallback = false;

      if (mode === 'cloud') {
        try {
          const response = await fetch('api/ai.php', {
            method: 'POST',
            headers: this.getAiHeaders(),
            body: JSON.stringify({
              action: 'audit',
              project: State.project,
              tasks: State.tasks,
              lang: this.getLang(),
              user: window.GoogleAuth ? GoogleAuth.currentUser : null
            })
          });
          const res = await this.parseApiJsonSafe(response);
          if (!res.success || !res.audit) throw new Error(res.error || 'Falha na auditoria em nuvem.');
          audit = res.audit;
        } catch (_) {
          usedFallback = true;
          audit = window.LocalAIEngine.auditSchedule(State.project, State.tasks, this.getLang());
        }
      } else {
        audit = window.LocalAIEngine.auditSchedule(State.project, State.tasks, this.getLang());
      }

      this.renderAuditResults(audit);
      if (usedFallback) {
        App.showToast(isEn ? '⚡ Audited free using Local AI' : '⚡ Auditoria gerada grátis via IA Local');
      }
    } catch (err) {
      alert((isEn ? 'Audit Error: ' : 'Erro na Auditoria: ') + err.message);
    } finally {
      this.setLoading(false, 'modalAiAudit');
    }
  },

  renderAuditResults(audit) {
    const container = document.getElementById('aiAuditResults');
    if (!container) return;
    const esc = window.LocalAIEngine ? window.LocalAIEngine.escapeHtml : (s) => String(s ?? '');

    let scoreColor = '#107c41';
    if (audit.healthScore < 70) scoreColor = '#f59e0b';
    if (audit.healthScore < 50) scoreColor = '#ef4444';

    let bottlenecksHtml = '';
    (audit.bottlenecks || []).forEach((b) => {
      const sev = String(b.severity || 'baixa').toLowerCase();
      let sevCls = 'sev-low';
      if (sev === 'alta' || sev === 'high') sevCls = 'sev-high';
      else if (sev === 'media' || sev === 'medium') sevCls = 'sev-med';

      bottlenecksHtml += `
        <div class="ai-risk-card ${sevCls}">
          <div class="risk-card-head">
            <span class="risk-title">⚠️ ${esc(b.title)}</span>
            <span class="badge-sev ${sevCls}">${esc(sev.toUpperCase())}</span>
          </div>
          <div class="risk-explanation">${esc(b.explanation)}</div>
          <div class="risk-action"><strong>Ação Recomendada:</strong> ${esc(b.action)}</div>
        </div>
      `;
    });

    container.innerHTML = `
      <div class="audit-summary-box">
        <div class="audit-score-circle" style="border-color: ${scoreColor}; color: ${scoreColor};">
          <span class="score-number">${Number(audit.healthScore) || 0}%</span>
          <span class="score-label">${esc(audit.healthStatus || 'Saúde')}</span>
        </div>
        <div class="audit-summary-text">
          <h4>Diagnóstico do Cronograma</h4>
          <p>${esc(audit.summary)}</p>
        </div>
      </div>

      <div class="audit-section">
        <h4>🚨 Gargalos e Riscos Identificados (${audit.bottlenecks?.length || 0})</h4>
        <div class="risk-cards-list">
          ${bottlenecksHtml || '<p class="text-muted">Nenhum risco crítico detectado no cronograma!</p>'}
        </div>
      </div>

      <div class="audit-section" style="margin-top: 14px;">
        <h4>💡 Recomendações de Gestão</h4>
        <ul class="audit-recom-list">
          ${(audit.recommendations || []).map(r => `<li>${esc(r)}</li>`).join('')}
        </ul>
      </div>
    `;
    container.style.display = 'block';
  },

  // 3. Relatório de Status Executivo
  async generateStatusReport() {
    if (this.isProcessing) return;
    const mode = this.getEngineMode();
    const isEn = this.getLang() === 'en';
    this.setLoading(
      true,
      'modalAiReport',
      isEn ? '📝 Building WhatsApp & Email executive report...' : '📝 Gerando relatório executivo localmente...'
    );

    try {
      let report = null;
      let usedFallback = false;
      const evmStats = (window.ProjectEngine && typeof ProjectEngine.calculateEVM === 'function')
        ? ProjectEngine.calculateEVM({ project: State.project, tasks: State.tasks, resources: State.resources })
        : null;

      if (mode === 'cloud') {
        try {
          const response = await fetch('api/ai.php', {
            method: 'POST',
            headers: this.getAiHeaders(),
            body: JSON.stringify({
              action: 'report',
              project: State.project,
              tasks: State.tasks,
              lang: this.getLang(),
              user: window.GoogleAuth ? GoogleAuth.currentUser : null
            })
          });
          const res = await this.parseApiJsonSafe(response);
          if (!res.success || !res.report) throw new Error(res.error || 'Falha ao gerar relatório na nuvem.');
          report = res.report;
        } catch (_) {
          usedFallback = true;
          report = window.LocalAIEngine.generateStatusReport(State.project, State.tasks, this.getLang(), evmStats);
        }
      } else {
        report = window.LocalAIEngine.generateStatusReport(State.project, State.tasks, this.getLang(), evmStats);
      }

      this.renderReportResults(report);
      if (usedFallback) {
        App.showToast(isEn ? '⚡ Report generated free via Local AI' : '⚡ Relatório gerado grátis via IA Local');
      }
    } catch (err) {
      alert((isEn ? 'Report Error: ' : 'Erro no Relatório: ') + err.message);
    } finally {
      this.setLoading(false, 'modalAiReport');
    }
  },

  renderReportResults(report) {
    const container = document.getElementById('aiReportResults');
    if (!container) return;
    const esc = window.LocalAIEngine ? window.LocalAIEngine.escapeHtml : (s) => String(s ?? '');

    container.innerHTML = `
      <div class="report-tabs-bar">
        <button class="btn-rep-tab active" data-tab="whatsapp">📱 WhatsApp</button>
        <button class="btn-rep-tab" data-tab="email">✉️ E-mail Executivo</button>
      </div>

      <div class="report-content-panel panel-whatsapp active">
        <textarea id="aiReportWhatsAppText" class="report-textarea" rows="12"></textarea>
        <div style="margin-top: 8px; text-align: right;">
          <button class="btn-primary" id="btnCopyWhatsAppReport">📋 Copiar Mensagem para WhatsApp</button>
        </div>
      </div>

      <div class="report-content-panel panel-email" style="display: none;">
        <div class="email-subject-box"><strong>Assunto:</strong> ${esc(report.subject || 'Relatório de Status')}</div>
        <div id="aiReportEmailHtml" class="email-body-box">${report.emailBody || ''}</div>
        <div style="margin-top: 8px; text-align: right;">
          <button class="btn-primary" id="btnCopyEmailReport">📋 Copiar Texto do E-mail</button>
        </div>
      </div>
    `;

    const waArea = container.querySelector('#aiReportWhatsAppText');
    if (waArea) waArea.value = report.whatsappBody || '';

    container.style.display = 'block';

    container.querySelectorAll('.btn-rep-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('.btn-rep-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.getAttribute('data-tab');
        container.querySelector('.panel-whatsapp').style.display = tab === 'whatsapp' ? 'block' : 'none';
        container.querySelector('.panel-email').style.display = tab === 'email' ? 'block' : 'none';
      });
    });
  },

  // 4. Otimizador de Prazos
  async optimizeSchedule() {
    if (this.isProcessing) return;
    const mode = this.getEngineMode();
    const isEn = this.getLang() === 'en';
    this.setLoading(
      true,
      'modalAiOptimize',
      isEn ? '⚡ Analyzing critical path for Fast-Tracking & Crashing...' : '⚡ Analisando caminho crítico para Fast-Tracking e Crashing...'
    );

    try {
      let opt = null;
      let usedFallback = false;

      if (mode === 'cloud') {
        try {
          const response = await fetch('api/ai.php', {
            method: 'POST',
            headers: this.getAiHeaders(),
            body: JSON.stringify({
              action: 'optimize',
              tasks: State.tasks,
              lang: this.getLang(),
              user: window.GoogleAuth ? GoogleAuth.currentUser : null
            })
          });
          const res = await this.parseApiJsonSafe(response);
          if (!res.success || !res.optimization) throw new Error(res.error || 'Falha na otimização em nuvem.');
          opt = res.optimization;
        } catch (_) {
          usedFallback = true;
          opt = window.LocalAIEngine.optimizeSchedule(State.tasks, this.getLang());
        }
      } else {
        opt = window.LocalAIEngine.optimizeSchedule(State.tasks, this.getLang());
      }

      this.lastOptimization = opt;
      this.renderOptimizationResults(opt);
      if (usedFallback) {
        App.showToast(isEn ? '⚡ Optimization computed free via Local AI' : '⚡ Otimização calculada grátis via IA Local');
      }
    } catch (err) {
      alert((isEn ? 'Optimization Error: ' : 'Erro na Otimização: ') + err.message);
    } finally {
      this.setLoading(false, 'modalAiOptimize');
    }
  },

  applyOptimization(index, btnEl) {
    const strategies = this.lastOptimization?.strategies || [];
    const s = strategies[index];
    if (!s || !s.taskId) return;

    const changes = s.type === 'Fast-Tracking'
      ? { predecessors: s.proposedLink }
      : (s.proposedDuration ? { duration: s.proposedDuration } : null);
    if (!changes) return;

    State.updateTask(s.taskId, changes);
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = '✓ Aplicada';
    }
    App.showToast(`⚡ Otimização aplicada em ${s.taskName}!`);
  },

  renderOptimizationResults(opt) {
    const container = document.getElementById('aiOptimizeResults');
    if (!container) return;
    const esc = window.LocalAIEngine ? window.LocalAIEngine.escapeHtml : (s) => String(s ?? '');

    let strategiesHtml = '';
    (opt.strategies || []).forEach((s, idx) => {
      const canApply = !!(s.taskId && (s.type === 'Fast-Tracking' || s.proposedDuration));
      strategiesHtml += `
        <div class="ai-opt-card">
          <div class="opt-card-head">
            <span class="opt-type-badge">${esc(s.type)}</span>
            <span class="opt-days-saved">-${Number(s.daysSaved) || 0} dias</span>
          </div>
          <div class="opt-task-name"><strong>${esc(s.taskName)}</strong></div>
          <div class="opt-change">De: <code>${esc(s.currentLink)}</code> ➔ Para: <code>${esc(s.proposedLink)}</code></div>
          <div class="opt-exp">${esc(s.explanation)}</div>
          ${canApply ? `<div style="margin-top:8px;text-align:right;"><button type="button" class="btn-apply-opt" data-opt-index="${idx}">⚡ Aplicar no Cronograma</button></div>` : ''}
        </div>
      `;
    });

    container.innerHTML = `
      <div class="opt-banner">
        <h3>⚡ Redução Potencial de Prazo: <strong>${Number(opt.estimatedTimeSavedDays) || 0} dias úteis</strong></h3>
        <p>${esc(opt.summary)}</p>
      </div>
      <div class="opt-list">
        ${strategiesHtml || '<p class="text-muted">Nenhuma estratégia de compressão encontrada.</p>'}
      </div>
    `;
    container.style.display = 'block';
  },

  setLoading(isLoading, modalId, message = 'Processando com IA...') {
    this.isProcessing = isLoading;
    const modal = document.getElementById(modalId);
    if (!modal) return;
    const esc = window.LocalAIEngine ? window.LocalAIEngine.escapeHtml : (s) => String(s ?? '');

    let loader = modal.querySelector('.ai-modal-loader');
    if (isLoading) {
      if (!loader) {
        loader = document.createElement('div');
        loader.className = 'ai-modal-loader';
        loader.innerHTML = `
          <div class="ai-spinner"></div>
          <div class="ai-loader-text">${esc(message)}</div>
        `;
        modal.querySelector('.modal-body')?.prepend(loader);
      } else {
        const textEl = loader.querySelector('.ai-loader-text');
        if (textEl) textEl.textContent = message;
      }
      loader.style.display = 'flex';
    } else {
      if (loader) loader.style.display = 'none';
    }
  }
};

window.AIAssistant = AIAssistant;
