// Launch Radar page: renders window.RADAR (written by main.ts beside this folder),
// with search, category and watchlist filters, sortable columns and a per-protocol
// detail view with its farm plan. No network, no framework.
(function () {
  var R = window.RADAR;
  if (!R) return;
  var $ = function (id) { return document.getElementById(id); };
  var fmt$ = function (n) {
    if (n === null || n === undefined) return '-';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + n;
  };
  var fmtAge = function (d) {
    if (d === null || d === undefined) return '-';
    if (d >= 730) return (d / 365.25).toFixed(1) + ' y';
    if (d >= 60) return Math.round(d / 30.4) + ' mo';
    return d + ' d';
  };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  // Header stats and the model statement.
  var totalImplied = R.rows.reduce(function (a, r) { return a + r.implied_value_usd; }, 0);
  var watchCount = R.rows.filter(function (r) { return r.watchlist; }).length;
  $('stats').innerHTML =
    '<div class="stat"><b>' + R.scanned + '</b><span>protocols scanned</span></div>' +
    '<div class="stat"><b>' + R.rows.length + '</b><span>pre-token ranked</span></div>' +
    '<div class="stat"><b>' + watchCount + '</b><span>watchlist covered</span></div>' +
    '<div class="stat"><b>' + fmt$(totalImplied) + '</b><span>total implied value</span></div>' +
    '<div class="stat"><b>' + R.live_size + '</b><span>already trading, set aside</span></div>';
  var bases = Object.keys(R.base_multiple).slice(0, 6).map(function (k) {
    return k + ' ' + R.base_multiple[k].toFixed(2) + 'x';
  }).join(' · ');
  $('model').innerHTML =
    '<b>The model.</b> <span class="formula">implied value = TVL x category multiple x growth x maturity x breadth</span><br>' +
    'Category multiples (FDV per $1 of TVL): ' + esc(bases) + ' · others ' + R.default_multiple.toFixed(2) + 'x. ' +
    'Growth reads the 7-day TVL change, maturity the years tracked with no token, breadth the chain count. ' +
    'Every input is the protocol\'s own snapshot row; no name is hardcoded. Snapshot as of ' + esc(R.as_of) + ' (' + esc(R.source) + ').';

  // Controls.
  var cats = [];
  R.rows.forEach(function (r) { if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category); });
  cats.sort();
  $('cat').innerHTML = '<option value="">All categories</option>' + cats.map(function (c) {
    return '<option>' + esc(c) + '</option>';
  }).join('');

  var params = new URLSearchParams(location.search);
  var state = {
    q: params.get('q') || '',
    cat: params.get('category') || '',
    minv: Number(params.get('minv') || 0),
    watch: params.get('watchlist') === '1',
    sort: params.get('sort') || 'rank',
    dir: 1,
    sel: params.get('detail') || (R.rows[0] && R.rows[0].slug) || '',
  };
  $('q').value = state.q;
  $('cat').value = state.cat;
  $('watch').checked = state.watch;
  if (state.minv) $('minv').value = String(state.minv);

  var bySlug = {};
  R.rows.forEach(function (r) { bySlug[r.slug] = r; });

  function visible() {
    var q = state.q.trim().toLowerCase();
    return R.rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (r.implied_value_usd < state.minv) return false;
      if (q) {
        var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  var KEY = {
    rank: function (r) { return r.rank; },
    name: function (r) { return r.name.toLowerCase(); },
    category: function (r) { return (r.category || '').toLowerCase(); },
    tvl: function (r) { return r.tvl_usd; },
    chg: function (r) { return r.change_7d === null ? -1e9 : r.change_7d; },
    age: function (r) { return r.age_days === null ? -1 : r.age_days; },
    implied: function (r) { return r.implied_value_usd; },
    ratio: function (r) { return r.implied_value_usd / r.tvl_usd; },
  };

  function render() {
    var rows = visible();
    var key = KEY[state.sort] || KEY.rank;
    rows.sort(function (a, b) {
      var x = key(a), y = key(b);
      return (x < y ? -1 : x > y ? 1 : 0) * state.dir;
    });
    $('count').textContent = rows.length + ' of ' + R.rows.length + ' protocols';
    $('rows').innerHTML = rows.map(function (r) {
      var chg = r.change_7d === null ? '<td class="num">-</td>'
        : '<td class="num ' + (r.change_7d >= 0 ? 'pos' : 'neg') + '">' + (r.change_7d >= 0 ? '+' : '') + r.change_7d.toFixed(1) + '%</td>';
      return '<tr data-slug="' + esc(r.slug) + '"' + (r.slug === state.sel ? ' class="sel"' : '') + '>' +
        '<td class="num">' + r.rank + '</td>' +
        '<td><span class="pname">' + esc(r.name) + '</span>' + (r.watchlist ? '<span class="badge">watchlist</span>' : '') +
        '<br><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td class="cat">' + esc(r.category || '-') + '<br><span class="chains">' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</span></td>' +
        '<td class="num">' + fmt$(r.tvl_usd) + '</td>' + chg +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td class="num implied">' + fmt$(r.implied_value_usd) + '</td>' +
        '<td class="num">' + (r.implied_value_usd / r.tvl_usd).toFixed(2) + 'x</td></tr>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('#rows tr'), function (tr) {
      tr.addEventListener('click', function () { state.sel = tr.getAttribute('data-slug'); render(); });
    });
    renderDetail();
  }

  function renderDetail() {
    var r = bySlug[state.sel];
    if (!r) { $('detail').innerHTML = '<p class="dsub">Select a protocol to see its detail and farm plan.</p>'; return; }
    var m = r.model;
    $('detail').innerHTML =
      '<h2>' + esc(r.name) + (r.watchlist ? '<span class="badge">watchlist</span>' : '') + '</h2>' +
      '<p class="dsub">Rank #' + r.rank + ' · records no token in the snapshot · ' + esc(r.slug) + '</p>' +
      '<div class="kv">' +
      '<div><span>Implied value</span><b>' + fmt$(r.implied_value_usd) + '</b></div>' +
      '<div><span>TVL</span><b>' + fmt$(r.tvl_usd) + '</b></div>' +
      '<div><span>7d TVL change</span><b>' + (r.change_7d === null ? '-' : (r.change_7d >= 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</b></div>' +
      '<div><span>Tracked for</span><b>' + fmtAge(r.age_days) + (r.listed_at ? ' (since ' + esc(r.listed_at) + ')' : '') + '</b></div>' +
      '<div><span>Category</span><b>' + esc(r.category || '-') + '</b></div>' +
      '<div><span>Chains</span><b>' + r.chains.length + '</b></div>' +
      '</div>' +
      '<p class="why"><b>Why this value:</b> ' + fmt$(r.tvl_usd) + ' TVL x <b>' + m.base_multiple.toFixed(2) + 'x</b> ' + esc(r.category || 'default') +
      ' multiple x <b>' + m.growth_multiplier.toFixed(2) + 'x</b> growth x <b>' + m.maturity_multiplier.toFixed(2) + 'x</b> maturity x <b>' +
      m.breadth_multiplier.toFixed(2) + 'x</b> breadth = ' + fmt$(r.implied_value_usd) + '.</p>' +
      '<h3>Farm plan</h3><ol class="steps">' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
      '</ol>';
  }

  // The live set: protocols whose token already trades are priced by the market.
  $('live').innerHTML = '<h3>Already trading — set aside</h3>' +
    '<p>These protocols record a token in the snapshot, so the radar does not model them; the market already prices them. Shown by market cap.</p>' +
    R.live.map(function (p) {
      return '<span class="lrow"><b>' + esc(p.name) + '</b> ' + esc(p.symbol || '') + ' · ' + fmt$(p.mcap_usd) + '</span>';
    }).join('');

  $('q').addEventListener('input', function () { state.q = $('q').value; render(); });
  $('cat').addEventListener('change', function () { state.cat = $('cat').value; render(); });
  $('minv').addEventListener('change', function () { state.minv = Number($('minv').value); render(); });
  $('watch').addEventListener('change', function () { state.watch = $('watch').checked; render(); });
  Array.prototype.forEach.call(document.querySelectorAll('#board thead th'), function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-k');
      if (state.sort === k) state.dir = -state.dir;
      else { state.sort = k; state.dir = k === 'name' || k === 'category' ? 1 : -1; if (k === 'rank') state.dir = 1; }
      render();
    });
  });

  render();
})();
