'use strict';
const $ = id => document.getElementById(id);
const KEY = 'sayplay';
let S = { items: [], cur: null, vol: 80, shuffle: false, hands: false, lang: 'en-KE', learn: {} };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { $('msg').textContent = 'Could not save your playlist on this laptop.'; } };
const say = t => { $('say').textContent = t; };

/* ---------- links ---------- */
function parseLink(s) {
  let u; try { u = new URL(/^https?:/i.test(s) ? s : 'https://' + s); } catch { return null; }
  const h = u.hostname.replace(/^(www|m|music)\./, '');
  if (!['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(h)) return null;
  const p = u.pathname.split('/').filter(Boolean);
  if (h !== 'youtu.be' && p[0] === 'playlist') {
    const l = u.searchParams.get('list'); return l && /^[\w-]+$/.test(l) ? { kind: 'list', ref: l } : null;
  }
  const v = h === 'youtu.be' ? p[0] : ['shorts', 'live', 'embed', 'v'].includes(p[0]) ? p[1] : u.searchParams.get('v');
  return /^[\w-]{11}$/.test(v || '') ? { kind: 'video', ref: v } : null;
}
const urlOf = i => i.kind === 'list' ? 'https://www.youtube.com/playlist?list=' + i.ref : 'https://www.youtube.com/watch?v=' + i.ref;
async function fetchTitle(it) {
  if (it.kind === 'file') return;
  const ref = it.ref;
  try {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(urlOf(it)));
    if (!r.ok) return;
    const d = await r.json();
    if (it.ref === ref && d.title) { it.title = d.title; save(); render(); }
  } catch {} // the title is filled in when the song first plays
}
function addLinks() {
  const words = $('links').value.split(/[\s,]+/).filter(Boolean); let n = 0, dup = 0; const bad = [];
  for (const w of words) {
    const p = parseLink(w);
    if (!p) { bad.push(w); continue; }
    if (S.items.some(i => i.ref === p.ref)) { dup++; continue; }
    const it = { id: newId(), ...p, title: '' };
    S.items.push(it); n++; fetchTitle(it);
  }
  $('links').value = bad.join('\n');
  $('msg').textContent = !words.length ? 'Paste a YouTube link first.' :
    [n && `Added ${n}.`, dup && `${dup} already in your playlist.`, bad.length && `${bad.length} not recognised as a YouTube link.`].filter(Boolean).join(' ');
  save(); render();
}

/* ---------- music files kept on this device ---------- */
const db = new Promise((ok, no) => {
  const q = indexedDB.open('sayplay', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('files');
  q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
});
db.catch(() => {});
const store = async (mode, fn) => {
  const t = (await db).transaction('files', mode), q = fn(t.objectStore('files'));
  return new Promise((ok, no) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); });
};
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
async function keepFile(f) {
  if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(f.name)) throw new Error('type');
  const id = 'f' + newId();
  await store('readwrite', o => o.put(f, id));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  return id;
}
const dropFile = id => id && store('readwrite', o => o.delete(id)).catch(() => {});
const whyNot = e => e.message === 'type' ? 'not a music file' : e.name === 'QuotaExceededError' ? 'this device is full' : 'could not be saved';
async function addFiles(files) {
  let n = 0; const bad = [];
  for (const f of files) {
    try { const file = await keepFile(f); S.items.push({ id: newId(), kind: 'file', ref: file, file, title: f.name.replace(/\.[^.]+$/, '') }); n++; }
    catch (e) { bad.push(`${f.name}: ${whyNot(e)}.`); }
  }
  $('msg').textContent = [n && `Added ${n} from this device. They play with or without internet.`, ...bad].filter(Boolean).join(' ');
  save(); render();
}
async function attach(it, f) { // an offline copy for a YouTube link
  try { const id = await keepFile(f), old = it.file; it.file = id; dropFile(old); $('msg').textContent = `“${nameOf(it)}” will play from your file when the internet is off.`; save(); render(); }
  catch (e) { $('msg').textContent = `${f.name}: ${whyNot(e)}.`; }
}
let chosen = null;
function choose(fn, many) { chosen = fn; $('file').multiple = many; $('file').value = ''; $('file').click(); }

