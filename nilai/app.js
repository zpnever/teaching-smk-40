(() => {
  'use strict';

  const DATA = window.NILAI_DATA;
  if (!DATA || !Array.isArray(DATA.students)) {
    return;
  }

  const DEFAULT_TITLE = 'Nilai XI RPL — SMK Negeri 40 Jakarta';
  const MIN_PASSING_SCORE = DATA.meta?.minPassingScore ?? 78;

  // State
  const state = {
    selectedStudent: null,
    activeSubject: 'web', // 'web' | 'cms'
    activeFilter: 'all', // 'all' | 'missing' | 'graded'
    suggestions: [],
    activeIndex: -1,
    isListboxOpen: false,
  };

  // DOM References
  const el = {
    brandReset: document.getElementById('brand-reset'),
    headerSearchIcon: document.getElementById('header-search-icon'),
    headerCtaBtn: document.getElementById('header-cta-btn'),
    searchForm: document.getElementById('search-form'),
    searchWrap: document.getElementById('search-wrap'),
    searchInput: document.getElementById('student-search'),
    searchClear: document.getElementById('search-clear'),
    searchListbox: document.getElementById('search-listbox'),
    srAnnouncer: document.getElementById('sr-announcer'),
    emptyPrompt: document.getElementById('empty-prompt'),
    resultsSection: document.getElementById('hasil-nilai'),
    studentNameHeading: document.getElementById('student-name-heading'),
    studentMeta: document.getElementById('student-meta'),
    overallSummary: document.getElementById('overall-summary'),
    changeStudentBtn: document.getElementById('change-student-btn'),
    missingBanner: document.getElementById('missing-banner'),
    tabs: [
      document.getElementById('tab-web'),
      document.getElementById('tab-cms'),
    ],
    tabWebBadge: document.getElementById('tab-web-badge'),
    tabCmsBadge: document.getElementById('tab-cms-badge'),
    panels: {
      web: document.getElementById('panel-web'),
      cms: document.getElementById('panel-cms'),
    },
    webPanelSub: document.getElementById('web-panel-sub'),
    cmsPanelSub: document.getElementById('cms-panel-sub'),
    examGrids: {
      web: document.getElementById('exam-grid-web'),
      cms: document.getElementById('exam-grid-cms'),
    },
    grids: {
      web: document.getElementById('grid-web'),
      cms: document.getElementById('grid-cms'),
    },
    filterGroups: {
      web: document.querySelector('[data-filter-group="web"]'),
      cms: document.querySelector('[data-filter-group="cms"]'),
    },
    filterButtons: Array.from(document.querySelectorAll('.filter-chip[data-filter]')),
  };

  // -------------------------------------------------------------------------
  // Utilities
  // -------------------------------------------------------------------------

  function formatDisplayName(rawName) {
    return rawName
      .toLowerCase()
      .split(' ')
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function padTwo(num) {
    return String(num).padStart(2, '0');
  }

  function formatScore(val) {
    if (val === null || val === undefined) return '—';
    return String(val).replace('.', ',');
  }

  function isBelowThreshold(val) {
    return typeof val === 'number' && !Number.isNaN(val) && val < MIN_PASSING_SCORE;
  }

  // Debounced screen-reader announcement to avoid speech queue spam
  let announceTimer = null;
  function announce(message) {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      el.srAnnouncer.textContent = '';
      requestAnimationFrame(() => {
        el.srAnnouncer.textContent = message;
      });
    }, 180);
  }

  // Probe real discrete display transition support (handles Firefox parse-only quirk)
  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
      return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  async function hideAnimated(node) {
    if (node.hidden) return;
    if (canTransitionDisplay()) {
      node.hidden = true;
      return;
    }
    node.setAttribute('data-closing', '');
    const animations = typeof node.getAnimations === 'function' ? node.getAnimations() : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    }
    if (node.hasAttribute('data-closing')) {
      node.removeAttribute('data-closing');
      node.hidden = true;
    }
  }

  function showAnimated(node) {
    node.removeAttribute('data-closing');
    node.hidden = false;
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function createSvgIcon(type) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');

    if (type === 'check') {
      svg.setAttribute('viewBox', '0 0 16 16');
      svg.setAttribute('width', '13');
      svg.setAttribute('height', '13');
      svg.setAttribute('stroke-width', '2');
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', 'M3.2 8.4L6.4 11.4L12.8 4.8');
      svg.appendChild(path);
    } else if (type === 'alert') {
      svg.setAttribute('viewBox', '0 0 16 16');
      svg.setAttribute('width', '13');
      svg.setAttribute('height', '13');
      svg.setAttribute('stroke-width', '1.8');
      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('cx', '8');
      circle.setAttribute('cy', '8');
      circle.setAttribute('r', '6');
      const line1 = document.createElementNS(ns, 'line');
      line1.setAttribute('x1', '8');
      line1.setAttribute('y1', '5');
      line1.setAttribute('x2', '8');
      line1.setAttribute('y2', '8.4');
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', '8');
      dot.setAttribute('cy', '11');
      dot.setAttribute('r', '0.6');
      dot.setAttribute('fill', 'currentColor');
      svg.append(circle, line1, dot);
    } else if (type === 'low') {
      svg.setAttribute('viewBox', '0 0 16 16');
      svg.setAttribute('width', '13');
      svg.setAttribute('height', '13');
      svg.setAttribute('stroke-width', '1.8');
      const tri = document.createElementNS(ns, 'path');
      tri.setAttribute('d', 'M7.15 2.45L1.65 12.1A1 1 0 0 0 2.5 13.6h11a1 1 0 0 0 .85-1.5L8.85 2.45a1 1 0 0 0-1.7 0Z');
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', '8');
      line.setAttribute('y1', '6');
      line.setAttribute('x2', '8');
      line.setAttribute('y2', '9.2');
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', '8');
      dot.setAttribute('cy', '11.4');
      dot.setAttribute('r', '0.55');
      dot.setAttribute('fill', 'currentColor');
      svg.append(tri, line, dot);
    } else if (type === 'banner-alert') {
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '22');
      svg.setAttribute('height', '22');
      svg.setAttribute('stroke-width', '1.8');
      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('cx', '12');
      circle.setAttribute('cy', '12');
      circle.setAttribute('r', '9');
      const l1 = document.createElementNS(ns, 'line');
      l1.setAttribute('x1', '12');
      l1.setAttribute('y1', '8');
      l1.setAttribute('x2', '12');
      l1.setAttribute('y2', '12.6');
      const l2 = document.createElementNS(ns, 'line');
      l2.setAttribute('x1', '12');
      l2.setAttribute('y1', '16.2');
      l2.setAttribute('x2', '12.01');
      l2.setAttribute('y2', '16.2');
      svg.append(circle, l1, l2);
    } else if (type === 'banner-check') {
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '22');
      svg.setAttribute('height', '22');
      svg.setAttribute('stroke-width', '1.8');
      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('cx', '12');
      circle.setAttribute('cy', '12');
      circle.setAttribute('r', '9');
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', 'M8.5 12.2L11 14.7L15.8 9.6');
      svg.append(circle, path);
    } else if (type === 'arrow') {
      svg.setAttribute('viewBox', '0 0 20 20');
      svg.setAttribute('width', '15');
      svg.setAttribute('height', '15');
      svg.setAttribute('stroke-width', '1.7');
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', 'M5 10H15M10.5 5.5L15 10L10.5 14.5');
      svg.appendChild(path);
    }

    return svg;
  }

  // Build highlighted text fragments safely (zero raw HTML interpolation)
  function appendHighlightedText(container, text, query) {
    const cleanQuery = query.trim();
    if (!cleanQuery) {
      container.textContent = text;
      return;
    }

    const lowerText = text.toLowerCase();
    const lowerQuery = cleanQuery.toLowerCase();
    const idx = lowerText.indexOf(lowerQuery);

    if (idx === -1) {
      container.textContent = text;
      return;
    }

    const before = text.slice(0, idx);
    const match = text.slice(idx, idx + cleanQuery.length);
    const after = text.slice(idx + cleanQuery.length);

    if (before) container.appendChild(document.createTextNode(before));
    const mark = document.createElement('mark');
    mark.textContent = match;
    container.appendChild(mark);
    if (after) container.appendChild(document.createTextNode(after));
  }

  // -------------------------------------------------------------------------
  // Student Search & Autocomplete
  // -------------------------------------------------------------------------

  const indexedStudents = DATA.students.map((student) => {
    const displayName = formatDisplayName(student.name);
    const normalized = normalizeText(student.name);
    const tokens = normalized.split(' ');
    return {
      ...student,
      displayName,
      normalized,
      tokens,
    };
  });

  function searchStudents(rawQuery) {
    const q = normalizeText(rawQuery);
    if (!q) {
      return indexedStudents.slice();
    }

    const scored = [];
    for (const s of indexedStudents) {
      let rank = Infinity;

      if (s.nis === q) {
        rank = 0;
      } else if (s.nis.startsWith(q)) {
        rank = 1;
      } else if (s.normalized.startsWith(q)) {
        rank = 2;
      } else if (s.tokens.some((t) => t.startsWith(q))) {
        rank = 3;
      } else if (s.normalized.includes(q) || s.nis.includes(q)) {
        rank = 4;
      } else if (String(s.absen) === q || padTwo(s.absen) === q) {
        rank = 5;
      }

      if (rank < Infinity) {
        scored.push({ student: s, rank });
      }
    }

    scored.sort((a, b) => a.rank - b.rank || a.student.absen - b.student.absen);
    return scored.map((item) => item.student);
  }

  function openListbox(matches, query) {
    state.suggestions = matches;
    state.activeIndex = matches.length > 0 ? 0 : -1;
    state.isListboxOpen = true;

    el.searchListbox.textContent = '';

    if (matches.length === 0) {
      const li = document.createElement('li');
      li.className = 'search-empty-item';
      li.setAttribute('role', 'status');
      li.textContent = `Tidak ditemukan siswa dengan kata kunci "${query.trim()}". Coba ketik sebagian nama depan atau 5 digit NIS.`;
      el.searchListbox.appendChild(li);
      announce('Tidak ditemukan siswa yang cocok.');
    } else {
      const frag = document.createDocumentFragment();
      matches.forEach((student, idx) => {
        const li = document.createElement('li');
        li.id = `student-opt-${student.nis}`;
        li.className = 'search-option';
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', idx === state.activeIndex ? 'true' : 'false');
        li.dataset.nis = student.nis;

        const main = document.createElement('span');
        main.className = 'search-option-main';

        const nameSpan = document.createElement('span');
        nameSpan.className = 'search-option-name';
        appendHighlightedText(nameSpan, student.displayName, query);

        const metaSpan = document.createElement('span');
        metaSpan.className = 'search-option-meta';
        metaSpan.textContent = `NIS ${student.nis} · Absen ${padTwo(student.absen)}`;

        main.append(nameSpan, metaSpan);

        const arrowWrap = document.createElement('span');
        arrowWrap.className = 'search-option-arrow';
        arrowWrap.appendChild(createSvgIcon('arrow'));

        li.append(main, arrowWrap);

        // mousedown avoids blur race condition before click registers
        li.addEventListener('mousedown', (evt) => {
          evt.preventDefault();
          selectStudent(student);
        });

        frag.appendChild(li);
      });

      el.searchListbox.appendChild(frag);
      announce(`${matches.length} nama siswa cocok.`);
    }

    showAnimated(el.searchListbox);
    el.searchInput.setAttribute('aria-expanded', 'true');
    syncActiveOption(false);
  }

  function closeListbox() {
    if (!state.isListboxOpen) return;
    state.isListboxOpen = false;
    state.activeIndex = -1;
    el.searchInput.setAttribute('aria-expanded', 'false');
    el.searchInput.setAttribute('aria-activedescendant', '');
    hideAnimated(el.searchListbox);
  }

  function syncActiveOption(scrollIntoView = true) {
    const items = el.searchListbox.querySelectorAll('[role="option"]');
    items.forEach((item, index) => {
      const isSelected = index === state.activeIndex;
      item.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      if (isSelected) {
        el.searchInput.setAttribute('aria-activedescendant', item.id);
        if (scrollIntoView) {
          item.scrollIntoView({ block: 'nearest' });
        }
      }
    });

    if (state.activeIndex < 0) {
      el.searchInput.setAttribute('aria-activedescendant', '');
    }
  }

  function updateClearButton() {
    el.searchClear.hidden = el.searchInput.value.length === 0;
  }

  // -------------------------------------------------------------------------
  // Grade Statistics & Rendering
  // -------------------------------------------------------------------------

  function getSubjectSummary(student, subjectKey) {
    const tasks = DATA.subjects[subjectKey].tasks;
    const scores = student[subjectKey];
    const missingTasks = [];
    let gradedCount = 0;

    for (const task of tasks) {
      const value = scores[task.code];
      if (value === null || value === undefined) {
        missingTasks.push(task);
      } else {
        gradedCount += 1;
      }
    }

    return {
      total: tasks.length,
      graded: gradedCount,
      missing: missingTasks.length,
      missingTasks,
    };
  }

  function renderMissingBanner(student, webStat, cmsStat) {
    const totalMissing = webStat.missing + cmsStat.missing;
    const totalAll = webStat.total + cmsStat.total;

    el.missingBanner.textContent = '';

    const box = document.createElement('div');
    box.className = totalMissing === 0 ? 'banner-box banner-box--complete' : 'banner-box';

    const top = document.createElement('div');
    top.className = 'banner-top';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'banner-title-wrap';

    const iconWrap = document.createElement('span');
    iconWrap.className = 'banner-icon';
    iconWrap.appendChild(createSvgIcon(totalMissing === 0 ? 'banner-check' : 'banner-alert'));

    const textCol = document.createElement('div');
    const title = document.createElement('h3');
    title.className = 'banner-title';

    const desc = document.createElement('p');
    desc.className = 'banner-desc';

    if (totalMissing === 0) {
      title.textContent = 'Seluruh Nilai Harian Sudah Lengkap';
      desc.textContent = `Semua ${totalAll} tugas harian (${webStat.total} Pemrograman Web dan ${cmsStat.total} CMS) sudah memiliki nilai.`;
    } else {
      title.textContent = `${totalMissing} Tugas Belum Ada Nilai`;
      const parts = [];
      if (webStat.missing > 0) parts.push(`${webStat.missing} di Pemrograman Web`);
      if (cmsStat.missing > 0) parts.push(`${cmsStat.missing} di CMS`);
      desc.textContent = `Terdapat tugas yang belum terisi (${parts.join(' dan ')}). Klik salah satu label tugas di bawah untuk langsung menyorotnya.`;
    }

    textCol.append(title, desc);
    titleWrap.append(iconWrap, textCol);
    top.appendChild(titleWrap);
    box.appendChild(top);

    if (totalMissing > 0) {
      const pillsWrap = document.createElement('div');
      pillsWrap.className = 'missing-pills';

      const combinedMissing = [
        ...webStat.missingTasks.map((t) => ({ subject: 'web', subjectShort: 'Web', task: t })),
        ...cmsStat.missingTasks.map((t) => ({ subject: 'cms', subjectShort: 'CMS', task: t })),
      ];

      combinedMissing.forEach(({ subject, subjectShort, task }) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'missing-jump-btn';

        const subjTag = document.createElement('span');
        subjTag.className = 'missing-jump-subj';
        subjTag.textContent = subjectShort;

        const label = document.createElement('span');
        label.textContent = `${task.code} · ${task.title}`;

        btn.append(subjTag, label);
        btn.addEventListener('click', () => {
          jumpToTask(subject, task.code);
        });

        pillsWrap.appendChild(btn);
      });

      box.appendChild(pillsWrap);
    }

    el.missingBanner.appendChild(box);
  }

  function renderExamGrid(student, subjectKey) {
    const grid = el.examGrids[subjectKey];
    if (!grid) return;

    const exams = student.exams?.[subjectKey] || {};
    const items = [
      { key: 'pts', code: 'PTS', title: 'Penilaian Tengah Semester', value: exams.pts },
      { key: 'pas', code: 'PAS', title: 'Penilaian Akhir Semester', value: exams.pas },
    ];

    grid.textContent = '';
    const frag = document.createDocumentFragment();

    items.forEach((item) => {
      const isMissing = item.value === null || item.value === undefined;
      const isLow = !isMissing && isBelowThreshold(item.value);

      const card = document.createElement('article');
      card.className = isMissing
        ? 'exam-card exam-card--missing'
        : isLow
          ? 'exam-card exam-card--low'
          : 'exam-card';
      card.id = `exam-${subjectKey}-${item.key}`;

      const body = document.createElement('div');
      body.className = 'exam-card-body';

      const codeSpan = document.createElement('span');
      codeSpan.className = 'exam-code';
      codeSpan.textContent = item.code;

      const title = document.createElement('h4');
      title.className = 'exam-title';
      title.textContent = item.title;

      const statusRow = document.createElement('div');
      statusRow.className = 'nh-status-row';

      const statusPill = document.createElement('span');
      if (isMissing) {
        statusPill.className = 'status-pill status-pill--missing';
        statusPill.appendChild(createSvgIcon('alert'));
      } else if (isLow) {
        statusPill.className = 'status-pill status-pill--low';
        statusPill.appendChild(createSvgIcon('low'));
      } else {
        statusPill.className = 'status-pill status-pill--graded';
        statusPill.appendChild(createSvgIcon('check'));
      }

      const statusText = document.createElement('span');
      statusText.textContent = isMissing
        ? 'Belum Ada Nilai'
        : isLow
          ? `Di Bawah ${MIN_PASSING_SCORE}`
          : 'Sudah Dinilai';
      statusPill.appendChild(statusText);
      statusRow.appendChild(statusPill);

      body.append(codeSpan, title, statusRow);

      const scoreCol = document.createElement('div');
      scoreCol.className = 'exam-card-score';

      const scoreLabel = document.createElement('span');
      scoreLabel.className = 'score-label';
      scoreLabel.textContent = 'Nilai';

      const scoreValue = document.createElement('span');
      scoreValue.className = isMissing
        ? 'exam-score-value exam-score-value--empty'
        : isLow
          ? 'exam-score-value exam-score-value--low'
          : 'exam-score-value';
      scoreValue.textContent = formatScore(item.value);
      if (isMissing) {
        scoreValue.setAttribute('aria-label', 'Belum ada nilai');
      }

      scoreCol.append(scoreLabel, scoreValue);
      card.append(body, scoreCol);
      frag.appendChild(card);
    });

    grid.appendChild(frag);
  }

  function renderSubjectGrid(student, subjectKey) {
    const grid = el.grids[subjectKey];
    const subjectMeta = DATA.subjects[subjectKey];
    const scores = student[subjectKey];
    const stat = getSubjectSummary(student, subjectKey);

    // Update panel subtitle
    const subEl = subjectKey === 'web' ? el.webPanelSub : el.cmsPanelSub;
    subEl.textContent = `${stat.graded} dari ${stat.total} tugas sudah dinilai${stat.missing > 0 ? ` · ${stat.missing} belum ada nilai` : ' · Lengkap'}`;

    const tasks = subjectMeta.tasks.filter((task) => {
      const isMissing = scores[task.code] === null || scores[task.code] === undefined;
      if (state.activeFilter === 'missing') return isMissing;
      if (state.activeFilter === 'graded') return !isMissing;
      return true;
    });

    grid.textContent = '';

    if (tasks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'filter-empty';

      const h = document.createElement('h4');
      h.className = 'filter-empty-title';
      const p = document.createElement('p');
      p.className = 'filter-empty-desc';

      if (state.activeFilter === 'missing') {
        h.textContent = `Tidak ada tugas kosong di ${subjectMeta.name}`;
        p.textContent = `Semua ${stat.total} nilai harian pada mata pelajaran ${subjectMeta.fullName} sudah terisi.`;
      } else {
        h.textContent = `Belum ada tugas yang dinilai di ${subjectMeta.name}`;
        p.textContent = `Seluruh ${stat.total} tugas harian pada mata pelajaran ${subjectMeta.fullName} saat ini masih belum memiliki nilai.`;
      }

      empty.append(h, p);
      grid.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();

    tasks.forEach((task) => {
      const val = scores[task.code];
      const isMissing = val === null || val === undefined;
      const isLow = !isMissing && isBelowThreshold(val);

      const card = document.createElement('article');
      card.className = isMissing
        ? 'nh-card nh-card--missing'
        : isLow
          ? 'nh-card nh-card--low'
          : 'nh-card';
      card.id = `card-${subjectKey}-${task.code}`;

      const body = document.createElement('div');
      body.className = 'nh-card-body';

      const meta = document.createElement('div');
      meta.className = 'nh-card-meta';

      const codeSpan = document.createElement('span');
      codeSpan.className = 'nh-code';
      codeSpan.textContent = task.code;

      const dotSpan = document.createElement('span');
      dotSpan.className = 'nh-meta-dot';
      dotSpan.setAttribute('aria-hidden', 'true');
      dotSpan.textContent = '•';

      const dateSpan = document.createElement('span');
      dateSpan.textContent = task.date;

      meta.append(codeSpan, dotSpan, dateSpan);

      const title = document.createElement('h4');
      title.className = 'nh-title';
      title.textContent = task.title;

      const statusRow = document.createElement('div');
      statusRow.className = 'nh-status-row';

      const statusPill = document.createElement('span');
      if (isMissing) {
        statusPill.className = 'status-pill status-pill--missing';
        statusPill.appendChild(createSvgIcon('alert'));
      } else if (isLow) {
        statusPill.className = 'status-pill status-pill--low';
        statusPill.appendChild(createSvgIcon('low'));
      } else {
        statusPill.className = 'status-pill status-pill--graded';
        statusPill.appendChild(createSvgIcon('check'));
      }

      const statusText = document.createElement('span');
      statusText.textContent = isMissing
        ? 'Belum Ada Nilai'
        : isLow
          ? `Di Bawah ${MIN_PASSING_SCORE}`
          : 'Sudah Dinilai';
      statusPill.appendChild(statusText);
      statusRow.appendChild(statusPill);

      body.append(meta, title, statusRow);

      const scoreCol = document.createElement('div');
      scoreCol.className = 'nh-card-score';

      const scoreLabel = document.createElement('span');
      scoreLabel.className = 'score-label';
      scoreLabel.textContent = 'Nilai';

      const scoreValue = document.createElement('span');
      scoreValue.className = isMissing
        ? 'score-value score-value--empty'
        : isLow
          ? 'score-value score-value--low'
          : 'score-value';
      scoreValue.textContent = formatScore(val);
      if (isMissing) {
        scoreValue.setAttribute('aria-label', 'Belum ada nilai');
      }

      scoreCol.append(scoreLabel, scoreValue);

      card.append(body, scoreCol);
      frag.appendChild(card);
    });

    grid.appendChild(frag);
  }

  function updateFilterCounts() {
    if (!state.selectedStudent) return;
    ['web', 'cms'].forEach((subjectKey) => {
      const group = el.filterGroups[subjectKey];
      if (!group) return;
      const stat = getSubjectSummary(state.selectedStudent, subjectKey);
      const countAll = group.querySelector('[data-count="all"]');
      const countMissing = group.querySelector('[data-count="missing"]');
      const countGraded = group.querySelector('[data-count="graded"]');
      if (countAll) countAll.textContent = String(stat.total);
      if (countMissing) countMissing.textContent = String(stat.missing);
      if (countGraded) countGraded.textContent = String(stat.graded);
    });
  }

  function updateTabBadges(webStat, cmsStat) {
    if (webStat.missing > 0) {
      el.tabWebBadge.textContent = `${webStat.missing} belum`;
      el.tabWebBadge.classList.add('tab-badge--warn');
    } else {
      el.tabWebBadge.textContent = `${webStat.total} lengkap`;
      el.tabWebBadge.classList.remove('tab-badge--warn');
    }

    if (cmsStat.missing > 0) {
      el.tabCmsBadge.textContent = `${cmsStat.missing} belum`;
      el.tabCmsBadge.classList.add('tab-badge--warn');
    } else {
      el.tabCmsBadge.textContent = `${cmsStat.total} lengkap`;
      el.tabCmsBadge.classList.remove('tab-badge--warn');
    }
  }

  function renderStudentDossier(student) {
    const webStat = getSubjectSummary(student, 'web');
    const cmsStat = getSubjectSummary(student, 'cms');
    const totalGraded = webStat.graded + cmsStat.graded;
    const totalMissing = webStat.missing + cmsStat.missing;
    const totalTasks = webStat.total + cmsStat.total;

    // Header identity
    el.studentNameHeading.textContent = student.displayName;
    el.studentMeta.textContent = '';

    const metaItems = [
      `NIS ${student.nis}`,
      `No. Absen ${padTwo(student.absen)}`,
      `${DATA.meta.shortClass} · ${DATA.meta.school}`,
    ];
    metaItems.forEach((text) => {
      const chip = document.createElement('span');
      chip.className = 'meta-chip';
      chip.textContent = text;
      el.studentMeta.appendChild(chip);
    });

    // Overall summary widget
    el.overallSummary.textContent = '';
    const metricGraded = document.createElement('div');
    metricGraded.className = 'summary-metric';
    const valG = document.createElement('span');
    valG.className = 'summary-metric-val';
    valG.textContent = `${totalGraded}/${totalTasks}`;
    const lblG = document.createElement('span');
    lblG.className = 'summary-metric-lbl';
    lblG.textContent = 'Sudah Dinilai';
    metricGraded.append(valG, lblG);

    const sep = document.createElement('span');
    sep.className = 'summary-sep';
    sep.setAttribute('aria-hidden', 'true');

    const metricMissing = document.createElement('div');
    metricMissing.className = 'summary-metric';
    const valM = document.createElement('span');
    valM.className = totalMissing > 0
      ? 'summary-metric-val summary-metric-val--alert'
      : 'summary-metric-val';
    valM.textContent = String(totalMissing);
    const lblM = document.createElement('span');
    lblM.className = 'summary-metric-lbl';
    lblM.textContent = 'Belum Ada Nilai';
    metricMissing.append(valM, lblM);

    el.overallSummary.append(metricGraded, sep, metricMissing);

    // Banner, tabs, exams, and NH grids
    renderMissingBanner(student, webStat, cmsStat);
    updateTabBadges(webStat, cmsStat);
    updateFilterCounts();
    renderExamGrid(student, 'web');
    renderExamGrid(student, 'cms');
    renderSubjectGrid(student, 'web');
    renderSubjectGrid(student, 'cms');

    // Update page title
    document.title = `${student.displayName} — Nilai XI RPL`;
  }

  function selectStudent(student, { scrollToResults = true } = {}) {
    state.selectedStudent = student;
    state.activeFilter = 'all';
    syncFilterButtons();

    el.searchInput.value = student.displayName;
    updateClearButton();
    closeListbox();

    // Default to Web tab on fresh student selection
    activateTab('web', { focusTab: false });
    renderStudentDossier(student);

    el.emptyPrompt.hidden = true;
    showAnimated(el.resultsSection);

    const webStat = getSubjectSummary(student, 'web');
    const cmsStat = getSubjectSummary(student, 'cms');
    const totalMissing = webStat.missing + cmsStat.missing;
    announce(
      `Menampilkan nilai harian ${student.displayName}. ${totalMissing > 0 ? `${totalMissing} tugas belum ada nilai.` : 'Semua 21 nilai harian sudah terisi.'}`
    );

    if (scrollToResults) {
      requestAnimationFrame(() => {
        el.resultsSection.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'start',
        });
      });
    }
  }

  function resetSelection({ focusInput = true } = {}) {
    state.selectedStudent = null;
    state.activeFilter = 'all';
    syncFilterButtons();
    el.searchInput.value = '';
    updateClearButton();
    closeListbox();
    hideAnimated(el.resultsSection);
    el.emptyPrompt.hidden = false;
    document.title = DEFAULT_TITLE;

    if (focusInput) {
      el.searchInput.focus();
      el.searchInput.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center',
      });
    }
  }

  // -------------------------------------------------------------------------
  // Tabs & Filters Interaction
  // -------------------------------------------------------------------------

  function activateTab(subjectKey, { focusTab = false } = {}) {
    state.activeSubject = subjectKey;

    el.tabs.forEach((tab) => {
      const isActive = tab.dataset.subject === subjectKey;
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
      tab.tabIndex = isActive ? 0 : -1;
      if (isActive && focusTab) {
        tab.focus();
      }
      if (isActive) {
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });

    Object.entries(el.panels).forEach(([key, panel]) => {
      if (key === subjectKey) {
        panel.hidden = false;
        panel.tabIndex = 0;
      } else {
        panel.hidden = 'until-found';
        panel.removeAttribute('tabindex');
      }
    });

    if (state.selectedStudent) {
      updateFilterCounts();
      renderSubjectGrid(state.selectedStudent, subjectKey);
    }
  }

  function syncFilterButtons() {
    el.filterButtons.forEach((btn) => {
      const isPressed = btn.dataset.filter === state.activeFilter;
      btn.setAttribute('aria-pressed', isPressed ? 'true' : 'false');
    });
  }

  function setFilter(filterKey) {
    state.activeFilter = filterKey;
    syncFilterButtons();
    if (state.selectedStudent) {
      renderSubjectGrid(state.selectedStudent, 'web');
      renderSubjectGrid(state.selectedStudent, 'cms');

      const subjName = DATA.subjects[state.activeSubject].name;
      const filterLabel =
        filterKey === 'missing'
          ? 'Belum Ada Nilai'
          : filterKey === 'graded'
            ? 'Sudah Dinilai'
            : 'Semua tugas';
      announce(`Filter ${subjName}: menampilkan ${filterLabel}.`);
    }
  }

  function jumpToTask(subjectKey, taskCode) {
    if (!state.selectedStudent) return;
    if (state.activeFilter === 'graded') {
      state.activeFilter = 'all';
      syncFilterButtons();
    }
    activateTab(subjectKey, { focusTab: false });
    renderSubjectGrid(state.selectedStudent, subjectKey);

    const card = document.getElementById(`card-${subjectKey}-${taskCode}`);
    if (card) {
      card.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center',
      });
      card.classList.remove('nh-card--highlight');
      void card.offsetWidth;
      card.classList.add('nh-card--highlight');
    }
  }

  // -------------------------------------------------------------------------
  // Event Listeners
  // -------------------------------------------------------------------------

  // Search Input live autocomplete
  el.searchInput.addEventListener('input', () => {
    const query = el.searchInput.value;
    updateClearButton();
    if (query.trim().length === 0) {
      closeListbox();
      return;
    }
    const matches = searchStudents(query);
    openListbox(matches, query);
  });

  // Focus input: reopen suggestions if there is text
  el.searchInput.addEventListener('focus', () => {
    const query = el.searchInput.value.trim();
    if (query.length > 0) {
      const matches = searchStudents(query);
      // Do not automatically pop dropdown if input already matches selected student verbatim
      if (!state.selectedStudent || normalizeText(query) !== state.selectedStudent.normalized) {
        openListbox(matches, query);
      }
    }
  });

  // Keyboard combobox controls (with IME-safe Enter handling)
  el.searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!state.isListboxOpen) {
        const matches = searchStudents(el.searchInput.value);
        openListbox(matches, el.searchInput.value);
      } else if (state.suggestions.length > 0) {
        state.activeIndex = (state.activeIndex + 1) % state.suggestions.length;
        syncActiveOption(true);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      if (state.isListboxOpen && state.suggestions.length > 0) {
        event.preventDefault();
        state.activeIndex =
          state.activeIndex <= 0 ? state.suggestions.length - 1 : state.activeIndex - 1;
        syncActiveOption(true);
      }
      return;
    }

    if (event.key === 'Escape') {
      if (state.isListboxOpen) {
        event.preventDefault();
        closeListbox();
      } else if (el.searchInput.value) {
        event.preventDefault();
        el.searchInput.value = '';
        updateClearButton();
      }
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      // IME safety: ignore Enter confirming text composition (incl. Safari keyCode 229)
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      el.searchForm.requestSubmit();
    }
  });

  // Explicit form submission path
  el.searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = el.searchInput.value.trim();

    if (state.isListboxOpen && state.activeIndex >= 0 && state.suggestions[state.activeIndex]) {
      selectStudent(state.suggestions[state.activeIndex]);
      return;
    }

    const matches = searchStudents(query);
    if (query.length === 0) {
      openListbox(matches, '');
      return;
    }

    if (matches.length === 1) {
      selectStudent(matches[0]);
    } else if (matches.length > 1) {
      // Exact name or NIS match jumps straight in; otherwise select top ranked match
      const exact = matches.find(
        (m) => m.normalized === normalizeText(query) || m.nis === query
      );
      selectStudent(exact || matches[0]);
    } else {
      openListbox([], query);
    }
  });

  // Clear button inside input
  el.searchClear.addEventListener('click', () => {
    el.searchInput.value = '';
    updateClearButton();
    closeListbox();
    el.searchInput.focus();
  });

  // Close listbox on outside pointer click
  document.addEventListener('click', (event) => {
    if (!el.searchWrap.contains(event.target)) {
      closeListbox();
    }
  });

  // Header & Change Student buttons
  function focusSearchBar() {
    el.searchInput.focus();
    el.searchInput.select();
    el.searchInput.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'center',
    });
  }

  el.headerSearchIcon.addEventListener('click', focusSearchBar);
  el.headerCtaBtn.addEventListener('click', focusSearchBar);
  el.changeStudentBtn.addEventListener('click', () => {
    el.searchInput.value = '';
    updateClearButton();
    focusSearchBar();
    openListbox(searchStudents(''), '');
  });

  el.brandReset.addEventListener('click', (event) => {
    event.preventDefault();
    resetSelection({ focusInput: false });
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  });

  // Accessible Tabs: Click + ArrowLeft / ArrowRight / Home / End (selection follows focus)
  el.tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      activateTab(tab.dataset.subject, { focusTab: false });
    });

    tab.addEventListener('keydown', (event) => {
      let nextIdx = null;
      if (event.key === 'ArrowRight') {
        nextIdx = (index + 1) % el.tabs.length;
      } else if (event.key === 'ArrowLeft') {
        nextIdx = (index - 1 + el.tabs.length) % el.tabs.length;
      } else if (event.key === 'Home') {
        nextIdx = 0;
      } else if (event.key === 'End') {
        nextIdx = el.tabs.length - 1;
      }

      if (nextIdx !== null) {
        event.preventDefault();
        activateTab(el.tabs[nextIdx].dataset.subject, { focusTab: true });
      }
    });
  });

  // Sync tab selection automatically if browser Find-in-Page matches inside hidden="until-found" panel
  Object.entries(el.panels).forEach(([subjectKey, panel]) => {
    panel.addEventListener('beforematch', () => {
      activateTab(subjectKey, { focusTab: false });
    });
  });

  // Filter chips
  el.filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      setFilter(btn.dataset.filter);
    });
  });
})();
