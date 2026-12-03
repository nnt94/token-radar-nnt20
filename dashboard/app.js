// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/
// by main.ts) and renders the ranked board, a filterable table, a
// per-protocol detail view with the model's own arithmetic and the
// protocol's farm plan, and a separate Live tab for tokens that already
// trade. No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  if (!DATA || !app) return;
  app.setAttribute('aria-busy', 'false');

  var state = { q: '', category: 'all', chain: 'all', watch: false, tab: 'pre', sort: 'rank', dir: 1, selected: null };
  readHash();

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) { return String(s); }

  // The model, recomputed here from the row's own figures, so the page's
  // arithmetic and board.json's number are visibly the same calculation.
  function impliedOf(row) {
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    var breadth = 1 + m.breadth_step * Math.min(Math.max((row.chains || []).length - 1, 0), m.breadth_max_chains);
    return Math.max(1, Math.round(row.tvl_usd * row.category_multiple * growthMult * maturity * breadth));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }
  function opt(value, label) { return el('option', { value: value }, label); }

  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    var parts = h ? h.split('&') : [];
    parts.forEach(function (part) {
      var kv = part.split('=');
      var k = kv[0], v = decodeURIComponent(kv[1] || '');
      if (k === 'tab' && (v === 'pre' || v === 'live')) state.tab = v;
      else if (k === 'q') state.q = v;
      else if (k === 'cat') state.category = v;
      else if (k === 'chain') state.chain = v;
      else if (k === 'watch') state.watch = v === '1';
      else if (k === 'sort') state.sort = v;
      else if (k === 'detail') state.selected = v || null;
    });
  }
  function writeHash() {
    var bits = [];
    if (state.tab !== 'pre') bits.push('tab=' + state.tab);
    if (state.q) bits.push('q=' + encodeURIComponent(state.q));
    if (state.category !== 'all') bits.push('cat=' + encodeURIComponent(state.category));
    if (state.chain !== 'all') bits.push('chain=' + encodeURIComponent(state.chain));
    if (state.watch) bits.push('watch=1');
    if (state.sort !== 'rank') bits.push('sort=' + state.sort);
    if (state.selected) bits.push('detail=' + encodeURIComponent(state.selected));
    var next = bits.length ? '#' + bits.join('&') : '';
    if (window.location.hash !== next) history.replaceState(null, '', next || window.location.pathname + window.location.search);
  }
  window.addEventListener('hashchange', function () { readHash(); render(); });

  function watchSet() {
    var s = {};
    DATA.rows.forEach(function (r) { if (DATA.watchlist.indexOf(r.slug) >= 0) s[r.slug] = true; });
    return s;
  }
  var WATCH = watchSet();

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.watch && !WATCH[r.slug]) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (q && (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0)) return false;
      return true;
    });
    var dir = state.dir;
    rows.sort(function (a, b) {
      if (state.sort === 'tvl') return (b.tvl_usd - a.tvl_usd) * dir;
      if (state.sort === 'growth') return ((b.change_7d === null ? -999 : b.change_7d) - (a.change_7d === null ? -999 : a.change_7d)) * dir;
      if (state.sort === 'age') return ((b.age_days === null ? -1 : b.age_days) - (a.age_days === null ? -1 : a.age_days)) * dir;
      if (state.sort === 'implied') return (b.implied_value_usd - a.implied_value_usd) * dir;
      return (a.rank - b.rank) * dir;
    });
    return rows;
  }

  function sortButton(label, key) {
    var arrow = state.sort === key ? (state.dir === 1 ? ' ▲' : ' ▼') : '';
    return el('button', { onclick: function () {
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = key === 'rank' ? 1 : -1; }
      writeHash(); render();
    } }, label + arrow);
  }

  function render() {
    app.innerHTML = '';
    var wrap = el('div', { class: 'wrap' });
    app.appendChild(wrap);

    wrap.appendChild(el('p', { class: 'eyebrow' }, 'Token launch radar · DefiLlama snapshot ' + DATA.as_of));
    wrap.appendChild(el('h1', null, 'Which protocol launches next — and what would it be worth?'));
    wrap.appendChild(el('p', { class: 'lede' },
      'Every protocol DefiLlama tracks that records no token yet, ranked by the implied value of a launch ' +
      'priced off the tokens that already trade. The board covers the whole watchlist and the strongest ' +
      'pre-token protocols below it; each row carries a farm plan.'));

    var stats = el('div', { class: 'stats' });
    [['758', 'protocols scanned'], [String(DATA.watchlist_size), 'on the watchlist'],
     [String(DATA.board_size), 'ranked on the board'], [String(DATA.early_size), 'found below the floor'],
     [String(DATA.live_size), 'live tokens shown apart']].forEach(function (s) {
      stats.appendChild(el('div', { class: 'stat' }, el('b', null, s[0]), el('span', null, s[1])));
    });
    wrap.appendChild(stats);

    // The model, stated in full, with its calibration table.
    var model = el('section', { class: 'model' });
    model.appendChild(el('h2', null, 'How the value is priced — model ' + DATA.model_version));
    model.appendChild(el('p', null,
      'Each category is priced off its own comparables: the median market-cap-to-TVL of the protocols in ' +
      'that category whose token already trades, winsorized at 1.00x, shrunk toward the global median of ' + DATA.calibration.global_median +
      ' and clamped to 0.05–0.60. Then: implied value = TVL × category multiple × growth × maturity × breadth. ' +
      'Growth is the 7-day TVL change, clamped to −50…+100% and weighted 0.40. Maturity rises with the days ' +
      'the protocol has run with no token, from 0.75 to 1.00 over two years. Breadth adds 0.02 per extra chain, ' +
      'up to four. No name is ever special-cased; the multiples below are computed from this snapshot.'));
    var comps = el('table', { class: 'comps' });
    var head = el('tr', null, el('th', null, 'Category'), el('th', null, 'Comps'), el('th', null, 'Median mcap/TVL'), el('th', null, 'Multiple used'));
    comps.appendChild(head);
    DATA.calibration.by_category.slice().sort(function (a, b) { return b.multiple - a.multiple; }).slice(0, 12).forEach(function (c) {
      comps.appendChild(el('tr', null,
        el('td', null, c.category), el('td', { class: 'num' }, String(c.n)),
        el('td', { class: 'num' }, c.median.toFixed(3)), el('td', { class: 'num' }, c.multiple.toFixed(3))));
    });
    model.appendChild(comps);
    model.appendChild(el('p', { class: 'note' }, 'Showing the 12 highest multiples of ' + DATA.calibration.by_category.length + ' calibrated categories.'));
    wrap.appendChild(model);

    // Controls.
    var cats = ['all'];
    DATA.rows.forEach(function (r) { var c = r.category || 'Uncategorised'; if (cats.indexOf(c) < 0) cats.push(c); });
    cats.sort();
    var chains = ['all'];
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (ch) { if (chains.indexOf(ch) < 0) chains.push(ch); }); });
    chains.sort();
    var controls = el('div', { class: 'controls' });
    var qWrap = el('div', null, el('label', null, 'Search'), el('input', { type: 'search', value: state.q, placeholder: 'Name or slug…', oninput: function (e) { state.q = e.target.value; writeHash(); render(); } }));
    var catSel = el('select', { onchange: function (e) { state.category = e.target.value; writeHash(); render(); } });
    cats.forEach(function (c) { var o = opt(c, c === 'all' ? 'All categories' : c); if (c === state.category) o.selected = true; catSel.appendChild(o); });
    var chainSel = el('select', { onchange: function (e) { state.chain = e.target.value; writeHash(); render(); } });
    chains.forEach(function (c) { var o = opt(c, c === 'all' ? 'All chains' : c); if (c === state.chain) o.selected = true; chainSel.appendChild(o); });
    var watchBox = el('label', { class: 'check' });
    var watchInput = el('input', { type: 'checkbox', onchange: function (e) { state.watch = e.target.checked; writeHash(); render(); } });
    watchInput.checked = state.watch;
    watchBox.appendChild(watchInput);
    watchBox.appendChild(document.createTextNode(' Watchlist only'));
    controls.appendChild(qWrap);
    controls.appendChild(el('div', null, el('label', null, 'Category'), catSel));
    controls.appendChild(el('div', null, el('label', null, 'Chain'), chainSel));
    controls.appendChild(watchBox);
    wrap.appendChild(controls);

    // Tabs.
    var tabs = el('div', { class: 'tabs' });
    tabs.appendChild(el('button', { class: 'tab', 'aria-selected': state.tab === 'pre' ? 'true' : 'false', onclick: function () { state.tab = 'pre'; writeHash(); render(); } }, 'Pre-token board (' + DATA.board_size + ')'));
    tabs.appendChild(el('button', { class: 'tab', 'aria-selected': state.tab === 'live' ? 'true' : 'false', onclick: function () { state.tab = 'live'; writeHash(); render(); } }, 'Live tokens (' + DATA.live_size + ')'));
    wrap.appendChild(tabs);

    if (state.tab === 'live') { renderLive(wrap); }
    else { renderBoard(wrap); }

    var foot = el('footer', null);
    foot.appendChild(el('p', null, 'Method: the snapshot is DefiLlama’s protocol list as fetched once (' + DATA.source + '). A protocol is called pre-token when its record carries no market cap, no CoinGecko id and no symbol — the record is not proof it has no token, only that none is recorded.'));
    foot.appendChild(el('p', null, 'Implied value is this entry’s own claim, never make.fun’s: it prices what a launch would be worth if the protocol’s record stayed as it is. It does not predict whether or when a token is issued.'));
    foot.appendChild(el('p', null, 'Model ' + DATA.model_version + ' · floor $' + DATA.floor_usd.toLocaleString('en-US') + ' · snapshot ' + DATA.as_of + ' · dashboard renders with no network.'));
    wrap.appendChild(foot);
  }

  function renderBoard(wrap) {
    var rows = filteredRows();
    wrap.appendChild(el('p', { class: 'count' }, 'Showing ' + rows.length + ' of ' + DATA.board_size + ' ranked protocols. Click a row for its detail view and farm plan.'));
    if (rows.length === 0) { wrap.appendChild(el('div', { class: 'empty' }, 'No protocols match this filter.')); return; }
    var table = el('table', { class: 'board' });
    var tr = el('tr', null);
    tr.appendChild(el('th', { class: 'num' }, sortButton('Rank', 'rank')));
    tr.appendChild(el('th', null, 'Protocol'));
    tr.appendChild(el('th', null, 'Category'));
    tr.appendChild(el('th', null, 'Chains'));
    tr.appendChild(el('th', { class: 'num' }, sortButton('TVL', 'tvl')));
    tr.appendChild(el('th', { class: 'num' }, sortButton('7d', 'growth')));
    tr.appendChild(el('th', { class: 'num' }, sortButton('Implied value', 'implied')));
    tr.appendChild(el('th', { class: 'num' }, sortButton('Age', 'age')));
    table.appendChild(tr);
    rows.forEach(function (r) {
      var row = el('tr', { class: state.selected === r.slug ? 'sel' : '', onclick: function () { state.selected = state.selected === r.slug ? null : r.slug; writeHash(); render(); } });
      row.appendChild(el('td', { class: 'num rank' }, String(r.rank)));
      var name = el('td', { class: 'name' });
      name.appendChild(el('b', null, r.name));
      var sub = (r.category || 'Uncategorised') + (WATCH[r.slug] ? ' · on the watchlist' : ' · below the floor');
      name.appendChild(el('span', null, sub));
      row.appendChild(name);
      row.appendChild(el('td', null, r.category || '—'));
      row.appendChild(el('td', null, (r.chains || []).slice(0, 3).join(', ') + ((r.chains || []).length > 3 ? ' +' + ((r.chains || []).length - 3) : '')));
      row.appendChild(el('td', { class: 'num' }, fmtUsd(r.tvl_usd)));
      var chg = el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down') }, fmtPct(r.change_7d));
      row.appendChild(chg);
      row.appendChild(el('td', { class: 'num' }, fmtUsd(r.implied_value_usd)));
      row.appendChild(el('td', { class: 'num' }, fmtAge(r.age_days)));
      table.appendChild(row);
    });
    wrap.appendChild(table);
    if (state.selected) {
      var found = null;
      DATA.rows.forEach(function (r) { if (r.slug === state.selected) found = r; });
      if (found) renderDetail(wrap, found);
    }
  }

  function renderDetail(wrap, r) {
    var recomputed = impliedOf(r);
    var d = el('section', { class: 'detail', id: 'detail' });
    d.appendChild(el('h2', null, '#' + r.rank + ' · ' + r.name));
    d.appendChild(el('p', { class: 'sub' },
      (r.category || 'Uncategorised') + ' · ' + (r.chains || []).join(', ') + ' · TVL ' + fmtUsd(r.tvl_usd) +
      ' · 7d ' + fmtPct(r.change_7d) + ' · listed ' + (r.listed_at || 'unknown') + ' · ' +
      (WATCH[r.slug] ? 'on the watchlist' : 'below the watchlist floor') + ' · records no token.'));
    d.appendChild(el('h3', null, 'Why it is worth this much'));
    var math = el('table', { class: 'math' });
    var m = DATA.model;
    math.appendChild(el('tr', null, el('td', null, 'TVL'), el('td', { class: 'num' }, fmtUsd(r.tvl_usd))));
    math.appendChild(el('tr', null, el('td', null, 'Category multiple (' + (r.category || 'Uncategorised') + ', median mcap/TVL of its traded peers)'), el('td', { class: 'num' }, '× ' + r.category_multiple.toFixed(3))));
    math.appendChild(el('tr', null, el('td', null, 'Growth (' + fmtPct(r.change_7d) + ' over 7 days, weight ' + m.growth_weight + ')'), el('td', { class: 'num' }, '× ' + r.growth_multiplier.toFixed(3))));
    math.appendChild(el('tr', null, el('td', null, 'Maturity (' + fmtAge(r.age_days) + ' with no token)'), el('td', { class: 'num' }, '× ' + r.maturity_multiplier.toFixed(3))));
    math.appendChild(el('tr', null, el('td', null, 'Breadth (' + (r.chains || []).length + ' chain' + ((r.chains || []).length === 1 ? '' : 's') + ')'), el('td', { class: 'num' }, '× ' + r.breadth_multiplier.toFixed(3))));
    math.appendChild(el('tr', { class: 'total' }, el('td', null, 'Implied value'), el('td', { class: 'num' }, fmtUsd(r.implied_value_usd))));
    d.appendChild(math);
    d.appendChild(el('p', { class: 'note' },
      'Recomputed in this page from the same figures: ' + fmtUsd(recomputed) +
      (recomputed === r.implied_value_usd ? ' — matches board.json.' : ' — differs from board.json (' + fmtUsd(r.implied_value_usd) + ').')));
    d.appendChild(el('h3', null, 'Farm plan — six steps'));
    var steps = el('ol', { class: 'steps' });
    (r.farm_steps || []).forEach(function (s) { steps.appendChild(el('li', null, s)); });
    d.appendChild(steps);
    wrap.appendChild(d);
  }

  function renderLive(wrap) {
    wrap.appendChild(el('p', { class: 'count' }, 'These tokens already trade, so they are shown at the market’s own value and never ranked. They are the comparables the board is priced off.'));
    var table = el('table', { class: 'board' });
    table.appendChild(el('tr', null,
      el('th', null, 'Protocol'), el('th', null, 'Category'), el('th', { class: 'num' }, 'TVL'),
      el('th', { class: 'num' }, 'Market cap'), el('th', { class: 'num' }, 'mcap / TVL'), el('th', { class: 'num' }, '7d')));
    DATA.live.forEach(function (p) {
      table.appendChild(el('tr', null,
        el('td', { class: 'name' }, el('b', null, p.name)),
        el('td', null, p.category || '—'),
        el('td', { class: 'num' }, fmtUsd(p.tvl_usd)),
        el('td', { class: 'num' }, fmtUsd(p.mcap_usd)),
        el('td', { class: 'num' }, p.mcap_usd !== null && p.tvl_usd > 0 ? (p.mcap_usd / p.tvl_usd).toFixed(2) + '×' : 'n/a'),
        el('td', { class: 'num' }, fmtPct(p.change_7d))));
    });
    wrap.appendChild(table);
  }

  render();
})();