/* ---------- list ---------- */
let editing = null;
function el(tag, cls, text, fn, label) {
  const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text;
  if (fn) e.onclick = fn; if (label) { e.title = label; e.setAttribute('aria-label', label); } return e;
}
const nameOf = i => i.title || i.kind === 'file' && 'My music' || (i.kind === 'list' ? 'YouTube playlist' : 'YouTube song') + ' ' + i.ref.slice(0, 11);
function move(i, d) { const j = i + d; if (j < 0 || j >= S.items.length) return; [S.items[i], S.items[j]] = [S.items[j], S.items[i]]; save(); render(); }
function render() {
  $('count').textContent = S.items.length ? `Your playlist (${S.items.length})` : 'Your playlist is empty';
  $('list').replaceChildren(...S.items.map((it, i) => {
    const li = el('li', (it.id === S.cur ? 'now ' : '') + (it.bad ? 'bad' : ''));
    if (editing === it.id) {
      const inp = el('input'); inp.value = urlOf(it); inp.setAttribute('aria-label', 'New link');
      const done = () => {
        const p = parseLink(inp.value.trim());
        if (!p) { $('msg').textContent = 'That is not a YouTube link.'; return; }
        if (p.ref !== it.ref) { dropFile(it.file); Object.assign(it, p, { title: '', bad: '', file: '' }); fetchTitle(it); if (S.cur === it.id && loaded) { pausePlay(); loaded = false; } }
        editing = null; $('msg').textContent = 'Link updated.'; save(); render();
      };
      inp.onkeydown = e => { if (e.key === 'Enter') done(); if (e.key === 'Escape') { editing = null; render(); } };
      li.append(inp, el('button', 'i', 'Save', done)); setTimeout(() => inp.focus()); return li;
    }
    const t = el('button', 't', `${i + 1}. ${nameOf(it)}`, () => playItem(it));
    if (it.bad) t.append(el('small', '', it.bad)); else {
      const n = [it.kind === 'list' && 'Whole playlist', it.kind === 'file' ? 'On this device' : it.file && 'Has an offline copy', !canPlay(it) && 'Needs internet'].filter(Boolean).join(' · ');
      if (n) t.append(el('small', '', n));
    }
    li.append(t, el('button', 'i', '↑', () => move(i, -1), 'Move up'), el('button', 'i', '↓', () => move(i, 1), 'Move down'),
      ...(it.kind === 'file' ? [] : [
        el('button', 'i', 'Offline', () => choose(f => attach(it, f[0]), false), 'Choose a music file you own to play when the internet is off'),
        el('button', 'i', 'Edit', () => { editing = it.id; render(); }, 'Change link')]),
      el('button', 'i', '✕', () => {
        const wasCur = S.cur === it.id;
        if (wasCur) { pausePlay(); S.cur = null; loaded = false; }
        S.items.splice(i, 1); save(); render();
        const gone = setTimeout(() => { dropFile(it.file); $('msg').textContent = ''; }, 10000);
        $('msg').replaceChildren('Removed. ', el('button', 'b', 'Undo', () => { clearTimeout(gone); S.items.splice(i, 0, it); $('msg').textContent = ''; save(); render(); }));
      }, 'Remove'));
    return li;
  }));
}

