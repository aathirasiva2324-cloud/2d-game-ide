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

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.22, now + 0.6);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 2.3);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 2.4);
      };
      playAmbientPulse();
      this._musicTimer = global.setInterval(playAmbientPulse, 2200);
    }

    setMusicVolume(val) {
      this.musicVolume = Math.max(0, Math.min(1, Number(val)));
      this._savePrefs();
      if (this.musicGain && this.ctx) {
        this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.28, this.ctx.currentTime, 0.04);
      }
    }

    setSfxVolume(val) {
      this.sfxVolume = Math.max(0, Math.min(1, Number(val)));
      this._savePrefs();
      if (this.sfxGain && this.ctx) {
        this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.45, this.ctx.currentTime, 0.04);
      }
    }

    setWindIntensity(intensity) {
      if (!this.ctx || !this.windGain || !this.windFilter) return;
      const clamped = Math.max(0, Math.min(1, intensity));
      const now = this.ctx.currentTime;
      this.windGain.gain.setTargetAtTime(0.02 + clamped * 0.16, now, 0.08);
      this.windFilter.frequency.setTargetAtTime(240 + clamped * 520, now, 0.08);
    }

    setMachineryActive(active) {
      if (!this.ctx || !this.machineryGain) return;
      this.machineryGain.gain.setTargetAtTime(active ? 0.045 : 0.0, this.ctx.currentTime, 0.15);
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      this._savePrefs();
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1.0, this.ctx.currentTime, 0.03);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    _tone(freqStart, freqEnd, duration, type = 'sine', volume = 0.25, delay = 0, bus = 'sfx') {
      if (!this.ctx || this.muted) return;
      const targetBus = bus === 'music' ? this.musicGain : this.sfxGain;
      if (!targetBus) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(targetBus);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playButtonClick() {
      this.init();
      this._tone(480, 320, 0.05, 'triangle', 0.16);
    }

    playRotorClick() {
      this.init();
      this._tone(340, 520, 0.06, 'square', 0.13);
      this._tone(620, 440, 0.05, 'triangle', 0.12, 0.03);
    }

    playJump() {
      this.init();
      this._tone(210, 460, 0.14, 'triangle', 0.24);
    }

    playLand() {
      this.init();
      this._tone(130, 55, 0.09, 'sine', 0.22);
    }

    playStep() {
      if (!this.ctx || this.muted) return;
      this._tone(160 + Math.random() * 40, 90, 0.045, 'triangle', 0.07);
    }

    playValve() {
      this.init();
      this._tone(320, 480, 0.08, 'square', 0.14);
      this._tone(480, 620, 0.1, 'triangle', 0.16, 0.05);
    }

    playPlate(pressed) {
      this.init();
      if (pressed) {
        this._tone(260, 390, 0.09, 'triangle', 0.18);
      } else {
        this._tone(340, 210, 0.09, 'triangle', 0.14);
      }
    }

    playWarningAlarm() {
      this.init();
      this._tone(660, 660, 0.07, 'triangle', 0.10, 0);
      this._tone(520, 520, 0.07, 'triangle', 0.09, 0.09);
    }

    playHazardActivate() {
      this.init();
      this._tone(150, 75, 0.14, 'sawtooth', 0.14);
    }

    playAnemometerLock() {
      this.init();
      this._tone(523.25, 523.25, 0.12, 'sine', 0.22, 0);
      this._tone(659.25, 659.25, 0.14, 'sine', 0.22, 0.08);
      this._tone(783.99, 783.99, 0.24, 'triangle', 0.24, 0.16);
    }

    playDoorOpen() {
      this.init();
      this._tone(140, 260, 0.28, 'sawtooth', 0.14);
      this._tone(280, 420, 0.22, 'triangle', 0.14, 0.12);
    }

    playDamage() {
      this.init();
      this._tone(190, 65, 0.22, 'sawtooth', 0.28);
      this._tone(120, 45, 0.25, 'square', 0.18, 0.04);
    }

    playGameOver() {
      this.init();
      this._tone(240, 180, 0.18, 'sawtooth', 0.2, 0);
      this._tone(180, 130, 0.20, 'sawtooth', 0.2, 0.16);
      this._tone(130, 75, 0.35, 'triangle', 0.22, 0.32);
    }

    playWin() {
      this.init();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this._tone(n, n, 0.32, 'triangle', 0.26, idx * 0.1, 'music');
      });
    }
  }

  global.GranaryAudio = new SoundEngine();
})(window);
