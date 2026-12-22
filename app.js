/* Y❤️N — private chat + voice call for two people.
   Backend: Supabase (auth, postgres, storage, realtime). No third-party code besides supabase-js. */
(function () {
  'use strict';

  var CFG = window.YN_CONFIG || {};
  var $ = function (s) { return document.querySelector(s); };

  var sb = window.supabase.createClient(CFG.url, CFG.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });

  var PEOPLE = CFG.people || [];          // [{name, email}]
  var me = null;                           // {id, name}
  var peerName = '';
  var seen = {};                           // message ids already rendered
  var msgChan = null;
  var signed = {};                         // photo path -> signed url
  var photoQueue = [];

  // ---------------- helpers ----------------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function toast(text, ms) {
    var t = $('#toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, ms || 2600);
  }
  function nameForEmail(email) {
    for (var i = 0; i < PEOPLE.length; i++) if (PEOPLE[i].email === email) return PEOPLE[i].name;
    return 'أنا';
  }
  function otherName() {
    for (var i = 0; i < PEOPLE.length; i++) if (PEOPLE[i].name !== me.name) return PEOPLE[i].name;
    return '';
  }
  function hhmm(iso) {
    var d = new Date(iso);
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function dayLabel(iso) {
    var d = new Date(iso), n = new Date();
    var same = function (a, b) { return a.toDateString() === b.toDateString(); };
    if (same(d, n)) return 'اليوم';
    var y = new Date(n.getTime() - 86400000);
    if (same(d, y)) return 'أمس';
    return d.toLocaleDateString('ar', { day: 'numeric', month: 'long' });
  }

  // ---------------- auth ----------------
  function showLogin() {
    $('#chat').hidden = true;
    $('#login').hidden = false;
    var who = $('#who');
    who.innerHTML = '';
    PEOPLE.forEach(function (p) {
      var b = document.createElement('button');
      b.className = 'who-btn';
      b.type = 'button';
      b.textContent = p.name;
      b.onclick = function () { askPassword(p); };
      who.appendChild(b);
    });
  }
  var chosen = null;
  function askPassword(p) {
    chosen = p;
    $('#who').hidden = true;
    $('#pw-form').hidden = false;
    $('#pw-label').textContent = 'كلمة السر ديال ' + p.name;
    $('#pw').value = '';
    $('#login-err').textContent = '';
    $('#pw').focus();
  }
  $('#pw-back').onclick = function () {
    $('#pw-form').hidden = true;
    $('#who').hidden = false;
    $('#login-err').textContent = '';
  };
  $('#pw-form').onsubmit = async function (e) {
    e.preventDefault();
    var btn = $('#pw-submit');
    btn.disabled = true;
    btn.textContent = '…';
    $('#login-err').textContent = '';
    var res = await sb.auth.signInWithPassword({ email: chosen.email, password: $('#pw').value });
    btn.disabled = false;
    btn.textContent = 'دخل';
    if (res.error) {
      $('#login-err').textContent = 'كلمة السر ماشي صحيحة.';
      return;
    }
    $('#pw').value = '';
    await enter(res.data.user);
  };

  async function enter(user) {
    me = { id: user.id, name: nameForEmail(user.email) };
    peerName = otherName();
    $('#peer-name').textContent = peerName;
    $('#login').hidden = true;
    $('#chat').hidden = false;
    await loadMessages();
    subscribeMessages();
    try { ensureSignal(); } catch (e) {}
    setPeerHeader();
  }

  async function setPeerHeader() {
    try {
      var r = await sb.from('people').select('name,id');
      if (r.data) {
        r.data.forEach(function (p) { if (p.id !== me.id && p.name) { peerName = p.name; $('#peer-name').textContent = p.name; } });
      }
    } catch (e) {}
  }

  // ---------------- messages ----------------
  async function loadMessages() {
    var box = $('#msgs');
    box.innerHTML = '';
    var r = await sb.from('messages')
      .select('id,sender,kind,body,photo_path,created_at,read_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (r.error) { toast('ما قدرتش نجيب الرسائل'); return; }
    var list = (r.data || []).slice().reverse();
    if (!list.length) {
      box.innerHTML = '<div class="empty">مازال ما كاين حتى رسالة.<br>بدا بالسلام 👋</div>';
      return;
    }
    var lastDay = '';
    list.forEach(function (m) {
      var d = dayLabel(m.created_at);
      if (d !== lastDay) { box.appendChild(dayEl(d)); lastDay = d; }
      box.appendChild(bubbleEl(m));
      seen[m.id] = true;
    });
    scrollBottom(true);
    markRead();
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
      var vinfo = parseVoice(m.body);
      var wrap = document.createElement('span');
      wrap.className = 'voice';
      var vb = document.createElement('button');
      vb.type = 'button'; vb.className = 'vbtn'; vb.textContent = '\u25B6';
      var wave = document.createElement('span');
      wave.className = 'wave';
      var bars = [];
      var wn = 32;
      var peaks = vinfo.peaks || [];
      for (var wi = 0; wi < wn; wi++) {
        var bar = document.createElement('i');
        bar.className = 'wbar';
        var hh = peaks.length ? peaks[Math.min(peaks.length - 1, Math.floor(wi * peaks.length / wn))] : 0.35;
        bar.style.height = Math.max(3, Math.round(3 + hh * 21)) + 'px';
        wave.appendChild(bar); bars.push(bar);
      }
      var vd = document.createElement('span');
      vd.className = 'vdur';
      vd.textContent = fmtDur(vinfo.dur);
      var au = document.createElement('audio');
      au.preload = 'metadata'; au.style.display = 'none';
      function paint(p) {
        var k = Math.round(p * bars.length);
        for (var bi = 0; bi < bars.length; bi++) bars[bi].className = 'wbar' + (bi < k ? ' on' : '');
      }
      vb.onclick = function (ev) {
        ev.stopPropagation();
        if (au.paused) { au.play().catch(function () {}); vb.textContent = '\u275A\u275A'; }
        else { au.pause(); vb.textContent = '\u25B6'; }
      };
      au.onended = function () { vb.textContent = '\u25B6'; paint(0); };
      au.onpause = function () { vb.textContent = '\u25B6'; };
      au.onplay = function () { vb.textContent = '\u275A\u275A'; };
      au.onloadedmetadata = function () {
        if (isFinite(au.duration) && au.duration > 0) vd.textContent = fmtDur(Math.round(au.duration));
      };
      au.ontimeupdate = function () {
        if (au.duration && isFinite(au.duration)) paint(au.currentTime / au.duration);
      };
      wrap.appendChild(vb); wrap.appendChild(wave); wrap.appendChild(vd); wrap.appendChild(au);
      b.appendChild(wrap);
      loadPhoto(m.photo_path, null, au);
    }
    if (m.kind === 'photo' && m.photo_path) {
      var img = document.createElement('img');
      img.alt = 'صورة';
      img.loading = 'lazy';
      img.onclick = function () { window.open(img.src, '_blank'); };
      img.onload = function () { if (box_at_bottom()) scrollBottom(); };
      b.appendChild(img);
      loadPhoto(m.photo_path, img);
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

  async function loadPhoto(path, img, el) {
    var target = el || img;
    if (signed[path]) { target.src = signed[path]; return; }
    photoQueue.push({ path: path, img: target });
    if (photoQueue.length === 1) flushPhotos();
  }
  var flushing = false;
  async function flushPhotos() {
    if (flushing) return;
    flushing = true;
    while (photoQueue.length) {
      var batch = photoQueue.splice(0, 20);
      var paths = batch.map(function (x) { return x.path; });
      var r = await sb.storage.from('photos').createSignedUrls(paths, 604800);
      if (r.data) {
        r.data.forEach(function (s) {
          if (s.signedUrl) signed[s.path] = s.signedUrl;
        });
        batch.forEach(function (x) {
          if (signed[x.path]) x.img.src = signed[x.path];
          else x.img.alt = 'الصورة ما وصلاتش';
        });
      }
    }
    flushing = false;
  }

  function addMessage(m, incoming) {
    if (!m || seen[m.id]) return;
    var box = $('#msgs');
    var empty = box.querySelector('.empty');
    if (empty) empty.remove();
    var nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 160;
    var lastDay = box.querySelector('.day:last-of-type');
    var d = dayLabel(m.created_at);
    if (!lastDay || lastDay.textContent !== d) box.appendChild(dayEl(d));
    box.appendChild(bubbleEl(m));
    seen[m.id] = true;
    if (nearBottom || !incoming) scrollBottom();
    if (incoming) { navigator.vibrate && navigator.vibrate(30); }
  }

  function box_at_bottom() {
    var b = $('#msgs');
    return b.scrollHeight - b.scrollTop - b.clientHeight < 240;
  }
  function scrollBottom(force) {
    var box = $('#msgs');
    requestAnimationFrame(function () { box.scrollTop = box.scrollHeight; });
  }


  var marking = false;
  async function markRead() {
    if (marking || document.visibilityState !== 'visible' || !me) return;
    marking = true;
    try {
      await sb.from('messages')
        .update({ read_at: new Date().toISOString() })
        .is('read_at', null)
        .neq('sender', me.id);
    } catch (e) {}
    marking = false;
  }

  function subscribeMessages() {
    if (msgChan) return;
    msgChan = sb.channel('yn-messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, function (p) {
        addMessage(p.new, true);
        if (p.new && p.new.sender !== me.id) markRead();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, function (p) {
        if (!p.new || p.new.sender !== me.id) return;
        var row = document.querySelector('.row[data-id="' + p.new.id + '"] .tick');
        if (row && p.new.read_at) { row.className = 'tick read'; row.textContent = ' ✓✓'; }
      })
      .subscribe();
  }

  $('#composer').onsubmit = async function (e) {
    e.preventDefault();
    var input = $('#text');
    var text = input.value.trim();
    if (!text) return;
    input.value = '';
    var r = await sb.from('messages').insert({ sender: me.id, kind: 'text', body: text })
      .select('id,sender,kind,body,photo_path,created_at,read_at').single();
    if (r.error) { toast('ما تصيفطاتش. عاود.'); input.value = text; return; }
    addMessage(r.data, false);
  };

  $('#photo-btn').onclick = function () { $('#file').click(); };
  $('#file').onchange = async function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    toast('كنصيفط الصورة…', 6000);
    try {
      var blob = await compress(f);
      var path = me.id + '/' + Date.now() + '.jpg';
      var up = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
      if (up.error) { toast('الصورة ما تصيفطاتش'); return; }
      var r = await sb.from('messages').insert({ sender: me.id, kind: 'photo', photo_path: path })
        .select('id,sender,kind,body,photo_path,created_at,read_at').single();
      if (r.error) { toast('الصورة ما تصيفطاتش'); return; }
      addMessage(r.data, false);
      toast('تصيفطات', 1200);
    } catch (err) {
      toast('الصورة ما تصيفطاتش');
    }
  };

  async function compress(file) {
    var max = 1600;
    var bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { return file; }
    var w = bmp.width, h = bmp.height;
    var s = Math.min(1, max / Math.max(w, h));
    w = Math.round(w * s); h = Math.round(h * s);
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(bmp, 0, 0, w, h);
    return await new Promise(function (res) { c.toBlob(function (b) { res(b || file); }, 'image/jpeg', 0.82); });
  }

  // ---------------- calls (WebRTC) ----------------
  var ICE = CFG.ice || {
    iceServers: [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }
    ]
  };

  var callChan = null;
  var callToken = null;
  var pc = null;
  var localStream = null;
  var pendingOffer = null;
  var pendingCands = [];
  var remoteSet = false;
  var isCaller = false;
  var callState = 'idle';       // idle | calling | incoming | connecting | active
  var callStart = 0;
  var timerInt = null;
  var ringCtx = null, ringInt = null;
  var retryInt = null, retryCount = 0;
  var wakeLock = null;

  var signalReady = false;
  var ensureBusy = false;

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
      if (!callToken) {
        var r = await sb.from('call_room').select('token').limit(1).single();
        if (r.error || !r.data) throw new Error('no room');
        callToken = r.data.token;
      }
      callChan = sb.channel('yn-call-' + callToken, { config: { broadcast: { self: false } } });
      callChan.on('broadcast', { event: 'sig' }, function (msg) { onSignal(msg.payload); });
      var ok = await new Promise(function (res) {
        var done = false;
        var t = setTimeout(function () { if (!done) { done = true; res(false); } }, 8000);
        callChan.subscribe(function (status) {
          if (status === 'SUBSCRIBED') { if (!done) { done = true; clearTimeout(t); res(true); } }
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            if (!done) { done = true; clearTimeout(t); res(false); }
          }
        });
      });
      if (!ok) throw new Error('signal join failed');
      signalReady = true;
      setDot(true);
      send({ t: 'hello' });
    } finally {
      ensureBusy = false;
    }
  }

  async function ensureSignalRetry() {
    for (var i = 0; i < 3; i++) {
      try { await ensureSignal(true); return true; }
      catch (e) { await new Promise(function (r) { setTimeout(r, 1200); }); }
    }
    setDot(false);
    return false;
  }

  function send(obj) {
    if (!callChan) return;
    obj.from = me.id;
    callChan.send({ type: 'broadcast', event: 'sig', payload: obj });
  }

  function newPC() {
    var p = new RTCPeerConnection(ICE);
    p.onicecandidate = function (e) {
      if (e.candidate) send({ t: 'cand', c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate });
    };
    p.ontrack = function (e) {
      var audio = $('#remote');
      if (audio.srcObject !== e.streams[0]) audio.srcObject = e.streams[0];
      audio.play().catch(function () {});
    };
    p.onconnectionstatechange = function () {
      var st = p.connectionState;
      if (st === 'connected') {
        if (callState !== 'active') startActive();
      } else if (st === 'failed') {
        callFailed();
      } else if (st === 'disconnected') {
        setStatus('الاتصال ضعيف…');
      }
    };
    return p;
  }

  async function getMic() {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
  }

  async function startCall() {
    if (callState !== 'idle') return;
    var joined = await ensureSignalRetry();
    if (!joined) { toast('ما قدرتش نتصل بالسيرفر. عاود.'); return; }
    isCaller = true;
    callState = 'calling';
    showCallUI('outgoing');
    try {
      localStream = await getMic();
    } catch (e) {
      endCall(true);
      toast('خاصنا إذن الميكرو');
      return;
    }
    pc = newPC();
    localStream.getTracks().forEach(function (t) { pc.addTrack(t, localStream); });
    var offer = await pc.createOffer({ offerToReceiveAudio: true });
    await pc.setLocalDescription(offer);
    send({ t: 'offer', sdp: pc.localDescription });
    retryCount = 0;
    if (retryInt) clearInterval(retryInt);
    retryInt = setInterval(function () {
      if (callState !== 'calling' || !pc || !pc.localDescription) { clearInterval(retryInt); retryInt = null; return; }
      retryCount++;
      if (retryCount > 8) {
        clearInterval(retryInt); retryInt = null;
        setStatus('ما كاينش جواب — التطبيق خاصو يكون محلول عندها');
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
    try {
      localStream = await getMic();
    } catch (e) {
      send({ t: 'bye' });
      endCall(true);
      toast('خاصنا إذن الميكرو');
      return;
    }
    pc = newPC();
    localStream.getTracks().forEach(function (t) { pc.addTrack(t, localStream); });
    await pc.setRemoteDescription(new RTCSessionDescription(pendingOffer));
    remoteSet = true;
    for (var i = 0; i < pendingCands.length; i++) {
      try { await pc.addIceCandidate(pendingCands[i]); } catch (e) {}
    }
    pendingCands = [];
    var ans = await pc.createAnswer();
    await pc.setLocalDescription(ans);
    send({ t: 'answer', sdp: pc.localDescription });
    keepAwake();
  }

  function rejectCall() {
    send({ t: 'busy' });
    stopRing();
    endCall(true);
  }

  function hangup() {
    send({ t: 'bye' });
    endCall(true);
  }

  function endCall(silent) {
    callState = 'idle';
    stopRing();
    if (timerInt) { clearInterval(timerInt); timerInt = null; }
    if (retryInt) { clearInterval(retryInt); retryInt = null; }
    if (pc) { try { pc.close(); } catch (e) {} pc = null; }
    if (localStream) { localStream.getTracks().forEach(function (t) { t.stop(); }); localStream = null; }
    var audio = $('#remote');
    audio.srcObject = null;
    pendingOffer = null; pendingCands = []; remoteSet = false; isCaller = false;
    if (wakeLock) { try { wakeLock.release(); } catch (e) {} wakeLock = null; }
    $('#call').hidden = true;
    if (!silent) toast('سالا الاتصال');
  }

  function callFailed() {
    setStatus('ما قدرتش تتوصل المكالمة');
    setTimeout(function () { endCall(true); toast('المكالمة ما توصلاتش. جرّب على نفس الواي فاي.'); }, 1800);
  }

  async function onSignal(p) {
    if (!p || p.from === me.id) return;
    try {
      if (p.t === 'hello') {
        if (callState === 'calling' && isCaller && pc && pc.localDescription) {
          send({ t: 'offer', sdp: pc.localDescription });
        }
        return;
      }
      if (p.t === 'offer') {
        if (callState === 'incoming' || callState === 'connecting' || callState === 'active') { return; }
        if (callState !== 'idle') { send({ t: 'busy' }); return; }
        pendingOffer = p.sdp;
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
          for (var i = 0; i < pendingCands.length; i++) {
            try { await pc.addIceCandidate(pendingCands[i]); } catch (e) {}
          }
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
      if (p.t === 'bye') { endCall(false); return; }
      if (p.t === 'busy') {
        if (callState === 'calling') { endCall(true); toast(peerName + ' مشغول دابا'); }
        return;
      }
    } catch (e) {}
  }

  // ---- call UI ----
  var ICONS = {
    phone: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>',
    micoff: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M3 3l18 18"/></svg>'
  };

  function showCallUI(mode) {
    $('#call').hidden = false;
    $('#call-name').textContent = peerName || '—';
    var acts = $('#call-actions');
    acts.innerHTML = '';
    if (mode === 'incoming') {
      setStatus('كيتصل بيك…');
      acts.appendChild(btn('green', ICONS.phone, acceptCall));
      acts.appendChild(btn('red', ICONS.x, rejectCall));
    } else if (mode === 'outgoing') {
      setStatus('كنتصل…');
      acts.appendChild(btn('red', ICONS.x, hangup));
    } else {
      acts.appendChild(btn('gray', ICONS.mic, toggleMute));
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

  function startRing() {
    stopRing();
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
    if (ringInt) { clearInterval(ringInt); ringInt = null; }
    if (ringCtx) { try { ringCtx.close(); } catch (e) {} ringCtx = null; }
    navigator.vibrate && navigator.vibrate(0);
  }

  async function keepAwake() {
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
  }

  var outBtn = document.getElementById('out-btn');
  if (outBtn) outBtn.onclick = function () {
    var ov = document.getElementById('out-confirm');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'out-confirm';
      ov.className = 'overlay';
      ov.innerHTML = '<div class="sheet"><h3>خروج</h3><p class="switch">بغيتي تخرج من الحساب؟</p>' +
        '<button class="primary" id="out-yes">خروج</button>' +
        '<button class="link" id="out-no">إلغاء</button></div>';
      document.body.appendChild(ov);
      ov.querySelector('#out-no').onclick = function () { ov.hidden = true; };
      ov.querySelector('#out-yes').onclick = async function () {
        ov.querySelector('#out-yes').textContent = '…';
        try { await sb.auth.signOut(); } catch (e) {}
        try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}
        location.reload();
      };
    }
    ov.hidden = false;
  };

  $('#call-btn').onclick = startCall;
  window.addEventListener('beforeunload', function () { if (callState !== 'idle') send({ t: 'bye' }); });


  // ---------------- voice messages ----------------

  function parseVoice(body) {
    var s = String(body || '');
    var i = s.indexOf('|');
    if (i < 0) return { dur: parseInt(s, 10) || 0, peaks: null };
    var dur = parseInt(s.slice(0, i), 10) || 0;
    var peaks = s.slice(i + 1).split(',').map(function (x) { return parseFloat(x) || 0; });
    return { dur: dur, peaks: peaks.length ? peaks : null };
  }
  async function peaksOf(blob, n) {
    try {
      var ac = new (window.AudioContext || window.webkitAudioContext)();
      var buf = await ac.decodeAudioData(await blob.arrayBuffer());
      var ch = buf.getChannelData(0);
      var step = Math.floor(ch.length / n) || 1;
      var out = [];
      for (var i = 0; i < n; i++) {
        var start = i * step, max = 0;
        for (var j = start; j < start + step && j < ch.length; j += 8) {
          var v = Math.abs(ch[j]);
          if (v > max) max = v;
        }
        out.push(Math.round(Math.min(1, max) * 100) / 100);
      }
      try { ac.close(); } catch (e) {}
      return out;
    } catch (e) { return null; }
  }

  var rec = null, recChunks = [], recStart = 0, recTimer = null, recStream = null;

  function fmtDur(s) {
    return ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + (s % 60)).slice(-2);
  }

  async function startRecording() {
    try {
      recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      toast('خاصنا إذن الميكرو');
      return;
    }
    var mime = '';
    if (window.MediaRecorder && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) mime = 'audio/webm;codecs=opus';
    else if (window.MediaRecorder && MediaRecorder.isTypeSupported('audio/webm')) mime = 'audio/webm';
    try {
      rec = new MediaRecorder(recStream, mime ? { mimeType: mime } : undefined);
    } catch (e) {
      toast('التسجيل ما خدامش فهاد التليفون');
      recStream.getTracks().forEach(function (t) { t.stop(); });
      return;
    }
    recChunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
    rec.start();
    recStart = Date.now();
    $('#mic-btn').classList.add('rec');
    var bar = document.createElement('div');
    bar.className = 'recbar';
    bar.id = 'recbar';
    bar.textContent = 'كنسجل… 00:00 (كليكي على الميكرو باش تصيفط)';
    document.body.appendChild(bar);
    recTimer = setInterval(function () {
      var s = Math.floor((Date.now() - recStart) / 1000);
      bar.textContent = 'كنسجل… ' + fmtDur(s) + ' (كليكي على الميكرو باش تصيفط)';
      if (s >= 120) stopRecording(true);
    }, 500);
    navigator.vibrate && navigator.vibrate(30);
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
    if (!send || dur < 1 || !blob.size) return;
    toast('كنصيفط الرسالة الصوتية…', 8000);
    try {
      var path = me.id + '/voice-' + Date.now() + '.webm';
      var up = await sb.storage.from('photos').upload(path, blob, { contentType: blob.type || 'audio/webm' });
      if (up.error) { toast('ما تصيفطاتش'); return; }
      var peaks = await peaksOf(blob, 32);
      var vbody = String(dur) + (peaks ? '|' + peaks.join(',') : '');
      var r = await sb.from('messages').insert({ sender: me.id, kind: 'voice', photo_path: path, body: vbody })
        .select('id,sender,kind,body,photo_path,created_at,read_at').single();
      if (r.error) { toast('ما تصيفطاتش'); return; }
      addMessage(r.data, false);
      toast('تصيفطات', 1200);
    } catch (e) { toast('ما تصيفطاتش'); }
  }

  var micBtn = document.getElementById('mic-btn');
  if (micBtn) micBtn.onclick = function () { if (rec) stopRecording(true); else startRecording(); };

  function applyName() {
    var n = (CFG && (CFG.appName || CFG.name)) ? (CFG.appName || CFG.name) : 'Twajr';
    document.title = n;
    var els = document.querySelectorAll('.brand');
    for (var i = 0; i < els.length; i++) els[i].textContent = n;
  }

  // ---------------- boot ----------------
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      markRead();
      ensureSignalRetry().then(function () { if (signalReady) send({ t: 'hello' }); });
    }
  });
  window.addEventListener('online', function () {
    ensureSignalRetry().then(function () { if (signalReady) send({ t: 'hello' }); });
  });
  setInterval(function () {
    if (document.visibilityState === 'visible' && !signalReady) {
      ensureSignalRetry();
    }
  }, 15000);

  // --- debug hook (harmless; used by automated tests) ---
  window.__yn = {
    state: function () {
      return {
        me: me && me.id, callState: callState,
        pc: pc ? pc.connectionState : null,
        ice: pc ? pc.iceConnectionState : null,
        remoteTracks: $('#remote').srcObject ? $('#remote').srcObject.getAudioTracks().length : 0,
        overlay: !$('#call').hidden,
        status: $('#call-status').textContent
      };
    },
    stats: async function () {
      if (!pc) return null;
      var s = await pc.getStats(), out = { inbound: null, outbound: null, pair: null };
      s.forEach(function (r) {
        if (r.type === 'inbound-rtp' && r.kind === 'audio') out.inbound = { bytes: r.bytesReceived, packets: r.packetsReceived };
        if (r.type === 'outbound-rtp' && r.kind === 'audio') out.outbound = { bytes: r.bytesSent, packets: r.packetsSent };
        if (r.type === 'candidate-pair' && r.state === 'succeeded') out.pair = (r.localCandidateType || '?') + '>' + (r.remoteCandidateType || '?');
      });
      return out;
    }
  };

  (async function boot() {
    applyName();
    if (!CFG.url || !CFG.key) { $('#login-err').textContent = 'الإعدادات ناقصة'; return; }
    var s = await sb.auth.getSession();
    if (s.data && s.data.session) await enter(s.data.session.user);
    else showLogin();
    if ('serviceWorker' in navigator) {
      var reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (reloaded) return;
        reloaded = true;
        location.reload();
      });
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        reg.update().catch(function () {});
      }).catch(function () {});
    }
  })();
})();