/* ---------- player ---------- */
let P = null, ready = false, loaded = false, playing = false, wanted = false, fails = 0, ducked = false;
const A = new Audio(); let onFile = false, blobUrl = ''; // onFile: the sound comes from a saved file, not YouTube
const online = () => navigator.onLine;
const canPlay = i => !!i.file || online();
const curItem = () => S.items.find(i => i.id === S.cur);
window.onYouTubeIframeAPIReady = () => {
  P = new YT.Player('yt', {
    width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, origin: location.origin },
    events: {
      onReady: () => { ready = true; setVol(); if (wanted) { wanted = false; playMusic(); } },
      onStateChange: onState, onError: onErr,
      onAutoplayBlocked: () => say('The browser blocked the sound. Press Play once, then voice will work.')
    }
  });
};
function loadApi() {
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = () => { s.remove(); say('Cannot reach YouTube. Check your internet; trying again shortly.'); setTimeout(loadApi, 5000); };
  document.head.append(s);
}
function setPlaying(v) { playing = v; document.body.classList.toggle('playing', v); $('pp').textContent = v ? 'Pause' : 'Play'; }
function setVol() { A.volume = (ducked ? Math.min(12, S.vol) : S.vol) / 100; if (ready) { P.unMute(); P.setVolume(ducked ? Math.min(12, S.vol) : S.vol); } }
function duck(v) { ducked = v; setVol(); }
function inList() { // position inside a whole-playlist item
  const it = curItem(); if (!it || onFile || it.kind !== 'list') return null;
  const l = P.getPlaylist() || [], i = P.getPlaylistIndex(); return { more: i >= 0 && i < l.length - 1, less: i > 0 };
}
function onState(e) {
  if (onFile) return;
  if (e.data === 3 && !online()) { offlineSwitch(); return; }
  if (e.data === 1) {
    fails = 0; setPlaying(true); const it = curItem(), t = P.getVideoData && P.getVideoData().title;
    if (it) { it.bad = ''; if (t && it.kind === 'video') it.title = t; save(); render(); }
    $('head').textContent = t || 'Playing';
  } else if (e.data === 2) setPlaying(false);
  else if (e.data === 0) { const l = inList(); if (!(l && l.more)) { setPlaying(false); step(1); } }
}
function onErr(e) {
  const it = curItem(); if (!it || onFile) return;
  if (!online()) { offlineSwitch(); return; }
  if (e.data === 153) { say('YouTube refused the player (error 153). Open SayPlay from its Desktop icon.'); return; }
  const l = inList(); if (l && l.more) { P.nextVideo(); return; }
  it.bad = [101, 150].includes(e.data) ? 'The owner only allows this on YouTube itself' : e.data === 100 ? 'Removed or private' : 'YouTube could not play this';
  save(); render(); setPlaying(false); loaded = false;
  if (++fails >= S.items.length) { fails = 0; say('None of these links can be played here. Try different ones.'); return; }
  say('Skipped a link that cannot be played here.'); step(1);
}
async function playFile(it) {
  let f; try { f = await store('readonly', o => o.get(it.file)); } catch {}
  if (S.cur !== it.id) return; // another song was chosen meanwhile
  if (!f) { it.bad = 'The saved file is missing. Add it again.'; it.file = ''; save(); render(); step(1); return; }
  if (ready) P.pauseVideo();
  onFile = true; loaded = true; setVol(); URL.revokeObjectURL(blobUrl);
  A.src = blobUrl = URL.createObjectURL(f); it.bad = ''; $('head').textContent = nameOf(it);
  try { await A.play(); } catch (e) { if (e.name === 'NotAllowedError') say('The browser blocked the sound. Press Play once, then voice will work.'); }
}
A.onplay = () => { fails = 0; setPlaying(true); };
A.onpause = () => { if (onFile) setPlaying(false); };
A.onended = () => step(1);
A.onerror = () => {
  const it = curItem(); if (!onFile || !it) return;
  it.bad = 'This file could not be played'; save(); render(); setPlaying(false); loaded = false;
  if (++fails >= S.items.length) { fails = 0; say('None of these can be played.'); } else step(1);
};
function playItem(it) {
  S.cur = it.id; save(); render();
  if (it.kind === 'file' || (it.file && !online())) { playFile(it); return; }
  if (!online()) { say('That song needs internet.'); return; }
  A.pause(); onFile = false;
  if (!ready) { wanted = true; say('Getting the player ready…'); return; }
  loaded = true; setVol();
  if (it.kind === 'list') P.loadPlaylist({ listType: 'playlist', list: it.ref }); else P.loadVideoById(it.ref);
}
const NOFILE = 'The internet is off and no music files are saved here. Use “Add music files” to add some.';
function offlineSwitch() { // YouTube ran out of internet: carry on with saved music
  if (onFile) return;
  if (ready) P.pauseVideo(); setPlaying(false); loaded = false;
  const it = curItem();
  if (it && it.file) playItem(it); else if (S.items.some(canPlay)) { say('The internet is off. Playing your saved music.'); step(1); } else say(NOFILE);
}
function playMusic() {
  if (!S.items.length) { say('Your playlist is empty. Paste a YouTube link first.'); return; }
  if (playing) return;
  const it = curItem();
  if (loaded && it && (onFile || online())) { onFile ? A.play().catch(() => {}) : P.playVideo(); return; }
  if (it && canPlay(it)) playItem(it); else if (S.items.some(canPlay)) S.shuffle ? playItem(pick()) : step(it ? 1 : 0); else say(NOFILE);
}
function pausePlay() { wanted = false; A.pause(); if (ready && loaded && !onFile) P.pauseVideo(); setPlaying(false); }
function pick() { const all = S.items.filter(canPlay), o = all.filter(i => i.id !== S.cur); return o.length ? o[Math.floor(Math.random() * o.length)] : all[0]; }
function step(d) { // skips what needs internet when it is off; after the last song it goes back to the first
  if (!S.items.some(canPlay)) { say(NOFILE); return; }
  if (S.shuffle && d > 0) { playItem(pick()); return; }
  const n = S.items.length, k = d < 0 ? -1 : 1; let i = S.items.findIndex(x => x.id === S.cur);
  i = i < 0 ? 0 : (i + d + n) % n;
  while (!canPlay(S.items[i])) i = (i + k + n) % n;
  playItem(S.items[i]);
}
function skip(d) { const l = loaded && ready ? inList() : null; if (l && (d > 0 ? l.more : l.less)) d > 0 ? P.nextVideo() : P.previousVideo(); else step(d); }
function volume(v) { S.vol = Math.max(0, Math.min(100, v)); $('vol').value = S.vol; save(); setVol(); }
function shuffle(v) { S.shuffle = v; $('shuf').classList.toggle('on', v); $('shuf').setAttribute('aria-pressed', v); save(); }

