/**
 * A quiet, procedural score for 《时间的尽头》.
 * No audio files, network requests, autoplay, microphone, or saved preferences.
 * Call toggle() directly from a user gesture. suspend()/resume() preserve that
 * explicit choice, so an unmuted tab is never created by a visibility change.
 */
export class Soundscape {
  constructor() {
    this.context = null;
    this._enabled = false;
    this._suspended = false;
    this._disposed = false;
    this._revision = 0;
    this._rate = 1;
    this._sources = new Set();
    this._nodes = new Set();
    this._tones = [];
    this._lastChime = -Infinity;
    this._lastPulse = -Infinity;
  }

  /** The visitor's explicit sound preference, independent of tab visibility. */
  get enabled() { return this._enabled; }

  _node(node) {
    this._nodes.add(node);
    return node;
  }

  _source(source) {
    this._sources.add(source);
    return this._node(source);
  }

  _fade(parameter, value, seconds = 0.35) {
    if (!this.context) return;
    const now = this.context.currentTime;
    if (typeof parameter.cancelAndHoldAtTime === 'function') {
      parameter.cancelAndHoldAtTime(now);
    } else {
      const current = parameter.value;
      parameter.cancelScheduledValues(now);
      parameter.setValueAtTime(current, now);
    }
    parameter.setTargetAtTime(value, now, Math.max(0.008, seconds));
  }

  _build() {
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContextClass) return false;
    const ctx = new AudioContextClass({ latencyHint: 'playback' });
    this.context = ctx;

    // A strict master level and compressor keep successive interaction notes
    // restrained. The high-pass avoids inaudible sub-bass consuming headroom.
    this._master = this._node(ctx.createGain());
    this._master.gain.value = 0;
    const highPass = this._node(ctx.createBiquadFilter());
    highPass.type = 'highpass';
    highPass.frequency.value = 32;
    const lowPass = this._node(ctx.createBiquadFilter());
    lowPass.type = 'lowpass';
    lowPass.frequency.value = 4200;
    const limiter = this._node(ctx.createDynamicsCompressor());
    limiter.threshold.value = -16;
    limiter.knee.value = 14;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.01;
    limiter.release.value = 0.4;
    this._master.connect(highPass).connect(lowPass).connect(limiter).connect(ctx.destination);

    // Open fifths, detuned by less than a cent: a still, architectural drone.
    [55, 82.4069, 110.03, 164.8138].forEach((frequency, index) => {
      const oscillator = this._source(ctx.createOscillator());
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const level = this._node(ctx.createGain());
      level.gain.value = [0.11, 0.07, 0.035, 0.016][index];
      const pan = this._node(ctx.createStereoPanner());
      pan.pan.value = [-0.38, 0.38, -0.2, 0.2][index];
      oscillator.connect(level).connect(pan).connect(this._master);

      const breath = this._source(ctx.createOscillator());
      breath.frequency.value = 0.031 + index * 0.009;
      const depth = this._node(ctx.createGain());
      depth.gain.value = level.gain.value * 0.24;
      breath.connect(depth).connect(level.gain);
      oscillator.start();
      breath.start();
      this._tones.push({ oscillator, frequency });
    });

