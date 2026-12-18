/**
 * ProjectClone Pro v2.0 — Multiple Baselines (1-10), Per-Resource Calendars,
 * Interactive CPM PERT Network View, Multi-Page Poster Print & OfficeCloud Sync.
 */
(function (global) {
    'use strict';

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    const ProjectPro = {
        cloudDocId: null,
        pertZoom: 1,

        init() {
            if (global.State && global.State.eventBus) {
                global.State.eventBus.on('tasksUpdated', () => {
                    if (global.State.project.view === 'pert') this.renderPert();
                });
            }
        },

        isEn() {
            return (global.I18N && global.I18N.currentLang === 'en') || localStorage.getItem('officeclone_lang') === 'en' || localStorage.getItem('office_lang') === 'en' || localStorage.getItem('4u_lang') === 'en';
        },
        t(pt, en) { return this.isEn() ? en : pt; },

        toast(msg) {
            if (global.App && global.App.showToast) global.App.showToast(msg);
        },

        // ---------- 1. Multiple Baselines (1 to 10) ----------
        openBaselinesModal() {
            if (!global.State) return;
            if (!global.State.project.baselines) global.State.project.baselines = {};
            let modal = document.getElementById('projMultiBaselineModal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'projMultiBaselineModal';
                modal.className = 'modal-overlay open';
                modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
                modal.onclick = () => modal.style.display = 'none';
                modal.innerHTML = `
                    <div style="background:var(--bg-surface,#fff);color:var(--text-main,#111827);border-radius:12px;max-width:720px;width:100%;max-height:88vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.35);" onclick="event.stopPropagation()">
                        <div style="padding:14px 18px;border-bottom:1px solid #e5e7eb;display:flex;justify-content:space-between;align-items:center;">
                            <strong>📌 ${this.t('Múltiplas Linhas de Base (1–10)', 'Multiple Baselines (1–10)')}</strong>
                            <button onclick="document.getElementById('projMultiBaselineModal').style.display='none'" style="background:none;border:none;font-size:18px;cursor:pointer;">✕</button>
                        </div>
                        <div style="padding:16px;overflow:auto;font-size:12.5px;" id="projBaselinesBody"></div>
                    </div>`;
                document.body.appendChild(modal);
            }
            modal.style.display = 'flex';
            this._renderBaselinesBody();
        },

        _renderBaselinesBody() {
            const body = document.getElementById('projBaselinesBody');
            if (!body) return;
            const baselines = global.State.project.baselines || {};
            const activeSlot = global.State.project.activeBaselineSlot || 1;

            let rows = '';
            for (let slot = 1; slot <= 10; slot++) {
                const entry = baselines[slot];
                const isAct = activeSlot === slot && entry;
                rows += `<tr style="border-bottom:1px solid #e5e7eb;${isAct ? 'background:rgba(16,124,65,0.08);' : ''}">
                    <td style="padding:8px;font-weight:700;">Baseline ${slot}</td>
                    <td style="padding:8px;">${entry ? `${esc(entry.savedAt)} (${entry.snapshots.length} tarefas)` : `<span style="opacity:0.55">${this.t('Vazia', 'Empty')}</span>`}</td>
                    <td style="padding:8px;text-align:right;white-space:nowrap;">
                        <button onclick="ProjectPro.saveBaselineSlot(${slot})" style="padding:4px 8px;background:#107c41;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;">💾 ${this.t('Salvar', 'Save')}</button>
                        ${entry ? `<button onclick="ProjectPro.activateBaselineSlot(${slot})" style="margin-left:4px;padding:4px 8px;background:#2563eb;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;">✓ ${this.t('Ativar', 'Activate')}</button>` : ''}
                        ${entry ? `<button onclick="ProjectPro.deleteBaselineSlot(${slot})" style="margin-left:4px;padding:4px 8px;background:#ef4444;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:11px;">✕</button>` : ''}
                    </td>
                </tr>`;
            }

            // Variance summary against active baseline
            const varRows = (global.State.tasks || []).filter(t => !t.isSummary && t.baselineStart).slice(0, 15).map(t => {
                const dStart = Math.round((global.ProjectEngine.parseDate(t.start) - global.ProjectEngine.parseDate(t.baselineStart)) / 86400000);
                const dEnd = Math.round((global.ProjectEngine.parseDate(t.end) - global.ProjectEngine.parseDate(t.baselineEnd)) / 86400000);
                return `<tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:5px 8px;">${esc(t.wbs || t.id)} ${esc(t.name)}</td>
                    <td style="padding:5px 8px;">${t.baselineStart} → ${t.baselineEnd}</td>
                    <td style="padding:5px 8px;">${t.start} → ${t.end}</td>
                    <td style="padding:5px 8px;font-weight:700;color:${dEnd > 0 ? '#dc2626' : '#059669'};">${dEnd > 0 ? '+' : ''}${dEnd}d (${this.t('Início', 'Start')} ${dStart >= 0 ? '+' : ''}${dStart}d)</td>
                </tr>`;
            }).join('');

            body.innerHTML = `
                <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
                    <thead><tr style="background:#f8fafc;color:#334155;text-align:left;"><th style="padding:8px;">Slot</th><th style="padding:8px;">Status</th><th style="padding:8px;text-align:right;">Ações</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
                ${varRows ? `<div style="font-weight:700;margin-bottom:6px;">📊 ${this.t('Variação da Baseline Ativa (Slot ' + activeSlot + ')', 'Active Baseline Variance (Slot ' + activeSlot + ')')}</div>
                <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
                    <thead><tr style="background:#f1f5f9;color:#334155;text-align:left;"><th style="padding:6px;">Tarefa</th><th style="padding:6px;">Previsto</th><th style="padding:6px;">Atual</th><th style="padding:6px;">Desvio</th></tr></thead>
                    <tbody>${varRows}</tbody>
                </table>` : ''}`;
        },

        saveBaselineSlot(slot) {
            if (!global.State.project.baselines) global.State.project.baselines = {};
            const snaps = (global.State.tasks || []).map(t => ({ id: t.id, start: t.start, end: t.end, cost: t.cost || 0 }));
            global.State.project.baselines[slot] = {
                savedAt: new Date().toLocaleString('pt-BR'),
                snapshots: snaps
            };
            this.activateBaselineSlot(slot);
        },

        activateBaselineSlot(slot) {
            const entry = global.State.project.baselines && global.State.project.baselines[slot];
            if (!entry) return;
            const byId = new Map(entry.snapshots.map(s => [s.id, s]));
            global.State.tasks.forEach(t => {
                const snap = byId.get(t.id);
                if (snap) {
                    t.baselineStart = snap.start;
                    t.baselineEnd = snap.end;
                }
            });
            global.State.project.activeBaselineSlot = slot;
            global.State.project.baselineSaved = true;
            global.State.project.showBaseline = true;
            const chk = document.getElementById('chkBaseline');
            if (chk) chk.checked = true;
            global.State.recalculateAndSave();
            this._renderBaselinesBody();
            this.toast(`📌 Baseline ${slot} ${this.t('salva/ativada!', 'saved/activated!')}`);
        },

        deleteBaselineSlot(slot) {
            if (global.State.project.baselines) delete global.State.project.baselines[slot];
            global.State.saveToStorage();
            this._renderBaselinesBody();
        },

        // ---------- 2. Per-Resource Calendars ----------
        openResourceCalendarsModal() {
            if (!global.State) return;
            let modal = document.getElementById('projResCalModal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'projResCalModal';
                modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
                modal.onclick = () => modal.style.display = 'none';
                modal.innerHTML = `
                    <div style="background:var(--bg-surface,#fff);color:var(--text-main,#111827);border-radius:12px;max-width:640px;width:100%;max-height:85vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.35);" onclick="event.stopPropagation()">
                        <div style="padding:14px 18px;border-bottom:1px solid #e5e7eb;display:flex;justify-content:space-between;align-items:center;">
                            <strong>📅 ${this.t('Calendários Individuais por Recurso', 'Per-Resource Calendars')}</strong>
                            <button onclick="document.getElementById('projResCalModal').style.display='none'" style="background:none;border:none;font-size:18px;cursor:pointer;">✕</button>
                        </div>
                        <div id="projResCalBody" style="padding:16px;overflow:auto;font-size:12.5px;"></div>
                    </div>`;
                document.body.appendChild(modal);
            }
            modal.style.display = 'flex';
            this._renderResourceCalendarsBody();
        },

        _renderResourceCalendarsBody() {
            const body = document.getElementById('projResCalBody');
            if (!body) return;
            const resources = global.State.resources || [];
            if (!resources.length) {
                body.innerHTML = `<p style="opacity:0.7">${this.t('Nenhum recurso cadastrado ainda. Adicione recursos na aba Recursos.', 'No resources registered yet.')}</p>`;
                return;
            }
            const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
            body.innerHTML = resources.map((r, rIdx) => {
                const cal = r.calendar || { workDays: [1, 2, 3, 4, 5], holidays: [] };
                const cbs = dayNames.map((dn, d) => `
                    <label style="display:inline-flex;align-items:center;gap:3px;margin-right:8px;">
                        <input type="checkbox" class="res-cal-day" data-r="${rIdx}" value="${d}" ${(cal.workDays || []).includes(d) ? 'checked' : ''}> ${dn}
                    </label>`).join('');
                return `
                    <div style="border:1px solid #e5e7eb;border-radius:8px;padding:10px 12px;margin-bottom:10px;">
                        <div style="font-weight:700;margin-bottom:6px;">👤 ${esc(r.name)} <span style="opacity:0.65;font-weight:400;">(${esc(r.role || 'Equipe')})</span></div>
                        <div style="margin-bottom:6px;">${cbs}</div>
                        <div>
                            <label style="font-size:11px;opacity:0.75;display:block;margin-bottom:2px;">${this.t('Folgas / Feriados Pessoais (YYYY-MM-DD, vírgula):', 'Personal holidays / days off (YYYY-MM-DD, comma):')}</label>
                            <input class="res-cal-hol" data-r="${rIdx}" value="${esc((cal.holidays || []).join(', '))}" placeholder="2026-12-24, 2026-12-31" style="width:100%;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">
                        </div>
                    </div>`;
            }).join('') + `<div style="text-align:right;margin-top:8px;">
                <button onclick="ProjectPro.saveResourceCalendars()" style="padding:7px 16px;background:#107c41;color:#fff;border:none;border-radius:6px;font-weight:700;cursor:pointer;">✓ ${this.t('Salvar e Recalcular', 'Save & Recalculate')}</button>
            </div>`;
        },

        saveResourceCalendars() {
            const resources = global.State.resources || [];
            resources.forEach((r, idx) => {
                const days = Array.from(document.querySelectorAll(`.res-cal-day[data-r="${idx}"]:checked`)).map(el => parseInt(el.value, 10));
                const holRaw = (document.querySelector(`.res-cal-hol[data-r="${idx}"]`)?.value || '');
                const hols = holRaw.split(/[,;\n]/).map(x => x.trim()).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x));
                r.calendar = {
                    workDays: days.length ? days : [1, 2, 3, 4, 5],
                    holidays: hols
                };
            });
            global.State.recalculateAndSave();
            document.getElementById('projResCalModal').style.display = 'none';
            this.toast('📅 ' + this.t('Calendários de recursos aplicados ao cronograma!', 'Resource calendars applied!'));
        },

        // ---------- 3. Interactive PERT / Network Diagram ----------
        renderPert() {
            const container = document.getElementById('pertContainer');
            if (!container || !global.State) return;
            const leafTasks = (global.State.tasks || []).filter(t => !t.isSummary);
            if (!leafTasks.length) {
                container.innerHTML = `<div style="padding:40px;text-align:center;opacity:0.7;">${this.t('Nenhuma tarefa para exibir no diagrama PERT.', 'No tasks for PERT diagram.')}</div>`;
                return;
            }

            const byId = new Map(leafTasks.map(t => [t.id, t]));
            const levelMap = new Map();
            const getDepth = (id, vis = new Set()) => {
                if (levelMap.has(id)) return levelMap.get(id);
                if (vis.has(id)) return 0;
                vis.add(id);
                const t = byId.get(id);
                const preds = t && global.ProjectEngine ? global.ProjectEngine.parsePredecessors(t.predecessors) : [];
                let maxD = 0;
                preds.forEach(p => {
                    if (byId.has(p.id)) maxD = Math.max(maxD, getDepth(p.id, vis) + 1);
                });
                levelMap.set(id, maxD);
                return maxD;
            };
            leafTasks.forEach(t => getDepth(t.id));

            const cols = new Map();
            leafTasks.forEach(t => {
                const col = levelMap.get(t.id) || 0;
                if (!cols.has(col)) cols.set(col, []);
                cols.get(col).push(t);
            });

            const BOX_W = 210, BOX_H = 92, GAP_X = 80, GAP_Y = 36, PAD = 32;
            const pos = new Map();
            let maxX = 800, maxY = 480;
            Array.from(cols.keys()).sort((a, b) => a - b).forEach(col => {
                const list = cols.get(col);
                list.forEach((t, row) => {
                    const x = PAD + col * (BOX_W + GAP_X);
                    const y = PAD + row * (BOX_H + GAP_Y);
                    pos.set(t.id, { x, y, t });
                    maxX = Math.max(maxX, x + BOX_W + PAD);
                    maxY = Math.max(maxY, y + BOX_H + PAD);
                });
            });

            let edgesSvg = '';
            leafTasks.forEach(t => {
                const to = pos.get(t.id);
                if (!to) return;
                const preds = global.ProjectEngine.parsePredecessors(t.predecessors);
                preds.forEach(p => {
                    const from = pos.get(p.id);
                    if (!from) return;
                    const x1 = from.x + BOX_W;
                    const y1 = from.y + BOX_H / 2;
                    const x2 = to.x;
                    const y2 = to.y + BOX_H / 2;
                    const cx = (x1 + x2) / 2;
                    const isCrit = from.t.isCritical && to.t.isCritical;
                    const stroke = isCrit ? '#dc2626' : '#64748b';
                    edgesSvg += `<path d="M${x1},${y1} C${cx},${y1} ${cx},${y2} ${x2},${y2}" fill="none" stroke="${stroke}" stroke-width="${isCrit ? 2.5 : 1.6}" marker-end="url(#${isCrit ? 'pertArrowCrit' : 'pertArrow'})"/>`;
                });
            });

            let nodesSvg = '';
            pos.forEach(({ x, y, t }) => {
                const isCrit = !!t.isCritical;
                const hdrColor = isCrit ? '#dc2626' : '#107c41';
                nodesSvg += `
                    <g transform="translate(${x},${y})" style="cursor:pointer;" onclick="if(window.App&&App.openTaskModal)App.openTaskModal(${t.id});">
                        <rect width="${BOX_W}" height="${BOX_H}" rx="8" fill="#ffffff" stroke="${hdrColor}" stroke-width="${isCrit ? 2.5 : 1.5}"/>
                        <rect width="${BOX_W}" height="24" rx="7" fill="${hdrColor}"/>
                        <text x="8" y="16" font-size="11" font-weight="bold" fill="#ffffff">${esc(t.wbs || '#' + t.id)} • ${t.duration || 1}d</text>
                        <text x="${BOX_W - 8}" y="16" font-size="10" text-anchor="end" fill="#fef08a">${t.progress || 0}%</text>
                        <text x="8" y="42" font-size="11.5" font-weight="700" fill="#0f172a">${esc((t.name || '').slice(0, 26))}</text>
                        <text x="8" y="62" font-size="10" fill="#475569">ES: ${esc(t.start)}</text>
                        <text x="8" y="78" font-size="10" fill="#475569">EF: ${esc(t.end)}</text>
                        <text x="${BOX_W - 8}" y="78" font-size="10" text-anchor="end" fill="${isCrit ? '#dc2626' : '#64748b'}" font-weight="700">${isCrit ? 'CRÍTICO' : (t.predecessors ? 'Pred: ' + esc(t.predecessors) : 'Raiz')}</text>
                    </g>`;
            });

            container.innerHTML = `
                <div style="padding:10px 16px;border-bottom:1px solid #e5e7eb;display:flex;align-items:center;justify-content:space-between;background:var(--bg-surface,#f8fafc);">
                    <div style="font-size:12px;font-weight:700;">🕸️ ${this.t('Diagrama de Rede PERT / CPM (Clique em um nó para editar)', 'Interactive PERT / CPM Network Diagram (Click node to edit)')}</div>
                    <div style="display:flex;gap:6px;align-items:center;font-size:12px;">
                        <button onclick="ProjectPro.pertZoom=Math.max(0.5,ProjectPro.pertZoom-0.15);ProjectPro.renderPert()" style="padding:3px 9px;border:1px solid #cbd5e1;border-radius:4px;cursor:pointer;">-</button>
                        <span>${Math.round(this.pertZoom * 100)}%</span>
                        <button onclick="ProjectPro.pertZoom=Math.min(1.8,ProjectPro.pertZoom+0.15);ProjectPro.renderPert()" style="padding:3px 9px;border:1px solid #cbd5e1;border-radius:4px;cursor:pointer;">+</button>
                    </div>
                </div>
                <div style="overflow:auto;height:calc(100% - 44px);background:#f8fafc;">
                    <svg id="pertSvgRoot" width="${Math.round(maxX * this.pertZoom)}" height="${Math.round(maxY * this.pertZoom)}" viewBox="0 0 ${maxX} ${maxY}">
                        <defs>
                            <marker id="pertArrow" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="#64748b"/></marker>
                            <marker id="pertArrowCrit" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="#dc2626"/></marker>
                        </defs>
                        ${edgesSvg}
                        ${nodesSvg}
                    </svg>
                </div>`;
        },

        // ---------- 4. Multi-page Poster Print ----------
        openPosterPrintModal() {
            const choice = prompt(this.t('Grade de páginas para impressão Pôster do Diagrama/Cronograma (2x1, 3x1, 2x2):', 'Poster grid layout (2x1, 3x1, 2x2):'), '2x1');
            if (!choice) return;
            const m = choice.trim().match(/^(\d)x(\d)$/i);
            const cols = m ? Math.max(1, parseInt(m[1], 10)) : 2;
            const rows = m ? Math.max(1, parseInt(m[2], 10)) : 1;

            this.renderPert();
            const svgEl = document.getElementById('pertSvgRoot');
            if (!svgEl) return;
            const vb = svgEl.getAttribute('viewBox').split(/\s+/).map(Number);
            const [, , totalW, totalH] = vb;
            const sliceW = totalW / cols;
            const sliceH = totalH / rows;
            const rawInner = svgEl.innerHTML;

            let pagesHtml = '';
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    const vx = c * sliceW;
                    const vy = r * sliceH;
                    pagesHtml += `
                        <div style="page-break-after:always;padding:8mm;border:1px dashed #cbd5e1;height:190mm;display:flex;flex-direction:column;justify-content:space-between;">
                            <div style="font-size:10px;color:#64748b;display:flex;justify-content:space-between;">
                                <span>${esc(global.State.project.name || 'Projeto')}</span>
                                <span>Pôster Folha (${r + 1},${c + 1}) de ${rows}x${cols}</span>
                            </div>
                            <svg style="width:100%;height:175mm;" viewBox="${vx} ${vy} ${sliceW} ${sliceH}">${rawInner}</svg>
                        </div>`;
                }
            }

            const w = window.open('', '_blank');
            if (!w) return alert(this.t('Pop-up bloqueado pelo navegador.', 'Popup blocked.'));
            w.document.write(`<!DOCTYPE html><html><head><title>Poster Print</title><style>@page{size:A4 landscape;margin:6mm;}body{font-family:sans-serif;margin:0;}</style></head><body>${pagesHtml}<script>setTimeout(()=>window.print(),300);<\/script></body></html>`);
            w.document.close();
        },

        // ---------- 5. OfficeCloud Sync ----------
        openCloudManager() {
            if (!global.OfficeCloud || !global.State) return;
            global.OfficeCloud.openManagerModal({
                appType: 'project',
                getCurrentTitle: () => (global.State.project && global.State.project.name) || 'Projeto',
                getCurrentData: () => ({
                    project: global.State.project,
                    tasks: global.State.tasks,
                    resources: global.State.resources
                }),
                onSaveComplete: (doc) => { if (doc && doc.id) this.cloudDocId = doc.id; },
                onOpenDoc: (doc) => {
                    if (doc && doc.data) {
                        this.cloudDocId = doc.id;
                        global.State.loadProject(doc.data, true);
                        this.toast('☁️ ' + this.t('Projeto carregado da nuvem!', 'Project loaded from OfficeCloud!'));
                    }
                }
            });
        }
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = ProjectPro;
    global.ProjectPro = ProjectPro;
})(typeof window !== 'undefined' ? window : globalThis);