/* ---------- voice ---------- */
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
// loose = the mic was tapped and the sentence is finished, so short commands and song names count too
function command(text, loose) {
  const t = ' ' + text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const M = '( the| my| this| some)* ?(music|playlist|songs?|track)\\b', has = r => new RegExp(r).test(t);
  if (has('\\b(stop|pause)' + M)) return ['Stopped', pausePlay];
  if (has('\\b(next|skip)' + M)) return ['Next song', () => skip(1)];
  if (has('\\b(previous|last)' + M)) return ['Previous song', () => skip(-1)];
  if (has('\\bshuffle' + M)) return ['Shuffling', () => { shuffle(true); step(1); }];
  const n = t.match(/\bplay (?:song |track )?number (\w+)\b/);
  if (n) { const it = S.items[(NUM[n[1]] || +n[1]) - 1]; if (it) return ['Playing number ' + n[1], () => playItem(it)]; }
  if (has('\\b(play|start|resume)' + M)) return ['Playing your music', playMusic];
  if (has('\\bvolume up\\b')) return ['Louder', () => volume(S.vol + 20)];
  if (has('\\bvolume down\\b')) return ['Quieter', () => volume(S.vol - 20)];
  const w = t.trim(), known = own(w, loose);
  if (known) return known;
  if (!loose) return bare(w);
  for (const k in WORDS) if (WORDS[k].includes(w)) return act(k);
  const q = w.match(/^play (.+)$/);
  if (q) {
    const ws = q[1].split(' ').filter(x => x.length > 2);
    const best = S.items.map(i => [ws.filter(x => (i.title || '').toLowerCase().includes(x)).length, i]).sort((a, b) => b[0] - a[0])[0];
    if (best && ws.length && best[0] >= Math.ceil(ws.length / 2)) return ['Playing ' + best[1].title, () => playItem(best[1])];
  }
  return null;
}
const ACT = {
  play: ['Playing your music', playMusic], stop: ['Stopped. Say “play” to carry on', pausePlay],
  next: ['Next song', () => skip(1)], prev: ['Previous song', () => skip(-1)],
  up: ['Louder', () => volume(S.vol + 20)], down: ['Quieter', () => volume(S.vol - 20)]
};
const act = (k, brief) => [...ACT[k], brief];
// what each command sounds like to the speech service, common mishearings included
const WORDS = {
  stop: ['pause', 'stop', 'paws', 'pose', 'pours', 'pulse', 'pauls', 'paused', 'stopped', 'pause it', 'stop it', 'stop playing', 'pause now', 'stop now', 'please stop', 'please pause', 'okay stop', 'okay pause', 'ok stop', 'ok pause', 'pause pause', 'stop stop', 'pause please', 'stop please'],
  next: ['next', 'skip', 'nest', 'necks', 'next one', 'skip it', 'skip this', 'next next', 'next please'],
  prev: ['previous', 'go back', 'previous one', 'last one', 'play previous'],
  up: ['louder', 'volume up', 'turn it up', 'turn up', 'increase volume', 'increase the volume', 'raise the volume', 'louder please'],
  down: ['quieter', 'softer', 'lower', 'volume down', 'turn it down', 'turn down', 'reduce volume', 'reduce the volume', 'lower the volume', 'quieter please'],
  play: ['play', 'resume', 'continue', 'played', 'play it', 'play now', 'please play', 'play play', 'carry on', 'play please']
};
const plain = x => x.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
const isBusy = () => playing || wanted || (ready && loaded && !onFile && P.getPlayerState && P.getPlayerState() === 3); // 3 = still loading
const fits = k => k === 'play' ? !isBusy() : k === 'stop' ? isBusy() : k === 'next' || k === 'prev' ? playing : true;
// words SayPlay was taught for this person's voice
function own(w, loose) { const k = Object.hasOwn(S.learn, w) && S.learn[w]; return k && ACT[k] && (loose || fits(k)) ? act(k, true) : null; }
// hands-free: a short command must be the whole phrase, or a clear “pause” or “stop” at the end of what was heard
function bare(w) {
  for (const k in WORDS) if (WORDS[k].includes(w)) return fits(k) ? act(k, true) : null;
  const m = w.match(/^(.*) (pause|stop)$/);
  if (m && isBusy() && !/\b(dont|don t|never|cant|can t|wont|won t|not|didnt|didn t|non|to)$/.test(m[1]) && (m[2] === 'pause' || m[1].split(' ').length < 4)) return act('stop', true);
  return null;
}
// after a tap, the closest command wins if it is close enough and clearly ahead of the others
function near(alts) {
  const dist = (a, b) => { let p = [...b].map((_, i) => i + 1); p.unshift(0);
    for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(c[j - 1] + 1, p[j] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; } return p[b.length]; };
  const best = {};
  for (const x of alts.map(plain)) if (x.length > 3) for (const k in WORDS)
    for (const v of [...WORDS[k], ...{ play: ['play music', 'play my music'], stop: ['stop music', 'pause music', 'stop the music'], next: ['next song'], prev: ['previous song'] }[k] || []])
      best[k] = Math.max(best[k] || 0, 1 - dist(x, v) / Math.max(x.length, v.length));
  const [a, b] = Object.entries(best).sort((x, y) => y[1] - x[1]);
  return a && a[1] >= 0.66 && a[1] - b[1] >= 0.12 ? act(a[0]) : null;
}
function learn(text, k) {
  const w = plain(text); if (!w || w.split(' ').length > 3) return false;
  const c = command(w, true); if (c && c[0] !== ACT[k][0]) return false; // already means something else
  if (c && WORDS[k].includes(w)) return false;
  S.learn[w] = k; save(); return true;
}
function askMeant(text) { // one press teaches SayPlay what it misheard
  if (plain(text).split(' ').length > 3) return;
  $('meant').replaceChildren(...[['play', 'Play'], ['stop', 'Pause'], ['next', 'Next'], ['prev', 'Previous'], ['up', 'Louder'], ['down', 'Quieter']].map(([k, n]) =>
    el('button', 'b', n, () => { learn(text, k); $('meant').replaceChildren(); say(`Got it. “${text}” now means ${n.toLowerCase()}.`); ACT[k][1](); })));
}
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let localVoice = false;
/* Two ways to listen: straight from the microphone, or through a cleaned-up microphone that removes the app's own music.
   Laptops differ in which one works, so SayPlay tries each and remembers the one that heard you. */