    // A long, filtered noise loop supplies airy space without a sample file.
    const buffer = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 4), ctx.sampleRate);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const samples = buffer.getChannelData(channel);
      let previous = 0;
      for (let index = 0; index < samples.length; index++) {
        previous = (previous + (Math.random() * 2 - 1) * 0.09) / 1.05;
        samples[index] = previous * 0.55;
      }
      // Smooth the loop seam rather than allowing a click every four seconds.
      const fadeSamples = Math.min(2048, samples.length / 4);
      for (let index = 0; index < fadeSamples; index++) {
        const blend = index / fadeSamples;
        samples[index] *= blend;
        samples[samples.length - 1 - index] *= blend;
      }
    }
    const noise = this._source(ctx.createBufferSource());
    noise.buffer = buffer;
    noise.loop = true;
    this._airFilter = this._node(ctx.createBiquadFilter());
    this._airFilter.type = 'bandpass';
    this._airFilter.frequency.value = 720;
    this._airFilter.Q.value = 0.45;
    const airGain = this._node(ctx.createGain());
    airGain.gain.value = 0.22;
    noise.connect(this._airFilter).connect(airGain).connect(this._master);
    noise.start();
    const wind = this._source(ctx.createOscillator());
    wind.frequency.value = 0.045;
    const windDepth = this._node(ctx.createGain());
    windDepth.gain.value = 220;
    wind.connect(windDepth).connect(this._airFilter.frequency);
    wind.start();

    this.setTimeRate(this._rate);
    return true;
  }

  async toggle() {
    if (this._disposed) return false;
    const revision = ++this._revision;
    this._enabled = !this._enabled;
    if (!this._enabled) {
      if (this._master) this._fade(this._master.gain, 0, 0.07);
      return false;
    }
    try {
      if (!this.context && !this._build()) {
        this._enabled = false;
        return false;
      }
      // Initiate resume before any await: this preserves the browser gesture.
      const pending = this.context.resume();
      await pending;
      if (revision !== this._revision || this._disposed) return this._enabled;
      if (this.context.state !== 'running') {
        this._enabled = false;
        return false;
      }
      this._suspended = false;
      this._fade(this._master.gain, 0.48, 0.8);
      return true;
    } catch {
      if (revision === this._revision) this._enabled = false;
      if (this._master) this._fade(this._master.gain, 0, 0.03);
      return false;
    }
  }

  /** Negative rates deepen the drone; zero leaves a still, quiet atmosphere. */
  setTimeRate(rate) {
    const numeric = Number(rate);
    this._rate = Number.isFinite(numeric) ? Math.max(-4, Math.min(4, numeric)) : 1;
    if (!this.context || this._disposed) return;
    const shift = this._rate < 0 ? 0.891 : 1 + Math.min(this._rate, 2) * 0.005;
    for (const { oscillator, frequency } of this._tones) {
      this._fade(oscillator.frequency, frequency * shift, 0.6);
    }
    this._fade(this._airFilter.frequency, 480 + Math.abs(this._rate) * 180, 0.8);
  }

  _canPlay() {
    return this._enabled && !this._suspended && !this._disposed
      && this.context?.state === 'running' && !globalThis.document?.hidden;
  }

  _note({ frequency, gain, duration, delay = 0, pan = 0, endFrequency }) {
    if (!this._canPlay()) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const oscillator = this._source(ctx.createOscillator());
    const envelope = this._node(ctx.createGain());
    const stereo = this._node(ctx.createStereoPanner());
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(gain, start + 0.05);
    envelope.gain.exponentialRampToValueAtTime(0.00001, start + duration);
    envelope.gain.linearRampToValueAtTime(0, start + duration + 0.05);
    stereo.pan.value = pan;
    oscillator.connect(envelope).connect(stereo).connect(this._master);
    oscillator.onended = () => {
      for (const node of [oscillator, envelope, stereo]) {
        node.disconnect();
        this._nodes.delete(node);
      }
      this._sources.delete(oscillator);
    };
    oscillator.start(start);
    oscillator.stop(start + duration + 0.08);
  }

  /** A soft, descending response to a spacetime pulse. */
  pulse() {
    if (!this._canPlay()) return;
    const now = this.context.currentTime;
    if (now - this._lastPulse < 0.3) return;
    this._lastPulse = now;
    this._note({ frequency: 98, endFrequency: 49, gain: 0.09, duration: 2.8 });
    this._note({ frequency: 196, endFrequency: 73.4, gain: 0.022, duration: 3.5, pan: -0.35 });
    this._note({ frequency: 392, gain: 0.012, duration: 5.5, delay: 0.12, pan: 0.4 });
  }

  /** Distinct resonances for the three memories, with a restrained shimmer. */
  chime(index = 0) {
    if (!this._canPlay()) return;
    const now = this.context.currentTime;
    if (now - this._lastChime < 0.15) return;
    this._lastChime = now;
    const pitches = [220, 261.6256, 329.6276];
    const safeIndex = Number.isFinite(Number(index)) ? Math.abs(Math.trunc(Number(index))) % 3 : 0;
    const base = pitches[safeIndex];
    [1, 2, 3.002, 4.004].forEach((partial, i) => this._note({
      frequency: base * partial,
      gain: [0.04, 0.018, 0.008, 0.004][i],
      duration: 6 - i * 0.65,
      delay: i * 0.035,
      pan: i % 2 ? 0.4 : -0.4,
    }));
  }

  /** Pause audio processing while the experience is not visible. */
  async suspend() {
    this._suspended = true;
    ++this._revision;
    if (!this.context || this._disposed) return;
    try { await this.context.suspend(); } catch { /* A closed context needs no work. */ }
  }

  /** Resume only a previously enabled experience. Never creates a context. */
  async resume() {
    if (!this._enabled || !this.context || this._disposed || globalThis.document?.hidden) return false;
    const revision = ++this._revision;
    try {
      await this.context.resume();
      if (revision !== this._revision || !this._enabled || this._disposed) return false;
      this._suspended = false;
      this._fade(this._master.gain, 0.48, 0.4);
      return this.context.state === 'running';
    } catch { return false; }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._enabled = false;
    ++this._revision;
    for (const source of this._sources) {
      source.onended = null;
      try { source.stop(); } catch { /* May have ended already. */ }
    }
    for (const node of this._nodes) {
      try { node.disconnect(); } catch { /* Safe during context teardown. */ }
    }
    this._sources.clear();
    this._nodes.clear();
    if (this.context && this.context.state !== 'closed') this.context.close().catch(() => {});
  }
}
