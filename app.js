/* Twajr v2 — multi-user chat: sign up with an invite code, contacts by phone, 1:1 chat,
   photos, voice notes, voice calls. Backend: Supabase. */
(function () {
  'use strict';

  var CFG = window.YN_CONFIG || {};
  var $ = function (s) { return document.querySelector(s); };
  var sb = null;
  try {
    if (window.supabase && window.supabase.createClient) {
      sb = window.supabase.createClient(CFG.url, CFG.key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      });
    }
  } catch (e) { sb = null; }

  var LANG = 'ar';
  var ADMIN_PHONE = (CFG && CFG.adminPhone) || '212605254861';
  var online = {};
  var peerTyping = 0;
  var typingSentAt = 0;
  var typingTimer = null;
  var lastSeen = {};
  function t(k, vars) {
    var tbl = (window.I18N && window.I18N[LANG]) || (window.I18N && window.I18N.ar) || {};
    var s = tbl[k] != null ? tbl[k] : (((window.I18N && window.I18N.ar) || {})[k] || k);
    if (vars) { for (var key in vars) s = s.replace('{' + key + '}', vars[key]); }
    return s;
  }
  function parseAbout(v) {
    if (!v) return {};
    if (String(v).indexOf('av:') === 0) return { av: String(v).slice(3) };
    try { var o = JSON.parse(v); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
  }
var RINGS=[{"id": "ring-01", "ar": "كلاسيك", "fr": "Classique", "en": "Classic"}, {"id": "ring-02", "ar": "ماريمبا", "fr": "Marimba", "en": "Marimba"}, {"id": "ring-03", "ar": "أجراس", "fr": "Cloches", "en": "Bells"}, {"id": "ring-04", "ar": "طبل", "fr": "Tambour", "en": "Drum"}, {"id": "ring-05", "ar": "هادي", "fr": "Doux", "en": "Soft"}, {"id": "ring-06", "ar": "بيل", "fr": "Carillon", "en": "Chime"}, {"id": "ring-07", "ar": "حاد", "fr": "Aigu", "en": "Sharp"}, {"id": "ring-08", "ar": "عميق", "fr": "Grave", "en": "Deep"}, {"id": "ring-09", "ar": "نجوم", "fr": "Étoiles", "en": "Stars"}, {"id": "ring-10", "ar": "وتر", "fr": "Cordes", "en": "Strings"}, {"id": "ring-11", "ar": "خشبي", "fr": "Bois", "en": "Wooden"}, {"id": "ring-12", "ar": "ناي", "fr": "Flûte", "en": "Flute"}, {"id": "ring-13", "ar": "حنين", "fr": "Nostalgique", "en": "Nostalgic"}, {"id": "ring-14", "ar": "صافي", "fr": "Clair", "en": "Clear"}, {"id": "ring-15", "ar": "دف", "fr": "Daf", "en": "Daf"}, {"id": "ring-16", "ar": "مغربي", "fr": "Marocain", "en": "Moroccan"}, {"id": "ring-17", "ar": "ساعة", "fr": "Horloge", "en": "Clock"}, {"id": "ring-18", "ar": "طائر", "fr": "Oiseau", "en": "Bird"}, {"id": "ring-19", "ar": "ذهبي", "fr": "Doré", "en": "Golden"}, {"id": "ring-20", "ar": "لمعة", "fr": "Éclat", "en": "Glitter"}];
var TONES=[{"id": "tone-01", "ar": "نقرة", "fr": "Toc", "en": "Tap"}, {"id": "tone-02", "ar": "جرس صغير", "fr": "Clochette", "en": "Small bell"}, {"id": "tone-03", "ar": "بلوب", "fr": "Blop", "en": "Blop"}, {"id": "tone-04", "ar": "وتر", "fr": "Corde", "en": "String"}, {"id": "tone-05", "ar": "حاد", "fr": "Aigu", "en": "Sharp"}, {"id": "tone-06", "ar": "ناعم", "fr": "Doux", "en": "Soft"}, {"id": "tone-07", "ar": "نقطة", "fr": "Point", "en": "Point"}, {"id": "tone-08", "ar": "نغمتين", "fr": "Deux notes", "en": "Two notes"}, {"id": "tone-09", "ar": "خشب", "fr": "Bois", "en": "Wood"}, {"id": "tone-10", "ar": "لمعان", "fr": "Brillance", "en": "Shine"}];
  var bufCache = {};
  var ringUrl = 'audio/ringtones/ring-01.mp3';
  var toneUrl = 'audio/tones/tone-01.mp3';
  function soundList(kind) { return kind === 'ring' ? RINGS : TONES; }
  function soundById(kind, id) {
    var l = soundList(kind);
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    return l[0];
  }
  function soundName(kind, id) { var s = soundById(kind, id); return s[LANG] || s.ar; }
  function soundUrl(kind, id) { return (kind === 'ring' ? 'audio/ringtones/' : 'audio/tones/') + soundById(kind, id).id + '.mp3'; }
  function applySounds(about) {
    var a = about || {};
    ringUrl = soundUrl('ring', a.ring || 'ring-01');
    toneUrl = soundUrl('tone', a.tone || 'tone-01');
    bufCache = {};
    if (typeof AC !== 'undefined' && AC) { loadBuf(ringUrl, function (d) { bufCache[ringUrl] = d; }); loadBuf(toneUrl, function (d) { bufCache[toneUrl] = d; }); }
  }
  function previewSound(kind, id) {
    var url = soundUrl(kind, id);
    unlockAudio();
    var go = function (buf) { if (buf) playBuf(buf, false); };
    if (bufCache[url]) return go(bufCache[url]);
    if (!AC) return;
    fetch(url).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return AC.decodeAudioData(b); })
      .then(function (d) { bufCache[url] = d; go(d); }).catch(function () {
        var au = new Audio(url); au.volume = 1; au.play().catch(function () {});
      });
  }
  function applyLang(lang) {
    LANG = (lang === 'fr' || lang === 'en') ? lang : 'ar';
    document.documentElement.lang = LANG;
    document.documentElement.dir = (LANG === 'ar') ? 'rtl' : 'ltr';
    var els = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < els.length; i++) els[i].textContent = t(els[i].getAttribute('data-i18n'));
    var ph = document.querySelectorAll('[data-i18n-ph]');
    for (var p = 0; p < ph.length; p++) ph[p].placeholder = t(ph[p].getAttribute('data-i18n-ph'));
    var ar = document.querySelectorAll('[data-i18n-aria]');
    for (var q = 0; q < ar.length; q++) ar[q].setAttribute('aria-label', t(ar[q].getAttribute('data-i18n-aria')));
    var vl = document.getElementById('val-lang');
    if (vl) vl.textContent = t('lang_' + LANG);
    var vt = document.getElementById('val-theme');
    if (vt) vt.textContent = t(document.documentElement.getAttribute('data-theme') === 'light' ? 'val_light' : 'val_dark');
    try { localStorage.setItem('yn_lang', LANG); } catch (e) {}
    if (me) { renderContacts(); renderStoryBar(); renderStatusPage(); renderCalls(); }
  }
  function applyTheme(th) {
    var v = (th === 'light') ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', v);
    var el = document.getElementById('val-theme');
    if (el) el.textContent = t(v === 'light' ? 'val_light' : 'val_dark');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', v === 'light' ? '#f6f7f2' : '#0b3d2e');
    try { localStorage.setItem('yn_theme', v); } catch (e) {}
    return v;
  }
  async function saveAbout(patch) {
    var cur = parseAbout(me.about);
    for (var k in patch) cur[k] = patch[k];
    var val = JSON.stringify(cur);
    var r = await sb.from('people').update({ about: val }).eq('id', me.id);
    if (!r.error) { me.about = val; return true; }
    return false;
  }

  var me = null;                 // {id, name, phone}
  var contacts = [];             // [{id, name, phone, last}]
  var peer = null;               // current chat partner {id, name}
  var seen = {};
  var signed = {};
  var photoQueue = [];
  var msgChan = null;
  var lastMsgCache = [];         // recent messages involving me

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function toast(text, ms) {
    var t = $('#toast');
    t.textContent = text; t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, ms || 2600);
  }
  function digits(s) { return String(s || '').replace(/[^0-9]/g, ''); }
  function phoneToEmail(p) { return digits(p) + '@twajr.app'; }
  function hhmm(iso) {
    var d = new Date(iso);
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function dayLabel(iso) {
    var d = new Date(iso), n = new Date();
    var same = function (a, b) { return a.toDateString() === b.toDateString(); };
    if (same(d, n)) return t('today');
    if (same(d, new Date(n.getTime() - 86400000))) return t('yesterday');
    return d.toLocaleDateString('ar', { day: 'numeric', month: 'long' });
  }
  function listTime(iso) {
    var d = new Date(iso), n = new Date();
    var same = function (x, y) { return x.toDateString() === y.toDateString(); };
    if (same(d, n)) return hhmm(iso);
    if (same(d, new Date(n.getTime() - 86400000))) return t('yesterday');
    return d.toLocaleDateString('ar', { day: 'numeric', month: 'numeric' });
  }
  function parseVoice(body) {
    var s = String(body == null ? '' : body), i = s.indexOf('|');
    var dur = parseInt(i < 0 ? s : s.slice(0, i), 10) || 0;
    var peaks = i < 0 ? [] : s.slice(i + 1).split(',').map(Number).filter(function (x) { return isFinite(x) && x > 0; });
    return { dur: dur, peaks: peaks };
  }
  var VBARS = 26;
  function fakePeaks(seed) {
    var h = 7;
    for (var i = 0; i < String(seed).length; i++) h = (h * 31 + String(seed).charCodeAt(i)) % 99991;
    var out = [];
    for (var k = 0; k < VBARS; k++) { h = (h * 1103515245 + 12345) % 2147483648; out.push(0.28 + (h % 1000) / 1000 * 0.72); }
    return out;
  }
  async function analyzePeaks(blob, n) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      var ctx = new AC();
      var buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      var data = buf.getChannelData(0), step = Math.floor(data.length / n) || 1, out = [];
      for (var i = 0; i < n; i++) {
        var start = i * step, max = 0;
        for (var j = start; j < start + step && j < data.length; j += 6) {
          var v = Math.abs(data[j]); if (v > max) max = v;
        }
        out.push(Math.max(0.1, Math.min(1, max * 1.7)));
      }
      try { ctx.close(); } catch (e) {}
      return out;
    } catch (e) { return null; }
  }
  function barsHTML(peaks) {
    var h = '';
    for (var i = 0; i < peaks.length; i++) h += '<i style="height:' + Math.round(Math.max(0.1, Math.min(1, peaks[i])) * 100) + '%"></i>';
    return h;
  }
  function fmtDur(s) { return ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + (s % 60)).slice(-2); }
  function avOf(path) { return parseAbout(path).av || null; }
  function avHTML(name, path, cls) {
    var initial = esc((name || '?').trim().charAt(0));
    var av = avOf(path);
    return '<div class="' + (cls || 'avatar-s') + '">' + (av ? '<img data-av="' + esc(av) + '" alt="">' : initial) + '</div>';
  }
  function hydrateAvatars(root) {
    var els = (root || document).querySelectorAll('img[data-av]');
    for (var i = 0; i < els.length; i++) {
      var pth = els[i].getAttribute('data-av');
      if (pth) loadMedia(pth, els[i]);
    }
  }
  function rand(n) {
    var a = 'abcdefghijklmnopqrstuvwxyz0123456789', s = '';
    for (var i = 0; i < n; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  }

  // ---------------- auth ----------------
  function showAuth(mode) {
    $('#screen-contacts').hidden = true;
    $('#screen-chat').hidden = true;
    $('#auth').hidden = false;
    $('#auth-login').hidden = mode !== 'login';
    $('#auth-signup').hidden = mode !== 'signup';
    $('#auth-err').textContent = '';
  }

  $('#go-signup').onclick = function () { showAuth('signup'); };
  $('#go-login').onclick = function () { showAuth('login'); };

  $('#auth-login').onsubmit = async function (e) {
    e.preventDefault();
    var idf = $('#li-phone').value.trim(), pw = $('#li-pass').value;
    $('#auth-err').textContent = '';
    var email = idf.indexOf('@') > 0 ? idf : phoneToEmail(idf);
    var r = await sb.auth.signInWithPassword({ email: email, password: pw });
    if (r.error) { $('#auth-err').textContent = t('toast_login_bad'); return; }
    await enter(r.data.user);
  };

  $('#auth-signup').onsubmit = async function (e) {
    e.preventDefault();
    var name = $('#su-name').value.trim();
    var phone = digits($('#su-phone').value);
    var pw = $('#su-pass').value;
    var code = $('#su-code').value.trim().toLowerCase();
    $('#auth-err').textContent = '';
    if (name.length < 2) { $('#auth-err').textContent = t('toast_name_short'); return; }
    if (phone.length < 8) { $('#auth-err').textContent = t('toast_phone_bad'); return; }
    if (pw.length < 6) { $('#auth-err').textContent = t('toast_pass_short'); return; }
    var r = await sb.auth.signUp({ email: phoneToEmail(phone), password: pw });
    if (r.error) {
      var em = (r.error && r.error.message) || '';
      if (/already/i.test(em)) $('#auth-err').textContent = t('toast_already');
      else if (/rate limit/i.test(em)) $('#auth-err').textContent = t('toast_rate');
      else if (/invalid/i.test(em)) $('#auth-err').textContent = t('toast_phone_bad');
      else $('#auth-err').textContent = t('toast_signup_fail');
      return;
    }
    var user = r.data.user;
    if (!user) { $('#auth-err').textContent = t('toast_signup_fail'); return; }
    var inv = rand(8);
    await sb.from('people').upsert({ id: user.id, name: name, phone: phone, invite_code: inv, about: JSON.stringify({ state: 'active' }) });
    if (code) await joinByCode(code, user.id);
    await enter(user);
  };

  async function joinByCode(code, myId) {
    var res = await edge({ action: 'by_code', code: code });
    var other = res && res.person;
    if (!other || !other.id) { toast(t('toast_invite_bad')); return; }
    var r2 = await sb.from('contacts').upsert([{ owner: myId, contact: other.id }, { owner: other.id, contact: myId }]);
    if (r2.error) toast(t('toast_add_fail'));
  }

  function paintCachedHome() {
    try {
      var cc = cacheGet('yn_contacts_cache');
      if (cc && cc.length) { contacts = cc; renderContacts(); }
      var lm = cacheGet('yn_lastmsg_cache');
      if (lm && lm.length) { lastMsgCache = lm; renderContacts(); }
    } catch (e) {}
  }

  async function enter(user) {
    var p = await sb.from('people').select('id,name,phone,invite_code,about').eq('id', user.id).single();
    if (p.data) me = { id: user.id, name: p.data.name, phone: p.data.phone, invite: p.data.invite_code, about: p.data.about };
    else me = { id: user.id, name: 'أنا', phone: '', invite: '' };
    if (!me.invite) {
      var code = rand(8);
      await sb.from('people').update({ invite_code: code }).eq('id', me.id);
      me.invite = code;
    }
    $('#auth').hidden = true;
    $('#screen-contacts').hidden = false;
    $('#screen-chat').hidden = true;
    $('#me-name').textContent = me.name;
    try { localStorage.setItem('yn_uid', me.id); localStorage.setItem('yn_name', me.name || ''); } catch (e) {}
    // the account decides the language; Arabic unless that account chose otherwise
    applyLang(parseAbout(me.about).lang || 'ar');
    applyTheme(parseAbout(me.about).theme || localStorage.getItem('yn_theme') || 'dark');
    applySounds(parseAbout(me.about));
    if (!parseAbout(me.about).recovery) {
      setTimeout(function () { issueRecoveryCode(true).catch(function () {}); }, 1200);
    }
    showTab('chats');
    paintCachedHome();
    maybeAskNotifications();
    await loadContacts();
    loadStories();
    subscribeMessages();
    ensureSignal();
  }

  // ---------------- contacts ----------------
  async function loadContacts() {
    var c = await sb.from('contacts').select('contact').eq('owner', me.id);
    var ids = (c.data || []).map(function (x) { return x.contact; });
    contacts = [];
    if (ids.length) {
      var p = await sb.from('people').select('id,name,phone,about').in('id', ids);
      contacts = (p.data || []).map(function (x) { var ab = parseAbout(x.about); return { id: x.id, name: x.name, phone: x.phone, about: x.about, last_seen: ab.last_seen || 0, last: null }; });
    }
    var m = await sb.from('messages').select('id,sender,recipient,kind,body,photo_path,created_at')
      .order('created_at', { ascending: false }).limit(200);
    lastMsgCache = (m.data || []).slice().reverse();
    var unread = {};
    try {
      var un = await sb.from('messages').select('sender').eq('recipient', me.id).is('read_at', null);
      (un.data || []).forEach(function (x) { unread[x.sender] = (unread[x.sender] || 0) + 1; });
    } catch (e) {}
    contacts.forEach(function (ct) { ct.unread = unread[ct.id] || 0; });
    cacheSet('yn_contacts_cache', contacts);
    cacheSet('yn_lastmsg_cache', lastMsgCache.slice(-80));
    contacts.forEach(function (ct) {
      for (var i = lastMsgCache.length - 1; i >= 0; i--) {
        var x = lastMsgCache[i];
        if ((x.sender === ct.id && x.recipient === me.id) || (x.sender === me.id && x.recipient === ct.id)) { ct.last = x; break; }
      }
    });
    contacts.sort(function (a, b) {
      var ta = a.last ? new Date(a.last.created_at).getTime() : 0;
      var tb = b.last ? new Date(b.last.created_at).getTime() : 0;
      return tb - ta;
    });
    renderContacts();
  }

  function renderContacts() {
    var box = $('#contact-list');
    box.innerHTML = '';
    if (!contacts.length) {
      box.innerHTML = '<div class="empty">' + esc(t('empty_contacts')) + '<br>' + esc(t('empty_contacts_hint')) + ' 👆</div>';
      return;
    }
    contacts.forEach(function (c) {
      var row = document.createElement('div');
      row.className = 'crow';
      var preview;
      if (c.last) {
        preview = c.last.kind === 'photo' ? '📷 ' + t('msg_photo') : (c.last.kind === 'voice' ? '🎤 ' + t('msg_voice') : (c.last.body || ''));
        if (c.last.sender === me.id) preview = t('msg_you') + preview;
      } else {
        preview = t('no_msg_yet');
      }
      row.innerHTML = '<div class="avatar-wrap">' + avHTML(c.name, c.about) + (online[c.id] ? '<span class="online-dot"></span>' : '') + '</div>' +
        '<div class="cinfo"><div class="cname">' + esc(c.name) + '</div>' +
        '<div class="clast">' + esc(preview.slice(0, 70)) + '</div></div>' +
        '<div class="cmeta">' +
        (c.last ? '<span class="ctime">' + esc(listTime(c.last.created_at)) + '</span>' : '') +
        (c.unread ? '<span class="badge">' + (c.unread > 99 ? '99+' : c.unread) + '</span>' : '') +
        '</div>';
      row.onclick = function () { openChat(c); };
      var hold = null, moved = false;
      var startHold = function () {
        moved = false;
        hold = setTimeout(function () { hold = null; askDeleteContact(c); }, 550);
      };
      var cancelHold = function () { if (hold) { clearTimeout(hold); hold = null; } };
      row.addEventListener('touchstart', startHold, { passive: true });
      row.addEventListener('touchmove', function () { moved = true; cancelHold(); }, { passive: true });
      row.addEventListener('touchend', cancelHold);
      row.addEventListener('touchcancel', cancelHold);
      row.addEventListener('mousedown', startHold);
      row.addEventListener('mouseup', cancelHold);
      row.addEventListener('mouseleave', cancelHold);
      row.addEventListener('contextmenu', function (ev) { ev.preventDefault(); askDeleteContact(c); });
      box.appendChild(row);
    });
    hydrateAvatars(box);
  }

  // ---------------- delete a contact (his side only) ----------------
  var pendingDelete = null;
  function askDeleteContact(c) {
    if (!c) return;
    pendingDelete = c;
    var nm = document.getElementById('del-name');
    if (nm) nm.textContent = c.name || '';
    var sh = document.getElementById('del-sheet');
    if (sh) sh.hidden = false;
  }
  var delCancel = document.getElementById('del-cancel');
  if (delCancel) delCancel.onclick = function () {
    document.getElementById('del-sheet').hidden = true;
    pendingDelete = null;
  };
  var delGo = document.getElementById('del-go');
  if (delGo) delGo.onclick = async function () {
    var c = pendingDelete;
    if (!c) return;
    document.getElementById('del-sheet').hidden = true;
    pendingDelete = null;
    if (c.book) { deleteBook(); return; }
    var r = await sb.from('contacts').delete().eq('owner', me.id).eq('contact', c.id);
    if (r.error) { toast(t('del_fail'), 2200); return; }
    contacts = contacts.filter(function (x) { return x.id !== c.id; });
    try { localStorage.removeItem('yn_th_' + c.id); } catch (e) {}
    cacheSet('yn_contacts_cache', contacts);
    if (peer && peer.id === c.id) { peer = null; $('#screen-chat').hidden = true; $('#screen-contacts').hidden = false; }
    renderContacts();
    toast(t('del_done'), 2000);
  };

  // add contact
  $('#add-btn').onclick = function () {
    $('#add-sheet').hidden = false;
    $('#add-phone').value = '';
    $('#add-msg').textContent = '';
  };
  $('#add-close').onclick = function () { $('#add-sheet').hidden = true; };

  $('#add-do').onclick = async function () {
    var ph = canonPhone($('#add-phone').value);
    if (ph.length < 8) { $('#add-msg').textContent = t('toast_phone_bad'); return; }
    if (ph === digits(me.phone)) { $('#add-msg').textContent = t('toast_phone_yours'); return; }
    $('#add-msg').textContent = '…';
    var res = await edge({ action: 'lookup', phone: ph });
    var other = res && res.person;
    if (!other || !other.id) {
      $('#add-msg').innerHTML = t('toast_not_registered') + '<br>' + t('add_invite_hint');
      return;
    }
    var r = await edge({ action: 'link', to: other.id });
    if (!r || !r.ok) { $('#add-msg').textContent = t('toast_add_fail'); return; }
    $('#add-sheet').hidden = true;
    await loadContacts();
    openChat({ id: other.id, name: other.name });
  };

  // ---------------- add from the phone's contacts ----------------
  // one canonical form everywhere: digits only, no 00, no leading 0, country code kept
  function canonPhone(raw) {
    var d = digits(raw);
    if (!d) return '';
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.charAt(0) === '0') d = '212' + d.slice(1);
    return d;
  }
  function intlPhone(raw) { return canonPhone(raw); }
  function hasBridge() {
    // hasContactsPicker is the documented flag, but older wrappers only ship pickContacts;
    // accept either so the button does not vanish on a build that can actually do it
    if (!window.TwajrApp) return false;
    if (typeof window.TwajrApp.pickContacts !== 'function') return false;
    if (window.TwajrApp.hasContactsPicker === false) return false;
    return true;
  }
  async function pickPhoneContacts() {
    // APK bridge contract: resolves {ok:true, contacts:[{name, number}]} or {ok:false, error}
    if (hasBridge()) {
      var res;
      try {
        res = window.TwajrApp.pickContacts();
        if (res && typeof res.then === 'function') res = await res;
      } catch (e) { return { ok: false, error: 'unavailable' }; }
      if (typeof res === 'string') { try { res = JSON.parse(res); } catch (e) { res = { ok: false, error: 'unavailable' }; } }
      if (!res || typeof res !== 'object') return { ok: false, error: 'unavailable' };
      if (res.ok === false) return { ok: false, error: res.error || 'unavailable' };
      return { ok: true, contacts: res.contacts || [] };
    }
    if (navigator.contacts && navigator.contacts.select) {
      try {
        var picked = await navigator.contacts.select(['tel'], { multiple: true });
        return { ok: true, contacts: picked || [] };
      } catch (e) { return { ok: false, error: 'cancelled' }; }
    }
    return { ok: false, error: 'unavailable' };
  }
  function entriesToNumbers(picked) {
    var out = [];
    (picked || []).forEach(function (c) {
      if (typeof c === 'string') {
        var n0 = intlPhone(c);
        if (n0) out.push(n0);
        return;
      }
      var tels = (c && (c.tel || c.tels || c.phones)) || [];
      if (typeof tels === 'string') tels = [tels];
      if (c && c.phone) tels = tels.concat([c.phone]);
      if (c && c.number) tels = tels.concat([c.number]);
      tels.forEach(function (raw) {
        if (raw && typeof raw === 'object') raw = raw.number || raw.value || raw.tel || '';
        var n = intlPhone(raw);
        if (n && n.length >= 10 && out.indexOf(n) < 0) out.push(n);
      });
    });
    return out;
  }
  var bookBtn = document.getElementById('add-book');
  if (bookBtn) {
    if (!hasBridge() && !(navigator.contacts && navigator.contacts.select)) {
      bookBtn.hidden = true;
    } else {
      bookBtn.onclick = async function () {
        var box = document.getElementById('book-list');
        var msg = document.getElementById('add-msg');
        box.innerHTML = '';
        msg.textContent = t('book_reading');
        var res = await pickPhoneContacts();
        if (!res || !res.ok) {
          if (res && (res.error === 'cancelled' || res.error === 'empty')) { msg.textContent = ''; return; }
          msg.textContent = res && res.error === 'denied' ? t('book_denied') : t('book_fail');
          return;
        }
        var nums = entriesToNumbers(res.contacts);
        if (!nums.length) { msg.textContent = t('book_empty'); return; }
        nums = nums.slice(0, 40);
        msg.textContent = t('book_searching');
        var found = [];
        for (var i = 0; i < nums.length; i++) {
          var r = await edge({ action: 'lookup', phone: nums[i] });
          if (r && r.person && r.person.id && r.person.id !== me.id) found.push(r.person);
        }
        msg.textContent = found.length ? '' : t('book_none');
        found.forEach(function (per) {
          var row = document.createElement('div');
          row.className = 'bookrow';
          row.innerHTML = '<div><div class="bname">' + esc(per.name || '—') + '</div><div class="bnum">+' + esc(digits(per.phone || '')) + '</div></div>';
          var add = document.createElement('button');
          add.textContent = t('book_add');
          add.onclick = async function () {
            add.disabled = true;
            var r2 = await edge({ action: 'link', to: per.id });
            if (r2 && r2.ok) {
              add.textContent = '✓';
              await loadContacts();
              toast(t('book_added'), 1600);
            } else {
              add.disabled = false;
              toast(t('toast_add_fail'), 1800);
            }
          };
          row.appendChild(add);
          box.appendChild(row);
        });
      };
    }
  }

  // ---------------- whole address book: upload, match, invite, delete ----------------
  function bookLocal() {
    try { return JSON.parse(localStorage.getItem('yn_book') || '{}'); } catch (e) { return {}; }
  }
  function bookLocalSet(obj) {
    try { localStorage.setItem('yn_book', JSON.stringify(obj || {})); } catch (e) {}
  }
  function hasWholeBookBridge() {
    var T = window.TwajrApp;
    return !!(T && (typeof T.getAllContacts === 'function' || typeof T.readAllContacts === 'function'));
  }
  async function readWholeBook() {
    var T = window.TwajrApp;
    var fn = (T && T.readAllContacts) ? T.readAllContacts : (T && T.getAllContacts);
    if (!fn) return { ok: false, error: 'unavailable' };
    var res;
    try {
      res = fn.call(T);
      if (res && typeof res.then === 'function') res = await res;
    } catch (e) { return { ok: false, error: 'unavailable' }; }
    if (typeof res === 'string') { try { res = JSON.parse(res); } catch (e) { return { ok: false, error: 'unavailable' }; } }
    if (!res || typeof res !== 'object') return { ok: false, error: 'unavailable' };
    if (res.ok === false) return { ok: false, error: res.error || 'unavailable' };
    return { ok: true, contacts: res.contacts || [] };
  }
  function inviteText() {
    return 'حل معايا فـ T_CHAT، تطبيق الدردشة ديالنا: https://youtwa.github.io/yn/';
  }
  async function shareInvite(name) {
    var text = inviteText();
    try {
      if (navigator.share) await navigator.share({ text: text });
      else { await navigator.clipboard.writeText(text); toast(t('toast_invite_copied'), 1600); }
    } catch (e) {}
  }
  function renderInviteList(entries) {
    var box = document.getElementById('book-invite');
    if (!box) return;
    box.innerHTML = '';
    if (!entries.length) { box.innerHTML = '<p class="shint">' + esc(t('book_all_here')) + '</p>'; return; }
    entries.slice(0, 200).forEach(function (e) {
      var row = document.createElement('div');
      row.className = 'bookrow';
      row.innerHTML = '<div><div class="bname">' + esc(e.name || e.phone) + '</div><div class="bnum">+' + esc(e.phone) + '</div></div>';
      var b = document.createElement('button');
      b.textContent = t('book_invite');
      b.onclick = function () { shareInvite(e.name); };
      row.appendChild(b);
      box.appendChild(row);
    });
  }
  async function uploadBook() {
    var msg = document.getElementById('add-msg');
    var res = await readWholeBook();
    if (!res.ok) {
      msg.textContent = res.error === 'denied' ? t('book_denied') : t('book_fail');
      return;
    }
    var nums = entriesToNumbers(res.contacts);
    if (!nums.length) { msg.textContent = t('book_empty'); return; }
    msg.textContent = t('book_uploading');
    var r = await edge({ action: 'book_sync', numbers: nums });
    if (!r || !r.ok) { msg.textContent = t('book_fail'); return; }
    var matched = {};
    (r.matched || []).forEach(function (n) { matched[n] = true; });
    // local map: canonical number -> name, kept on the phone only
    var map = {};
    (res.contacts || []).forEach(function (c) {
      var raw = (c && (c.number || (c.tel && c.tel[0]))) || '';
      var cn = canonPhone(raw);
      if (cn) map[cn] = (c && c.name) || '';
    });
    bookLocalSet(map);
    var notThere = [];
    Object.keys(map).forEach(function (n) { if (!matched[n]) notThere.push({ phone: n, name: map[n] }); });
    msg.textContent = '';
    renderInviteList(notThere);
    toast(t('book_uploaded', { n: r.stored }), 2600);
    paintBookRow();
  }
  async function deleteBook() {
    var r = await edge({ action: 'book_delete' });
    bookLocalSet({});
    renderInviteList([]);
    toast(r && r.ok ? t('book_deleted') : t('del_fail'), 2200);
    paintBookRow();
  }
  async function paintBookRow() {
    var el = document.getElementById('val-book');
    if (!el) return;
    var local = bookLocal();
    var n = Object.keys(local).length;
    el.textContent = n ? t('book_rows', { n: n }) : t('book_none_uploaded');
    el.style.color = n ? '#17b978' : '#8b9c94';
  }
  var bookAll = document.getElementById('add-book-all');
  if (bookAll) {
    if (!hasWholeBookBridge()) { bookAll.hidden = true; }
    else {
      bookAll.hidden = false;
      bookAll.onclick = function () {
        var consent = document.getElementById('book-consent');
        var ok = document.getElementById('book-consent-ok');
        if (localStorage.getItem('yn_book_ok') === '1') { uploadBook(); return; }
        consent.hidden = false; ok.hidden = false;
      };
    }
  }
  var bookOk = document.getElementById('book-consent-ok');
  if (bookOk) bookOk.onclick = function () {
    localStorage.setItem('yn_book_ok', '1');
    document.getElementById('book-consent').hidden = true;
    bookOk.hidden = true;
    uploadBook();
  };
  var rowBook = document.getElementById('row-book');
  if (rowBook) rowBook.onclick = async function () {
    var local = bookLocal();
    if (!Object.keys(local).length) { toast(t('book_none_uploaded'), 2000); return; }
    document.getElementById('del-name').textContent = t('row_book');
    document.getElementById('del-sheet').hidden = false;
    pendingDelete = { book: true };
  };

  $('#add-invite').onclick = async function () {
    var link = location.origin + location.pathname + '?invite=' + (me.invite || '');
    var text = 'حل هاد الرابط وسجل فـ Twajr، وكتب هاد الكود: ' + me.invite + '\n' + link;
    try {
      if (navigator.share) await navigator.share({ text: text });
      else { await navigator.clipboard.writeText(text); toast(t('toast_invite_copied')); }
    } catch (e) { toast(t('toast_share_fail')); }
  };

  // ---------------- tabs ----------------
  var tab = 'chats';
  function showTab(name) {
    tab = name;
    ['chats', 'status', 'calls', 'settings'].forEach(function (t) {
      var el = document.getElementById('tab-' + t);
      if (el) el.hidden = (t !== name);
    });
    var btns = document.querySelectorAll('.tabbar .tab');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].getAttribute('data-tab') === name);
    var hd = document.querySelector('#screen-contacts header');
    if (hd) hd.classList.toggle('settings-head', name === 'settings');
    var ab = document.getElementById('add-btn');
    if (ab) ab.style.visibility = (name === 'chats') ? 'visible' : 'hidden';
    if (name === 'status') renderStatusPage();
    if (name === 'calls') renderCalls();
    if (name === 'settings') fillSettings();
  }
  (function () {
    var btns = document.querySelectorAll('.tabbar .tab');
    for (var i = 0; i < btns.length; i++) {
      btns[i].onclick = function () { showTab(this.getAttribute('data-tab')); };
    }
  })();

  // ---------------- stories ----------------
  var stories = [];
  function agoShort(iso) {
    var s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return t('now');
    if (s < 3600) return t('ago_min', { n: Math.floor(s / 60) });
    if (s < 86400) return t('ago_hour', { n: Math.floor(s / 3600) });
    return t('ago_day', { n: Math.floor(s / 86400) });
  }
  async function loadStories() {
    try {
      var r = await sb.from('stories')
        .select('*')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: true });
      stories = (r.data || []).filter(function (x) {
        return x.owner === me.id || x.audience !== 'me';
      });
    } catch (e) { stories = []; }
    renderStoryBar();
    if (tab === 'status') renderStatusPage();
  }
  function storyTile(name, avPath, label, has, onClick, plus, dim) {
    var t = document.createElement('div');
    t.className = 'story-item';
    var av = avOf(avPath);
    t.innerHTML = '<div class="scircle' + (has ? ' has' : '') + '">' +
      (av ? '<img data-av="' + esc(av) + '" alt="">' : '<span>' + esc((name || '?').trim().charAt(0)) + '</span>') +
      (plus ? '<b class="plus">+</b>' : '') + '</div>' +
      '<div class="slabel' + (dim ? ' dim' : '') + '">' + esc(label) + '</div>';
    t.onclick = onClick;
    hydrateAvatars(t);
    return t;
  }
  function myStories() { return stories.filter(function (s) { return s.owner === me.id; }); }
  function storiesOf(id) { return stories.filter(function (s) { return s.owner === id; }); }

  function renderStoryBar() {
    var bar = document.getElementById('story-bar');
    if (!bar || !me) return;
    bar.innerHTML = '';
    var mine = myStories();
    bar.appendChild(storyTile(me.name, me.about, t('story_mine'), mine.length > 0, function (e) {
      if (mine.length) openStory(me.id, mine);
      else document.getElementById('story-file').click();
    }, true));
    contacts.forEach(function (c) {
      var list = storiesOf(c.id);
      if (!list.length) return;
      bar.appendChild(storyTile(c.name, c.about, c.name, true, function () { openStory(c.id, list); }, false));
    });
  }

  function renderStatusPage() {
    var box = document.getElementById('status-list');
    if (!box || !me) return;
    box.innerHTML = '';
    var mine = myStories();
    var row = document.createElement('div');
    row.className = 'crow';
    row.innerHTML = avHTML(me.name, me.about) +
      '<div class="cinfo"><div class="cname">حالتي</div><div class="clast">' +
      (mine.length ? esc(agoShort(mine[mine.length - 1].created_at)) + ' · ' + esc(t('story_time_left')) : esc(t('story_add'))) +
      '</div></div><div class="cmeta"><span class="badge">+</span></div>';
    row.onclick = function () {
      if (mine.length) openStory(me.id, mine);
      else document.getElementById('story-file').click();
    };
    box.appendChild(row);
    var any = false;
    contacts.forEach(function (c) {
      var list = storiesOf(c.id);
      if (!list.length) return;
      any = true;
      var r2 = document.createElement('div');
      r2.className = 'crow';
      r2.innerHTML = avHTML(c.name, c.about).replace('class="avatar-s"', 'class="avatar-s" style="box-shadow:0 0 0 2px #17b978"') +
        '<div class="cinfo"><div class="cname">' + esc(c.name) + '</div><div class="clast">' +
        esc(agoShort(list[list.length - 1].created_at)) + '</div></div>';
      r2.onclick = function () { openStory(c.id, list); };
      box.appendChild(r2);
    });
    hydrateAvatars(box);
    if (!any) {
      var hint = document.createElement('div');
      hint.className = 'empty';
      hint.textContent = t('empty_status');
      box.appendChild(hint);
    }
  }

  var storyIdx = 0, storyList = [], storyOwner = null;
  function openStory(ownerId, list) {
    storyOwner = ownerId; storyList = list.slice(); storyIdx = 0;
    paintStory();
    document.getElementById('story-view').hidden = false;
  }
  function paintStory() {
    var s = storyList[storyIdx];
    if (!s) { document.getElementById('story-view').hidden = true; return; }
    var who = s.owner === me.id ? t('msg_you').replace(': ','') : ((contacts.filter(function (c) { return c.id === s.owner; })[0] || {}).name || '—');
    document.getElementById('sv-name').textContent = who;
    document.getElementById('sv-time').textContent = agoShort(s.created_at);
    document.getElementById('sv-cap').textContent = s.caption || '';
    var img = document.getElementById('sv-img');
    img.src = '';
    loadMedia(s.path, img);
  }
  document.getElementById('sv-img').onclick = function () {
    if (storyIdx < storyList.length - 1) { storyIdx++; paintStory(); }
    else document.getElementById('story-view').hidden = true;
  };
  document.getElementById('sv-close').onclick = function () { document.getElementById('story-view').hidden = true; };

  document.getElementById('story-file').onchange = async function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    toast(t('toast_story_sending'), 8000);
    try {
      var blob = await compress(f);
      var path = me.id + '/story-' + Date.now() + '.jpg';
      var up = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
      if (up.error) { toast(t('toast_story_fail')); return; }
      var aud = privPrefs().who === 'me' ? 'me' : 'contacts';
      var r = await sb.from('stories').insert({ owner: me.id, kind: 'photo', path: path, audience: aud });
      if (r.error && /audience/.test(r.error.message || '')) r = await sb.from('stories').insert({ owner: me.id, kind: 'photo', path: path });
      if (r.error) { toast(t('toast_story_fail')); return; }
      await loadStories();
      toast(t('toast_story_ok'), 1400);
    } catch (err) { toast(t('toast_story_fail')); }
  };

  // ---------------- call log ----------------
  function callLog() {
    try { return JSON.parse(localStorage.getItem('yn_calls') || '[]'); } catch (e) { return []; }
  }
  function logCall(entry) {
    try {
      var l = callLog();
      l.unshift(entry);
      localStorage.setItem('yn_calls', JSON.stringify(l.slice(0, 80)));
    } catch (e) {}
  }
  function renderCalls() {
    var box = document.getElementById('call-list');
    if (!box || !me) return;
    box.innerHTML = '';
    var log = callLog();
    if (!log.length) {
      box.innerHTML = '<div class="empty">' + esc(t('empty_calls')) + '<br>' + esc(t('empty_calls_hint')) + '</div>';
      return;
    }
    var nameCount = {};
    log.forEach(function (c) { var k = (c.name || '—'); nameCount[k] = (nameCount[k] || 0) + 1; });
    log.forEach(function (c) {
      var row = document.createElement('div');
      row.className = 'crow';
      var arrow = c.dir === 'out' ? '↗' : '↙';
      var dur = c.dur ? fmtDur(c.dur) : (c.state === 'active' ? '' : t('toast_call_fail'));
      var ct = contacts.filter(function (x) { return x.id === c.id; })[0];
      var num = (c.phone || (ct && ct.phone) || '');
      var label = (nameCount[(c.name || '—')] > 1 && num) ? (esc(c.name || '—') + ' <span class="cnum">' + esc('+' + digits(num)) + '</span>') : esc(c.name || '—');
      row.innerHTML = '<div class="avatar-s">' + esc((c.name || '?').charAt(0)) + '</div>' +
        '<div class="cinfo"><div class="cname">' + label + '</div>' +
        '<div class="clast">' + arrow + ' ' + esc(dayLabel(new Date(c.at).toISOString())) + ' · ' + esc(hhmm(new Date(c.at).toISOString())) +
        (dur ? ' · ' + esc(dur) : '') + '</div></div>' +
        '<div class="cmeta">' +
        '<button class="call" data-act="voice" style="width:40px;height:40px" aria-label="عيّط">' +
        '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z"/></svg>' +
        '</button>' +
        '<button class="call" data-act="video" style="width:40px;height:40px" aria-label="فيديو">' +
        '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="12.5" height="12" rx="3"/><path d="M15 10.5l5.2-3.1a.7.7 0 0 1 1.1.6v8a.7.7 0 0 1-1.1.6L15 13.5z"/></svg>' +
        '</button></div>';
      row.onclick = function () {
        var c2 = contacts.filter(function (x) { return x.id === c.id; })[0];
        if (c2) { openChat(c2); } else { toast(t('toast_not_registered'), 1600); }
      };
      var btns = row.querySelectorAll('.call');
      for (var bi = 0; bi < btns.length; bi++) {
        btns[bi].onclick = function (ev) {
          ev.stopPropagation();
          var video = ev.currentTarget.getAttribute('data-act') === 'video';
          var c2 = contacts.filter(function (x) { return x.id === c.id; })[0];
          if (!c2) { toast(t('toast_not_registered'), 1600); return; }
          if (callState !== 'idle') { toast(t('toast_busy'), 1400); return; }
          peer = { id: c2.id, name: c2.name };
          $('#chat-name').textContent = c2.name;
          startCall(video);
        };
      }
      box.appendChild(row);
    });
  }

  // ---------------- settings tab ----------------
  function paintProfile() {
    var el = document.getElementById('pav');
    if (!el || !me) return;
    var av = avOf(me.about);
    el.innerHTML = av ? '<img data-av="' + esc(av) + '" alt="">' : esc((me.name || '?').trim().charAt(0));
    hydrateAvatars(el);
    var nm = document.getElementById('pav-name');
    if (nm) nm.textContent = me.name || '';
  }
  function fillSettings() {
    if (!me) return;
    paintProfile();
    var setT = function (id, v) { var e = document.getElementById(id); if (e) e.textContent = v; };
    setT('val-name', me.name || '—');
    setT('val-phone', me.phone ? ('+' + digits(me.phone)) : '—');
    setT('val-invite', me.invite || '—');
    var ra = document.getElementById('row-admin');
    if (ra) ra.hidden = !isAdmin();
    var ab = parseAbout(me.about);
    setT('val-ring', soundName('ring', ab.ring || 'ring-01'));
    setT('val-tone', soundName('tone', ab.tone || 'tone-01'));
    var t = document.getElementById('tgl-notif');
    if (t) t.classList.toggle('on', localStorage.getItem('yn_notif') !== '0');
    paintNotifState();
    paintBookRow();
    fillUpdateRow();
  }
  document.getElementById('pav-wrap').onclick = function () { document.getElementById('avatar-file').click(); };
  document.getElementById('row-photo').onclick = function () { document.getElementById('avatar-file').click(); };
  document.getElementById('row-name').onclick = function () {
    document.getElementById('set-name').value = me.name || '';
    document.getElementById('set-msg').textContent = '';
    document.getElementById('name-sheet').hidden = false;
  };
  document.getElementById('name-close').onclick = function () { document.getElementById('name-sheet').hidden = true; };
  document.getElementById('set-save').onclick = async function () {
    var n = document.getElementById('set-name').value.trim();
    if (n.length < 2) { document.getElementById('set-msg').textContent = t('toast_name_short'); return; }
    document.getElementById('set-msg').textContent = t('toast_saving');
    var r = await sb.from('people').update({ name: n }).eq('id', me.id);
    if (r.error) { document.getElementById('set-msg').textContent = t('toast_save_fail'); return; }
    me.name = n;
    document.getElementById('me-name').textContent = n;
    document.getElementById('set-msg').textContent = t('toast_saved');
    fillSettings(); renderStoryBar(); renderStatusPage(); renderContacts();
    setTimeout(function () { document.getElementById('name-sheet').hidden = true; }, 700);
  };
  function paintNotifState() {
    var el = document.getElementById('val-notif');
    if (!el) return;
    var perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    if (perm === 'unsupported') { el.textContent = t('notif_unsupported'); return; }
    if (perm === 'denied') { el.textContent = t('notif_blocked'); el.style.color = '#ef5b46'; return; }
    if (perm === 'default') { el.textContent = t('notif_ask'); el.style.color = '#17b978'; return; }
    el.textContent = t('notif_on');
    el.style.color = '#17b978';
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(function (reg) {
        if (!reg.pushManager) { el.textContent = t('notif_no_push'); return; }
        reg.pushManager.getSubscription().then(function (sub) {
          el.textContent = sub ? t('notif_subscribed') : t('notif_need_sub');
          el.style.color = sub ? '#17b978' : '#ef5b46';
        }).catch(function () {});
      }).catch(function () {});
    }
  }
  async function ensurePush(force) {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return false;
    if (Notification.permission === 'default' && force) {
      try { await Notification.requestPermission(); } catch (e) {}
    }
    if (Notification.permission !== 'granted') { paintNotifState(); return false; }
    try {
      var reg = await navigator.serviceWorker.ready;
      if (!reg.pushManager) return false;
      var sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(CFG.vapidPublic) });
      }
      if (sub && me) await sb.from('push_subs').upsert({ user_id: me.id, sub: sub.toJSON() });
      paintNotifState();
      return true;
    } catch (e) { paintNotifState(); return false; }
  }
  var notifYes = document.getElementById('notif-yes');
  if (notifYes) notifYes.onclick = async function () {
    document.getElementById('notif-sheet').hidden = true;
    try { localStorage.setItem('yn_notif_asked', '1'); } catch (e) {}
    var ok = await ensurePush(true);
    toast(ok ? t('notif_thanks') : t('notif_no_perm'), 2400);
  };
  var notifNo = document.getElementById('notif-no');
  if (notifNo) notifNo.onclick = function () {
    document.getElementById('notif-sheet').hidden = true;
    try { localStorage.setItem('yn_notif_asked', '1'); } catch (e) {}
  };
  var notifFix = document.getElementById('row-notif');
  if (notifFix) notifFix.addEventListener('click', function () { ensurePush(true); });

  function maybeAskNotifications() {
    try {
      if (!('Notification' in window)) return;
      if (Notification.permission !== 'default') { ensurePush(false); return; }
      if (localStorage.getItem('yn_notif_asked') === '1') return;
      setTimeout(function () { document.getElementById('notif-sheet').hidden = false; }, 2500);
    } catch (e) {}
  }

  function askNotify() {
    if (!('Notification' in window)) { toast(t('toast_notify_unsupported'), 2200); return; }
    if (Notification.permission === 'granted') { sendTestNote(); return; }
    if (Notification.permission === 'denied') { toast(t('toast_notify_denied'), 3200); return; }
    Notification.requestPermission().then(function (p) {
      if (p === 'granted') sendTestNote();
      else toast(t('toast_notify_no_perm'), 2400);
    });
  }
  function sendTestNote() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(function (reg) { if (reg.pushManager && !reg.pushManager.__tried) { reg.pushManager.__tried = 1; subscribePush(reg); } }).catch(function () {});
    }
    try {
      var n = new Notification('T_CHAT', { body: 'هاد إشعار تجريبي. إلا وصل، الإشعارات خدامة.', icon: 'icons/icon-192.png', tag: 'twajr-test' });
      n.onclick = function () { window.focus(); n.close(); };
      playTone();
      toast(t('toast_notify_test'), 2000);
    } catch (e) { toast(t('toast_notify_fail'), 2200); }
  }
  var tn = document.getElementById('row-testnotif');
  if (tn) tn.onclick = askNotify;
  if ('Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator && CFG.vapidPublic) {
    navigator.serviceWorker.ready.then(function (reg) {
      if (!reg.pushManager) return;
      reg.pushManager.getSubscription().then(function (sub) {
        if (!sub && CFG.vapidPublic) subscribePush(reg);
      }).catch(function () {});
    }).catch(function () {});
  }
  async function subscribePush(reg) {
    try {
      var sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlB64ToUint8(CFG.vapidPublic)
      });
      await sb.from('push_subs').upsert({ user_id: me.id, sub: sub.toJSON() });
    } catch (e) {}
  }
  function urlB64ToUint8(base64String) {
    var padding = '='.repeat((4 - base64String.length % 4) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(base64), arr = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
    return arr;
  }
  document.getElementById('row-notif').onclick = function () {
    var on = localStorage.getItem('yn_notif') !== '0';
    localStorage.setItem('yn_notif', on ? '0' : '1');
    document.getElementById('tgl-notif').classList.toggle('on', !on);
  };
  document.getElementById('row-theme').onclick = async function () {
    var cur = parseAbout(me.about).theme || localStorage.getItem('yn_theme') || 'dark';
    var next = (cur === 'light') ? 'dark' : 'light';
    applyTheme(next);
    await saveAbout({ theme: next });
  };
  var soundKind = 'ring';
  function openSoundSheet(kind) {
    soundKind = kind;
    var ttl = document.getElementById('sound-title');
    if (ttl) ttl.textContent = t(kind === 'ring' ? 'row_ring' : 'row_tone');
    var ab = parseAbout(me.about);
    var cur = kind === 'ring' ? (ab.ring || 'ring-01') : (ab.tone || 'tone-01');
    var list = soundList(kind);
    var box = document.getElementById('sound-list');
    box.innerHTML = '';
    list.forEach(function (s) {
      var row = document.createElement('div');
      row.className = 'srow snd' + (s.id === cur ? ' sel' : '');
      row.innerHTML = '<button class="pp" aria-label="play">▶</button>' +
        '<span class="slabel2">' + esc(s[LANG] || s.ar) + '</span>' +
        (s.id === cur ? '<span class="chk">✓</span>' : '');
      row.querySelector('.pp').onclick = function (ev) { ev.stopPropagation(); previewSound(kind, s.id); };
      row.onclick = async function () {
        var patch = {};
        if (kind === 'ring') patch.ring = s.id; else patch.tone = s.id;
        await saveAbout(patch);
        applySounds(parseAbout(me.about));
        fillSettings();
        document.getElementById('sound-sheet').hidden = true;
      };
      box.appendChild(row);
    });
    document.getElementById('sound-sheet').hidden = false;
  }
  document.getElementById('row-ring').onclick = function () { openSoundSheet('ring'); };
  document.getElementById('row-tone').onclick = function () { openSoundSheet('tone'); };
  document.getElementById('sound-close').onclick = function () { document.getElementById('sound-sheet').hidden = true; };
  async function openAdmin() {
    var box = document.getElementById('admin-list');
    box.innerHTML = '<div class="shint">' + esc(t('admin_loading')) + '</div>';
    document.getElementById('admin-sheet').hidden = false;
    try {
      var r = await fetch(CFG.url + '/functions/v1/yn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + CFG.key, 'apikey': CFG.key },
        body: JSON.stringify({ action: 'pending_list', adminPhone: digits(me.phone) })
      });
      var d = await r.json();
      box.innerHTML = '';
      var list = (d && d.pending) || [];
      if (!list.length) { box.innerHTML = '<div class="shint">' + esc(t('admin_empty')) + '</div>'; return; }
      list.forEach(function (u) {
        var row = document.createElement('div');
        row.className = 'srow snd';
        row.innerHTML = '<span class="slabel2">' + esc(u.name || '') + '<br><small style="color:#8b9c94">' + esc(u.phone || '') + '</small></span>' +
          '<button class="pp" aria-label="approve">✓</button>';
        row.querySelector('.pp').onclick = async function (ev) {
          ev.stopPropagation();
          row.querySelector('.pp').textContent = '…';
          var rr = await fetch(CFG.url + '/functions/v1/yn', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + CFG.key, 'apikey': CFG.key },
            body: JSON.stringify({ action: 'approve', phone: u.phone, adminPhone: digits(me.phone) })
          });
          var dd = await rr.json();
          if (dd && dd.ok) {
            row.innerHTML = '<span class="slabel2">' + esc(u.name || '') + '<br><small style="color:#8b9c94">' + esc(t('admin_approved')) + '</small></span>' +
              '<span class="sval" style="font-size:16px;color:#2ee08a;direction:ltr">' + esc(dd.code || '') + '</span>';
          } else {
            row.querySelector('.pp').textContent = '✗';
          }
        };
        box.appendChild(row);
      });
    } catch (e) { box.innerHTML = '<div class="shint">' + esc(t('admin_fail')) + '</div>'; }
  }
  var rowAdmin = document.getElementById('row-admin');
  if (rowAdmin) rowAdmin.onclick = openAdmin;
  var adminClose = document.getElementById('admin-close');
  if (adminClose) adminClose.onclick = function () { document.getElementById('admin-sheet').hidden = true; };
  document.getElementById('row-lang').onclick = function () { document.getElementById('lang-sheet').hidden = false; };
  document.getElementById('lang-close').onclick = function () { document.getElementById('lang-sheet').hidden = true; };
  ['ar', 'fr', 'en'].forEach(function (code) {
    var el = document.getElementById('pick-' + code);
    if (!el) return;
    el.onclick = async function () {
      document.getElementById('lang-sheet').hidden = true;
      applyLang(code);
      await saveAbout({ lang: code });
      toast(t('lang_saved'), 1400);
    };
  });
  // ---------------- group call (mesh, up to 4) ----------------
  var ROOM_MAX = 4;
  var roomId = null, roomChan = null, roomStream = null, roomPcs = {}, roomNames = {}, roomCam = true, roomMic = true;
  var roomCands = {}, roomDebug = {}, roomWatch = null, roomNoVideoSince = {};
  try { window.roomDebug = roomDebug; } catch (e) {}

  function roomNorm(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); }
  function roomLink(id) { return location.origin + location.pathname + '#room=' + id; }

  function roomTile(uid, name) {
    var grid = document.getElementById('room-grid');
    var el = document.getElementById('tile-' + uid);
    if (el) return el;
    el = document.createElement('div');
    el.className = 'tile';
    el.id = 'tile-' + uid;
    el.innerHTML = '<video autoplay playsinline' + (uid === me.id ? ' muted' : '') + '></video><span class="tname">' + esc(name || '—') + '</span><span class="sigdot">•</span>';
    grid.appendChild(el);
    layoutRoom();
    return el;
  }
  function layoutRoom() {
    var grid = document.getElementById('room-grid');
    if (!grid) return;
    var n = grid.children.length;
    grid.className = 'room-grid' + (n === 2 ? ' n2' : n === 3 ? ' n3' : n >= 4 ? ' n4' : '');
  }
  function roomMsg(txt) { var el = document.getElementById('room-msg'); if (el) el.textContent = txt || ''; }

  async function roomMedia(withCam) {
    if (roomStream) return roomStream;
    var want = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: withCam ? { facingMode: 'user', width: { ideal: 320, max: 640 }, height: { ideal: 240, max: 480 }, frameRate: { ideal: 15, max: 24 } } : false };
    try { roomStream = await navigator.mediaDevices.getUserMedia(want); }
    catch (e) {
      try { roomStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); roomCam = false; }
      catch (e2) { throw e2; }
    }
    return roomStream;
  }

  function roomPeer(uid) {
    if (roomPcs[uid]) return roomPcs[uid];
    var pc2 = new RTCPeerConnection(ICE);
    roomPcs[uid] = pc2;
    roomStream.getTracks().forEach(function (tr) { pc2.addTrack(tr, roomStream); });
    applySendCaps(pc2);
    pc2.onicecandidate = function (e) {
      if (e.candidate) roomSend({ t: 'cand', to: uid, c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate });
    };
    pc2.ontrack = function (e) {
      var st = e.streams && e.streams[0];
      if (!st) return;
      var el = roomTile(uid, roomNames[uid] || '—');
      var v = el.querySelector('video');
      if (v.srcObject !== st) v.srcObject = st;
      v.play().catch(function () {});
    };
    pc2.oniceconnectionstatechange = function () {
      var d = roomDebug[uid] || (roomDebug[uid] = {});
      d.ice = pc2.iceConnectionState; d.iceAt = Date.now();
    };
    pc2.onconnectionstatechange = function () {
      var d0 = roomDebug[uid] || (roomDebug[uid] = {});
      d0.conn = pc2.connectionState; d0.connAt = Date.now();
      var tile = document.getElementById('tile-' + uid);
      if (pc2.connectionState === 'connected') {
        roomMsg('');
        if (tile) tile.classList.remove('weak', 'dropped');
        peerTries[uid] = 0;
      } else if (pc2.connectionState === 'disconnected') {
        if (tile) tile.classList.add('weak');
        // give it a few seconds, then try to rebuild instead of dropping the tile
        setTimeout(function () {
          if (roomPcs[uid] !== pc2) return;
          if (pc2.connectionState === 'disconnected' || pc2.connectionState === 'failed') roomRepair(uid);
        }, 3000);
      } else if (pc2.connectionState === 'failed') {
        roomRepair(uid);
      }
    };
    return pc2;
  }

  var peerTries = {};
  var VIDEO_TIER = 300000; // bits/s per peer, lowered further when the link is bad
  function applySendCaps(pc2) {
    try {
      pc2.getSenders().forEach(function (sd) {
        if (!sd.track) return;
        var params = sd.getParameters ? sd.getParameters() : null;
        if (!params || !params.encodings || !params.encodings.length) return;
        if (sd.track.kind === 'video') {
          params.encodings[0].maxBitrate = VIDEO_TIER;
          params.encodings[0].scaleResolutionDownBy = 1; // full capture size, the bitrate cap does the saving
          params.degradationPreference = 'balanced';
        } else {
          params.encodings[0].maxBitrate = 40000; // keep voice safe
          params.encodings[0].priority = 'high';
          params.degradationPreference = 'maintain-framerate';
        }
        try { sd.setParameters(params); } catch (e) {}
      });
    } catch (e) {}
  }
  function setVideoTier(bps) {
    VIDEO_TIER = bps;
    Object.keys(roomPcs).forEach(function (uid) { applySendCaps(roomPcs[uid]); });
  }
  async function roomFlushCands(uid) {
    var pc2 = roomPcs[uid];
    var q = roomCands[uid];
    if (!pc2 || !q || !q.length) return;
    roomCands[uid] = [];
    for (var i = 0; i < q.length; i++) { try { await pc2.addIceCandidate(q[i]); } catch (e) {} }
  }
  async function roomRepair(uid) {
    var pc2 = roomPcs[uid];
    if (!pc2) return;
    peerTries[uid] = (peerTries[uid] || 0) + 1;
    var tile = document.getElementById('tile-' + uid);
    if (tile) tile.classList.add('weak');
    if (peerTries[uid] > 5) {
      if (tile) tile.classList.add('dropped');
      roomMsg(t('grp_weak'));
      return;
    }
    if (peerTries[uid] >= 2) {
      // second attempt and later: throw the connection away and start a fresh one
      try { pc2.close(); } catch (e) {}
      delete roomPcs[uid];
      delete roomCands[uid];
      if (me.id < uid) { try { await roomOffer(uid, true); } catch (e) {} }
      else { roomSend({ t: 'need', to: uid }); }
      return;
    }
    try { if (me.id < uid) await roomOffer(uid, true); } catch (e) {}
  }
  function startRoomWatch() {
    if (roomWatch) clearInterval(roomWatch);
    roomNoVideoSince = {};
    roomWatch = setInterval(function () {
      if (!roomId) return;
      Object.keys(roomPcs).forEach(function (uid) {
        var pc2 = roomPcs[uid];
        var tile = document.getElementById('tile-' + uid);
        var v = tile ? tile.querySelector('video') : null;
        var d = roomDebug[uid] || (roomDebug[uid] = {});
        d.ice = pc2.iceConnectionState; d.conn = pc2.connectionState; d.w = v ? v.videoWidth : 0; d.at = Date.now();
        if (v && v.videoWidth > 0) { roomNoVideoSince[uid] = 0; return; }
        if (!roomNoVideoSince[uid]) roomNoVideoSince[uid] = Date.now();
        if (Date.now() - roomNoVideoSince[uid] > 5000) { roomNoVideoSince[uid] = Date.now(); roomRepair(uid); }
      });
    }, 2000);
  }
  function stopRoomWatch() { if (roomWatch) { clearInterval(roomWatch); roomWatch = null; } }
  var statsInt = null;
  function startRoomStats() {
    if (statsInt) clearInterval(statsInt);
    statsInt = setInterval(async function () {
      if (!roomId) return;
      var worstLoss = 0;
      for (var uid of Object.keys(roomPcs)) {
        var pc2 = roomPcs[uid];
        if (!pc2 || !pc2.getStats) continue;
        try {
          var st = await pc2.getStats();
          var loss = 0, jitter = 0;
          st.forEach(function (r) {
            if (r.type === 'inbound-rtp' && (r.kind === 'video' || r.kind === 'audio')) {
              if (typeof r.packetsLost === 'number' && typeof r.packetsReceived === 'number') {
                var tot = r.packetsLost + r.packetsReceived;
                if (tot > 0) loss = Math.max(loss, (r.packetsLost / tot) * 100);
              }
              if (typeof r.jitter === 'number') jitter = Math.max(jitter, r.jitter);
            }
          });
          worstLoss = Math.max(worstLoss, loss);
          var tile = document.getElementById('tile-' + uid);
          if (tile) {
            var bad = loss > 6 || jitter > 0.08 || pc2.connectionState !== 'connected';
            tile.classList.toggle('weak', bad);
            var dot = tile.querySelector('.sigdot');
            if (dot) dot.textContent = bad ? '⚠' : '•';
          }
        } catch (e) {}
      }
      // adaptive: fewer bits when the room is struggling, more when it is clean
      if (worstLoss > 8) setVideoTier(180000);
      else if (worstLoss < 1.5 && VIDEO_TIER < 300000) setVideoTier(300000);
    }, 4000);
  }
  function stopRoomStats() { if (statsInt) { clearInterval(statsInt); statsInt = null; } }

  function roomSend(obj) {
    if (!roomChan) return;
    obj.from = me.id;
    roomChan.send({ type: 'broadcast', event: 'rsig', payload: obj });
  }

  async function roomOffer(uid, iceRestart) {
    var pc2 = roomPeer(uid);
    var offer = await pc2.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true, iceRestart: !!iceRestart });
    await pc2.setLocalDescription(offer);
    roomSend({ t: 'offer', to: uid, sdp: pc2.localDescription });
  }

  async function roomOnSignal(p) {
    if (!p || !roomId || p.from === me.id) return;
    if (p.to && p.to !== me.id) return;
    try {
      if (p.t === 'offer') {
        var pc2 = roomPeer(p.from);
        await pc2.setRemoteDescription(new RTCSessionDescription(p.sdp));
        await roomFlushCands(p.from);
        var ans = await pc2.createAnswer();
        await pc2.setLocalDescription(ans);
        roomSend({ t: 'answer', to: p.from, sdp: pc2.localDescription });
      } else if (p.t === 'answer') {
        var pc3 = roomPcs[p.from];
        if (pc3 && pc3.signalingState !== 'stable') await pc3.setRemoteDescription(new RTCSessionDescription(p.sdp));
        await roomFlushCands(p.from);
      } else if (p.t === 'cand') {
        var pc4 = roomPcs[p.from];
        if (pc4 && pc4.remoteDescription && pc4.remoteDescription.type) { try { await pc4.addIceCandidate(p.c); } catch (e) {} }
        else { (roomCands[p.from] = roomCands[p.from] || []).push(p.c); }
      } else if (p.t === 'need') {
        // the other side gave up on this leg: rebuild our end and re-offer if we are the offerer
        if (roomPcs[p.from]) { try { roomPcs[p.from].close(); } catch (e) {} delete roomPcs[p.from]; }
        delete roomCands[p.from];
        if (me.id < p.from) { try { await roomOffer(p.from, true); } catch (e) {} }
      } else if (p.t === 'bye') {
        roomDrop(p.from);
      }
    } catch (e) {}
  }

  function roomDrop(uid) {
    if (roomPcs[uid]) { try { roomPcs[uid].close(); } catch (e) {} delete roomPcs[uid]; }
    var el = document.getElementById('tile-' + uid);
    if (el) el.remove();
    layoutRoom();
  }

  function roomSyncMembers() {
    if (!roomChan) return;
    var st = roomChan.presenceState ? roomChan.presenceState() : {};
    var seen = {};
    Object.keys(st).forEach(function (k) {
      (st[k] || []).forEach(function (p2) {
        if (!p2 || !p2.uid) return;
        seen[p2.uid] = p2.name || '—';
      });
    });
    roomNames = seen;
    var ids = Object.keys(seen);
    var others = ids.filter(function (x) { return x !== me.id; });
    if (ids.length > ROOM_MAX) { roomMsg(t('grp_full')); }
    others.forEach(function (uid) {
      var el = roomTile(uid, seen[uid]);
      var nm = el.querySelector('.tname');
      if (nm && seen[uid] && nm.textContent !== seen[uid]) nm.textContent = seen[uid];
      if (roomStream && !roomPcs[uid] && me.id < uid) roomOffer(uid);
    });
    Object.keys(roomPcs).forEach(function (uid) { if (!seen[uid]) roomDrop(uid); });
    layoutRoom();
  }

  async function openRoom(id) {
    if (!me) return;
    id = roomNorm(id);
    if (!id) return;
    roomId = id;
    roomMsg('');
    var box = document.getElementById('room');
    box.hidden = false;
    document.getElementById('room-code').textContent = id;
    document.getElementById('room-grid').innerHTML = '';
    try { await roomMedia(roomCam); }
    catch (e) { box.hidden = true; roomId = null; toast(t('toast_mic_perm')); return; }
    var mine = roomTile(me.id, me.name);
    var mv = mine.querySelector('video');
    mv.srcObject = roomStream;
    mv.play().catch(function () {});
    if (roomChan) { try { sb.removeChannel(roomChan); } catch (e) {} roomChan = null; }
    roomChan = sb.channel('room-' + id, { config: { broadcast: { self: false }, presence: { key: me.id } } });
    roomChan.on('broadcast', { event: 'rsig' }, function (m) { roomOnSignal(m.payload); });
    roomChan.on('presence', { event: 'sync' }, function () { roomSyncMembers(); });
    roomChan.on('presence', { event: 'leave' }, function () { setTimeout(roomSyncMembers, 300); });
    roomChan.subscribe(function (st) {
      if (st === 'SUBSCRIBED') {
        try { roomChan.track({ uid: me.id, name: me.name }); } catch (e) {}
        roomSyncMembers();
      }
    });
    roomMic = true; roomCam = roomStream.getVideoTracks().length > 0;
    paintRoomBtns();
    setVideoTier(300000);
    startRoomStats();
    startRoomWatch();
    if (history.replaceState) history.replaceState(null, '', location.pathname + '#room=' + id);
  }

  function paintRoomBtns() {
    var m = document.getElementById('room-mic'), c = document.getElementById('room-cam');
    if (m) m.classList.toggle('off', !roomMic);
    if (c) c.classList.toggle('off', !roomCam);
  }

  function leaveRoom(silent) {
    if (roomChan) {
      try { roomSend({ t: 'bye' }); } catch (e) {}
      try { sb.removeChannel(roomChan); } catch (e) {}
      roomChan = null;
    }
    Object.keys(roomPcs).forEach(function (k) { roomDrop(k); });
    if (roomStream) { roomStream.getTracks().forEach(function (tr) { tr.stop(); }); roomStream = null; }
    var box = document.getElementById('room');
    if (box) box.hidden = true;
    var grid = document.getElementById('room-grid');
    if (grid) grid.innerHTML = '';
    roomId = null;
    stopRoomStats();
    stopRoomWatch();
    roomCands = {};
    if (history.replaceState) history.replaceState(null, '', location.pathname);
    if (!silent) toast(t('grp_left'), 1400);
  }

  var grpNew = document.getElementById('grp-new');
  if (grpNew) grpNew.onclick = function () {
    var id = '';
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var rnd = crypto.getRandomValues(new Uint8Array(6));
    for (var i = 0; i < 6; i++) id += abc[rnd[i] % 32];
    openRoom(id);
  };
  var grpJoin = document.getElementById('grp-join');
  if (grpJoin) grpJoin.onclick = function () {
    document.getElementById('grp-msg').textContent = '';
    document.getElementById('grp-code').value = '';
    document.getElementById('grp-sheet').hidden = false;
  };
  var grpClose = document.getElementById('grp-close');
  if (grpClose) grpClose.onclick = function () { document.getElementById('grp-sheet').hidden = true; };
  var grpGo = document.getElementById('grp-go');
  if (grpGo) grpGo.onclick = function () {
    var code = roomNorm(document.getElementById('grp-code').value);
    if (code.length < 4) { document.getElementById('grp-msg').textContent = t('grp_bad_code'); return; }
    document.getElementById('grp-sheet').hidden = true;
    openRoom(code);
  };
  var roomShare = document.getElementById('room-share');
  if (roomShare) roomShare.onclick = async function () {
    var link = roomLink(roomId);
    var text = 'دخل معايا فمكالمة جماعية فـ T_CHAT: ' + link;
    try {
      if (navigator.share) await navigator.share({ text: text });
      else { await navigator.clipboard.writeText(text); toast(t('toast_invite_copied'), 1400); }
    } catch (e) {}
  };
  var roomLeave = document.getElementById('room-leave');
  if (roomLeave) roomLeave.onclick = function () { leaveRoom(false); };
  var roomMicBtn = document.getElementById('room-mic');
  if (roomMicBtn) roomMicBtn.onclick = function () {
    if (!roomStream) return;
    roomMic = !roomMic;
    roomStream.getAudioTracks().forEach(function (tr) { tr.enabled = roomMic; });
    paintRoomBtns();
  };
  var roomCamBtn = document.getElementById('room-cam');
  if (roomCamBtn) roomCamBtn.onclick = async function () {
    if (!roomStream) return;
    var vids = roomStream.getVideoTracks();
    if (vids.length) {
      vids.forEach(function (tr) { tr.enabled = !roomCam; });
      roomCam = !roomCam;
      paintRoomBtns();
      return;
    }
    try {
      var ns = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      var nt = ns.getVideoTracks()[0];
      roomStream.addTrack(nt);
      Object.keys(roomPcs).forEach(function (uid) {
        var sender = roomPcs[uid].getSenders().filter(function (sd) { return sd.track && sd.track.kind === 'video'; })[0];
        if (sender) sender.replaceTrack(nt); else roomPcs[uid].addTrack(nt, roomStream);
      });
      var mine = document.getElementById('tile-' + me.id);
      if (mine) { var mv = mine.querySelector('video'); mv.srcObject = roomStream; mv.play().catch(function () {}); }
      roomCam = true;
      paintRoomBtns();
    } catch (e) { toast(t('toast_cam_perm')); }
  };
  var roomFlipBtn = document.getElementById('room-flip');
  if (roomFlipBtn) roomFlipBtn.onclick = async function () {
    if (!roomStream) return;
    var cur = roomStream.getVideoTracks()[0];
    if (!cur) return;
    var s2 = cur.getSettings ? cur.getSettings() : {};
    var next = s2.facingMode === 'environment' ? 'user' : 'environment';
    try {
      var ns = await navigator.mediaDevices.getUserMedia({ video: { facingMode: next } });
      var nt = ns.getVideoTracks()[0];
      Object.keys(roomPcs).forEach(function (uid) {
        var sender = roomPcs[uid].getSenders().filter(function (sd) { return sd.track && sd.track.kind === 'video'; })[0];
        if (sender) sender.replaceTrack(nt);
      });
      roomStream.removeTrack(cur); cur.stop(); roomStream.addTrack(nt);
      var mine = document.getElementById('tile-' + me.id);
      if (mine) { var mv = mine.querySelector('video'); mv.srcObject = roomStream; mv.play().catch(function () {}); }
    } catch (e) {}
  };
  window.addEventListener('hashchange', function () {
    var m = /#room=([A-Za-z0-9]+)/.exec(location.hash || '');
    if (m && me && roomNorm(m[1]) !== roomId) openRoom(m[1]);
    if (!m && roomId) leaveRoom(true);
  });

  // ---------------- in-app update ----------------
  var updateReady = false;
  function apkVersion() {
    try {
      if (window.TwajrApp && typeof window.TwajrApp.versionCode === 'function') return parseInt(window.TwajrApp.versionCode(), 10) || 0;
      return parseInt(window.TCHAT_APK_VERSION || (window.TCHAT_APK && window.TCHAT_APK.version) || 0, 10) || 0;
    } catch (e) { return 0; }
  }
  function hasApkBridge() {
    return !!(window.TwajrApp && typeof window.TwajrApp.installApk === 'function');
  }
  function setUpdateVal(txt, hot) {
    var el = document.getElementById('val-update');
    if (!el) return;
    el.textContent = txt;
    el.style.color = hot ? '#ef5b46' : '#17b978';
  }
  async function checkUpdate(silent) {
    if (!silent) setUpdateVal(t('update_applying'), false);
    var j = null;
    try {
      var r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      j = await r.json();
    } catch (e) {
      if (!silent) { setUpdateVal(t('update_fail'), true); toast(t('update_fail'), 1600); }
      return false;
    }
    var remote = parseInt(j.web || 0, 10) || 0;
    try {
      var ih = await fetch('index.html?t=' + Date.now(), { cache: 'no-store' });
      var it = await ih.text();
      var mm = /app\.js\?v=(\d+)/.exec(it);
      if (mm) remote = Math.max(remote, parseInt(mm[1], 10) || 0);
    } catch (e) {}
    var apkRemote = parseInt(j.apk || 0, 10) || 0;
    var apkHere = apkVersion();
    if (apkRemote > apkHere && j.apkUrl && hasApkBridge()) {
      updateReady = true;
      if (silent) {
        // never start an install without a tap; just make the row shout
        setUpdateVal(t('update_ready'), true);
        return true;
      }
      setUpdateVal(t('update_applying'), true);
      try {
        var ir = window.TwajrApp.installApk(j.apkUrl);
        if (ir && typeof ir.then === 'function') ir = await ir;
        if (ir && ir.ok === false) {
          var msg = (ir.error === 'need_install_permission') ? t('apk_perm') : t('update_fail');
          setUpdateVal(msg, true);
          toast(msg, 4200);
          return true;
        }
        toast(t('update_apk'), 3000);
      } catch (e) { toast(t('update_fail'), 2400); }
      return true;
    }
    if (remote > APP_V) {
      updateReady = true;
      setUpdateVal(t('update_applying'), true);
      if (silent) { toast(t('update_ready'), 2600); return true; }
      try {
        var keys = await caches.keys();
        await Promise.all(keys.map(function (k) { return caches.delete(k); }));
      } catch (e) {}
      try {
        var regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(function (x) { return x.unregister(); }));
      } catch (e) {}
      setUpdateVal(t('update_applying'), false);
      setTimeout(function () { location.replace(location.pathname + '?u=' + Date.now()); }, 500);
      return true;
    }
    updateReady = false;
    setUpdateVal('', false);
    if (!silent) toast(t('update_latest'), 1600);
    return false;
  }
  function fillUpdateRow() {
    var el = document.getElementById('val-update');
    if (!el) return;
    el.textContent = updateReady ? t('update_ready') : '';
    el.style.color = updateReady ? '#ef5b46' : '#8b9c94';
  }
  var rowUpdate = document.getElementById('row-update');
  if (rowUpdate) rowUpdate.onclick = function () { checkUpdate(false); };

  // ---------------- show / hide password ----------------
  (function () {
    var ids = ['li-pass', 'su-pass', 'fg-pass', 'ps-1', 'ps-2'];
    var EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    var EYEOFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 20L20 4"/></svg>';
    ids.forEach(function (id) {
      var inp = document.getElementById(id);
      if (!inp) return;
      var box = inp.parentNode;
      if (box && box.classList) box.classList.add('pwbox');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'eye';
      b.setAttribute('aria-label', 'show password');
      b.innerHTML = EYE;
      b.onclick = function (ev) {
        ev.preventDefault();
        var show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        b.innerHTML = show ? EYEOFF : EYE;
        try { inp.focus(); } catch (e) {}
      };
      inp.addEventListener('blur', function () {
        if (inp.type !== 'password') {
          inp.type = 'password';
          b.innerHTML = EYE;
        }
      });
      if (box && box.appendChild) box.appendChild(b);
    });
  })();

  // ---------------- recovery code ----------------
  function normCode(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  async function sha256hex(str) {
    var buf = new TextEncoder().encode(str);
    var dig = await crypto.subtle.digest('SHA-256', buf);
    return Array.prototype.map.call(new Uint8Array(dig), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function genCode() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var rnd = crypto.getRandomValues(new Uint8Array(10));
    var out = '';
    for (var i = 0; i < 10; i++) out += abc[rnd[i] % 32];
    return out.slice(0, 5) + '-' + out.slice(5);
  }
  function showCodeSheet(code) {
    var el = document.getElementById('code-val');
    if (el) el.textContent = code;
    var sh = document.getElementById('code-sheet');
    if (sh) sh.hidden = false;
  }
  async function issueRecoveryCode(silent) {
    var code = genCode();
    var ok = await saveAbout({ recovery: await sha256hex(normCode(code)) });
    if (!ok) { if (!silent) toast(t('code_fail'), 1800); return null; }
    showCodeSheet(code);
    return code;
  }
  var rowPass = document.getElementById('row-pass');
  if (rowPass) rowPass.onclick = function () {
    document.getElementById('ps-msg').textContent = '';
    document.getElementById('ps-1').value = '';
    document.getElementById('ps-2').value = '';
    document.getElementById('pass-sheet').hidden = false;
  };
  var psClose = document.getElementById('ps-close');
  if (psClose) psClose.onclick = function () { document.getElementById('pass-sheet').hidden = true; };
  var psGo = document.getElementById('ps-go');
  if (psGo) psGo.onclick = async function () {
    var a = document.getElementById('ps-1').value;
    var b2 = document.getElementById('ps-2').value;
    var msg = document.getElementById('ps-msg');
    msg.style.color = '#ef5b46';
    if (a.length < 6) { msg.textContent = t('forgot_short_pass'); return; }
    if (a !== b2) { msg.textContent = t('pass_mismatch'); return; }
    msg.style.color = '#8b9c94';
    msg.textContent = '…';
    var done = false, errTxt = '';
    try {
      var u = await sb.auth.updateUser({ password: a });
      if (u && !u.error) done = true;
      else if (u && u.error) errTxt = u.error.message || 'error';
    } catch (e) { errTxt = (e && e.message) || 'exception'; }
    if (!done) {
      var r = await edge({ action: 'change_pw', pass: a });
      if (r && r.ok) done = true;
      else if (!errTxt) errTxt = (r && r.error) ? r.error : 'no answer';
    }
    if (done) {
      msg.style.color = '#17b978';
      msg.textContent = t('pass_ok');
      toast(t('pass_ok'), 1800);
      setTimeout(function () { document.getElementById('pass-sheet').hidden = true; }, 1500);
    } else {
      msg.style.color = '#ef5b46';
      msg.textContent = t('forgot_fail') + ' (' + String(errTxt).slice(0, 90) + ')';
      toast(t('forgot_fail'), 2400);
    }
  };

  var rowCode = document.getElementById('row-code');
  if (rowCode) rowCode.onclick = function () { issueRecoveryCode(false); };
  var codeCopy = document.getElementById('code-copy');
  if (codeCopy) codeCopy.onclick = function () {
    var v = document.getElementById('code-val').textContent || '';
    try {
      navigator.clipboard.writeText(v);
      toast(t('code_copied'), 1400);
    } catch (e) {}
  };
  var codeClose = document.getElementById('code-close');
  if (codeClose) codeClose.onclick = function () { document.getElementById('code-sheet').hidden = true; };

  var forgotLink = document.getElementById('forgot-link');
  if (forgotLink) forgotLink.onclick = function () {
    document.getElementById('forgot-sheet').hidden = false;
    document.getElementById('fg-msg').textContent = '';
  };
  var fgClose = document.getElementById('fg-close');
  if (fgClose) fgClose.onclick = function () { document.getElementById('forgot-sheet').hidden = true; };
  var fgGo = document.getElementById('fg-go');
  if (fgGo) fgGo.onclick = async function () {
    var ph = digits(document.getElementById('fg-phone').value);
    var code = normCode(document.getElementById('fg-code').value);
    var np = document.getElementById('fg-pass').value;
    var msg = document.getElementById('fg-msg');
    msg.style.color = '#ef5b46';
    if (ph.length < 8) { msg.textContent = t('toast_phone_bad'); return; }
    if (code.length < 8) { msg.textContent = t('forgot_bad_code'); return; }
    if (np.length < 6) { msg.textContent = t('forgot_short_pass'); return; }
    msg.textContent = '…';
    var r = await edge({ action: 'set_pw', phone: ph, code: code, pass: np });
    if (r && r.ok) {
      msg.style.color = '#17b978';
      msg.textContent = t('forgot_ok');
      document.getElementById('li-phone').value = ph;
      document.getElementById('li-pass').value = '';
      setTimeout(function () { document.getElementById('forgot-sheet').hidden = true; }, 1600);
    } else {
      msg.textContent = (r && r.error === 'badcode') ? t('forgot_bad_code') : t('forgot_fail');
    }
  };

  function privPrefs() {
    var a = parseAbout(me && me.about);
    return { who: a.priv_who === 'me' ? 'me' : 'contacts', ticks: a.priv_ticks === 0 ? 0 : 1, lastseen: a.priv_lastseen === 0 ? 0 : 1 };
  }
  function fillPrivacy() {
    var pv = privPrefs();
    var w = document.getElementById('priv-who-val');
    var tk = document.getElementById('priv-ticks-val');
    var ls = document.getElementById('priv-lastseen-val');
    if (w) w.textContent = pv.who === 'me' ? t('privacy_who_me') : t('privacy_who_contacts');
    if (tk) tk.textContent = pv.ticks ? t('privacy_on') : t('privacy_off');
    if (ls) ls.textContent = pv.lastseen ? t('privacy_on') : t('privacy_off');
  }
  document.getElementById('row-privacy').onclick = function () {
    fillPrivacy();
    document.getElementById('privacy-sheet').hidden = false;
  };
  document.getElementById('privacy-close').onclick = function () { document.getElementById('privacy-sheet').hidden = true; };
  (function () {
    var who = document.getElementById('priv-who');
    var tk = document.getElementById('priv-ticks');
    var ls = document.getElementById('priv-lastseen');
    if (who) who.onclick = async function () {
      var next = privPrefs().who === 'me' ? 'contacts' : 'me';
      await saveAbout({ priv_who: next });
      fillPrivacy();
      toast(next === 'me' ? t('privacy_who_me') : t('privacy_who_contacts'), 1200);
    };
    if (tk) tk.onclick = async function () {
      var next = privPrefs().ticks ? 0 : 1;
      await saveAbout({ priv_ticks: next });
      fillPrivacy();
      toast(next ? t('privacy_on') : t('privacy_off'), 1200);
    };
    if (ls) ls.onclick = async function () {
      var next = privPrefs().lastseen ? 0 : 1;
      await saveAbout({ priv_lastseen: next });
      fillPrivacy();
      toast(next ? t('privacy_on') : t('privacy_off'), 1200);
    };
  })();
  document.getElementById('row-help').onclick = function () { document.getElementById('help-sheet').hidden = false; };
  document.getElementById('help-close').onclick = function () { document.getElementById('help-sheet').hidden = true; };
  document.getElementById('row-invite').onclick = async function () {
    var link = location.origin + location.pathname + '?invite=' + (me.invite || '');
    var text = 'حل هاد الرابط وسجل فـ Twajr، وكتب هاد الكود: ' + me.invite + '\n' + link;
    try {
      if (navigator.share) await navigator.share({ text: text });
      else { await navigator.clipboard.writeText(text); toast(t('toast_invite_copied')); }
    } catch (e) { toast(t('toast_share_fail')); }
  };
  document.getElementById('row-logout').onclick = async function () {
    try { await sb.auth.signOut(); } catch (e) {}
    try { localStorage.clear(); } catch (e) {}
    location.replace(location.pathname + '?out=' + Date.now());
  };
  document.getElementById('avatar-file').onchange = async function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f || !me) return;
    toast('كنصيفط الصورة…', 8000);
    try {
      var blob = await compress(f, 720);
      var path = me.id + '/avatar-' + Date.now() + '.jpg';
      var up = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
      if (up.error) { toast(t('toast_photo_fail')); return; }
      var okAv = await saveAbout({ av: path });
      if (!okAv) { toast(t('toast_save_fail')); return; }
      paintProfile(); renderStoryBar(); renderStatusPage(); renderContacts();
      toast(t('toast_saved'), 1400);
    } catch (err) { toast(t('toast_photo_fail')); }
  };

  // ---------------- chat ----------------
  async function openChat(c) {
    peer = { id: c.id, name: c.name };
    $('#screen-contacts').hidden = true;
    $('#screen-chat').hidden = false;
    $('#chat-name').textContent = c.name;
    updatePeerStatus();
    var hd = document.querySelector('#screen-chat header');
    var oldAv = hd.querySelector('.chat-av');
    if (oldAv) oldAv.remove();
    if (c.about && avOf(c.about)) {
      var avDiv = document.createElement('div');
      avDiv.className = 'avatar-s chat-av';
      avDiv.style.width = '34px'; avDiv.style.height = '34px'; avDiv.style.flexBasis = '34px';
      avDiv.style.fontSize = '14px';
      avDiv.innerHTML = '<img data-av="' + esc(avOf(c.about)) + '" alt="">';
      hd.insertBefore(avDiv, hd.firstChild);
      hydrateAvatars(avDiv);
    }
    seen = {};
    var cached = cacheGet(threadKey(peer.id));
    paintedIds = '';
    if (cached && cached.length) {
      try { renderThreadList(cached); scrollBottom(); paintedIds = cached.map(function (m) { return m.id; }).join(','); } catch (e) {}
    }
    await loadMessages();
    markRead();
    ensureSignal();
  }
  $('#back-btn').onclick = function () {
    $('#screen-chat').hidden = true;
    $('#screen-contacts').hidden = false;
    peer = null;
    loadContacts();
    loadStories();
    if (tab === 'calls') renderCalls();
  };

  function pairKey() {
    return [me.id, peer.id].sort().join('_');
  }

  function cacheGet(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }
  function cacheSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  function threadKey(id) { return 'yn_th_' + id; }

  var threadAll = [], threadShown = 0;
  var THREAD_STEP = 40;
  function renderThreadList(list, keepScroll) {
    var box = $('#msgs');
    threadAll = list || [];
    threadShown = Math.min(THREAD_STEP, threadAll.length);
    paintThread(keepScroll);
  }
  function paintThread(keepScroll) {
    var box = $('#msgs');
    var from = Math.max(0, threadAll.length - threadShown);
    var slice = threadAll.slice(from);
    box.innerHTML = '';
    seen = {};
    if (from > 0) {
      var more = document.createElement('button');
      more.className = 'link moremsgs';
      more.textContent = t('load_older');
      more.onclick = function () {
        threadShown = Math.min(threadAll.length, threadShown + THREAD_STEP);
        paintThread(true);
      };
      box.appendChild(more);
    }
    var lastDay = '';
    slice.forEach(function (m) {
      var d = dayLabel(m.created_at);
      if (d !== lastDay) { box.appendChild(dayEl(d)); lastDay = d; }
      box.appendChild(bubbleEl(m));
      seen[m.id] = true;
    });
    if (!keepScroll) scrollBottom();
  }

  async function loadMessages() {
    var box = $('#msgs');
    box.innerHTML = '';
    var r = await sb.from('messages')
      .select('id,sender,recipient,kind,body,photo_path,created_at,read_at')
      .or('and(sender.eq.' + me.id + ',recipient.eq.' + peer.id + '),and(sender.eq.' + peer.id + ',recipient.eq.' + me.id + ')')
      .order('created_at', { ascending: false })
      .limit(200);
    if (r.error) { toast(t('toast_load_fail')); return; }
    var list = (r.data || []).slice().reverse();
    if (!list.length) {
      box.innerHTML = '<div class="empty">مازال ما كاين حتى رسالة.<br>بدا بالسلام 👋</div>';
      cacheSet(threadKey(peer.id), []);
      return;
    }
    var freshIds = list.map(function (m) { return m.id; }).join(',');
    if (paintedIds && paintedIds === freshIds) {
      // already on screen from the cache; only refresh the read ticks
      cacheSet(threadKey(peer.id), list.slice(-120));
      scrollBottom();
      return;
    }
    renderThreadList(list);
    scrollBottom();
    paintedIds = freshIds;
    cacheSet(threadKey(peer.id), list.slice(-120));
  }

  function dayEl(text) {
    var el = document.createElement('div');
    el.className = 'day';
    el.textContent = text;
    return el;
  }

  function bubbleEl(m) {
    var row = document.createElement('div');
    row.className = 'row ' + (m.sender === me.id ? 'me' : 'you');
    row.dataset.id = m.id;
    var b = document.createElement('div');
    b.className = 'bubble';
    if (m.kind === 'voice' && m.photo_path) {
      var vp = parseVoice(m.body);
      var peaks = vp.peaks.length ? vp.peaks : fakePeaks(m.photo_path);
      if (peaks.length !== VBARS) {
        var res = [];
        for (var q = 0; q < VBARS; q++) res.push(peaks[Math.min(peaks.length - 1, Math.round(q * (peaks.length - 1) / (VBARS - 1)))] || 0.4);
        peaks = res;
      }
      var wrap = document.createElement('span');
      wrap.className = 'voice';
      var vb = document.createElement('button');
      vb.type = 'button'; vb.className = 'vbtn'; vb.textContent = '\u25B6';
      var wave = document.createElement('span');
      wave.className = 'vwave';
      wave.innerHTML = '<span class="vbase">' + barsHTML(peaks) + '</span>' +
                       '<span class="vfill"><span class="vfillin">' + barsHTML(peaks) + '</span></span>';
      var vd = document.createElement('span');
      vd.className = 'vdur';
      vd.textContent = fmtDur(vp.dur);
      var au = document.createElement('audio');
      au.preload = 'metadata'; au.style.display = 'none';
      var fill = wave.querySelector('.vfill');
      vb.onclick = function (ev) {
        ev.stopPropagation();
        if (au.paused) { au.play().catch(function () {}); vb.textContent = '\u275A\u275A'; }
        else { au.pause(); vb.textContent = '\u25B6'; }
      };
      au.ontimeupdate = function () {
        var d = au.duration;
        if (isFinite(d) && d > 0) fill.style.width = Math.min(100, au.currentTime / d * 100) + '%';
        if (isFinite(d) && d > 0) vd.textContent = fmtDur(Math.round(au.currentTime));
      };
      au.onended = function () { vb.textContent = '\u25B6'; fill.style.width = '0%'; vd.textContent = fmtDur(vp.dur); };
      au.onloadedmetadata = function () {
        if (isFinite(au.duration) && au.duration > 0 && !vp.dur) vd.textContent = fmtDur(Math.round(au.duration));
      };
      wrap.appendChild(vb); wrap.appendChild(wave); wrap.appendChild(vd); wrap.appendChild(au);
      b.appendChild(wrap);
      loadMedia(m.photo_path, au);
    }
    if (m.kind === 'photo' && m.photo_path) {
      var img = document.createElement('img');
      img.alt = 'صورة';
      img.loading = 'lazy';
      img.onclick = function () { window.open(img.src, '_blank'); };
      img.onload = function () { if (nearBottom()) scrollBottom(); };
      b.appendChild(img);
      loadMedia(m.photo_path, img);
    }
    if (m.body && m.kind !== 'voice') {
      var span = document.createElement('span');
      span.textContent = m.body;
      b.appendChild(span);
    }
    var t = document.createElement('span');
    t.className = 'time';
    t.textContent = hhmm(m.created_at);
    if (m.sender === me.id) {
      var tick = document.createElement('span');
      tick.className = 'tick' + (m.read_at ? ' read' : '');
      tick.textContent = m.read_at ? ' ✓✓' : ' ✓';
      t.appendChild(tick);
    }
    b.appendChild(t);
    row.appendChild(b);
    return row;
  }

  async function loadMedia(path, el) {
    if (signed[path]) { el.src = signed[path]; return; }
    photoQueue.push({ path: path, img: el });
    if (photoQueue.length === 1) flushMedia();
  }
  var flushing = false;
  async function flushMedia() {
    if (flushing) return;
    flushing = true;
    while (photoQueue.length) {
      var batch = photoQueue.splice(0, 20);
      var r = await sb.storage.from('photos').createSignedUrls(batch.map(function (x) { return x.path; }), 604800);
      if (r.data) {
        r.data.forEach(function (s) { if (s.signedUrl) signed[s.path] = s.signedUrl; });
        batch.forEach(function (x) { if (signed[x.path]) x.img.src = signed[x.path]; });
      }
    }
    flushing = false;
  }

  function nearBottom() {
    var b = $('#msgs');
    return b.scrollHeight - b.scrollTop - b.clientHeight < 240;
  }
  function scrollBottom() {
    var box = $('#msgs');
    requestAnimationFrame(function () { box.scrollTop = box.scrollHeight; });
  }

  function addMessage(m, incoming) {
    if (!m || seen[m.id]) return;
    if (!peer) return;
    var mine = m.sender === me.id, theirs = m.recipient === me.id;
    if (!mine && !theirs) return;
    if (mine && m.recipient !== peer.id) return;
    if (theirs && m.sender !== peer.id) return;
    var box = $('#msgs');
    var empty = box.querySelector('.empty');
    if (empty) empty.remove();
    var atBottom = nearBottom();
    var lastDay = box.querySelector('.day:last-of-type');
    var d = dayLabel(m.created_at);
    if (!lastDay || lastDay.textContent !== d) box.appendChild(dayEl(d));
    box.appendChild(bubbleEl(m));
    seen[m.id] = true;
    if (atBottom || !incoming) scrollBottom();
    if (incoming) { navigator.vibrate && navigator.vibrate(30); playTone(); markRead(); }
  }

  function subscribeMessages() {
    if (msgChan) return;
    msgChan = sb.channel('twajr-messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, function (p) {
        if (!p.new) return;
        if (peer) addMessage(p.new, true);
        else if (p.new.recipient === me.id) { loadContacts(); }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, function (p) {
        if (!p.new || p.new.sender !== me.id) return;
        var row = document.querySelector('.row[data-id="' + p.new.id + '"] .tick');
        if (row && p.new.read_at) { row.className = 'tick read'; row.textContent = ' ✓✓'; }
      })
      .subscribe();
  }

  var paintedIds = '';
  var marking = false;
  async function markRead() {
    if (marking || document.visibilityState !== 'visible' || !me || !peer) return;
    if (!privPrefs().ticks) return;
    marking = true;
    try {
      await sb.from('messages').update({ read_at: new Date().toISOString() })
        .is('read_at', null).eq('sender', peer.id).eq('recipient', me.id);
    } catch (e) {}
    marking = false;
  }

  var typingThrottle = 0;
  $('#text').addEventListener('input', function () {
    var now = Date.now();
    if (now - typingThrottle < 1800) return;
    typingThrottle = now;
    if (peer) send({ t: 'typing' });
  });

  $('#composer').onsubmit = async function (e) {
    e.preventDefault();
    var input = $('#text');
    var text = input.value.trim();
    if (!text || !peer) return;
    input.value = '';
    var tmpId = 'tmp-' + Date.now();
    var optimistic = { id: tmpId, sender: me.id, recipient: peer.id, kind: 'text', body: text, created_at: new Date().toISOString(), read_at: null };
    var box = $('#msgs');
    var el = bubbleEl(optimistic);
    el.classList.add('pending');
    box.appendChild(el);
    scrollBottom();
    var r = await sb.from('messages').insert({ sender: me.id, recipient: peer.id, kind: 'text', body: text })
      .select('id,sender,recipient,kind,body,photo_path,created_at,read_at').single();
    if (r.error) {
      el.classList.remove('pending');
      el.classList.add('failed');
      toast(t('toast_send_fail'));
      input.value = text;
      return;
    }
    el.classList.remove('pending');
    if (r.data && r.data.id) {
      el.dataset.id = r.data.id;
      seen[r.data.id] = true;
      var cached2 = cacheGet(threadKey(peer.id)) || [];
      cached2.push(r.data);
      cacheSet(threadKey(peer.id), cached2.slice(-120));
    }
  };

  // photos
  $('#photo-btn').onclick = function () { $('#file').click(); };
  $('#file').onchange = async function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f || !peer) return;
    toast(t('toast_photo_sending'), 6000);
    try {
      var blob = await compress(f);
      var path = me.id + '/' + Date.now() + '.jpg';
      var up = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
      if (up.error) { toast(t('toast_photo_fail')); return; }
      var r = await sb.from('messages').insert({ sender: me.id, recipient: peer.id, kind: 'photo', photo_path: path })
        .select('id,sender,recipient,kind,body,photo_path,created_at,read_at').single();
      if (r.error) { toast(t('toast_photo_fail')); return; }
      addMessage(r.data, false);
      toast(t('toast_photo_ok'), 1200);
    } catch (err) { toast(t('toast_photo_fail')); }
  };

  async function compress(file, maxPx) {
    var max = maxPx || 1600, bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { return file; }
    var w = bmp.width, h = bmp.height;
    var s = Math.min(1, max / Math.max(w, h));
    w = Math.round(w * s); h = Math.round(h * s);
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(bmp, 0, 0, w, h);
    return await new Promise(function (res) { c.toBlob(function (b) { res(b || file); }, 'image/jpeg', 0.82); });
  }

  // voice
  var rec = null, recChunks = [], recStart = 0, recTimer = null, recStream = null;
  async function startRecording() {
    if (!peer) return;
    try { recStream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { toast(t('toast_mic_perm')); return; }
    var mime = '';
    if (window.MediaRecorder && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) mime = 'audio/webm;codecs=opus';
    else if (window.MediaRecorder && MediaRecorder.isTypeSupported('audio/webm')) mime = 'audio/webm';
    try { rec = new MediaRecorder(recStream, mime ? { mimeType: mime } : undefined); }
    catch (e) { toast(t('toast_rec_fail')); recStream.getTracks().forEach(function (t) { t.stop(); }); return; }
    recChunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
    rec.start();
    recStart = Date.now();
    $('#mic-btn').classList.add('rec');
    var bar = document.createElement('div');
    bar.className = 'recbar'; bar.id = 'recbar';
    bar.textContent = t('recording', { t: '00:00' });
    document.body.appendChild(bar);
    recTimer = setInterval(function () {
      var s = Math.floor((Date.now() - recStart) / 1000);
      bar.textContent = t('recording', { t: fmtDur(s) });
      if (s >= 120) stopRecording(true);
    }, 500);
  }
  async function stopRecording(send) {
    if (!rec) return;
    var dur = Math.round((Date.now() - recStart) / 1000);
    clearInterval(recTimer); recTimer = null;
    $('#mic-btn').classList.remove('rec');
    var bar = document.getElementById('recbar');
    if (bar) bar.remove();
    var done = new Promise(function (res) { rec.onstop = res; });
    try { rec.stop(); } catch (e) {}
    await done;
    if (recStream) { recStream.getTracks().forEach(function (t) { t.stop(); }); recStream = null; }
    var blob = new Blob(recChunks, { type: rec.mimeType || 'audio/webm' });
    rec = null;
    if (!send || dur < 1 || !blob.size || !peer) return;
    toast(t('toast_voice_sending'), 8000);
    try {
      var path = me.id + '/voice-' + Date.now() + '.webm';
      var up = await sb.storage.from('photos').upload(path, blob, { contentType: blob.type || 'audio/webm' });
      if (up.error) { toast('ما تصيفطاتش'); return; }
      var pk = await analyzePeaks(blob, VBARS);
      var vbody = String(dur) + '|' + (pk ? pk.map(function (x) { return x.toFixed(2); }).join(',') : '');
      var r = await sb.from('messages').insert({ sender: me.id, recipient: peer.id, kind: 'voice', photo_path: path, body: vbody })
        .select('id,sender,recipient,kind,body,photo_path,created_at,read_at').single();
      if (r.error) { toast('ما تصيفطاتش'); return; }
      addMessage(r.data, false);
      toast(t('toast_photo_ok'), 1200);
    } catch (e) { toast('ما تصيفطاتش'); }
  }
  $('#mic-btn').onclick = function () { if (rec) stopRecording(true); else startRecording(); };

  // ---------------- calls ----------------
  var APP_V = 90;
  var ICE = CFG.ice || { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
  var callChan = null, callToken = null, signalReady = false, ensureBusy = false;
  var pc = null, localStream = null, pendingOffer = null, pendingCands = [];
  var remoteSet = false, isCaller = false, callState = 'idle', callStartTs = 0;
  var callStart = 0, timerInt = null, ringCtx = null, ringInt = null, retryInt = null, retryCount = 0;
  var wakeLock = null;
  var videoMode = false, camFront = true;

  function setDot(on) {
    var d = document.getElementById('sig');
    if (d) d.className = 'sig ' + (on ? 'on' : 'off');
  }

  async function ensureSignal(force) {
    if (ensureBusy) return;
    if (signalReady && !force) return;
    ensureBusy = true;
    try {
      if (callChan) { try { sb.removeChannel(callChan); } catch (e) {} callChan = null; signalReady = false; }
      callChan = sb.channel('twajr-signal', { config: { broadcast: { self: false } } });
      callChan.on('broadcast', { event: 'sig' }, function (msg) { onSignal(msg.payload); });
      var ok = await new Promise(function (res) {
        var done = false;
        var t = setTimeout(function () { if (!done) { done = true; res(false); } }, 9000);
        callChan.subscribe(function (status) {
          if (status === 'SUBSCRIBED') { if (!done) { done = true; clearTimeout(t); res(true); } }
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            if (!done) { done = true; clearTimeout(t); res(false); }
          }
        });
      });
      if (!ok) throw new Error('join failed');
      signalReady = true; setDot(true);
      try { callChan.track({ uid: me.id, at: Date.now() }); } catch (e) {}
      callChan.on('presence', { event: 'sync' }, function () { refreshPresence(); });
      if (peer) send({ t: 'hello' });
    } finally { ensureBusy = false; }
  }
  function refreshPresence() {
    var wasOnline = online;
    online = {};
    try {
      var st = (callChan && callChan.presenceState) ? callChan.presenceState() : {};
      Object.keys(st).forEach(function (k) {
        (st[k] || []).forEach(function (p) { if (p && p.uid) online[p.uid] = true; });
      });
    } catch (e) {}
    renderContacts();
    updatePeerStatus();
  }
  function fmtLastSeen(ts) {
    if (!ts) return '';
    var d = new Date(ts), n = new Date();
    var same = d.toDateString() === n.toDateString();
    var hh = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    if (same) return t('last_seen_today', { t: hh });
    if (d.toDateString() === new Date(n.getTime() - 86400000).toDateString()) return t('last_seen_yesterday', { t: hh });
    return t('last_seen', { t: d.toLocaleDateString(LANG === 'ar' ? 'ar' : LANG, { day: 'numeric', month: 'short' }) + ' ' + hh });
  }
  function updatePeerStatus() {
    if (!peer) return;
    var on = !!online[peer.id];
    var el = document.getElementById('sig');
    if (el) el.className = 'sig ' + (on ? 'on' : 'off');
    var st = document.getElementById('peer-status');
    if (!st) return;
    var ct = contacts.filter(function (c) { return c.id === peer.id; })[0];
    var ls = (ct && ct.last_seen) || lastSeen[peer.id];
    if (peerTyping && peerTyping > Date.now()) { st.textContent = t('typing'); st.classList.add('typing'); return; }
    st.classList.remove('typing');
    st.textContent = on ? t('online') : (ls ? fmtLastSeen(ls) : '');
  }
  var lastSeenSent = 0;
  function pingLastSeen() {
    if (!me) return;
    if (!privPrefs().lastseen) return;
    if (Date.now() - lastSeenSent < 60000) return;
    lastSeenSent = Date.now();
    saveAbout({ last_seen: Date.now() }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { pingLastSeen(); try { callChan && callChan.untrack(); } catch (e) {} }
    else { try { callChan && callChan.track({ uid: me.id, at: Date.now() }); } catch (e) {} }
  });
  window.addEventListener('pagehide', pingLastSeen);

  async function ensureSignalRetry() {
    for (var i = 0; i < 3; i++) {
      try { await ensureSignal(true); return true; }
      catch (e) { await new Promise(function (r) { setTimeout(r, 1200); }); }
    }
    setDot(false); return false;
  }
  var sigSent = 0, sigRecv = 0;
  function send(obj) {
    if (!callChan || !signalReady || !peer) return;
    sigSent++;
    obj.from = me.id;
    obj.to = peer.id;
    callChan.send({ type: 'broadcast', event: 'sig', payload: obj });
  }

  function edge(body) {
    var tok = CFG.key;
    var getTok = Promise.resolve();
    try {
      getTok = sb.auth.getSession().then(function (r) {
        if (r && r.data && r.data.session && r.data.session.access_token) tok = r.data.session.access_token;
      }).catch(function () {});
    } catch (e) {}
    return getTok.then(function () {
      return fetch(CFG.url + '/functions/v1/yn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok, 'apikey': CFG.key },
        body: JSON.stringify(body)
      }).then(function (r) { return r.json(); }).catch(function () { return {}; });
    });
  }

  function pushNotify(to, kind) {
    try {
      if (!CFG.url || !CFG.key || !to) return;
      fetch(CFG.url + '/functions/v1/yn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + CFG.key, 'apikey': CFG.key },
        body: JSON.stringify({ recipient: to, kind: kind || 'call', title: (me && me.name) || 'T_CHAT',
          text: kind === 'call' ? 'مكالمة داخلة' : 'رسالة جديدة' })
      }).catch(function () {});
    } catch (e) {}
  }

  function newPC() {
    var p = new RTCPeerConnection(ICE);
    p.onicecandidate = function (e) { if (e.candidate) send({ t: 'cand', c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    p.ontrack = function (e) {
      var st = e.streams && e.streams[0];
      if (!st) return;
      var rv = $('#remote-video');
      if (e.track.kind === 'video') {
        videoMode = true;
        $('#call').classList.add('video');
        if (rv.srcObject !== st) rv.srcObject = st;
        rv.play().catch(function () {});
        return;
      }
      if (videoMode) {
        if (rv.srcObject !== st) rv.srcObject = st;
        rv.play().catch(function () {});
      } else {
        var audio = $('#remote');
        if (audio.srcObject !== st) audio.srcObject = st;
        audio.play().catch(function () {});
      }
    };
    p.onconnectionstatechange = function () {
      if (p.connectionState === 'connected') { if (callState !== 'active') startActive(); }
      else if (p.connectionState === 'failed') callFailed();
      else if (p.connectionState === 'disconnected') setStatus('الاتصال ضعيف…');
    };
    return p;
  }
  async function getMic() {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  }
  async function getMedia(video) {
    if (!video) return await getMic();
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: { facingMode: camFront ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
      });
    } catch (e) {
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    }
  }
  function showLocal() {
    var lv = $('#local-video');
    if (!lv || !localStream) return;
    $('#call').classList.add('live');
    if (lv.srcObject !== localStream) lv.srcObject = localStream;
    lv.classList.toggle('rear', !camFront);
    lv.play().catch(function () {});
  }
  async function flipCam() {
    if (!videoMode || !localStream || !pc) return;
    camFront = !camFront;
    var nt = null;
    try {
      var ns = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: camFront ? 'user' : 'environment' } });
      nt = ns.getVideoTracks()[0];
    } catch (e) {
      try {
        var all = await navigator.mediaDevices.enumerateDevices();
        var cams = all.filter(function (d) { return d.kind === 'videoinput'; });
        var cur = localStream.getVideoTracks()[0];
        var curId = cur && cur.getSettings ? cur.getSettings().deviceId : '';
        var next = cams.filter(function (c) { return c.deviceId !== curId; })[0] || cams[0];
        if (next) {
          var ns2 = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: next.deviceId } } });
          nt = ns2.getVideoTracks()[0];
        }
      } catch (e2) {}
    }
    if (!nt) { camFront = !camFront; return; }
    try {
      var sender = pc.getSenders().filter(function (sd) { return sd.track && sd.track.kind === 'video'; })[0];
      if (sender) await sender.replaceTrack(nt);
      var oldT = localStream.getVideoTracks()[0];
      if (oldT) { try { localStream.removeTrack(oldT); oldT.stop(); } catch (e) {} }
      localStream.addTrack(nt);
      showLocal();
    } catch (e) {}
  }

  async function startCall(video) {
    if (callState !== 'idle' || !peer) return;
    videoMode = !!video;
    var joined = await ensureSignalRetry();
    if (!joined) { videoMode = false; toast(t('toast_signal_fail')); return; }
    isCaller = true; callState = 'calling'; callStartTs = Date.now();
    showCallUI('outgoing');
    try { localStream = await getMedia(videoMode); }
    catch (e) { videoMode = false; endCall(true); toast(t(video ? 'toast_cam_perm' : 'toast_mic_perm')); return; }
    if (videoMode) showLocal();
    pc = newPC();
    localStream.getTracks().forEach(function (t) { pc.addTrack(t, localStream); });
    var offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: videoMode });
    await pc.setLocalDescription(offer);
    send({ t: 'offer', sdp: pc.localDescription });
    pushNotify(peer.id, 'call');
    retryCount = 0;
    if (retryInt) clearInterval(retryInt);
    retryInt = setInterval(function () {
      if (callState !== 'calling' || !pc || !pc.localDescription) { clearInterval(retryInt); retryInt = null; return; }
      retryCount++;
      if (retryCount > 8) {
        clearInterval(retryInt); retryInt = null;
        setStatus('ما كاينش جواب');
        try { pushNotify(peer.id, 'missed'); } catch (e) {}
        return;
      }
      send({ t: 'offer', sdp: pc.localDescription });
    }, 2500);
    keepAwake();
  }

  async function acceptCall() {
    if (!pendingOffer) return;
    stopRing();
    callState = 'connecting';
    showCallUI('active');
    setStatus('كنتصلو…');
    try { localStream = await getMedia(videoMode); }
    catch (e) { send({ t: 'bye' }); endCall(true); toast(t(videoMode ? 'toast_cam_perm' : 'toast_mic_perm')); return; }
    if (videoMode) showLocal();
    pc = newPC();
    localStream.getTracks().forEach(function (t) { pc.addTrack(t, localStream); });
    await pc.setRemoteDescription(new RTCSessionDescription(pendingOffer));
    remoteSet = true;
    for (var i = 0; i < pendingCands.length; i++) { try { await pc.addIceCandidate(pendingCands[i]); } catch (e) {} }
    pendingCands = [];
    var ans = await pc.createAnswer();
    await pc.setLocalDescription(ans);
    send({ t: 'answer', sdp: pc.localDescription });
    keepAwake();
  }

  function hangup() { send({ t: 'bye' }); endCall(true); }
  function rejectCall() { send({ t: 'busy' }); stopRing(); endCall(true); }

  function endCall(silent) {
    if (peer && callState !== 'idle') {
      var _ct = contacts.filter(function (x) { return x.id === peer.id; })[0];
      logCall({ id: peer.id, name: peer.name, phone: (_ct && _ct.phone) || '', dir: isCaller ? 'out' : 'in',
        at: Date.now(), dur: callStartTs ? Math.round((Date.now() - callStartTs) / 1000) : 0,
        state: callState });
    }
    callStartTs = 0;
    callState = 'idle';
    stopRing();
    if (timerInt) { clearInterval(timerInt); timerInt = null; }
    if (retryInt) { clearInterval(retryInt); retryInt = null; }
    if (pc) { try { pc.close(); } catch (e) {} pc = null; }
    if (localStream) { localStream.getTracks().forEach(function (t) { t.stop(); }); localStream = null; }
    var audio = $('#remote');
    audio.srcObject = null;
    var rv = $('#remote-video'), lv = $('#local-video');
    if (rv) { try { rv.srcObject = null; } catch (e) {} }
    if (lv) { try { lv.srcObject = null; } catch (e) {} }
    $('#call').classList.remove('video');
    videoMode = false; camFront = true;
    pendingOffer = null; pendingCands = []; remoteSet = false; isCaller = false;
    if (wakeLock) { try { wakeLock.release(); } catch (e) {} wakeLock = null; }
    $('#call').hidden = true;
    if (!silent) toast(t('call_ended'));
  }
  function callFailed() {
    setStatus('ما قدرتش تتوصل المكالمة');
    setTimeout(function () { endCall(true); toast(t('toast_call_fail')); }, 1800);
  }

  async function onSignal(p) {
    sigRecv++;
    if (!p || p.from === me.id) return;
    if (p.to && p.to !== me.id) return;
    try {
      if (!peer || peer.id !== p.from) {
        if (callState === 'active' || callState === 'connecting') return;
        var known = contacts.filter(function (c) { return c.id === p.from; })[0];
        peer = { id: p.from, name: known ? known.name : '—' };
        $('#chat-name').textContent = peer.name;
      }
      if (p.t === 'hello') {
        if (callState === 'calling' && isCaller && pc && pc.localDescription) send({ t: 'offer', sdp: pc.localDescription });
        return;
      }
      if (p.t === 'offer') {
        if (callState === 'incoming' || callState === 'connecting' || callState === 'active') return;
        if (callState !== 'idle') { send({ t: 'busy' }); return; }
        pendingOffer = p.sdp;
        var sdpTxt = (p.sdp && p.sdp.sdp) ? p.sdp.sdp : '';
        videoMode = sdpTxt.indexOf('m=video') > -1;
        callState = 'incoming';
        showCallUI('incoming');
        startRing();
        return;
      }
      if (p.t === 'answer') {
        if (isCaller && pc && callState === 'calling') {
          if (retryInt) { clearInterval(retryInt); retryInt = null; }
          await pc.setRemoteDescription(new RTCSessionDescription(p.sdp));
          remoteSet = true;
          for (var i = 0; i < pendingCands.length; i++) { try { await pc.addIceCandidate(pendingCands[i]); } catch (e) {} }
          pendingCands = [];
          callState = 'connecting';
          setStatus('كنتصلو…');
        }
        return;
      }
      if (p.t === 'cand') {
        var c = p.c;
        if (pc && remoteSet) { try { await pc.addIceCandidate(c); } catch (e) {} }
        else pendingCands.push(c);
        return;
      }
      if (p.t === 'typing') {
        peerTyping = Date.now() + 4000;
        updatePeerStatus();
        if (typingTimer) clearTimeout(typingTimer);
        typingTimer = setTimeout(function () { peerTyping = 0; updatePeerStatus(); }, 4200);
        return;
      }
      if (p.t === 'bye') { endCall(false); return; }
      if (p.t === 'busy') { if (callState === 'calling') { endCall(true); toast(t('toast_busy')); } return; }
    } catch (e) {}
  }

  var ICONS = {
    phone: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>',
    cam: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="12.5" height="12" rx="3"/><path d="M15 10.5l5.2-3.1a.7.7 0 0 1 1.1.6v8a.7.7 0 0 1-1.1.6L15 13.5z"/></svg>',
    flip: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><path d="M9.5 13.5a3 3 0 0 1 5 0M14.5 13.5a3 3 0 0 1-5 0"/></svg>',
    micoff: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M3 3l18 18"/></svg>'
  };

  function showCallUI(mode) {
    var box = $('#call');
    box.hidden = false;
    box.classList.toggle('video', !!videoMode);
    $('#call-name').textContent = peer ? peer.name : '';
    var acts = $('#call-actions');
    acts.innerHTML = '';
    if (mode === 'incoming') {
      setStatus(videoMode ? 'مكالمة فيديو داخلة…' : 'كيتصل بيك…');
      acts.appendChild(btn('green', videoMode ? ICONS.cam : ICONS.phone, acceptCall));
      acts.appendChild(btn('red', ICONS.x, rejectCall));
    } else if (mode === 'outgoing') {
      setStatus(videoMode ? 'كنتصل بالفيديو…' : 'كنتصل…');
      acts.appendChild(btn('red', ICONS.x, hangup));
    } else {
      acts.appendChild(btn('gray', ICONS.mic, toggleMute));
      if (videoMode) acts.appendChild(btn('gray', ICONS.flip, flipCam));
      acts.appendChild(btn('red', ICONS.x, hangup));
    }
  }
  function btn(cls, icon, fn) {
    var b = document.createElement('button');
    b.className = 'btn-round ' + cls;
    b.innerHTML = icon;
    b.onclick = fn;
    return b;
  }
  function setStatus(t) { $('#call-status').textContent = t; }
  function startActive() {
    callState = 'active';
    if (!callStartTs) callStartTs = Date.now();
    callStart = Date.now();
    showCallUI('active');
    tick();
    timerInt = setInterval(tick, 1000);
  }
  function tick() {
    var s = Math.floor((Date.now() - callStart) / 1000);
    setStatus(('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + (s % 60)).slice(-2));
  }
  function toggleMute(ev) {
    if (!localStream) return;
    var on = localStream.getAudioTracks().every(function (t) { return t.enabled; });
    localStream.getAudioTracks().forEach(function (t) { t.enabled = !on; });
    ev.currentTarget.innerHTML = on ? ICONS.micoff : ICONS.mic;
  }
  var ringAudio = null, toneAudio = null, lastToneAt = 0;
  var AC = null, ringBuf = null, toneBuf = null, ringSrc = null, ringGain = null;
  function loadBuf(url, set) {
    try {
      fetch(url).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return AC.decodeAudioData(b); })
        .then(function (d) { set(d); }).catch(function () {});
    } catch (e) {}
  }
  function unlockAudio() {
    try {
      if (!AC) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        AC = new Ctx();
      }
      if (AC.state === 'suspended') AC.resume();
      if (!bufCache[ringUrl]) loadBuf(ringUrl, function (d) { bufCache[ringUrl] = d; });
      if (!bufCache[toneUrl]) loadBuf(toneUrl, function (d) { bufCache[toneUrl] = d; });
      var o = AC.createOscillator(), g = AC.createGain();
      g.gain.value = 0.0001;
      o.connect(g); g.connect(AC.destination);
      o.start(); o.stop(AC.currentTime + 0.02);
    } catch (e) {}
  }
  ['pointerdown', 'touchstart', 'keydown', 'click'].forEach(function (ev) {
    document.addEventListener(ev, unlockAudio, { passive: true });
  });
  function playBuf(buf, loop) {
    if (!AC || !buf) return null;
    if (AC.state === 'suspended') AC.resume();
    var src = AC.createBufferSource();
    src.buffer = buf; src.loop = !!loop;
    var g = AC.createGain(); g.gain.value = 1;
    src.connect(g); g.connect(AC.destination);
    src.start();
    return { src: src, gain: g };
  }
  function stopRingSrc() {
    if (ringSrc) { try { ringSrc.stop(); } catch (e) {} try { ringSrc.disconnect(); } catch (e) {} ringSrc = null; }
    if (ringGain) { try { ringGain.disconnect(); } catch (e) {} ringGain = null; }
  }
  function playTone() {
    if (localStorage.getItem('yn_notif') === '0') return;
    var now = Date.now();
    if (now - lastToneAt < 1500) return;
    lastToneAt = now;
    try {
      if (AC && (bufCache[toneUrl] || toneBuf)) { var t1 = playBuf(bufCache[toneUrl] || toneBuf, false); if (t1) return; }
      if (!toneAudio) { toneAudio = new Audio('audio/tone.mp3'); toneAudio.volume = 0.85; }
      toneAudio.currentTime = 0;
      toneAudio.play().catch(function () {});
    } catch (e) {}
  }
  function startRing() {
    stopRing();
    try {
      unlockAudio();
      var r1 = playBuf(bufCache[ringUrl] || ringBuf, true);
      if (r1) { ringSrc = r1.src; ringGain = r1.gain; }
      if (!ringAudio) { ringAudio = new Audio('audio/ring.mp3'); ringAudio.loop = true; ringAudio.volume = 1; }
      if (!r1) { ringAudio.currentTime = 0; ringAudio.play().catch(function () {}); }
      navigator.vibrate && navigator.vibrate([600, 400, 600, 400, 600]);
      if (window.__yn) window.__yn.ringing = true;
      return;
    } catch (e) {}
    try {
      ringCtx = new (window.AudioContext || window.webkitAudioContext)();
      var beep = function () {
        if (!ringCtx) return;
        var o = ringCtx.createOscillator(), g = ringCtx.createGain();
        o.frequency.value = 660; o.type = 'sine';
        g.gain.value = 0.0001;
        o.connect(g); g.connect(ringCtx.destination);
        var t = ringCtx.currentTime;
        g.gain.exponentialRampToValueAtTime(0.25, t + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        o.start(t); o.stop(t + 0.65);
      };
      beep();
      ringInt = setInterval(beep, 1600);
      navigator.vibrate && navigator.vibrate([500, 400, 500, 400, 500]);
    } catch (e) {}
  }
  function stopRing() {
    stopRingSrc();
    if (window.__yn) window.__yn.ringing = false;
    if (ringAudio) { try { ringAudio.pause(); ringAudio.currentTime = 0; } catch (e) {} }
    if (ringInt) { clearInterval(ringInt); ringInt = null; }
    if (ringCtx) { try { ringCtx.close(); } catch (e) {} ringCtx = null; }
    navigator.vibrate && navigator.vibrate(0);
  }
  async function keepAwake() {
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
  }

  $('#call-btn').onclick = function () { startCall(false); };
  var _vb = $('#vcall-btn');
  if (_vb) _vb.onclick = function () { startCall(true); };

  // ---------------- boot ----------------
  function applyName() {
    var n = (CFG && (CFG.appName || CFG.name)) ? (CFG.appName || CFG.name) : 'T_CHAT';
    document.title = n;
    var els = document.querySelectorAll('.brandname');
    for (var i = 0; i < els.length; i++) els[i].textContent = n;
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      markRead();
      if (peer) ensureSignalRetry().then(function () { if (signalReady) send({ t: 'hello' }); });
    }
  });
  window.addEventListener('online', function () {
    if (peer) ensureSignalRetry().then(function () { if (signalReady) send({ t: 'hello' }); });
  });
  setInterval(function () {
    if (document.visibilityState === 'visible' && peer && !signalReady) ensureSignalRetry();
  }, 15000);

  window.__yn = {
    state: function () {
      return {
        me: me && me.id, peer: peer && peer.id, callState: callState,
        sig: signalReady, sent: sigSent, recv: sigRecv, ringing: !!window.__yn.ringing,
        pc: pc ? pc.connectionState : null, overlay: !$('#call').hidden,
        contacts: contacts.length, screen: $('#screen-chat').hidden ? 'list' : 'chat'
      };
    },
    stats: async function () {
      if (!pc) return null;
      var s = await pc.getStats(), out = { inbound: null, outbound: null };
      s.forEach(function (r) {
        if (r.type === 'inbound-rtp' && r.kind === 'audio') out.inbound = { bytes: r.bytesReceived, packets: r.packetsReceived };
        if (r.type === 'outbound-rtp' && r.kind === 'audio') out.outbound = { bytes: r.bytesSent };
      });
      return out;
    }
  };

  async function openFromLink() {
    var cid = new URLSearchParams(location.search).get('chat');
    if (!cid || !me) return;
    var ct = contacts.filter(function (c) { return c.id === cid; })[0];
    if (!ct) {
      try {
        var r = await sb.from('people').select('id,name,phone,about').eq('id', cid).maybeSingle();
        if (r.data) ct = { id: r.data.id, name: r.data.name, phone: r.data.phone, about: r.data.about };
      } catch (e) {}
    }
    if (ct) openChat(ct);
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', function (ev) {
      if (ev.data && ev.data.t === 'open') {
        try {
          var u = new URL(ev.data.url, location.href);
          var cid = u.searchParams.get('chat');
          if (cid) openFromLinkWith(cid);
        } catch (e) {}
      }
    });
  }
  async function openFromLinkWith(cid) {
    if (!me || !cid) return;
    var ct = contacts.filter(function (c) { return c.id === cid; })[0];
    if (!ct) {
      try {
        var r = await sb.from('people').select('id,name,phone,about').eq('id', cid).maybeSingle();
        if (r.data) ct = { id: r.data.id, name: r.data.name, phone: r.data.phone, about: r.data.about };
      } catch (e) {}
    }
    if (ct) openChat(ct);
  }

  (async function boot() {
    applyName();
    // a returning device shows its cached chats immediately; no flash of the login screen
    var returning = false;
    try {
      var uid = localStorage.getItem('yn_uid');
      var cname = localStorage.getItem('yn_name') || '';
      if (uid) {
        returning = true;
        me = { id: uid, name: cname, phone: '', invite: '', about: null };
        $('#auth').hidden = true;
        $('#screen-contacts').hidden = false;
        $('#me-name').textContent = cname;
        paintCachedHome();
      }
    } catch (e) {}
    if (!returning) { try { showAuth('login'); } catch (e) {} }
    if (!sb) { try { $('#auth-err').textContent = 'مشكل فالتحميل. سد التطبيق وحلو عاود'; } catch (e) {} return; }
    if (!CFG.url || !CFG.key) { $('#auth-err').textContent = 'الإعدادات ناقصة'; return; }
    var inv = new URLSearchParams(location.search).get('invite');
    if (inv) { $('#su-code').value = inv; showAuth('signup'); }
    var s = await Promise.race([
      sb.auth.getSession().catch(function () { return { data: null }; }),
      new Promise(function (res) { setTimeout(function () { res({ data: null }); }, 4000); })
    ]);
    if (!(s.data && s.data.session) && returning) {
      try { localStorage.removeItem('yn_uid'); localStorage.removeItem('yn_name'); } catch (e) {}
      showAuth('login');
    }
    if (s.data && s.data.session) {
      await enter(s.data.session.user);
      openFromLink();
      var am = /[?&]answer=([0-9a-fA-F-]{36})/.exec(location.search || '');
      if (am) {
        var pid = am[1];
        var kc = contacts.filter(function (x) { return x.id === pid; })[0];
        peer = { id: pid, name: kc ? kc.name : '—' };
        ensureSignal();
        setTimeout(function () { if (callState === 'incoming') acceptCall(); }, 1200);
      }
      var rm = /#room=([A-Za-z0-9]+)/.exec(location.hash || '');
      if (rm) openRoom(rm[1]);
    }
    else showAuth('login');
    if ('serviceWorker' in navigator) {
      var reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (reloaded) return; reloaded = true; location.reload();
      });
      navigator.serviceWorker.register('sw.js').then(function (reg) { reg.update().catch(function () {}); }).catch(function () {});
    }
    setTimeout(function () { checkUpdate(true).catch(function () {}); }, 6000);
  })();
})();