let mic = null;
async function openMic() {
  if (mic && mic.readyState === 'live') return mic;
  try {
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    if (S.device) audio.deviceId = { exact: S.device };
    mic = (await navigator.mediaDevices.getUserMedia({ audio })).getAudioTracks()[0];
  } catch (e) { mic = null; if (S.device && e.name !== 'NotAllowedError') { S.device = ''; save(); } }
  return mic;
}
function closeMic() { closeEars(); if (mic) mic.stop(); mic = null; }
/* Voice pack that understands commands without internet, where the browser offers one. */
const PACK = { langs: ['en-US'], processLocally: true };
async function checkVoice() {
  if (!SR || !SR.available) return;
  try { const a = await SR.available(PACK); localVoice = a === 'available'; $('pack').hidden = localVoice || a === 'unavailable'; } catch {}
}
async function getVoice() {
  $('pack').disabled = true; say('Downloading the offline voice pack…'); let ok = false;
  try { ok = await SR.install(PACK); } catch {}
  $('pack').disabled = false; say(ok ? 'Done. Voice now works without internet too.' : 'The voice pack did not download. Try again later.'); checkVoice();
}
const HINTS = ['pause', 'stop', 'play', 'play music', 'next', 'next song', 'previous song', 'louder', 'quieter'];
let noHints = false;
function hint(r) { // the on-device recogniser can be told which words to expect
  if (noHints || !window.SpeechRecognitionPhrase) return;
  try { r.phrases = HINTS.map(h => new SpeechRecognitionPhrase(h, 5)); } catch { noHints = true; }
}
/* Dips the music the moment someone speaks, so the command itself is heard. */
let ears = null, base = 0.004, voiced = 0, dipEnd = 0, firm = 3, misses = 0;
function loudness() { ears.an.getFloatTimeDomainData(ears.buf); let t = 0; for (const v of ears.buf) t += v * v; return Math.sqrt(t / ears.buf.length); }
async function openEars() {
  const t = await openMic(); if (!t || (ears && ears.t === t)) return;
  closeEars(); const cx = new AudioContext(), an = cx.createAnalyser(); an.fftSize = 2048;
  cx.createMediaStreamSource(new MediaStream([t])).connect(an); cx.resume().catch(() => {});
  ears = { t, cx, an, buf: new Float32Array(2048), timer: setInterval(watch, 50) };
}
function closeEars() { if (ears) { clearInterval(ears.timer); ears.cx.close(); ears = null; } if (ducked) duck(false); }
function watch() {
  const l = loudness(), now = Date.now();
  if (!playing) { voiced = 0; if (ducked) duck(false); return; }
  const loud = l > Math.max(0.01, base * firm);
  voiced = loud ? voiced + 1 : 0;
  if (!loud) base += (l - base) * (l < base ? 0.1 : 0.02); else base += (l - base) * 0.004; // a long loud passage becomes the new normal
  if (voiced >= 3) { if (!ducked) duck(true); dipEnd = now + 2500; }
  else if (ducked && now > dipEnd) { duck(false); if (++misses > 2) { misses = 0; firm = Math.min(8, firm * 1.3); } } // the song itself set it off: be less jumpy
}
let rec = null, tapped = false, held = false, testing = false, retry = 300, stuck, again, trial = 0, swap = false;
const LANGS = () => [...new Set([S.lang, 'en-US'])];
const ways = () => LANGS().flatMap(l => S.device ? [['clean', l]] : [['plain', l], ['clean', l]]);
const lamp = () => document.body.classList.toggle('listening', !!rec);
function release() { // the tap is over: let the music carry on
  tapped = false; const h = held; held = false; if (h && !playing) playMusic();
}
async function listen() {
  if (rec || testing) return;
  clearTimeout(again);
  const mine = tapped, w = ways(), off = localVoice && (!online() || (!mine && swap)); // on-device also takes turns when nothing is heard
  // hands-free with music playing needs the cleaned-up microphone; otherwise use what worked last
  const [way, lang] = S.way && w.some(x => x.join() === S.way) && !trial ? S.way.split(',') : w[trial % w.length];
  const clean = way === 'clean' || (!mine && playing && !trial && !swap);
  const r = rec = new SR(); let done = false, heard = '', err = '', sound = false, wait = null, last = -1;
  const hush = () => { clearTimeout(wait); wait = null; };
  r.lang = off ? 'en-US' : lang; if (off) { r.processLocally = true; hint(r); }
  r.interimResults = true; r.maxAlternatives = 5; r.continuous = !mine;
  const go = (c, i, final) => {
    if (done) return; hush(); say(c[0] + '.'); $('meant').replaceChildren(); misses = 0; firm = Math.max(3, firm * 0.8); retry = 60;
    if (mine) { done = true; r.abort(); const h = held; tapped = held = false; c[1](); if (h && /^(Louder|Quieter)/.test(c[0])) playMusic(); return; }
    if (final && clean) last = i; else { done = true; r.abort(); } // keep the same session where possible: no deaf gap
    if (ducked) duck(false); c[1]();
  };
  r.onstart = () => { lamp(); if (mine) say('Listening… say “Play music”.'); };
  r.onsoundstart = r.onspeechstart = () => { sound = true; };
  r.onresult = e => {
    if (done) return; retry = 100;
    if (!heard) { S.way = [way, lang].join(); trial = 0; save(); }
    for (let i = Math.max(e.resultIndex, last + 1); i < e.results.length; i++) {
      const res = e.results[i], alts = [...res].map(x => x.transcript.trim()).filter(Boolean); heard = alts[0] || heard;
      let c = null;
      for (const x of alts) if (c = command(x, mine && res.isFinal)) break;
      if (!c && mine && res.isFinal) c = near(alts);
      if (c && c[2] && !res.isFinal) { if (!wait) wait = setTimeout(go, 300, c, i, false); } // it might be the start of a longer phrase
      else if (c) { go(c, i, res.isFinal); if (done) return; continue; }
      else hush();
      if (mine) { say(res.isFinal ? `I heard “${heard}”. What did you mean?` : heard); if (res.isFinal) askMeant(heard); }
      else $('ear').textContent = 'Heard: ' + heard.slice(-60);
    }
  };
  r.onerror = e => { err = e.error; };
  r.onend = () => {
    if (rec !== r) return;
    rec = null; hush(); clearTimeout(stuck); lamp();
    if (tapped && !mine) { listen(); return; } // a tap took over from hands-free listening
    let msg = '';
    if (err === 'phrases-not-supported') noHints = true;
    if (err === 'not-allowed' || err === 'service-not-allowed') { off0(); msg = 'The microphone is blocked. Allow it with the icon in the window’s title bar, and check Windows Settings, Privacy, Microphone.'; }
    else if (err === 'audio-capture') { off0(); msg = 'No microphone was found. Press “Check microphone”.'; }
    else if (err === 'network') { retry = Math.min(retry * 2, 15000); if (mine) msg = localVoice ? 'Voice did not start. Tap again.' : 'The voice service could not be reached. Check your internet, or use the Play button.'; }
    else if (!done && !heard && err !== 'aborted') {
      if (mine) { trial++; msg = sound ? 'I heard a sound but no words. Tap again and speak a little louder.' : 'No sound reached me. Press “Check microphone” to see which microphone is in use.'; }
      else if (playing) swap = !swap; // hands-free heard nothing over the music: try the other way next
      else if (!S.way && err === 'language-not-supported') trial++;
    }
    if (mine && tapped) release();
    if (msg) say(msg);
    if (!S.hands) closeMic();
    if (S.hands) again = setTimeout(() => { if (S.hands) listen(); }, retry);
  };
  if (S.hands) await openEars();
  const t = clean ? await openMic() : null;
  if (rec !== r) return;
  if (tapped && !mine) { rec = null; listen(); return; }
  try { t ? r.start(t) : r.start(); } catch { rec = null; if (mine) { trial++; release(); say('Voice did not start. Tap again.'); } return; }
  if (mine) stuck = setTimeout(() => { if (rec === r) r.stop(); }, 9000);
}
function off0() { S.hands = $('hf').checked = false; save(); closeMic(); }
function stopEar() { // end the current session even if the browser never confirms it
  const r = rec; if (!r) return; try { r.abort(); } catch {}
  setTimeout(() => { if (rec === r) { rec = null; lamp(); if (tapped || S.hands) listen(); } }, 900);
}
function tap() {
  if (!SR) { say('Voice needs Google Chrome or Microsoft Edge.'); return; }
  if (testing) return;
  if (tapped) { release(); stopEar(); say('Tap, then say “Play music”.'); return; }
  if (!S.auto) { S.auto = true; S.hands = $('hf').checked = true; save(); } // from the first tap on, “stop” needs no tap
  $('meant').replaceChildren(); tapped = true; if (playing) { pausePlay(); held = true; } // silence, so you are heard over the music
  say('Listening…'); if (rec) stopEar(); else listen();
}
function hands(v) {
  S.hands = $('hf').checked = v; S.auto = true; save(); if (!SR) return;
  if (v) { say('Listening all the time. Just say “play music”, “stop” or “pause”.'); listen(); } else { stopEar(); closeMic(); $('ear').textContent = ''; }
}
/* Shows how loudly the microphone hears you, and lets you pick another one. */
async function checkMic() {
  if (testing) return;
  if (tapped) release();
  const resume = playing; testing = true; pausePlay(); stopEar(); closeMic(); $('test').disabled = true; $('meter').hidden = false;
  try {
    const t = await openMic();
    if (!t) { say('Windows did not let SayPlay use a microphone. Check Windows Settings, Privacy, Microphone.'); return; }
    const used = t.getSettings().deviceId, list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications');
    $('dev').replaceChildren(...list.map(d => { const o = el('option', '', d.label || 'Microphone'); o.value = d.deviceId; o.selected = d.deviceId === used; return o; }));
    const cx = new AudioContext(), an = cx.createAnalyser(), buf = new Float32Array(an.fftSize); await cx.resume();
    cx.createMediaStreamSource(new MediaStream([t])).connect(an);
    let top = 0; const end = Date.now() + 6000; say('Say something now, and watch the bar move…');
    while (Date.now() < end) {
      an.getFloatTimeDomainData(buf); const l = Math.max(...buf.map(Math.abs)); top = Math.max(top, l);
      $('level').value = Math.min(1, l * 3); await new Promise(r => setTimeout(r, 60));
    }
    cx.close(); $('level').value = 0;
    say(t.muted || top < 0.004 ? `“${t.label}” is silent. Pick another microphone below, or unmute it in Windows Settings, Sound.`
      : top < 0.04 ? `“${t.label}” hears you, but very faintly. Raise its volume in Windows Settings, Sound, or move closer.`
      : `“${t.label}” hears you well. Tap the record and say “Play music”.`);
  } catch (e) { say('The microphone check failed: ' + e.message); }
  finally { closeMic(); testing = false; $('test').disabled = false; if (resume) playMusic(); if (S.hands) again = setTimeout(listen, 4000); }
}

