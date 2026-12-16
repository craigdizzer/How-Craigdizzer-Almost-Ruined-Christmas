/* Reviews & guestbook widget. Reads approved entries from, and submits new (unapproved) entries to,
   a Supabase table through its public REST API. Only the publishable key is used here; row-level
   security on the table allows nothing but "read approved" and "insert unapproved". All visitor text
   is rendered with textContent, never as HTML. */
(function () {
  var root = document.getElementById('feedback');
  if (!root) return;

  var URL_ = root.getAttribute('data-url') || 'https://uuitkjkummdqziqtzihd.supabase.co';
  var KEY = 'sb_publishable_wWWsqEIKdyX-MFKPnsSjUg_btimgRM4';
  var site = root.getAttribute('data-site');
  var theme = root.getAttribute('data-theme') || site;
  var noun = root.getAttribute('data-noun') || 'story';
  var PAGE = 10, MIN_GAP = 60000;

  var THEMES = {
    chronicles: { fg: '#e8ecf8', mut: '#9fb4d8', acc: '#ffd9a0', line: '#2b3a63', inp: '#0b1020', btn: 'linear-gradient(#2b1325,#140a17)', btnb: '#b8893c', btnc: '#ffe6b8', star: '#ffd9a0' },
    cyberhex: { fg: '#e6dee9', mut: '#b99fb0', acc: '#f3c6e4', line: '#4b3346', inp: '#0d080c', btn: 'linear-gradient(180deg,#3a2034,#221520)', btnb: '#b58ca8', btnc: '#f3eaf7', star: '#f0b6dc' },
    christmas: { fg: '#fffaf0', mut: '#cfe3cf', acc: '#ffe46b', line: 'rgba(255,250,240,.45)', inp: '#08170f', btn: 'linear-gradient(180deg,#2a6a45,#17432b)', btnb: '#fffaf0', btnc: '#fffaf0', star: '#ffe46b' }
  };
  var T = THEMES[theme] || THEMES.chronicles;

  var css = '' +
    '#feedback{text-align:left}' +
    '#feedback .fb{--fg:' + T.fg + ';--mut:' + T.mut + ';--acc:' + T.acc + ';--line:' + T.line + ';--inp:' + T.inp + ';color:var(--fg);font:400 1rem/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '#feedback h2{text-align:center}' +
    '#feedback .fb-sub{text-align:center;color:var(--mut);margin:6px 0 14px;font-size:.95rem}' +
    '#feedback .fb-avg{text-align:center;margin:0 0 14px;color:var(--mut)}' +
    '#feedback .fb-avg b{color:var(--acc);font-size:1.4rem;margin-right:4px}' +
    '#feedback .fb-stars{letter-spacing:2px;white-space:nowrap}' +
    '#feedback .fb-st{color:rgba(255,255,255,.25)}#feedback .fb-st.on{color:' + T.star + '}' +
    '#feedback .fb-st.half{background:linear-gradient(90deg,' + T.star + ' 50%,rgba(255,255,255,.25) 50%);-webkit-background-clip:text;background-clip:text;color:transparent}' +
    '#feedback h3{text-align:center;font:600 1rem system-ui,sans-serif;color:var(--mut);margin:0 0 8px}' +
    '#feedback .fb-latest{margin:0 0 18px}' +
    '#feedback .fb-tabs{display:flex;gap:8px;margin:0 0 14px}' +
    '#feedback .fb-tab{flex:1;min-height:46px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:transparent;color:var(--fg);font:600 .95rem system-ui,sans-serif;cursor:pointer}' +
    '#feedback .fb-tab[aria-selected=true]{border-color:var(--acc);color:var(--acc);background:rgba(255,255,255,.06)}' +
    '#feedback form{display:grid;gap:10px;margin:0 0 18px}' +
    '#feedback label{font-size:.9rem;color:var(--mut)}' +
    '#feedback input[type=text],#feedback textarea{width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:10px;background:var(--inp);color:var(--fg);font:400 16px/1.4 system-ui,sans-serif}' +
    '#feedback textarea{min-height:104px;resize:vertical}' +
    '#feedback input:focus-visible,#feedback textarea:focus-visible,#feedback button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}' +
    '#feedback .fb-pick{display:flex;gap:2px}' +
    '#feedback .fb-pick button{width:46px;height:46px;border:0;background:transparent;color:' + T.star + ';font-size:2rem;line-height:1;cursor:pointer;padding:0;opacity:.35}' +
    '#feedback .fb-pick button.on{opacity:1}' +
    '#feedback .fb-go{min-height:48px;padding:10px 20px;border:1px solid ' + T.btnb + ';border-radius:10px;background:' + T.btn + ';color:' + T.btnc + ';font:600 1rem system-ui,sans-serif;cursor:pointer}' +
    '#feedback .fb-go[disabled]{opacity:.55;cursor:default}' +
    '#feedback .fb-msg{min-height:1.4em;font-size:.95rem}' +
    '#feedback .fb-msg.ok{color:#9be3a8}#feedback .fb-msg.err{color:#ffb4a8}' +
    '#feedback .fb-hp{position:absolute!important;left:-9999px;width:1px;height:1px;overflow:hidden}' +
    '#feedback ul{list-style:none;margin:0;padding:0;display:grid;gap:10px}' +
    '#feedback li{padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:rgba(255,255,255,.04)}' +
    '#feedback .fb-head{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline;margin-bottom:4px}' +
    '#feedback .fb-name{font-weight:700;color:var(--acc)}' +
    '#feedback .fb-date{font-size:.82rem;color:var(--mut)}' +
    '#feedback .fb-text{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}' +
    '#feedback .fb-empty{text-align:center;color:var(--mut);margin:6px 0}' +
    '#feedback .fb-more{display:block;margin:12px auto 0}' +
    '#feedback a.fb-go{display:inline-flex;align-items:center;justify-content:center;text-decoration:none}' +
    '#feedback .fb-cta{text-align:center;margin:6px 0 2px}';
  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function starsEl(v) {
    var w = el('span', 'fb-stars'); w.setAttribute('role', 'img'); w.setAttribute('aria-label', v + ' out of 5 stars');
    for (var i = 1; i <= 5; i++) {
      var d = v - (i - 1), t = el('span', 'fb-st' + (d >= 0.75 ? ' on' : d >= 0.25 ? ' half' : ''), '★');
      w.appendChild(t);
    }
    return w;
  }

  var mode = root.getAttribute('data-mode') || 'full';
  var href = root.getAttribute('data-href') || 'guestbook.html';
  if (mode === 'teaser') {
    var tf = el('div', 'fb');
    tf.appendChild(el('h2', null, 'Reviews & Guestbook'));
    tf.appendChild(el('p', 'fb-sub', 'Rate the ' + noun + ', read what other readers think, or leave a message in the guestbook.'));
    var ta = el('p', 'fb-avg'); tf.appendChild(ta);
    var tc = el('p', 'fb-cta'), tb = el('a', 'fb-go', 'Open the guestbook'); tb.href = href; tc.appendChild(tb); tf.appendChild(tc);
    root.appendChild(tf); root.style.display = '';
    fetch(URL_ + '/rest/v1/entries?select=kind,rating&site=eq.' + encodeURIComponent(site) + '&limit=300', { headers: { apikey: KEY } })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (rows) {
        var rv = rows.filter(function (r) { return r.kind === 'review' && r.rating; });
        var gb = rows.filter(function (r) { return r.kind === 'guestbook'; }).length;
        if (!rv.length && !gb) { ta.textContent = 'No entries yet. Be the first!'; return; }
        if (rv.length) {
          var m = rv.reduce(function (a, r) { return a + r.rating; }, 0) / rv.length;
          ta.appendChild(el('b', null, m.toFixed(1)));
          ta.appendChild(starsEl(m));
          ta.appendChild(document.createTextNode(' · ' + rv.length + (rv.length === 1 ? ' review' : ' reviews') + (gb ? ' · ' + gb + (gb === 1 ? ' guestbook entry' : ' guestbook entries') : '')));
        } else ta.textContent = gb + (gb === 1 ? ' guestbook entry' : ' guestbook entries');
      }).catch(function () {});
    return;
  }

  var state = { tab: 'review', rows: [], loaded: false, failed: false, shown: PAGE, rating: 0, busy: false };

  var fb = el('div', 'fb');
  var h2 = el('h2', null, 'Reviews & Guestbook');
  var sub = el('p', 'fb-sub', 'Leave a rating, or sign the guestbook. Entries appear once they have been approved.');
  var avg = el('p', 'fb-avg');
  var tabs = el('div', 'fb-tabs'); tabs.setAttribute('role', 'tablist');
  var tabR = el('button', 'fb-tab'), tabG = el('button', 'fb-tab');
  [tabR, tabG].forEach(function (b) { b.type = 'button'; b.setAttribute('role', 'tab'); tabs.appendChild(b); });

  var form = el('form'); form.setAttribute('novalidate', '');
  var pickWrap = el('div');
  var pickLabel = el('label', null, 'Your rating');
  var pick = el('div', 'fb-pick'); pick.setAttribute('role', 'radiogroup'); pick.setAttribute('aria-label', 'Rating from 1 to 5 stars');
  var starBtns = [];
  for (var i = 1; i <= 5; i++) (function (n) {
    var b = el('button', null, '★'); b.type = 'button';
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.setAttribute('aria-label', n + (n === 1 ? ' star' : ' stars'));
    b.addEventListener('click', function () { state.rating = n; paintStars(); });
    starBtns.push(b); pick.appendChild(b);
  })(i);
  pickWrap.appendChild(pickLabel); pickWrap.appendChild(pick);

  var nameWrap = el('div'), nameLab = el('label', null, 'Name (optional)');
  var nameIn = el('input'); nameIn.type = 'text'; nameIn.maxLength = 40; nameIn.id = 'fb-name'; nameIn.autocomplete = 'nickname'; nameLab.htmlFor = 'fb-name';
  nameWrap.appendChild(nameLab); nameWrap.appendChild(nameIn);

  var msgWrap = el('div'), msgLab = el('label'), msgIn = el('textarea');
  msgIn.maxLength = 1000; msgIn.id = 'fb-msg'; msgLab.htmlFor = 'fb-msg';
  msgWrap.appendChild(msgLab); msgWrap.appendChild(msgIn);

  var hp = el('div', 'fb-hp'); hp.setAttribute('aria-hidden', 'true');
  var hpIn = el('input'); hpIn.type = 'text'; hpIn.name = 'website'; hpIn.tabIndex = -1; hpIn.autocomplete = 'off';
  hp.appendChild(hpIn);

  var go = el('button', 'fb-go', 'Send'); go.type = 'submit';
  var note = el('div', 'fb-msg'); note.setAttribute('role', 'status'); note.setAttribute('aria-live', 'polite');
  form.appendChild(pickWrap); form.appendChild(nameWrap); form.appendChild(msgWrap); form.appendChild(hp); form.appendChild(go); form.appendChild(note);

  var list = el('ul'); var empty = el('p', 'fb-empty'); var more = el('button', 'fb-go fb-more', 'Show more'); more.type = 'button';
  var latestN = parseInt(root.getAttribute('data-latest') || '0', 10);
  var latest = el('div', 'fb-latest'), latestList = el('ul');
  latest.appendChild(el('h3', null, 'Latest from readers')); latest.appendChild(latestList); latest.style.display = 'none';
  if (!root.hasAttribute('data-notitle')) fb.appendChild(h2);
  fb.appendChild(sub); fb.appendChild(avg); if (latestN) fb.appendChild(latest); fb.appendChild(tabs); fb.appendChild(form); fb.appendChild(list); fb.appendChild(empty); fb.appendChild(more);
  root.appendChild(fb);
  root.style.display = '';

  function entryLi(r) {
    var li = el('li'), head = el('div', 'fb-head');
    head.appendChild(el('span', 'fb-name', r.name && r.name.trim() ? r.name.trim() : 'Anonymous'));
    if (r.kind === 'review' && r.rating) head.appendChild(starsEl(r.rating));
    var d = new Date(r.created_at);
    if (!isNaN(d)) head.appendChild(el('span', 'fb-date', d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })));
    li.appendChild(head); li.appendChild(el('p', 'fb-text', r.message));
    return li;
  }

  function paintStars() {
    starBtns.forEach(function (b, i) {
      var on = i < state.rating;
      b.className = on ? 'on' : '';
      b.setAttribute('aria-checked', String(i + 1 === state.rating));
    });
  }

  function render() {
    var isR = state.tab === 'review';
    var rows = state.rows.filter(function (r) { return r.kind === state.tab; });
    var reviews = state.rows.filter(function (r) { return r.kind === 'review' && r.rating; });
    var guests = state.rows.filter(function (r) { return r.kind === 'guestbook'; });

    tabR.textContent = 'Reviews' + (state.loaded ? ' (' + reviews.length + ')' : '');
    tabG.textContent = 'Guestbook' + (state.loaded ? ' (' + guests.length + ')' : '');
    tabR.setAttribute('aria-selected', String(isR)); tabG.setAttribute('aria-selected', String(!isR));

    avg.textContent = '';
    if (reviews.length) {
      var sum = reviews.reduce(function (a, r) { return a + r.rating; }, 0), m = sum / reviews.length;
      avg.appendChild(el('b', null, m.toFixed(1)));
      avg.appendChild(starsEl(m));
      avg.appendChild(document.createTextNode(' · ' + reviews.length + (reviews.length === 1 ? ' review' : ' reviews')));
    }

    pickWrap.style.display = isR ? '' : 'none';
    msgLab.textContent = isR ? 'Your review' : 'Your message';
    msgIn.placeholder = isR ? 'What did you think of the ' + noun + '?' : 'Leave a message for the guestbook';

    list.textContent = '';
    rows.slice(0, state.shown).forEach(function (r) { list.appendChild(entryLi(r)); });
    latestList.textContent = '';
    if (latestN && state.rows.length) {
      state.rows.slice(0, latestN).forEach(function (r) { latestList.appendChild(entryLi(r)); });
      latest.style.display = '';
    }
    more.style.display = rows.length > state.shown ? '' : 'none';
    empty.style.display = (state.loaded && !rows.length) || state.failed ? '' : 'none';
    empty.textContent = state.failed ? 'The entries could not be loaded right now.'
      : (isR ? 'No reviews yet. Be the first!' : 'The guestbook is empty. Be the first to sign it!');
  }

  function setNote(text, cls) { note.textContent = text || ''; note.className = 'fb-msg' + (cls ? ' ' + cls : ''); }

  [tabR, tabG].forEach(function (b, i) {
    b.addEventListener('click', function () { state.tab = i ? 'guestbook' : 'review'; state.shown = PAGE; setNote(''); render(); });
  });
  more.addEventListener('click', function () { state.shown += PAGE; render(); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.busy) return;
    var isR = state.tab === 'review', msg = msgIn.value.trim(), nm = nameIn.value.trim();
    if (isR && !state.rating) { setNote('Please choose a star rating first.', 'err'); return; }
    if (!msg) { setNote('Please write a message first.', 'err'); return; }
    if (hpIn.value) { setNote('Thank you! Your entry will appear once it has been approved.', 'ok'); msgIn.value = ''; return; }
    var last = 0;
    try { last = +localStorage.getItem('fb-last') || 0; } catch (x) {}
    if (Date.now() - last < MIN_GAP) { setNote('Please wait a minute before sending another entry.', 'err'); return; }

    state.busy = true; go.disabled = true; setNote('Sending…');
    fetch(URL_ + '/rest/v1/entries', {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ site: site, kind: state.tab, name: nm || null, message: msg, rating: isR ? state.rating : null })
    }).then(function (res) {
      if (!res.ok) throw new Error('http ' + res.status);
      try { localStorage.setItem('fb-last', String(Date.now())); } catch (x) {}
      msgIn.value = ''; state.rating = 0; paintStars();
      setNote('Thank you! Your entry will appear once it has been approved.', 'ok');
    }).catch(function () {
      setNote('Sorry, that did not work. Please try again later.', 'err');
    }).then(function () { state.busy = false; go.disabled = false; });
  });

  fetch(URL_ + '/rest/v1/entries?select=kind,name,message,rating,created_at&site=eq.' + encodeURIComponent(site) +
    '&order=created_at.desc&limit=300', { headers: { apikey: KEY } })
    .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .then(function (rows) { state.rows = Array.isArray(rows) ? rows : []; state.loaded = true; render(); })
    .catch(function () { state.failed = true; render(); });

  paintStars(); render();
})();
