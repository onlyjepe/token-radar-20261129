// Token Launch Radar — dashboard logic. Reads window.RADAR (written by
// main.ts into data.js) and renders the board, the filters, the tabs and
// the per-protocol detail view. No network: everything comes from data.js.

(function () {
  'use strict';

  var DATA = window.RADAR || { meta: {}, rows: [], setAside: [], live: [], multiples: [] };

  var state = { tab: 'ranked', sortKey: 'rank', sortDir: 1, query: '', category: '' };

  // ------------------------------------------------------------ formatting

  function money(n) {
    if (n === null || n === undefined) return '—';
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  function moneyShort(n) {
    if (n === null || n === undefined) return '—';
    var abs = Math.abs(n);
    if (abs >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (abs >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return money(n);
  }

  function pct(change) {
    if (change === null || change === undefined) return '<span>—</span>';
    var cls = change > 0 ? 'pos' : change < 0 ? 'neg' : '';
    var sign = change > 0 ? '+' : '';
    return '<span class="' + cls + '">' + sign + change.toFixed(1) + '%</span>';
  }

  function ageText(days) {
    if (days === null || days === undefined) return '—';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return days + 'd';
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ------------------------------------------------------------ columns

  // Columns per tab: key, label, whether it sorts, and how a row renders it.
  var COLUMNS = {
    ranked: [
      { key: 'rank', label: 'Rank', cls: 'rank', render: function (r) { return r.rank; } },
      { key: 'name', label: 'Protocol', cls: 'name', render: function (r) { return esc(r.name) + '<small>' + esc(r.slug) + '</small>'; } },
      { key: 'category', label: 'Category', cls: '', render: function (r) { return '<span class="pill">' + esc(r.category) + '</span>'; } },
      { key: 'tvl_usd', label: 'TVL', cls: 'num', render: function (r) { return moneyShort(r.tvl_usd); } },
      { key: 'change_7d', label: '7d', cls: 'num', render: function (r) { return pct(r.change_7d); } },
      { key: 'age_days', label: 'Age', cls: 'num', render: function (r) { return ageText(r.age_days); } },
      { key: 'multiple', label: 'Multiple', cls: 'num', render: function (r) { return r.multiple.toFixed(3) + '×'; } },
      { key: 'implied_value_usd', label: 'Implied value', cls: 'num', render: function (r) { return money(r.implied_value_usd); } },
    ],
    setAside: [
      { key: 'tvl_usd', label: 'TVL', cls: 'num', render: function (r) { return moneyShort(r.tvl_usd); } },
      { key: 'name', label: 'Protocol', cls: 'name', render: function (r) { return esc(r.name) + '<small>' + esc(r.slug) + '</small>'; } },
      { key: 'category', label: 'Category', cls: '', render: function (r) { return '<span class="pill">' + esc(r.category) + '</span>'; } },
      { key: 'reason', label: 'Why it is set aside', cls: '', render: function (r) { return esc(r.reason); } },
    ],
    live: [
      { key: 'name', label: 'Protocol', cls: 'name', render: function (r) { return esc(r.name) + '<small>' + esc(r.slug) + '</small>'; } },
      { key: 'category', label: 'Category', cls: '', render: function (r) { return '<span class="pill">' + esc(r.category) + '</span>'; } },
      { key: 'tvl_usd', label: 'TVL', cls: 'num', render: function (r) { return moneyShort(r.tvl_usd); } },
      { key: 'mcap_usd', label: 'Market cap', cls: 'num', render: function (r) { return moneyShort(r.mcap_usd); } },
    ],
  };

  function tabRows() {
    if (state.tab === 'ranked') return DATA.rows;
    if (state.tab === 'setAside') return DATA.setAside;
    return DATA.live;
  }

  function matches(row) {
    if (state.category && row.category !== state.category) return false;
    if (state.query) {
      var q = state.query.toLowerCase();
      var hay = (row.name + ' ' + row.slug + ' ' + (row.category || '')).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  }

  function compare(a, b, key) {
    var va = a[key];
    var vb = b[key];
    if (va === null || va === undefined) return 1;
    if (vb === null || vb === undefined) return -1;
    if (typeof va === 'string') return va < vb ? -1 : va > vb ? 1 : 0;
    return va - vb;
  }

  // ------------------------------------------------------------ rendering

  var theadRow = document.querySelector('#board thead tr');
  var tbody = document.getElementById('boardBody');
  var emptyNote = document.getElementById('emptyNote');

  function renderHead() {
    var cols = COLUMNS[state.tab];
    var html = '';
    for (var i = 0; i < cols.length; i++) {
      var c = cols[i];
      var mark = state.sortKey === c.key ? (state.sortDir > 0 ? ' ▲' : ' ▼') : '';
      var cls = state.sortKey === c.key ? ' class="sorted"' : '';
      html += '<th data-sort="' + c.key + '"' + cls + '>' + c.label + mark + '</th>';
    }
    theadRow.innerHTML = html;
  }

  function renderBody() {
    var cols = COLUMNS[state.tab];
    var rows = tabRows().filter(matches);
    rows = rows.slice().sort(function (a, b) {
      return compare(a, b, state.sortKey) * state.sortDir;
    });
    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      html += '<tr data-slug="' + esc(r.slug) + '" data-tab="' + state.tab + '">';
      for (var j = 0; j < cols.length; j++) {
        var c = cols[j];
        html += '<td class="' + c.cls + '">' + c.render(r) + '</td>';
      }
      html += '</tr>';
    }
    tbody.innerHTML = html;
    emptyNote.hidden = rows.length > 0;
  }

  function render() {
    renderHead();
    renderBody();
  }

  function renderMultiples() {
    var body = document.getElementById('multiplesBody');
    var html = '';
    var list = DATA.multiples.slice().sort(function (a, b) {
      return b.multiple - a.multiple;
    });
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      html += '<tr><td>' + esc(m.category) + '</td><td class="num">' + m.live_count + '</td><td class="num">' + m.multiple.toFixed(3) + '×</td></tr>';
    }
    body.innerHTML = html;
    document.getElementById('globalMultiple').textContent = DATA.meta.global_multiple.toFixed(4) + '×';
  }

  function renderCategories() {
    var select = document.getElementById('categoryFilter');
    var cats = {};
    var all = DATA.rows.concat(DATA.setAside, DATA.live);
    for (var i = 0; i < all.length; i++) cats[all[i].category] = true;
    var names = Object.keys(cats).sort();
    for (var j = 0; j < names.length; j++) {
      var opt = document.createElement('option');
      opt.value = names[j];
      opt.textContent = names[j];
      select.appendChild(opt);
    }
  }

  function renderHeader() {
    document.getElementById('asOf').textContent = DATA.meta.as_of || '—';
    document.getElementById('modelVer').textContent = DATA.meta.model_version || '—';
    document.getElementById('countRanked').textContent = DATA.rows.length;
    document.getElementById('countSetAside').textContent = DATA.setAside.length;
    document.getElementById('countLive').textContent = DATA.live.length;
  }

  // ------------------------------------------------------------ detail

  var detail = document.getElementById('detail');

  function findRow(slug) {
    var pools = [DATA.rows, DATA.setAside, DATA.live];
    for (var i = 0; i < pools.length; i++) {
      for (var j = 0; j < pools[i].length; j++) {
        if (pools[i][j].slug === slug) return pools[i][j];
      }
    }
    return null;
  }

  function showDetail(slug) {
    var row = findRow(slug);
    if (!row) return;
    var ranked = DATA.rows.indexOf(row) !== -1;
    document.getElementById('detailName').textContent = row.name;
    document.getElementById('detailMeta').textContent =
      row.slug + ' · ' + row.category + ' · TVL ' + money(row.tvl_usd) +
      (ranked ? ' · rank #' + row.rank : '');
    var breakdown = document.getElementById('detailBreakdown');
    var formula = document.getElementById('detailFormula');
    var steps = document.getElementById('detailSteps');
    if (ranked) {
      breakdown.innerHTML =
        '<dt>TVL</dt><dd>' + money(row.tvl_usd) + '</dd>' +
        '<dt>Category multiple</dt><dd>' + row.multiple.toFixed(4) + '×</dd>' +
        '<dt>7-day growth</dt><dd>' + row.growth.toFixed(4) + '×</dd>' +
        '<dt>Maturity</dt><dd>' + row.maturity.toFixed(4) + '×</dd>' +
        '<dt>Chain breadth</dt><dd>' + row.breadth.toFixed(4) + '×</dd>' +
        '<dt>Implied value</dt><dd>' + money(row.implied_value_usd) + '</dd>';
      formula.textContent =
        money(row.tvl_usd) + ' × ' + row.multiple.toFixed(4) + ' × ' + row.growth.toFixed(4) +
        ' × ' + row.maturity.toFixed(4) + ' × ' + row.breadth.toFixed(4) +
        ' = ' + money(row.implied_value_usd);
      steps.innerHTML = row.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    } else if (row.reason) {
      breakdown.innerHTML = '<dt>Set aside</dt><dd>' + esc(row.reason) + '</dd>';
      formula.textContent = 'This protocol records no token, but it is a wrapped, staked or bridged product of one that already trades, so it is not ranked.';
      steps.innerHTML = '<li>No farm plan: the protocol is set aside, not ranked.</li>';
    } else {
      breakdown.innerHTML =
        '<dt>TVL</dt><dd>' + money(row.tvl_usd) + '</dd>' +
        '<dt>Market cap</dt><dd>' + money(row.mcap_usd) + '</dd>';
      formula.textContent = 'This protocol already records a token, so it is shown for comparison and is not ranked as pre-token.';
      steps.innerHTML = '<li>No farm plan: the token already trades.</li>';
    }
    detail.hidden = false;
    var selected = tbody.querySelector('tr.selected');
    if (selected) selected.classList.remove('selected');
    var tr = tbody.querySelector('tr[data-slug="' + row.slug + '"]');
    if (tr) tr.classList.add('selected');
    detail.scrollIntoView({ behavior: 'instant', block: 'start' });
  }

  function hideDetail() {
    detail.hidden = true;
    var selected = tbody.querySelector('tr.selected');
    if (selected) selected.classList.remove('selected');
  }

  // ------------------------------------------------------------ events

  theadRow.addEventListener('click', function (ev) {
    var th = ev.target.closest('th[data-sort]');
    if (!th) return;
    var key = th.getAttribute('data-sort');
    if (state.sortKey === key) {
      state.sortDir = -state.sortDir;
    } else {
      state.sortKey = key;
      state.sortDir = 1;
    }
    render();
  });

  tbody.addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-slug]');
    if (!tr) return;
    showDetail(tr.getAttribute('data-slug'));
  });

  document.getElementById('detailClose').addEventListener('click', hideDetail);

  document.getElementById('search').addEventListener('input', function (ev) {
    state.query = ev.target.value.trim();
    renderBody();
  });

  document.getElementById('categoryFilter').addEventListener('change', function (ev) {
    state.category = ev.target.value;
    renderBody();
  });

  var tabs = document.querySelectorAll('.tab');
  for (var t = 0; t < tabs.length; t++) {
    tabs[t].addEventListener('click', function (ev) {
      var btn = ev.target.closest('.tab');
      for (var i = 0; i < tabs.length; i++) tabs[i].classList.remove('active');
      btn.classList.add('active');
      state.tab = btn.getAttribute('data-tab');
      state.sortKey = state.tab === 'ranked' ? 'rank' : 'tvl_usd';
      state.sortDir = state.tab === 'ranked' ? 1 : -1;
      hideDetail();
      render();
    });
  }

  // ------------------------------------------------------------ deep links

  // #detail=<slug> opens a protocol, #tab=<tab> picks a tab,
  // #filter=<category> sets the category filter. Screenshots use these.
  function applyHash() {
    var hash = window.location.hash.slice(1);
    if (!hash) return;
    var parts = {};
    hash.split('&').forEach(function (pair) {
      var kv = pair.split('=');
      if (kv[0]) parts[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
    });
    if (parts.tab && COLUMNS[parts.tab]) {
      state.tab = parts.tab;
      var btns = document.querySelectorAll('.tab');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-tab') === state.tab);
      }
      state.sortKey = state.tab === 'ranked' ? 'rank' : 'tvl_usd';
      state.sortDir = state.tab === 'ranked' ? 1 : -1;
    }
    if (parts.filter) {
      state.category = parts.filter;
      document.getElementById('categoryFilter').value = parts.filter;
    }
    if (parts.q) {
      state.query = parts.q;
      document.getElementById('search').value = parts.q;
    }
    render();
    if (parts.detail) showDetail(parts.detail);
  }

  // ------------------------------------------------------------ init

  renderHeader();
  renderCategories();
  renderMultiples();
  applyHash();
  if (!window.location.hash) render();
})();
