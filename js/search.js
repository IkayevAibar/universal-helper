/* Общий поиск по сайту: разделы, вкладки, уроки, статьи гайда и рецепты.
   Открывается кнопкой «Поиск», клавишей / или Ctrl+K. Каждый раздел сам отдаёт свои пункты через search() в App.register. */
(function () {
  const { esc } = U;

  // Слова для разделов, у которых нет своих пунктов поиска
  const MODULE_WORDS = {
    home: 'главная погода сводка сегодня',
    money: 'курсы валют перевод обмен доллар сум тенге рубль конвертер',
    todo: 'дела задачи список напоминания планы',
    jobs: 'вакансии работа hh резюме зарплата отклики',
    finance: 'финансы деньги грамотность',
    recipes: 'рецепты готовить еда продукты блюда',
    guide: 'гайд советы как сделать',
    extras: 'мелочи инструменты',
    settings: 'настройки тема бэкап резервная копия экспорт импорт данные очистить'
  };

  // Набрал в английской раскладке — тоже найдём («rhtlbn» → «кредит»)
  const EN = '`qwertyuiop[]asdfghjkl;\'zxcvbnm,.', RU = 'ёйцукенгшщзхъфывапролджэячсмитьбю';
  const swapLayout = s => s.replace(/./g, ch => { const i = EN.indexOf(ch); return i < 0 ? ch : RU[i]; });
  const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е');

  let index = null;
  function build() {
    const out = [];
    App.modules.filter(m => !m.hidden).forEach(m => {
      out.push({ title: m.title, icon: m.icon, section: 'Раздел', path: [m.id], words: MODULE_WORDS[m.id] || '' });
      (m.search ? m.search() : []).forEach(e => out.push({ ...e, icon: m.icon, section: m.title + (e.kind ? ' · ' + e.kind : '') }));
    });
    out.forEach(e => { e._t = norm(e.title).replace(/^[^a-zа-я0-9]+/, ''); e._w = norm(e.words); e._x = norm(e.text); });
    return out;
  }

  // Слово ищем целиком, а длинные — ещё и без окончания («кредиты» → «кредит»)
  function stems(tok) {
    const v = [tok];
    if (tok.length >= 5) v.push(tok.slice(0, -1));
    if (tok.length >= 6) v.push(tok.slice(0, -2));
    return v;
  }
  function scoreToken(e, tok) {
    let best = 0;
    stems(tok).forEach((t, k) => {
      const pen = k * 5;
      const ti = e._t.indexOf(t);
      let sc = 0;
      const wordStart = ti === 0 || (ti > 0 && /[^a-zа-я0-9]/.test(e._t[ti - 1]));
      const wordEnd = ti >= 0 && !/[a-zа-я0-9]/.test(e._t[ti + t.length] || ' ');
      if (ti === 0) sc = 100;
      else if (wordStart) sc = 80;
      else if (ti > 0) sc = 50;
      else if (e._w.includes(t)) sc = 40;
      else if (e._x.includes(t)) sc = 10;
      if (ti >= 0 && wordStart && wordEnd) sc += 10; // слово целиком
      best = Math.max(best, sc ? sc - pen : 0);
    });
    return best;
  }
  function find(query) {
    if (!index) index = build();
    const toks = norm(query).split(/\s+/).filter(Boolean);
    if (!toks.length) return [];
    const res = [];
    index.forEach(e => {
      let total = 0;
      for (const t of toks) { const s = scoreToken(e, t); if (!s) return; total += s; }
      res.push([total + (e.section === 'Раздел' ? 5 : 0), e]);
    });
    return res.sort((a, b) => b[0] - a[0]).slice(0, 30).map(x => x[1]);
  }

  // ---------- Окно поиска ----------
  let box, input, list, results = [], sel = 0;

  function open() {
    if (!box) create();
    box.hidden = false;
    document.body.classList.add('search-open');
    input.value = ''; draw();
    setTimeout(() => input.focus(), 0);
  }
  function close() {
    if (!box || box.hidden) return;
    box.hidden = true;
    document.body.classList.remove('search-open');
  }
  function pick(e) { close(); App.go(...e.path); }

  function create() {
    box = document.createElement('div');
    box.className = 'search-overlay';
    box.hidden = true;
    box.innerHTML = `<div class="search-dialog" role="dialog" aria-modal="true" aria-label="Поиск по сайту">
        <div class="search-input-row"><span aria-hidden="true">🔎</span>
          <input id="siteSearch" type="search" placeholder="Что ищешь? «кредит», «пятна», «плов», «пароль»…" autocomplete="off" enterkeyhint="go">
          <button class="btn ghost small" id="searchClose" title="Закрыть (Esc)">Esc</button></div>
        <div class="search-results" id="searchResults" role="listbox"></div>
      </div>`;
    document.body.appendChild(box);
    input = box.querySelector('#siteSearch');
    list = box.querySelector('#searchResults');
    input.addEventListener('input', draw);
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); if (results[sel]) pick(results[sel]); }
    });
    list.addEventListener('click', e => { const a = e.target.closest('[data-i]'); if (a) { e.preventDefault(); pick(results[+a.dataset.i]); } });
    box.addEventListener('mousedown', e => { if (e.target === box) close(); });
    box.querySelector('#searchClose').addEventListener('click', close);
  }

  function move(d) {
    if (!results.length) return;
    sel = (sel + d + results.length) % results.length;
    list.querySelectorAll('.search-item').forEach((el, i) => el.classList.toggle('sel', i === sel));
    list.querySelector('.search-item.sel')?.scrollIntoView({ block: 'nearest' });
  }

  function draw() {
    const q = input.value.trim();
    sel = 0;
    if (!q) {
      results = (index || (index = build())).filter(e => e.section === 'Раздел');
      list.innerHTML = '<div class="search-hint small muted">Все разделы. Начни печатать, чтобы найти калькулятор, статью, урок или рецепт.</div>' + items();
      return;
    }
    results = find(q);
    let note = '';
    if (!results.length) {
      const alt = swapLayout(norm(q));
      if (alt !== norm(q)) { results = find(alt); if (results.length) note = `<div class="search-hint small muted">Похоже, раскладка не та — ищу «${esc(alt)}»</div>`; }
    }
    list.innerHTML = results.length ? note + items() : `<div class="search-hint muted">Ничего не нашёл по «${esc(q)}». Попробуй другое слово.</div>`;
  }

  function items() {
    return results.map((e, i) => `<a class="search-item ${i === sel ? 'sel' : ''}" href="${App.makeHash(e.path)}" data-i="${i}" role="option">
        <span class="ico">${e.icon}</span><span class="grow"><span class="t">${esc(e.title)}</span><span class="s">${esc(e.section)}</span></span></a>`).join('');
  }

  function isTyping(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'л')) { e.preventDefault(); box && !box.hidden ? close() : open(); return; }
    if (e.key === 'Escape') { close(); return; }
    if (e.key === '/' && !isTyping(e.target) && (!box || box.hidden)) { e.preventDefault(); open(); }
  });
  window.addEventListener('hashchange', close);
  document.addEventListener('click', e => { if (e.target.closest('[data-open-search]')) { e.preventDefault(); open(); } });

  window.Search = { open, close, find };
})();
