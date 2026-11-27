// Minimal Standard MIDI File parser -> [{t, dur, midi, vel}] in seconds.
// Handles format 0/1, running status, tempo maps and SMPTE timing.
// Drums (channel 10) are skipped since they are not pitched.
(() => {
  'use strict';

  function parse(buffer) {
    const d = new DataView(buffer);
    let p = 0;
    const u8 = () => d.getUint8(p++);
    const u16 = () => { const v = d.getUint16(p); p += 2; return v; };
    const u32 = () => { const v = d.getUint32(p); p += 4; return v; };
    const str = (n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint8(p + i)); p += n; return s; };
    const vlq = () => { let v = 0, b; do { b = u8(); v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };

    if (d.byteLength < 14 || str(4) !== 'MThd') throw new Error('not a MIDI file');
    const hlen = u32();
    u16(); // format
    const ntrks = u16();
    const div = u16();
    p = 8 + hlen;

    const tempos = [];
    const raw = [];
    for (let tr = 0; tr < ntrks && p + 8 <= d.byteLength; tr++) {
      const id = str(4);
      const len = u32();
      const end = Math.min(p + len, d.byteLength);
      if (id !== 'MTrk') { p = end; continue; }
      let tick = 0, running = 0;
      const open = new Map();
      while (p < end) {
        tick += vlq();
        let st = d.getUint8(p);
        if (st >= 0x80) p++;
        else if (running) st = running;
        else throw new Error('corrupt track data');

        if (st === 0xff) {
          const type = u8();
          const l = vlq();
          if (type === 0x51 && l === 3) {
            tempos.push({ tick, us: (d.getUint8(p) << 16) | (d.getUint8(p + 1) << 8) | d.getUint8(p + 2) });
          }
          p += l;
          if (type === 0x2f) break;
        } else if (st === 0xf0 || st === 0xf7) {
          p += vlq();
        } else {
          running = st;
          const hi = st & 0xf0, ch = st & 0x0f;
          const a = u8();
          const b = hi === 0xc0 || hi === 0xd0 ? 0 : u8();
          const key = ch * 128 + a;
          if (hi === 0x90 && b > 0) {
            if (!open.has(key)) open.set(key, []);
            open.get(key).push({ tick, vel: b });
          } else if (hi === 0x80 || (hi === 0x90 && b === 0)) {
            const stack = open.get(key);
            if (stack && stack.length) {
              const o = stack.shift();
              if (ch !== 9) raw.push({ s: o.tick, e: tick, midi: a, vel: o.vel / 127 });
            }
          }
        }
      }
      open.forEach((stack, key) => {
        if (key >> 7 === 9) return;
        for (const o of stack) raw.push({ s: o.tick, e: tick, midi: key & 127, vel: o.vel / 127 });
      });
      p = end;
    }

    let toSec;
    if (div & 0x8000) {
      const fps = 256 - (div >> 8);
      const tps = fps * (div & 0xff);
      toSec = (t) => t / tps;
    } else {
      tempos.sort((a, b) => a.tick - b.tick);
      const segs = [{ tick: 0, sec: 0, us: 500000 }];
      for (const t of tempos) {
        const last = segs[segs.length - 1];
        if (t.tick === last.tick) { last.us = t.us; continue; }
        segs.push({ tick: t.tick, sec: last.sec + ((t.tick - last.tick) * last.us) / 1e6 / div, us: t.us });
      }
      toSec = (t) => {
        let lo = 0, hi = segs.length - 1;
        while (lo < hi) {
          const m = (lo + hi + 1) >> 1;
          if (segs[m].tick <= t) lo = m;
          else hi = m - 1;
        }
        const s = segs[lo];
        return s.sec + ((t - s.tick) * s.us) / 1e6 / div;
      };
    }

    const notes = raw
      .map((n) => {
        const t = toSec(n.s);
        return { t, dur: Math.max(0.04, toSec(n.e) - t), midi: n.midi, vel: 0.35 + 0.65 * n.vel };
      })
      .sort((a, b) => a.t - b.t);
    if (!notes.length) throw new Error('no pitched notes found');
    const shift = notes[0].t - 0.2;
    if (shift > 0) for (const n of notes) n.t -= shift;
    return { notes };
  }

  window.MidiLib = { parse };
})();
