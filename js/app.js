// Piano Argentino: wires the map, keyboard, audio and player together.
(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const PROV = window.PROVINCES; // sorted south -> north
  const N = PROV.length; // 24
  const LOW = 53; // F3 = Tierra del Fuego, F#3 = Islas Malvinas ... E5 = Jujuy

  const ABBR = {
    'AR-V': 'TDF', 'AR-Z': 'SCZ', 'AR-U': 'CHU', 'AR-R': 'RN', 'AR-Q': 'NQN', 'AR-L': 'LP',
    'AR-B': 'BA', 'MALV': 'MALV', 'AR-M': 'MZA', 'AR-D': 'SL', 'AR-X': 'CBA', 'AR-E': 'ER',
    'AR-J': 'SJ', 'AR-S': 'SF', 'AR-F': 'LR', 'AR-W': 'CTES', 'AR-G': 'SDE', 'AR-K': 'CAT',
    'AR-T': 'TUC', 'AR-N': 'MIS', 'AR-H': 'CHA', 'AR-P': 'FSA', 'AR-A': 'SAL', 'AR-Y': 'JUJ',
  };

  const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const noteName = (m) => NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1);
  const isBlack = (m) => [1, 3, 6, 8, 10].includes(m % 12);
  // Any MIDI pitch -> province index (octave-folded into the 24-key range).
  const fold = (m) => {
    while (m < LOW) m += 12;
    while (m >= LOW + N) m -= 12;
    return m - LOW;
  };
  const fmtTime = (s) => {
    s = Math.max(0, Math.floor(s));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };

  // ---------- colours: cold south -> warm north ----------
  function hsl(h, s, l) {
    const a = s * Math.min(l, 1 - l);
    const f = (n) => {
      const k = (n + h / 30) % 12;
      return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    };
    return [f(0), f(8), f(4)];
  }
  const COLORS = PROV.map((_, i) => hsl((((265 - (i * 275) / (N - 1)) % 360) + 360) % 360, 0.85, 0.6));
  const BASE = [32, 41, 62];
  const WHITE = [255, 255, 255];
  const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  const mix = (a, b, t) => [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];

  const $ = (id) => document.getElementById(id);
  function svgEl(tag, attrs, parent) {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    parent.appendChild(el);
    return el;
  }

  // ---------- build the map ----------
  const svg = $('map');
  const mapWrap = $('mapWrap');
  const [vx, vy, vw, vh] = window.MAP_VIEWBOX;
  svg.setAttribute('viewBox', `${vx - 6} ${vy - 6} ${vw + 12} ${vh + 12}`);
  const defs = svgEl('defs', {}, svg);
  const filter = svgEl('filter', { id: 'bloom', x: '-40%', y: '-40%', width: '180%', height: '180%' }, defs);
  svgEl('feGaussianBlur', { stdDeviation: '7' }, filter);
  const gBase = svgEl('g', {}, svg);
  const gGlow = svgEl('g', { class: 'glows', filter: 'url(#bloom)' }, svg);
  const gFx = svgEl('g', {}, svg);
  const gLbl = svgEl('g', {}, svg);

  const fillEls = [];
  const glowEls = [];
  const fxPos = [];
  PROV.forEach((p, i) => {
    if (p.id === 'MALV') {
      // The islands are tiny: an invisible circle makes them easy to hit.
      svgEl('circle', { cx: p.cx, cy: p.cy, r: 30, class: 'hit', 'data-i': i }, gBase);
      svgEl('text', { x: p.cx, y: p.cy + 26, class: 'map-tag' }, gBase).textContent = p.name;
    }
    const path = svgEl('path', { d: p.d, class: 'prov', 'data-i': i }, gBase);
    fillEls[i] = [path];
    glowEls[i] = [svgEl('path', { d: p.d, fill: rgb(COLORS[i]), opacity: 0 }, gGlow)];
    fxPos[i] = [p.cx, p.cy];
    svgEl('text', { x: p.cx, y: p.cy, class: 'lbl' }, gLbl).textContent = noteName(LOW + i);
  });

  // CABA: shown on the map as a marker, but it is not a key (clicking it plays nothing).
  const CABA = window.CABA;
  if (CABA) {
    svgEl('path', { d: CABA.d, class: 'caba' }, gBase);
    const bx = CABA.cx + 40, by = CABA.cy - 16;
    svgEl('line', { x1: CABA.cx, y1: CABA.cy, x2: bx, y2: by, class: 'leader' }, gBase);
    svgEl('circle', { cx: CABA.cx, cy: CABA.cy, r: 2.5, class: 'caba' }, gBase);
    svgEl('text', { x: bx + 4, y: by, class: 'map-tag start' }, gBase).textContent = 'CABA';
  }

  // ---------- build the keyboard ----------
  const keysEl = $('keys');
  const keyLit = [];
  const whiteCount = PROV.filter((_, i) => !isBlack(LOW + i)).length;
  let whitesSoFar = 0;
  PROV.forEach((p, i) => {
    const black = isBlack(LOW + i);
    const k = document.createElement('div');
    k.className = 'key ' + (black ? 'black' : 'white');
    k.dataset.i = i;
    k.style.setProperty('--c', rgb(COLORS[i]));
    if (black) k.style.left = `calc(${(whitesSoFar * 100) / whiteCount}% - var(--bw) / 2)`;
    else whitesSoFar++;
    k.innerHTML = `<span class="lit"></span><span class="kl">${ABBR[p.id] || ''}</span>`;
    keyLit[i] = k.firstChild;
    keysEl.appendChild(k);
  });

  // ---------- audio + visual note state ----------
  const engine = new window.AudioEngine();
  // Each visual note: {i, on, off, lvl, fired, live}
  const vis = [];
  const paint = new Float32Array(N);
  let maxPaint = 0;
  let totalNotes = 0;
  let keepPaint = true;
  let hoverIdx = -1;

  const player = new window.Player(engine, {
    onNote(e, at, dur) {
      vis.push({ i: fold(e.midi), on: at, off: at + dur, lvl: 0.55 + 0.45 * (e.vel ?? 0.8), fired: false });
    },
    onHalt(now) {
      for (let k = vis.length - 1; k >= 0; k--) {
        const v = vis[k];
        if (v.live) continue;
        if (v.on > now) vis.splice(k, 1);
        else if (v.off > now) v.off = now;
      }
    },
    onState: updateTransport,
  });

  function clearPaint() {
    paint.fill(0);
    maxPaint = 0;
    totalNotes = 0;
    statsDirty = true;
  }

  // ---------- pointer interaction (map + keyboard, multi-touch, glissando) ----------
  const live = new Map(); // pointerId -> {i, h}

  function startLive(i) {
    const ctx = engine.ensure();
    const now = ctx.currentTime;
    const voice = engine.voice(LOW + i, now, 0.85);
    const v = { i, on: now, off: Infinity, lvl: 1, fired: false, live: true };
    vis.push(v);
    return { voice, v };
  }
  function endLive(h) {
    if (!h) return;
    const now = engine.now;
    h.voice.release(now);
    h.v.off = now;
  }
  function idxAt(x, y) {
    const el = document.elementFromPoint(x, y);
    const t = el && el.closest && el.closest('[data-i]');
    return t ? Number(t.dataset.i) : -1;
  }
  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const t = e.target.closest('[data-i]');
    if (!t) return;
    e.preventDefault();
    const prev = live.get(e.pointerId);
    if (prev) endLive(prev.h);
    const i = Number(t.dataset.i);
    live.set(e.pointerId, { i, h: startLive(i) });
    hideTip();
  }
  function onUp(e) {
    const p = live.get(e.pointerId);
    if (!p) return;
    endLive(p.h);
    live.delete(e.pointerId);
  }
  svg.addEventListener('pointerdown', onDown);
  keysEl.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('pointermove', (e) => {
    const p = live.get(e.pointerId);
    if (p) {
      const i = idxAt(e.clientX, e.clientY);
      if (i !== p.i) {
        endLive(p.h);
        p.i = i;
        p.h = i >= 0 ? startLive(i) : null;
      }
      return;
    }
    if (e.pointerType === 'mouse') hover(e);
  });
  window.addEventListener('blur', () => {
    live.forEach((p) => endLive(p.h));
    live.clear();
  });

  // ---------- tooltip ----------
  const tip = $('tooltip');
  function hover(e) {
    const t = e.target.closest && e.target.closest('[data-i]');
    const i = t ? Number(t.dataset.i) : -1;
    hoverIdx = i;
    if (i < 0) return hideTip();
    tip.style.setProperty('--c', rgb(COLORS[i]));
    tip.innerHTML = `<b>${PROV[i].name}</b> · ${noteName(LOW + i)}`;
    tip.style.left = e.clientX + 14 + 'px';
    tip.style.top = e.clientY + 14 + 'px';
    tip.hidden = false;
  }
  function hideTip() {
    tip.hidden = true;
  }
  document.addEventListener('mouseleave', () => {
    hoverIdx = -1;
    hideTip();
  });

  // ---------- effects fired when a note becomes audible ----------
  const ticker = $('ticker');
  const tName = $('tName');
  const tNote = $('tNote');
  let tickerAt = 0;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function onFire(v) {
    paint[v.i] += 1;
    if (paint[v.i] > maxPaint) maxPaint = paint[v.i];
    totalNotes++;
    statsDirty = true;
    if (!reduceMotion && gFx.childElementCount < 40) {
      const [x, y] = fxPos[v.i];
      const c = svgEl('circle', { cx: x, cy: y, r: 14, class: 'ripple' }, gFx);
      c.style.stroke = rgb(COLORS[v.i]);
      c.addEventListener('animationend', () => c.remove());
    }
    const t = performance.now();
    if (t - tickerAt > 70) {
      tickerAt = t;
      tName.textContent = PROV[v.i].name;
      tNote.textContent = noteName(LOW + v.i);
      ticker.style.setProperty('--c', rgb(COLORS[v.i]));
      ticker.classList.add('on');
    }
  }

  // ---------- render loop ----------
  const inten = new Float32Array(N);
  const lastFill = new Array(N).fill('');
  const lastGlow = new Float32Array(N).fill(-1);
  const lastKey = new Float32Array(N).fill(-1);
  let statsDirty = true;
  let statsAt = 0;
  let seeking = false;
  let lastCur = '';

  function frame(ts) {
    const ctx = engine.ctx;
    const now = ctx ? ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) : 0;

    inten.fill(0);
    let w = 0;
    for (let k = 0; k < vis.length; k++) {
      const v = vis[k];
      if (now < v.on) {
        vis[w++] = v;
        continue;
      }
      if (!v.fired) {
        v.fired = true;
        onFire(v);
      }
      const held = Math.min(now, v.off) - v.on;
      let a = v.lvl * (0.78 + 0.22 * Math.exp(-held * 5));
      if (now > v.off) {
        a *= Math.exp(-(now - v.off) * 5.5);
        if (a < 0.008) continue; // fully faded: drop it
      }
      vis[w++] = v;
      if (a > inten[v.i]) inten[v.i] = a;
    }
    vis.length = w;

    for (let i = 0; i < N; i++) {
      const p = keepPaint && paint[i] ? 0.2 + 0.5 * Math.sqrt(paint[i] / maxPaint) : 0;
      const it = Math.min(1, inten[i]);
      const k = Math.min(1, Math.max(p, it) + (i === hoverIdx ? 0.14 : 0));
      let c = mix(BASE, COLORS[i], k);
      if (it > 0) c = mix(c, WHITE, it * 0.3);
      const s = rgb(c);
      if (s !== lastFill[i]) {
        lastFill[i] = s;
        for (const el of fillEls[i]) el.style.fill = s;
      }
      const g = Math.round(it * 50) / 50;
      if (g !== lastGlow[i]) {
        lastGlow[i] = g;
        for (const el of glowEls[i]) el.setAttribute('opacity', (g * 0.9).toFixed(2));
      }
      const kk = Math.round(Math.max(it, p * 0.55) * 50) / 50;
      if (kk !== lastKey[i]) {
        lastKey[i] = kk;
        keyLit[i].style.opacity = kk;
      }
    }

    if (player.duration) {
      const pos = player.position();
      if (!seeking) seekEl.value = Math.round((pos / player.duration) * 1000);
      const cur = fmtTime(seeking ? (seekEl.value / 1000) * player.duration : pos);
      if (cur !== lastCur) tCur.textContent = lastCur = cur;
    }

    if (statsDirty && ts - statsAt > 300) {
      statsAt = ts;
      statsDirty = false;
      renderStats();
    }

    requestAnimationFrame(frame);
  }

  // ---------- stats ----------
  const statsEl = $('stats');
  const noteCount = $('noteCount');
  function renderStats() {
    const top = [...Array(N).keys()]
      .filter((i) => paint[i] > 0)
      .sort((a, b) => paint[b] - paint[a])
      .slice(0, 6);
    noteCount.textContent = totalNotes ? `· ${totalNotes} notes` : '';
    if (!top.length) {
      statsEl.innerHTML = '<li class="empty">Reproduce algo para ver qué provincias son las mas tocadas.</li>';
      return;
    }
    statsEl.innerHTML = top
      .map((i) => {
        const c = rgb(COLORS[i]);
        return `<li><span class="sw" style="background:${c}"></span><span class="sn">${PROV[i].name}</span>` +
          `<span class="sb"><i style="width:${((paint[i] / maxPaint) * 100).toFixed(1)}%;background:${c}"></i></span>` +
          `<span class="sv">${paint[i]}</span></li>`;
      })
      .join('');
  }

  // ---------- songs + transport ----------
  const songsEl = $('songs');
  const playBtn = $('playBtn');
  const seekEl = $('seek');
  const tCur = $('tCur');
  const tDur = $('tDur');
  let songList = window.SongLib.songs.slice();
  let current = null;

  function renderSongs() {
    songsEl.innerHTML = '';
    for (const s of songList) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'song' + (s === current ? ' on' : '');
      const st = document.createElement('span');
      st.className = 'st';
      st.textContent = s.title;
      const sc = document.createElement('span');
      sc.className = 'sc';
      sc.textContent = s.composer;
      b.append(st, sc);
      b.addEventListener('click', () => select(s, true));
      songsEl.appendChild(b);
    }
  }

  function select(song, autoplay) {
    current = song;
    player.load(song);
    clearPaint();
    $('nowTitle').textContent = song.title;
    $('nowSub').textContent = `${song.composer} · ${song.notes.length} notes`;
    tDur.textContent = fmtTime(player.duration);
    renderSongs();
    if (autoplay) player.play();
    updateTransport();
  }

  const ICON_PLAY = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor"/><rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor"/></svg>';
  function updateTransport() {
    const playing = player.state === 'playing';
    playBtn.innerHTML = playing ? `${ICON_PAUSE} Pausa` : `${ICON_PLAY} Play`;
  }

  function togglePlay() {
    if (player.state === 'playing') return player.pause();
    if (player.pos === 0 || player.pos >= player.duration) clearPaint();
    player.play();
  }

  playBtn.addEventListener('click', togglePlay);
  $('stopBtn').addEventListener('click', () => player.stop());
  seekEl.addEventListener('pointerdown', () => (seeking = true));
  seekEl.addEventListener('input', () => (seeking = true));
  seekEl.addEventListener('change', () => {
    player.seek((seekEl.value / 1000) * player.duration);
    seeking = false;
  });

  const speedOut = $('speedOut');
  $('speed').addEventListener('input', (e) => {
    const s = Number(e.target.value);
    player.setSpeed(s);
    speedOut.textContent = s.toFixed(2) + '×';
  });
  $('volume').addEventListener('input', (e) => engine.setVolume(Number(e.target.value)));
  $('instr').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    engine.instrument = b.dataset.v;
    for (const x of $('instr').children) x.classList.toggle('on', x === b);
  });
  $('keepPaint').addEventListener('change', (e) => (keepPaint = e.target.checked));
  $('showLabels').addEventListener('change', (e) => mapWrap.classList.toggle('show-labels', e.target.checked));
  $('clearBtn').addEventListener('click', clearPaint);

  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (['INPUT', 'BUTTON', 'TEXTAREA', 'SELECT'].includes(tag)) return;
    e.preventDefault();
    togglePlay();
  });

  // ---------- MIDI files ----------
  const midiMsg = $('midiMsg');
  function msg(text, kind) {
    midiMsg.textContent = text;
    midiMsg.className = 'hint' + (kind ? ' ' + kind : '');
  }
  async function loadMidiFile(file) {
    try {
      const { notes } = window.MidiLib.parse(await file.arrayBuffer());
      const song = {
        id: 'midi',
        title: file.name.replace(/\.(mid|midi)$/i, ''),
        composer: 'Your MIDI',
        notes,
        custom: true,
      };
      songList = songList.filter((s) => !s.custom).concat(song);
      select(song, true);
      msg(`Loaded ${notes.length} notes from ${file.name}.`, 'ok');
    } catch (err) {
      msg(`Couldn't read that file: ${err.message}.`, 'err');
    }
  }
  $('midiInput').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) loadMidiFile(f);
    e.target.value = '';
  });

  const drop = $('drop');
  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    dragDepth++;
    drop.classList.add('on');
  });
  window.addEventListener('dragleave', () => {
    if (--dragDepth <= 0) {
      dragDepth = 0;
      drop.classList.remove('on');
    }
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    drop.classList.remove('on');
    const f = e.dataTransfer.files[0];
    if (f) loadMidiFile(f);
  });

  // ---------- go ----------
  select(songList[0], false);
  renderStats();
  requestAnimationFrame(frame);
})();