/* Learns how this person's voice comes out of the speech service. */
function hear() {
  return new Promise(ok => {
    const r = new SR(); let out = null, timer; const end = () => { clearTimeout(timer); ok(out); };
    r.lang = (S.way || '').split(',')[1] || S.lang; r.maxAlternatives = 5; r.onresult = e => { out = [...e.results[0]].map(x => x.transcript); };
    r.onend = end; timer = setTimeout(() => { try { r.abort(); } catch {} end(); }, 8000);
    try { r.start(); } catch { end(); }
  });
}
let teaching = false;
async function teach() {
  if (teaching) { teaching = false; return; }
  if (testing || !SR) return;
  if (tapped) release();
  const resume = playing; testing = teaching = true; pausePlay(); stopEar(); closeMic(); $('meant').replaceChildren(); $('teach').textContent = 'Stop teaching';
  await new Promise(r => setTimeout(r, 1000)); let ok = 0, n = 0, miss = 0;
  for (const [k, word] of [['stop', 'Pause'], ['stop', 'Stop'], ['play', 'Play'], ['next', 'Next'], ['prev', 'Previous'], ['up', 'Louder'], ['down', 'Quieter']]) for (let turn = 1; turn <= 2 && teaching; turn++) {
    say(`Say “${word}” (${turn} of 2)`); document.body.classList.add('listening');
    const alts = await hear(); document.body.classList.remove('listening'); n++;
    if (!alts) { if (++miss >= 3) { teaching = false; } continue; }
    miss = 0; ok++; learn(alts[0], k); if (alts[1] && !command(alts[1], true)) learn(alts[1], k);
    $('ear').textContent = 'Heard: ' + alts[0]; await new Promise(r => setTimeout(r, 400));
  }
  testing = teaching = false; $('teach').textContent = 'Teach it my voice';
  say(miss >= 3 ? 'I could not hear you. Press “Check microphone” first.' : `Done. I heard ${ok} of ${n} and will remember how you say them.`);
  if (resume) playMusic(); if (S.hands) again = setTimeout(listen, 1500);
}

