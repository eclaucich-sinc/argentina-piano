// Web Audio synth voices + a lookahead scheduler for playing songs.
(() => {
  'use strict';

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.instrument = 'piano';
      this.volume = 0.8;
    }

    // Create the AudioContext lazily (browsers require a user gesture).
    ensure() {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        const ctx = (this.ctx = new Ctx({ latencyHint: 'interactive' }));

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 12;
        comp.ratio.value = 4;
        comp.attack.value = 0.004;
        comp.release.value = 0.2;
        comp.connect(ctx.destination);

        this.master = ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(comp);

        const reverb = ctx.createConvolver();
        reverb.buffer = this._impulse(2.6, 2.8);
        const wet = ctx.createGain();
        wet.gain.value = 0.22;
        this.master.connect(reverb);
        reverb.connect(wet);
        wet.connect(comp);

        const len = Math.floor(ctx.sampleRate * 0.1);
        this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const nd = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }

    get now() {
      return this.ctx ? this.ctx.currentTime : 0;
    }

    setVolume(v) {
      this.volume = v;
      if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03);
    }

    _impulse(seconds, decay) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
      return buf;
    }

    // Start a note at `when`. Returns a handle with release(t) / kill(t).
    voice(midi, when, vel = 0.8) {
      const fn = this[this.instrument] || this.piano;
      return fn.call(this, midi, when, vel);
    }

    _handle(out, srcs, naturalEnd, relTC) {
      const ctx = this.ctx;
      for (const s of srcs) s.stop(naturalEnd);
      srcs[0].onended = () => out.disconnect();
      const v = {
        end: naturalEnd,
        release(t) {
          t = Math.max(t, ctx.currentTime);
          out.gain.setTargetAtTime(0, t, relTC);
          const e = t + relTC * 7;
          if (e < v.end) {
            v.end = e;
            for (const s of srcs) s.stop(e);
          }
        },
        kill(t) {
          out.gain.cancelScheduledValues(t);
          out.gain.setTargetAtTime(0, t, 0.012);
          const e = t + 0.08;
          if (e < v.end) {
            v.end = e;
            for (const s of srcs) s.stop(e);
          }
        },
      };
      return v;
    }

    // Additive "piano": decaying harmonics + a short hammer noise.
    piano(midi, when, vel) {
      const ctx = this.ctx;
      const f = mtof(midi);
      const out = ctx.createGain();
      out.connect(this.master);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = Math.min(16000, f * (4 + 10 * vel));
      lp.Q.value = 0.3;
      lp.connect(out);

      const tc = clamp(1.6 - (midi - 60) * 0.025, 0.35, 2.4);
      const amp = 0.16 * vel;
      const srcs = [];
      const partials = [[1, 1], [2, 0.5], [3, 0.25], [4, 0.14], [5, 0.07], [6, 0.04]];
      for (const [k, a] of partials) {
        if (f * k > 16000) continue;
        const o = ctx.createOscillator();
        o.frequency.value = f * k * (1 + 0.0003 * k * k);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, when);
        g.gain.linearRampToValueAtTime(amp * a, when + 0.004);
        g.gain.setTargetAtTime(0, when + 0.004, tc / Math.pow(k, 0.8));
        o.connect(g);
        g.connect(lp);
        o.start(when);
        srcs.push(o);
      }

      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(f * 3, 8000);
      bp.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.05 * vel, when);
      ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      n.start(when);
      n.stop(when + 0.1);

      return this._handle(out, srcs, when + tc * 5, 0.12);
    }

    // Bell-like tines, one octave up, that keep ringing after release.
    musicbox(midi, when, vel) {
      const ctx = this.ctx;
      const f = mtof(midi + 12);
      const out = ctx.createGain();
      out.connect(this.master);
      const amp = 0.14 * vel;
      const srcs = [];
      const partials = [[1, 1, 1.3], [2, 0.22, 0.45], [3, 0.08, 0.2], [4.2, 0.05, 0.1]];
      for (const [k, a, tc] of partials) {
        if (f * k > 18000) continue;
        const o = ctx.createOscillator();
        o.frequency.value = f * k;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, when);
        g.gain.linearRampToValueAtTime(amp * a, when + 0.002);
        g.gain.setTargetAtTime(0, when + 0.002, tc);
        o.connect(g);
        g.connect(out);
        o.start(when);
        srcs.push(o);
      }
      return this._handle(out, srcs, when + 6.5, 0.6);
    }

    // Two detuned saws through an enveloped low-pass; sustains while held.
    synth(midi, when, vel) {
      const ctx = this.ctx;
      const f = mtof(midi);
      const out = ctx.createGain();
      out.connect(this.master);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 2;
      lp.frequency.setValueAtTime(Math.min(f * 10, 15000), when);
      lp.frequency.setTargetAtTime(Math.min(f * 2.5, 15000), when, 0.25);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, when);
      amp.gain.linearRampToValueAtTime(0.07 * vel, when + 0.012);
      amp.gain.setTargetAtTime(0.045 * vel, when + 0.012, 0.3);
      lp.connect(amp);
      amp.connect(out);
      const srcs = [];
      for (const cents of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = cents;
        o.connect(lp);
        o.start(when);
        srcs.push(o);
      }
      return this._handle(out, srcs, when + 30, 0.15);
    }
  }

  // Index of the first event starting at or after `t`.
  function lowerBound(events, t) {
    let lo = 0, hi = events.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (events[m].t < t) lo = m + 1;
      else hi = m;
    }
    return lo;
  }

  // Plays a list of {t, dur, midi, vel} events (seconds) with tempo control.
  class Player {
    constructor(engine, hooks) {
      this.engine = engine;
      this.hooks = hooks;
      this.events = [];
      this.duration = 0;
      this.pos = 0;
      this.speed = 1;
      this.state = 'stopped';
      this.voices = [];
      this.timer = null;
    }

    load(song) {
      this.stop();
      this.events = song.notes;
      this.duration = song.notes.reduce((m, n) => Math.max(m, n.t + n.dur), 0);
    }

    songAt(t) {
      return this.anchorSong + (t - this.anchorAudio) * this.speed;
    }

    position() {
      if (this.state !== 'playing') return this.pos;
      return clamp(this.songAt(this.engine.now), 0, this.duration);
    }

    play() {
      if (!this.events.length || this.state === 'playing') return;
      const ctx = this.engine.ensure();
      if (this.pos >= this.duration) this.pos = 0;
      this.anchorAudio = ctx.currentTime + 0.06;
      this.anchorSong = this.pos;
      this.idx = lowerBound(this.events, this.pos);
      this.state = 'playing';
      this.timer = setInterval(() => this.tick(), 25);
      this.tick();
      this.hooks.onState();
    }

    pause() {
      if (this.state !== 'playing') return;
      this.pos = this.position();
      this._halt();
      this.state = 'paused';
      this.hooks.onState();
    }

    stop() {
      const was = this.state;
      this._halt();
      this.pos = 0;
      this.state = 'stopped';
      if (was !== 'stopped') this.hooks.onState();
    }

    seek(p) {
      const playing = this.state === 'playing';
      if (playing) this._halt();
      this.pos = clamp(p, 0, this.duration);
      if (playing) {
        this.state = 'paused';
        this.play();
      }
    }

    setSpeed(s) {
      if (this.state === 'playing') {
        const now = this.engine.now;
        this.anchorSong = this.songAt(now);
        this.anchorAudio = now;
      }
      this.speed = s;
    }

    _halt() {
      clearInterval(this.timer);
      this.timer = null;
      const now = this.engine.now;
      for (const v of this.voices) v.kill(now);
      this.voices = [];
      this.hooks.onHalt(now);
    }

    tick() {
      const now = this.engine.now;
      // Background tabs throttle timers to ~1s, so look further ahead there.
      const look = document.hidden ? 1.5 : 0.15;
      const horizon = this.songAt(now + look);
      const ev = this.events;
      while (this.idx < ev.length && ev[this.idx].t < horizon) {
        const e = ev[this.idx++];
        const at = this.anchorAudio + (e.t - this.anchorSong) / this.speed;
        if (at < now - 0.05) continue; // fell too far behind; skip
        const start = Math.max(at, now);
        const dur = Math.max(0.05, e.dur / this.speed);
        const v = this.engine.voice(e.midi, start, e.vel ?? 0.8);
        v.release(start + dur);
        this.voices.push(v);
        this.hooks.onNote(e, start, dur);
      }
      if (this.voices.length > 96) this.voices = this.voices.filter((v) => v.end > now);
      if (this.idx >= ev.length && this.songAt(now) > this.duration + 0.3) {
        clearInterval(this.timer);
        this.timer = null;
        this.state = 'stopped';
        this.pos = this.duration;
        this.hooks.onState();
      }
    }
  }

  window.AudioEngine = AudioEngine;
  window.Player = Player;
})();
