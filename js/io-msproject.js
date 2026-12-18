/**
 * ProjectClone - Importador / Exportador (Microsoft Project XML, JSON, CSV e PDF)
 */

const ProjectIO = {
  // 1. Exportar para Microsoft Project XML (MSPDI)
  exportMsProjectXml() {
    const project = State.project;
    const tasks = State.tasks || [];
    const resources = State.resources || [];

    const nowIso = new Date().toISOString();
    const projStart = (project.startDate || tasks[0]?.start || ProjectEngine.formatDate(new Date())) + 'T08:00:00';
    const calSettings = project.calendarSettings || { workDays: [1, 2, 3, 4, 5], customHolidays: [] };
    const activeWorkDays = Array.isArray(calSettings.workDays) ? calSettings.workDays : [1, 2, 3, 4, 5];

    let xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;
    xml += `<Project xmlns="http://schemas.microsoft.com/project">\n`;
    xml += `  <SaveVersion>14</SaveVersion>\n`;
    xml += `  <Name>${this.escapeXml(project.name)}</Name>\n`;
    xml += `  <CreationDate>${nowIso}</CreationDate>\n`;
    xml += `  <LastSaved>${nowIso}</LastSaved>\n`;
    xml += `  <StartDate>${projStart}</StartDate>\n`;
    xml += `  <ScheduleFromStart>1</ScheduleFromStart>\n`;
    xml += `  <CalendarUID>1</CalendarUID>\n`;
    xml += `  <CurrencyCode>${this.escapeXml(project.currency || 'BRL')}</CurrencyCode>\n`;

    // Calendários
    xml += `  <Calendars>\n`;
    xml += `    <Calendar>\n`;
    xml += `      <UID>1</UID>\n`;
    xml += `      <Name>Padrão</Name>\n`;
    xml += `      <IsBaseCalendar>1</IsBaseCalendar>\n`;
    xml += `      <WeekDays>\n`;
    for (let jsDay = 0; jsDay <= 6; jsDay++) {
      const mspDayType = jsDay + 1; // 1=Dom .. 7=Sáb
      const isWorking = activeWorkDays.includes(jsDay) ? 1 : 0;
      xml += `        <WeekDay><DayType>${mspDayType}</DayType><DayWorking>${isWorking}</DayWorking></WeekDay>\n`;
    }
    xml += `      </WeekDays>\n`;
    if (Array.isArray(calSettings.customHolidays) && calSettings.customHolidays.length) {
      xml += `      <Exceptions>\n`;
      calSettings.customHolidays.forEach((hDate, idx) => {
        xml += `        <Exception><EnteredByOccurrences>0</EnteredByOccurrences><TimePeriod><FromDate>${hDate}T00:00:00</FromDate><ToDate>${hDate}T23:59:00</ToDate></TimePeriod><Occurrences>1</Occurrences><Name>Feriado ${idx + 1}</Name><Type>1</Type><DayWorking>0</DayWorking></Exception>\n`;
      });
      xml += `      </Exceptions>\n`;
    }
    xml += `    </Calendar>\n`;
    xml += `  </Calendars>\n`;

    xml += `  <Tasks>\n`;
    // Tarefa resumo raiz padrão MSPDI (UID=0)
    const rootFinish = tasks.reduce((max, t) => (!max || (t.end && t.end > max)) ? t.end : max, project.startDate || ProjectEngine.formatDate(new Date()));
    xml += `    <Task>\n`;
    xml += `      <UID>0</UID>\n`;
    xml += `      <ID>0</ID>\n`;
    xml += `      <Name>${this.escapeXml(project.name)}</Name>\n`;
    xml += `      <OutlineLevel>0</OutlineLevel>\n`;
    xml += `      <Start>${projStart}</Start>\n`;
    xml += `      <Finish>${rootFinish}T17:00:00</Finish>\n`;
    xml += `      <Summary>1</Summary>\n`;
    xml += `    </Task>\n`;

    tasks.forEach(t => {
      const isMilestone = t.milestone || t.duration === 0 ? 1 : 0;
      const durHours = isMilestone ? 0 : (t.duration || 0) * (ProjectEngine.hoursPerDay || 8);
      const isSummary = t.isSummary ? 1 : 0;
      const level = (t.level || 0) + 1;
      const startIso = (t.start || ProjectEngine.formatDate(new Date())) + 'T08:00:00';
      const finishIso = (t.end || t.start || ProjectEngine.formatDate(new Date())) + 'T17:00:00';

      xml += `    <Task>\n`;
      xml += `      <UID>${t.id}</UID>\n`;
      xml += `      <ID>${t.id}</ID>\n`;
      xml += `      <Name>${this.escapeXml(t.name)}</Name>\n`;
      xml += `      <OutlineLevel>${level}</OutlineLevel>\n`;
      xml += `      <OutlineNumber>${this.escapeXml(String(t.wbs || t.id))}</OutlineNumber>\n`;
      xml += `      <Start>${startIso}</Start>\n`;
      xml += `      <Finish>${finishIso}</Finish>\n`;
      xml += `      <Duration>PT${durHours}H0M0S</Duration>\n`;
      xml += `      <PercentComplete>${t.progress || 0}</PercentComplete>\n`;
      xml += `      <Milestone>${isMilestone}</Milestone>\n`;
      xml += `      <Summary>${isSummary}</Summary>\n`;
      if (t.cost != null) xml += `      <Cost>${Number(t.cost).toFixed(2)}</Cost>\n`;

      if (t.baselineStart && t.baselineEnd) {
        const baseDurHours = isMilestone ? 0 : ProjectEngine.countWorkDays(t.baselineStart, t.baselineEnd) * (ProjectEngine.hoursPerDay || 8);
        xml += `      <Baseline>\n`;
        xml += `        <Number>0</Number>\n`;
        xml += `        <Start>${t.baselineStart}T08:00:00</Start>\n`;
        xml += `        <Finish>${t.baselineEnd}T17:00:00</Finish>\n`;
        xml += `        <Duration>PT${baseDurHours}H0M0S</Duration>\n`;
        xml += `      </Baseline>\n`;
      }

      if (t.predecessors) {
        const preds = ProjectEngine.parsePredecessors(t.predecessors);
        preds.forEach(p => {
          // Padrão MS Project XML: 0=FF, 1=FS, 2=SF, 3=SS
          let linkType = 1;
          if (p.type === 'FF') linkType = 0;
          else if (p.type === 'SF') linkType = 2;
          else if (p.type === 'SS') linkType = 3;

          xml += `      <PredecessorLink>\n`;
          xml += `        <PredecessorUID>${p.id}</PredecessorUID>\n`;
          xml += `        <Type>${linkType}</Type>\n`;
          xml += `        <CrossProject>0</CrossProject>\n`;
          if (p.lag) {
            xml += `        <LinkLag>${p.lag * 4800}</LinkLag>\n`; // décimos de minuto (4800 = 1 dia de 8h)
            xml += `        <LagFormat>7</LagFormat>\n`;
          }
          xml += `      </PredecessorLink>\n`;
        });
      }

      xml += `    </Task>\n`;
    });

    xml += `  </Tasks>\n`;

    // Recursos
    xml += `  <Resources>\n`;
    resources.forEach(r => {
      xml += `    <Resource>\n`;
      xml += `      <UID>${r.id}</UID>\n`;
      xml += `      <ID>${r.id}</ID>\n`;
      xml += `      <Name>${this.escapeXml(r.name)}</Name>\n`;
      xml += `      <Type>1</Type>\n`;
      if (r.role) xml += `      <Group>${this.escapeXml(r.role)}</Group>\n`;
      xml += `      <StandardRate>${Number(r.costRate || 0).toFixed(2)}</StandardRate>\n`;
      xml += `      <StandardRateFormat>2</StandardRateFormat>\n`;
      xml += `      <MaxUnits>${Number((r.maxUnits != null ? r.maxUnits : 100) / 100).toFixed(2)}</MaxUnits>\n`;
      xml += `    </Resource>\n`;
    });
    xml += `  </Resources>\n`;

    // Atribuições
    xml += `  <Assignments>\n`;
    let assignUid = 1;
    tasks.forEach(t => {
      (t.resourceIds || []).forEach(resId => {
        xml += `    <Assignment>\n`;
        xml += `      <UID>${assignUid++}</UID>\n`;
        xml += `      <TaskUID>${t.id}</TaskUID>\n`;
        xml += `      <ResourceUID>${resId}</ResourceUID>\n`;
        xml += `      <Units>1</Units>\n`;
        xml += `    </Assignment>\n`;
      });
    });
    xml += `  </Assignments>\n`;
    xml += `</Project>\n`;

    this.downloadFile(xml, `${this.slugify(project.name)}.xml`, 'application/xml');
    if (window.App) window.App.showToast(I18N.t('msgXmlExported'));
  },

  // 2. Importar do Microsoft Project XML (MSPDI)
  importMsProjectXml(fileContent) {
    try {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(fileContent, 'text/xml');

      const nameEl = xmlDoc.querySelector('Project > Name');
      const currencyEl = xmlDoc.querySelector('Project > CurrencyCode');
      const taskEls = xmlDoc.querySelectorAll('Tasks > Task');

      if (!taskEls.length) {
        alert('Nenhuma tarefa encontrada no arquivo XML do MS Project.');
        return;
      }

      // Calendário
      const calendarSettings = {
        useNationalHolidays: true,
        workDays: [1, 2, 3, 4, 5],
        customHolidays: []
      };
      const firstCal = xmlDoc.querySelector('Calendars > Calendar');
      if (firstCal) {
        const parsedWorkDays = [];
        firstCal.querySelectorAll('WeekDays > WeekDay').forEach(wd => {
          const dt = parseInt(wd.querySelector('DayType')?.textContent || '0', 10);
          const dw = wd.querySelector('DayWorking')?.textContent;
          if (dt >= 1 && dt <= 7 && dw === '1') {
            parsedWorkDays.push(dt - 1);
          }
        });
        if (parsedWorkDays.length) calendarSettings.workDays = parsedWorkDays;
        firstCal.querySelectorAll('Exceptions > Exception').forEach(ex => {
          const dw = ex.querySelector('DayWorking')?.textContent;
          const fromDate = ex.querySelector('TimePeriod > FromDate')?.textContent?.substring(0, 10);
          if (dw === '0' && fromDate && !calendarSettings.customHolidays.includes(fromDate)) {
            calendarSettings.customHolidays.push(fromDate);
          }
        });
      }

      // Recursos
      const importedResources = [];
      xmlDoc.querySelectorAll('Resources > Resource').forEach(rEl => {
        const uid = parseInt(rEl.querySelector('UID')?.textContent || '-1', 10);
        const rName = rEl.querySelector('Name')?.textContent?.trim();
        if (uid <= 0 || !rName) return;
        const rate = parseFloat(rEl.querySelector('StandardRate')?.textContent || '0') || 0;
        const maxUnits = Math.round((parseFloat(rEl.querySelector('MaxUnits')?.textContent || '1') || 1) * 100);
        const role = rEl.querySelector('Group')?.textContent?.trim() || 'Recurso';
        importedResources.push({
          id: uid,
          name: rName,
          role,
          costRate: rate,
          maxUnits,
          color: '#3b82f6'
        });
      });

      // Atribuições TaskUID -> ResourceUID[]
      const assignMap = new Map();
      xmlDoc.querySelectorAll('Assignments > Assignment').forEach(aEl => {
        const tUid = parseInt(aEl.querySelector('TaskUID')?.textContent || '-1', 10);
        const rUid = parseInt(aEl.querySelector('ResourceUID')?.textContent || '-1', 10);
        if (tUid > 0 && rUid > 0) {
          if (!assignMap.has(tUid)) assignMap.set(tUid, []);
          const arr = assignMap.get(tUid);
          if (!arr.includes(rUid)) arr.push(rUid);
        }
      });

      const importedTasks = [];
      let minStart = '';
      let hasBaseline = false;

      taskEls.forEach(el => {
        const uidEl = el.querySelector('UID');
        const tNameEl = el.querySelector('Name');
        const startVal = el.querySelector('Start')?.textContent || '';
        const finishVal = el.querySelector('Finish')?.textContent || '';
        const durVal = el.querySelector('Duration')?.textContent || '';
        const outlineEl = el.querySelector('OutlineLevel');
        const pctEl = el.querySelector('PercentComplete');
        const msEl = el.querySelector('Milestone');
        const costEl = el.querySelector('Cost');

        if (!uidEl || !tNameEl) return;

        const uid = parseInt(uidEl.textContent, 10);
        if (uid === 0) return; // Ignora tarefa resumo raiz do projeto (UID=0)

        const name = tNameEl.textContent.trim();
        const start = startVal.substring(0, 10);
        const end = finishVal.substring(0, 10);
        const level = Math.max(0, (parseInt(outlineEl?.textContent, 10) || 1) - 1);
        const progress = parseInt(pctEl?.textContent, 10) || 0;
        const isZeroDur = /^PT0H0M0S$/i.test(durVal.trim());
        const milestone = msEl?.textContent === '1' || isZeroDur;

        // Baseline
        const blEl = el.querySelector('Baseline');
        const blStart = blEl?.querySelector('Start')?.textContent?.substring(0, 10) || null;
        const blEnd = blEl?.querySelector('Finish')?.textContent?.substring(0, 10) || null;
        if (blStart && blEnd) hasBaseline = true;

        // Predecessoras (0=FF, 1=FS, 2=SF, 3=SS) + LinkLag
        const predLinks = el.querySelectorAll('PredecessorLink');
        const predsList = [];
        predLinks.forEach(pl => {
          const pUid = pl.querySelector('PredecessorUID')?.textContent;
          const pType = pl.querySelector('Type')?.textContent;
          const rawLag = parseInt(pl.querySelector('LinkLag')?.textContent || '0', 10) || 0;
          const lagFmt = parseInt(pl.querySelector('LagFormat')?.textContent || '7', 10);
          if (pUid && pUid !== '0') {
            let tStr = 'FS';
            if (pType === '0') tStr = 'FF';
            else if (pType === '2') tStr = 'SF';
            else if (pType === '3') tStr = 'SS';
            const lagDays = lagFmt === 5 ? Math.round(rawLag / 480) : Math.round(rawLag / 4800);
            const lagSuffix = lagDays > 0 ? `+${lagDays}` : (lagDays < 0 ? `${lagDays}` : '');
            predsList.push(`${pUid}${tStr}${lagSuffix}`);
          }
        });

        if (start && (!minStart || start < minStart)) minStart = start;

        let duration = milestone ? 0 : ProjectEngine.countWorkDays(start, end || start);
        if (!milestone && durVal) {
          const hm = durVal.match(/^PT(\d+)H/i);
          if (hm && (!start || !end)) {
            duration = Math.max(1, Math.round(parseInt(hm[1], 10) / (ProjectEngine.hoursPerDay || 8)));
          }
        }

        const taskObj = {
          id: uid,
          name,
          start: start || minStart || ProjectEngine.formatDate(new Date()),
          end: milestone ? (start || minStart) : (end || start),
          duration,
          progress,
          level,
          milestone,
          predecessors: predsList.join(', '),
          resourceIds: assignMap.get(uid) || []
        };
        if (costEl && costEl.textContent) taskObj.cost = parseFloat(costEl.textContent) || 0;
        if (blStart && blEnd) {
          taskObj.baselineStart = blStart;
          taskObj.baselineEnd = blEnd;
        }
        importedTasks.push(taskObj);
      });

      const newProjData = {
        project: {
          name: nameEl?.textContent || 'Projeto Importado (MS Project XML)',
          startDate: minStart || ProjectEngine.formatDate(new Date()),
          currency: currencyEl?.textContent?.trim() || 'BRL',
          baselineSaved: hasBaseline,
          showCriticalPath: true,
          calendarSettings
        },
        tasks: importedTasks,
        resources: importedResources.length ? importedResources : (State.resources || [])
      };

      State.loadProject(newProjData, true);
      if (window.App) window.App.showToast(I18N.t('msgXmlImported'));
    } catch (e) {
      console.error('Erro ao importar XML:', e);
      alert('Falha ao processar arquivo XML do Microsoft Project. Verifique o formato.');
    }
  },

  // 3. Exportar JSON Completo
  exportJson() {
    const data = {
      project: State.project,
      tasks: State.tasks,
      resources: State.resources,
      exportedAt: new Date().toISOString()
    };
    const json = JSON.stringify(data, null, 2);
    this.downloadFile(json, `${this.slugify(State.project.name)}.projectclone`, 'application/json');
  },

  // 4. Importar JSON
  importJson(fileContent) {
    try {
      const data = JSON.parse(fileContent);
      if (data && data.tasks) {
        State.loadProject(data, true);
        if (window.App) window.App.showToast('Projeto carregado com sucesso!');
      } else {
        alert('Arquivo de projeto inválido.');
      }
    } catch (e) {
      alert('Erro ao ler arquivo JSON.');
    }
  },

  // 5. Exportar CSV / Excel
  exportCsv() {
    const tasks = State.tasks || [];
    const resources = State.resources || [];
    const resMap = new Map();
    resources.forEach(r => resMap.set(r.id, r.name));

    // UTF-8 BOM para o Excel abrir sem quebrar acentos
    let csv = '\uFEFF';
    csv += 'ID;WBS;Nome da Tarefa;Duração (dias);Início;Término;Predecessoras;% Concluído;Recursos;Custo (R$)\r\n';

    tasks.forEach(t => {
      const resNames = (t.resourceIds || []).map(id => resMap.get(id)).filter(Boolean).join(', ');
      const row = [
        t.id,
        `"${t.wbs || ''}"`,
        `"${(t.name || '').replace(/"/g, '""')}"`,
        t.duration || 0,
        t.start || '',
        t.end || '',
        `"${t.predecessors || ''}"`,
        t.progress || 0,
        `"${resNames}"`,
        (t.cost || 0).toFixed(2).replace('.', ',')
      ];
      csv += row.join(';') + '\r\n';
    });

    this.downloadFile(csv, `${this.slugify(State.project.name)}.csv`, 'text/csv;charset=utf-8;');
  },

  // 6. Exportar Imagem PNG de Alta Resolução (300 DPI / 2x Retina)
  exportHighResPng() {
    const tasks = State.tasks || [];
    if (!tasks.length) {
      if (window.App) window.App.showToast('Nenhuma tarefa para exportar.');
      return;
    }

    const rowH = 34;
    const headerH = 100;
    const wbsW = 620;

    let minD = new Date();
    let maxD = new Date();
    maxD.setDate(maxD.getDate() + 30);

    let minStr = tasks[0]?.start;
    let maxStr = tasks[0]?.end;
    tasks.forEach(t => {
      if (t.start && (!minStr || t.start < minStr)) minStr = t.start;
      if (t.end && (!maxStr || t.end > maxStr)) maxStr = t.end;
    });
    if (minStr) minD = ProjectEngine.parseDate(minStr);
    if (maxStr) maxD = ProjectEngine.parseDate(maxStr);

    minD.setDate(minD.getDate() - 5);
    maxD.setDate(maxD.getDate() + 15);

    const totalDays = Math.max(30, Math.ceil((maxD - minD) / (1000 * 60 * 60 * 24)));
    const dayW = Math.max(16, Math.min(32, Math.floor(1400 / totalDays)));
    const timelineW = totalDays * dayW;

    const totalW = wbsW + timelineW + 40;
    const totalH = headerH + (tasks.length * rowH) + 60;

    const scale = 2; // Retina 2x
    const canvas = document.createElement('canvas');
    canvas.width = totalW * scale;
    canvas.height = totalH * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // Fundo
    const isDark = !document.body.classList.contains('light-theme');
    const bgApp = isDark ? '#0f172a' : '#ffffff';
    const bgPanel = isDark ? '#1e293b' : '#f8fafc';
    const borderColor = isDark ? '#334155' : '#e2e8f0';
    const textMain = isDark ? '#f8fafc' : '#0f172a';
    const textMuted = isDark ? '#94a3b8' : '#64748b';

    ctx.fillStyle = bgApp;
    ctx.fillRect(0, 0, totalW, totalH);

    // Cabeçalho
    ctx.fillStyle = bgPanel;
    ctx.fillRect(0, 0, totalW, headerH);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 0, totalW, headerH);

    // Logo / Título
    ctx.fillStyle = '#107c41';
    ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif';
    ctx.fillText('ProjectClone', 24, 38);

    ctx.fillStyle = textMain;
    ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif';
    ctx.fillText(`•  ${State.project.name || 'Cronograma do Projeto'}`, 160, 38);

    // Metadados
    const todayStr = ProjectEngine.formatDate(new Date());
    ctx.fillStyle = textMuted;
    ctx.font = '13px -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif';
    ctx.fillText(`Exportado em: ${todayStr} | Tarefas: ${tasks.length} | Moeda: ${State.project.currency || 'BRL'}`, 24, 68);

    // Legendas
    const legX = totalW - 440;
    ctx.fillStyle = '#107c41';
    ctx.fillRect(legX, 30, 14, 14);
    ctx.fillStyle = textMain;
    ctx.fillText('Normal', legX + 20, 42);

    ctx.fillStyle = '#ef4444';
    ctx.fillRect(legX + 80, 30, 14, 14);
    ctx.fillStyle = textMain;
    ctx.fillText('Crítico', legX + 100, 42);

    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(legX + 160, 30, 14, 14);
    ctx.fillStyle = textMain;
    ctx.fillText('Marco', legX + 180, 42);

    ctx.fillStyle = '#475569';
    ctx.fillRect(legX + 240, 30, 14, 14);
    ctx.fillStyle = textMain;
    ctx.fillText('Fase / Resumo', legX + 260, 42);

    // Cabeçalho da Tabela WBS
    const tableTop = headerH;
    ctx.fillStyle = isDark ? '#1a2234' : '#edf2f7';
    ctx.fillRect(0, tableTop, wbsW, 36);
    ctx.fillStyle = textMuted;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('ID', 16, tableTop + 22);
    ctx.fillText('WBS', 50, tableTop + 22);
    ctx.fillText('NOME DA TAREFA', 110, tableTop + 22);
    ctx.fillText('DUR.', 350, tableTop + 22);
    ctx.fillText('INÍCIO', 410, tableTop + 22);
    ctx.fillText('FIM', 490, tableTop + 22);
    ctx.fillText('%', 570, tableTop + 22);

    // Cabeçalho da Linha do Tempo (Gantt Header)
    ctx.fillRect(wbsW, tableTop, timelineW + 40, 36);
    ctx.strokeStyle = borderColor;
    ctx.strokeRect(wbsW, tableTop, timelineW + 40, 36);

    // Linha divisória vertical WBS / Gantt
    ctx.beginPath();
    ctx.moveTo(wbsW, tableTop);
    ctx.lineTo(wbsW, totalH);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Desenha linhas de tarefas e barras
    tasks.forEach((t, i) => {
      const y = tableTop + 36 + (i * rowH);

      // Zebra
      if (i % 2 === 1) {
        ctx.fillStyle = isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.015)';
        ctx.fillRect(0, y, totalW, rowH);
      }

      // Linha horizontal
      ctx.beginPath();
      ctx.moveTo(0, y + rowH);
      ctx.lineTo(totalW, y + rowH);
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
      ctx.stroke();

      // Texto da WBS
      const isSummary = !!t.isSummary;
      ctx.font = isSummary ? 'bold 12px sans-serif' : '12px sans-serif';
      ctx.fillStyle = textMain;

      ctx.fillText(String(t.id), 16, y + 22);
      ctx.fillText(t.wbs || '', 50, y + 22);

      const indent = (t.level || 0) * 14;
      const truncatedName = t.name.length > 28 ? t.name.slice(0, 26) + '...' : t.name;
      ctx.fillText(truncatedName, 110 + indent, y + 22);

      ctx.fillStyle = textMuted;
      ctx.fillText(`${t.duration || 0}d`, 350, y + 22);
      ctx.fillText(t.start || '', 410, y + 22);
      ctx.fillText(t.end || '', 490, y + 22);
      ctx.fillText(`${t.progress || 0}%`, 570, y + 22);

      // Barra de Gantt
      if (t.start && t.end) {
        const dStart = ProjectEngine.parseDate(t.start);
        const dEnd = ProjectEngine.parseDate(t.end);
        const startDiff = (dStart - minD) / (1000 * 60 * 60 * 24);
        const durDays = Math.max(1, (dEnd - dStart) / (1000 * 60 * 60 * 24) + 1);

        const barX = wbsW + 20 + (startDiff * dayW);
        const barW = Math.max(6, durDays * dayW);
        const barY = y + 7;
        const barH = 20;

        if (t.milestone) {
          // Diamante
          ctx.save();
          ctx.translate(barX, y + 17);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(-7, -7, 14, 14);
          ctx.restore();
        } else if (isSummary) {
          // Barra de Sumário com brackets
          ctx.fillStyle = '#475569';
          ctx.fillRect(barX, barY + 3, barW, 6);
          ctx.fillRect(barX, barY + 3, 3, 12);
          ctx.fillRect(barX + barW - 3, barY + 3, 3, 12);
        } else {
          // Barra Normal ou Crítica
          const isCrit = t.isCritical && State.project.showCriticalPath;
          ctx.fillStyle = isCrit ? '#ef4444' : '#107c41';

          ctx.beginPath();
          if (ctx.roundRect) {
            ctx.roundRect(barX, barY, barW, barH, 4);
          } else {
            ctx.rect(barX, barY, barW, barH);
          }
          ctx.fill();

          // Progresso interno
          if (t.progress > 0) {
            const progW = (barW * Math.min(100, t.progress)) / 100;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.beginPath();
            if (ctx.roundRect) {
              ctx.roundRect(barX, barY, progW, barH, [4, 0, 0, 4]);
            } else {
              ctx.rect(barX, barY, progW, barH);
            }
            ctx.fill();
          }
        }

        // Rótulo da tarefa ao lado da barra
        ctx.fillStyle = textMuted;
        ctx.font = '11px sans-serif';
        ctx.fillText(t.name, barX + barW + 8, y + 21);
      }
    });

    // Converte para Blob e dispara download
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${this.slugify(State.project.name)}_gantt.png`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 150);

      if (window.App && window.App.showToast) {
        window.App.showToast('📸 Imagem PNG de alta resolução exportada com sucesso!');
      }
    }, 'image/png');
  },

  // Utilitários de Download
  downloadFile(content, fileName, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  },

  escapeXml(unsafe) {
    if (!unsafe) return '';
    return unsafe.replace(/[<>&'"]/g, c => {
      switch (c) {
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '&': return '&amp;';
        case '\'': return '&apos;';
        case '"': return '&quot;';
      }
    });
  },

  slugify(text) {
    return (text || 'projeto')
      .toString()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');
  }
};

window.ProjectIO = ProjectIO;