/* ---------- wiring ---------- */
$('mic').onclick = tap; $('add').onclick = addLinks;
$('pp').onclick = () => playing ? pausePlay() : playMusic();
$('next').onclick = () => skip(1); $('prev').onclick = () => skip(-1);
$('shuf').onclick = () => shuffle(!S.shuffle);
$('vol').oninput = e => volume(+e.target.value);
$('hf').onchange = e => hands(e.target.checked);
$('lang').onchange = e => { S.lang = e.target.value; S.way = ''; trial = 0; save(); stopEar(); };
document.addEventListener('keydown', e => { if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) tap(); });
$('vol').value = S.vol; $('lang').value = S.lang; $('hf').checked = S.hands; shuffle(S.shuffle);
$('file').onchange = e => { if (chosen && e.target.files.length) chosen([...e.target.files]); };
$('addf').onclick = () => choose(addFiles, true); $('pack').onclick = getVoice;
document.addEventListener('keydown', e => { if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); $('pp').click(); } });
const net = () => { $('net').hidden = online(); render(); };
addEventListener('online', net); addEventListener('offline', net);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
net(); checkVoice(); loadApi(); S.items.filter(i => !i.title).forEach(fetchTitle);
$('test').onclick = checkMic; $('teach').onclick = teach;
$('dev').onchange = e => { S.device = e.target.value === 'default' ? '' : e.target.value; S.way = ''; trial = 0; save(); checkMic(); };
if (S.hands && SR) listen();
