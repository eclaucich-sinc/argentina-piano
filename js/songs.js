// Built-in songs (all public domain), written in a tiny text notation:
//   "E4:1 E4 F4 G4 | C4+E4+G4:2 r:1"
//   note[:beats]   duration carries over to following notes until changed
//   a+b+c          chord      r   rest      |   bar line (ignored)
//   T120           change tempo (beats per minute) from here on
(() => {
  'use strict';

  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function toMidi(name) {
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
    if (!m) throw new Error('Bad note: ' + name);
    return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }

  function parseVoice(src, bpm, vel) {
    const out = [];
    let t = 0, dur = 1, spb = 60 / bpm;
    for (const tok of src.trim().split(/\s+/)) {
      if (!tok || tok === '|') continue;
      if (tok[0] === 'T') { spb = 60 / Number(tok.slice(1)); continue; }
      const [p, d] = tok.split(':');
      if (d !== undefined) dur = Number(d);
      const len = dur * spb;
      if (p !== 'r') for (const n of p.split('+')) out.push({ t, dur: len, midi: toMidi(n), vel });
      t += len;
    }
    return out;
  }

  const rep = (s, n) => Array(n).fill(s).join(' ');
  const shift = (s, oct) => s.replace(/([A-G][#b]?)(-?\d)/g, (_, n, o) => n + (Number(o) + oct));
  // Broken chords: each chord name expands to its 4-note shape at `beats` per note.
  const arp = (names, shapes, beats) =>
    names.map((c) => shapes[c].split(' ').map((n, j) => (j ? n : `${n}:${beats}`)).join(' ')).join(' ');

  // ---------- Gira federal: every province in order ----------
  function tour() {
    const notes = [];
    let t = 0.1;
    const add = (midi, dur, vel = 0.7) => notes.push({ t, dur, midi, vel });
    for (let i = 0; i < 24; i++) { add(53 + i, 0.3); t += 0.11; }
    t += 0.25;
    for (let i = 23; i >= 0; i--) { add(53 + i, 0.3); t += 0.085; }
    t += 0.4;
    const penta = [53, 55, 57, 60, 62, 65, 67, 69, 72, 74];
    for (let r = 0; r < 2; r++) {
      for (const m of penta) { add(m, 0.5, 0.75); t += 0.09; }
      for (const m of penta.slice(1, -1).reverse()) { add(m, 0.5, 0.75); t += 0.09; }
    }
    t += 0.2;
    [53, 60, 65, 69, 72, 76].forEach((m, k) => notes.push({ t: t + k * 0.06, dur: 3, midi: m, vel: 0.75 }));
    return notes;
  }

  // ---------- Ode to Joy ----------
  const odeMelody = `
    E4:1 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2 |
    E4:1 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2 |
    D4:1 D4 E4 C4 | D4 E4:0.5 F4 E4:1 C4 | D4 E4:0.5 F4 E4:1 D4 | C4 D4 G3:2 |
    E4:1 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2 |
    C4+E4+G4+C5:4`;
  const odeShapes = { C: 'C3 G3 C4 G3', G: 'G2 D3 B3 D3' };
  // two chords per bar, 16 bars
  const odeChords = 'C C G G C C G G C C G G C C G C | G C G C G G C G | C C G G C C G C';
  const odeBass = arp(odeChords.replace(/\|/g, '').trim().split(/\s+/), odeShapes, 0.5) + ' C3+G3:4';

  // ---------- Twinkle, Twinkle ----------
  const twL1 = 'C4:1 C4 G4 G4 | A4 A4 G4:2 | F4:1 F4 E4 E4 | D4 D4 C4:2 |';
  const twL2 = 'G4:1 G4 F4 F4 | E4 E4 D4:2 | G4:1 G4 F4 F4 | E4 E4 D4:2 |';
  const twShapes = { C: 'C3 G3 E3 G3', F: 'F2 C3 A3 C3', G: 'G2 D3 B3 D3' };
  const twC1 = 'C C F C F C G C'.split(' ');
  const twC2 = 'C F C G C F C G'.split(' ');
  const twBass = arp([...twC1, ...twC2, ...twC1], twShapes, 0.5) + ' C3+G3+C4+E4:4';

  // ---------- Für Elise (opening theme, 16th-note units) ----------
  const feA1 = 'E5:1 D#5 E5 B4 D5 C5 | A2+A4 E3 A3 C4 E4 A4 | E2+B4 E3 G#3 E4 G#4 B4 | A2+C5 E3 A3 E4 E5 D#5 |';
  const feA2 = 'E5 D#5 E5 B4 D5 C5 | A2+A4 E3 A3 C4 E4 A4 | E2+B4 E3 G#3 E4 C5 B4 |';
  const feTurn = 'A2+A4 E3 A3 r E5 D#5 |';
  const feEnd = 'A2+A4:2 E3 A3 A2+E3+A3+C4+E4+A4:10';
  const elise = ['E5:1 D#5', feA1, feA2, feTurn, feA1, feA2, feEnd].join(' ');

  // ---------- Canon in D (one beat = one bass note) ----------
  const ground = 'D3:1 A2 B2 F#2 G2 D2 G2 A2';
  const canonShapes = {
    D: 'D4 F#4 A4 F#4', A: 'C#4 E4 A4 E4', Bm: 'D4 F#4 B4 F#4', 'F#m': 'C#4 F#4 A4 F#4', G: 'D4 G4 B4 G4',
  };
  const canonArp = arp(['D', 'A', 'Bm', 'F#m', 'G', 'D', 'G', 'A'], canonShapes, 0.25);
  const cL1 = 'F#5:1 E5 D5 C#5 B4 A4 B4 C#5';
  const cL2 = 'D5:1 C#5 B4 A4 G4 F#4 G4 E4';
  const cL3 = 'D4:0.5 F#4 A4 G4 F#4 D4 F#4 E4 D4 B3 D4 A4 G4 B4 A4 G4';

  // ---------- In the Hall of the Mountain King (8th-note units, accelerating) ----------
  const mkP = 'B3:1 C#4 D4 E4 F#4 D4 F#4:2 | F4:1 C#4 F4:2 E4:1 C4 E4:2 | B3:1 C#4 D4 E4 F#4 D4 F#4 B4 | A4 F#4 D4 F#4 A4:4 |';
  const mkQ = 'F#4:1 G#4 A#4 B4 C#5 A#4 C#5:2 | D5:1 A#4 D5:2 C#5:1 A#4 C#5:2 | F#4:1 G#4 A#4 B4 C#5 A#4 C#5:2 | D5:1 A#4 D5:2 C#5:4 |';
  const mkCycle = [mkP, mkQ, mkP].join(' ');
  const mkBassP = rep('B2:2 F#2 B2 F#2', 4);
  const mkBassQ = rep('F#2:2 C#3 F#2 C#3', 4);
  const mkBassCycle = [mkBassP, mkBassQ, mkBassP].join(' ');
  const tempos = ['T180', 'T260', 'T380'];

  const defs = [
    {
      id: 'tour', title: 'Gira federal', composer: 'Escala de provincias',
      build: tour,
    },
    {
      id: 'ode', title: 'Himno a la alegría', composer: 'Beethoven · 1824', bpm: 120,
      voices: [{ s: odeMelody, vel: 0.85 }, { s: odeBass, vel: 0.5 }],
    },
    {
      id: 'elise', title: 'Für Elise', composer: 'Beethoven · 1810', bpm: 320,
      voices: [{ s: elise, vel: 0.7 }],
    },
    {
      id: 'canon', title: 'Canon en D', composer: 'Pachelbel · arr.', bpm: 56,
      voices: [
        { s: rep(ground, 6) + ' D2+D3:4', vel: 0.75 },
        { s: 'r:16 ' + rep(canonArp, 4) + ' A3+D4+F#4+A4:4', vel: 0.42 },
        { s: 'r:8 ' + [cL1, cL2, cL3, cL1, cL3].join(' ') + ' D5:4', vel: 0.8 },
        { s: 'r:32 ' + cL2 + ' ' + cL1 + ' F#5:4', vel: 0.7 },
      ],
    },
    {
      id: 'mountain', title: 'En la gruta del rey de la montaña', composer: 'Grieg · 1875', bpm: 180,
      voices: [
        { s: tempos.map((t) => `${t} ${mkCycle}`).join(' ') + ' B3+D4+F#4+B4:8', vel: 0.8 },
        { s: tempos.map((t) => `${t} ${mkBassCycle}`).join(' ') + ' B1+B2:8', vel: 0.6 },
        { s: `T180 r:96 T260 r:96 T380 ${shift(mkCycle, 1)} B4+D5+F#5:8`, vel: 0.5 },
      ],
    },
    {
      id: 'twinkle', title: 'Estrellita', composer: 'Tradicional', bpm: 100,
      voices: [{ s: [twL1, twL2, twL1].join(' '), vel: 0.85 }, { s: twBass, vel: 0.45 }],
    },
  ];

  const songs = defs.map((d) => {
    const notes = d.build
      ? d.build()
      : d.voices.flatMap((v) => parseVoice(v.s, d.bpm, v.vel));
    notes.sort((a, b) => a.t - b.t);
    return { id: d.id, title: d.title, composer: d.composer, notes };
  });

  window.SongLib = { songs };
})();
