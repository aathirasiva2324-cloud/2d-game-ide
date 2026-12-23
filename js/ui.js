/**
 * UI & HUD Controller for G0535: Granary Anemometer.
 */
(function (global) {
  'use strict';

  class UIController {
    constructor(callbacks) {
      this.callbacks = callbacks;

      this.hudBar = document.getElementById('hud-bar');
      this.hudFooter = document.getElementById('hud-footer');
      this.mobileControls = document.getElementById('mobile-controls');
      this.levelCodeEl = document.getElementById('hud-level-code');
      this.levelNameEl = document.getElementById('hud-level-name');
      this.rotorsEl = document.getElementById('hud-rotors');
      this.rotorsBadge = this.rotorsEl.closest('.hud-rotors-badge');
      this.anemContainer = document.getElementById('hud-anemometers');
      this.playerStatusEl = document.getElementById('hud-player-status');
      this.timerEl = document.getElementById('hud-timer');
      this.toastEl = document.getElementById('hud-toast');
      this.movesBox = document.getElementById('hud-moves-box');
      this.movesEl = document.getElementById('hud-moves');
      this.movesDeltaEl = document.getElementById('hud-moves-delta');
      this.movesWarnEl = document.getElementById('hud-moves-warn');
      this._lastMoveSeq = 0;
      this.muteBtn = document.getElementById('btn-mute');

      this.overlays = {
        title: document.getElementById('overlay-title'),
        levels: document.getElementById('overlay-levels'),
        instructions: document.getElementById('overlay-instructions'),
        settings: document.getElementById('overlay-settings'),
        credits: document.getElementById('overlay-credits'),
        exit: document.getElementById('overlay-exit'),
        pause: document.getElementById('overlay-pause'),
        complete: document.getElementById('overlay-complete'),
        failure: document.getElementById('overlay-failure'),
        victory: document.getElementById('overlay-victory')
      };

      this.failureTitle = document.getElementById('failure-title');
      this.failureReason = document.getElementById('failure-reason');
      this.failureStats = document.getElementById('failure-stats');
      this.failureRetryBtn = document.getElementById('btn-failure-retry');

      this.settingsMuteBtn = document.getElementById('btn-settings-mute');
      this.musicSlider = document.getElementById('slider-music');
      this.sfxSlider = document.getElementById('slider-sfx');

      this.levelGrid = document.getElementById('level-grid');
      this.completeStats = document.getElementById('complete-stats');
      this.completeTitle = document.getElementById('complete-title');
      this.victoryStats = document.getElementById('victory-stats');

      this._anemChips = [];
      this._bindButtons();
    }

    _bindButtons() {
      document.getElementById('btn-start').addEventListener('click', () => this.callbacks.onStartGame());
      document.getElementById('btn-level-select').addEventListener('click', () => this.showOverlay('levels'));
      document.getElementById('btn-levels-back').addEventListener('click', () => this.callbacks.onBackFromLevels());

      document.getElementById('btn-instructions').addEventListener('click', () => this.showOverlay('instructions'));
      document.getElementById('btn-instructions-back').addEventListener('click', () => this.showOverlay('title'));
      document.getElementById('btn-settings').addEventListener('click', () => this.showOverlay('settings'));
      document.getElementById('btn-settings-back').addEventListener('click', () => this.showOverlay('title'));
      document.getElementById('btn-settings-mute').addEventListener('click', () => this.callbacks.onToggleMute());
      document.getElementById('btn-reset-progress').addEventListener('click', () => this.callbacks.onResetProgress());
      document.getElementById('btn-credits').addEventListener('click', () => this.showOverlay('credits'));
      document.getElementById('btn-credits-back').addEventListener('click', () => this.showOverlay('title'));
      document.getElementById('btn-exit').addEventListener('click', () => this.callbacks.onExitGame());
      document.getElementById('btn-exit-return').addEventListener('click', () => this.showOverlay('title'));

      document.getElementById('btn-resume').addEventListener('click', () => this.callbacks.onResume());
      document.getElementById('btn-pause-restart').addEventListener('click', () => this.callbacks.onRestart());
      document.getElementById('btn-pause-levels').addEventListener('click', () => this.showOverlay('levels'));
      document.getElementById('btn-pause-title').addEventListener('click', () => this.callbacks.onMainMenu());

      document.getElementById('btn-next-level').addEventListener('click', () => this.callbacks.onNextLevel());
      document.getElementById('btn-replay-level').addEventListener('click', () => this.callbacks.onRestart());
      document.getElementById('btn-complete-levels').addEventListener('click', () => this.showOverlay('levels'));

      document.getElementById('btn-victory-levels').addEventListener('click', () => this.showOverlay('levels'));
      document.getElementById('btn-victory-title').addEventListener('click', () => this.callbacks.onMainMenu());

      document.getElementById('btn-failure-retry').addEventListener('click', () => this.callbacks.onFailureRetry());
      document.getElementById('btn-failure-restart').addEventListener('click', () => this.callbacks.onRestart());
      document.getElementById('btn-failure-menu').addEventListener('click', () => this.callbacks.onMainMenu());

      document.getElementById('btn-mute').addEventListener('click', () => this.callbacks.onToggleMute());
      document.getElementById('btn-restart').addEventListener('click', () => this.callbacks.onRestart());
      document.getElementById('btn-pause').addEventListener('click', () => this.callbacks.onTogglePause());

      if (this.musicSlider) {
        this.musicSlider.value = Math.round(global.GranaryAudio.musicVolume * 100);
        this.musicSlider.addEventListener('input', (e) => {
          global.GranaryAudio.init();
          global.GranaryAudio.setMusicVolume(Number(e.target.value) / 100);
        });
      }
      if (this.sfxSlider) {
        this.sfxSlider.value = Math.round(global.GranaryAudio.sfxVolume * 100);
        this.sfxSlider.addEventListener('input', (e) => {
          global.GranaryAudio.init();
          global.GranaryAudio.setSfxVolume(Number(e.target.value) / 100);
        });
      }
      this.setMutedIcon(global.GranaryAudio.muted);

      if (document.querySelectorAll) {
        document.querySelectorAll('button').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (btn.id !== 'btn-mute' && btn.id !== 'btn-settings-mute') {
              global.GranaryAudio.playButtonClick();
            }
          });
        });
      }
    }

    showHUD(visible) {
      this.hudBar.classList.toggle('hidden', !visible);
      this.hudFooter.classList.toggle('hidden', !visible);
      if (this.mobileControls) {
        this.mobileControls.classList.toggle('hidden', !visible);
      }
    }

    showOverlay(name) {
      Object.keys(this.overlays).forEach((key) => {
        this.overlays[key].classList.toggle('active', key === name);
      });
    }

    hideAllOverlays() {
      Object.keys(this.overlays).forEach((key) => {
        this.overlays[key].classList.remove('active');
      });
    }

    setLevelInfo(level) {
      this.levelCodeEl.textContent = level.code;
      this.levelNameEl.textContent = level.name;
      this._wasAllActive = false;

      this.anemContainer.innerHTML = '';
      this._anemChips = [];
      (level.anemometers || []).forEach((a) => {
        const chip = document.createElement('div');
        chip.className = 'anem-chip mismatch';
        chip.innerHTML = `
          <span class="anem-dot"></span>
          <span>${a.label}</span>
          <div class="anem-bar-wrap"><div class="anem-bar-fill"></div></div>
          <span class="anem-rpm">0/${a.targetRpm || 65} KT</span>
        `;
        this.anemContainer.appendChild(chip);
        this._anemChips.push({
          chip,
          barEl: chip.querySelector('.anem-bar-fill'),
          rpmEl: chip.querySelector('.anem-rpm')
        });
      });
    }

    showNotification(text, tone = '') {
      if (!this.toastEl) return;
      this.toastEl.textContent = text;
