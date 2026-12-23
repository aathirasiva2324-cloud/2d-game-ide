/**
 * Complete Procedural Web Audio System for G0535: Granary Anemometer.
 * Separate Music and SFX volume buses with industrial ambient music,
 * wind & machinery ambience, rotor clicks, UI clicks, alarms, and fanfares.
 */
(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.musicVolume = 0.45;
      this.sfxVolume = 0.70;
      this._loadPrefs();

      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.windGain = null;
      this.windFilter = null;
      this.machineryGain = null;
      this.ambienceStarted = false;
      this._musicTimer = null;
      this._musicStep = 0;
    }

    _loadPrefs() {
      try {
        const raw = global.localStorage && global.localStorage.getItem('g0535_audio');
        if (raw) {
          const p = JSON.parse(raw);
          if (typeof p.musicVolume === 'number') this.musicVolume = Math.max(0, Math.min(1, p.musicVolume));
          if (typeof p.sfxVolume === 'number') this.sfxVolume = Math.max(0, Math.min(1, p.sfxVolume));
          if (typeof p.muted === 'boolean') this.muted = p.muted;
        }
      } catch (_) {}
    }

    _savePrefs() {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(
            'g0535_audio',
            JSON.stringify({ musicVolume: this.musicVolume, sfxVolume: this.sfxVolume, muted: this.muted })
          );
        }
      } catch (_) {}
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1.0;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVolume * 0.28;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume * 0.45;
      this.sfxGain.connect(this.masterGain);

      this._initAmbience();
    }

    _initAmbience() {
      if (!this.ctx || this.ambienceStarted) return;
      this.ambienceStarted = true;

      // 1. Wind blowing noise bus
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 300;
      this.windFilter.Q.value = 2.4;

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.0;

      noise.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.sfxGain);
      noise.start();

      // 2. Subtle industrial machinery operating hum
      const machOsc = this.ctx.createOscillator();
      machOsc.type = 'sawtooth';
      machOsc.frequency.value = 54;
      const machFilter = this.ctx.createBiquadFilter();
      machFilter.type = 'lowpass';
      machFilter.frequency.value = 140;
      this.machineryGain = this.ctx.createGain();
      this.machineryGain.gain.value = 0.0;

      machOsc.connect(machFilter);
      machFilter.connect(this.machineryGain);
      this.machineryGain.connect(this.sfxGain);
      machOsc.start();

      // 3. Background industrial ambient music loop (warm low-passed drone + sparse motif)
      const notes = [110, 130.81, 146.83, 164.81, 130.81, 110, 98, 110];
      const playAmbientPulse = () => {
        if (!this.ctx || this.muted || this.musicVolume <= 0.01) return;
        const now = this.ctx.currentTime;
        const freq = notes[this._musicStep % notes.length];
        this._musicStep += 1;

        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        filter.type = 'lowpass';
        filter.frequency.value = 380;
