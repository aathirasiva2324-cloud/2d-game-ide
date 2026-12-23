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
      this.toastEl.className = `hud-toast${tone ? ' ' + tone : ''}`;
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        this.toastEl.classList.add('hidden');
      }, 2400);
    }

    updateHUD(anemometers, player, elapsedSeconds, anemSystem) {
      for (let i = 0; i < anemometers.length; i++) {
        const a = anemometers[i];
        const ui = this._anemChips[i];
        if (!ui) continue;
        ui.chip.classList.toggle('active', a.active);
        ui.chip.classList.toggle('mismatch', !a.active);
        ui.rpmEl.textContent = `${Math.round(a.rpm)}/${a.targetRpm} KT`;
        const pct = Math.max(0, Math.min(100, (a.rpm / a.targetRpm) * 100));
        ui.barEl.style.width = `${pct.toFixed(0)}%`;
      }

      // Completed Rotor Alignments
      if (anemSystem && anemSystem.rotors) {
        const total = anemSystem.rotors.length;
        const aligned = anemSystem.rotors.filter((r) => r.aligned).length;
        this.rotorsEl.textContent = `${aligned}/${total}`;
        this.rotorsBadge.classList.toggle('all-done', total > 0 && aligned === total);
      }

      // Player Status
      if (player) {
        let statusText = 'ACTIVE';
        let cls = '';
        if (player.isDead) {
          statusText = 'DOWN';
          cls = 'danger';
        } else if (player.inUpdraft) {
          statusText = 'UPDRAFT';
          cls = 'wind';
        } else if (player.animState === 'interact') {
          statusText = 'ADJUSTING';
        } else if (!player.onGround) {
          statusText = player.vy < 0 ? 'JUMPING' : 'FALLING';
        } else if (Math.abs(player.vx) > 20) {
          statusText = 'MOVING';
        }
        this.playerStatusEl.textContent = statusText;
        this.playerStatusEl.className = `hud-status-pill${cls ? ' ' + cls : ''}`;
      }

      // Hatch unsealed notification
      if (anemSystem) {
        const allActive = anemSystem.allAnemometersActive();
        if (allActive && !this._wasAllActive) {
          this.showNotification('ALL GAUGES EQUALIZED — HATCH UNSEALED', 'success');
        }
        this._wasAllActive = allActive;
      }

      // Timer
      this.timerEl.textContent = this.formatTime(elapsedSeconds);

      // Move Budget & Animations
      if (anemSystem) {
        const rem = anemSystem.movesRemaining;
        this.movesEl.textContent = `${rem}`;
        this.movesBox.classList.toggle('low', rem > 0 && rem <= 2);
        this.movesBox.classList.toggle('empty', rem <= 0);
        if (rem <= 0) {
          this.movesWarnEl.textContent = '0 MOVES (R)';
          this.movesWarnEl.classList.remove('hidden');
        } else if (rem <= 2) {
          this.movesWarnEl.textContent = 'LOW MOVES';
          this.movesWarnEl.classList.remove('hidden');
        } else {
          this.movesWarnEl.classList.add('hidden');
        }

        if (anemSystem.lastMoveEvent && anemSystem.lastMoveEvent.seq !== this._lastMoveSeq) {
          this._lastMoveSeq = anemSystem.lastMoveEvent.seq;
          const type = anemSystem.lastMoveEvent.type;
          this.movesBox.classList.remove('pop-consume', 'pop-refund');
          this.movesDeltaEl.classList.remove('show-consume', 'show-refund');
          void this.movesBox.offsetWidth; // trigger reflow for animation replay
          if (type === 'refund') {
            this.movesBox.classList.add('pop-refund');
            this.movesDeltaEl.textContent = '+1';
            this.movesDeltaEl.classList.add('show-refund');
          } else if (type === 'consume') {
            this.movesBox.classList.add('pop-consume');
            this.movesDeltaEl.textContent = '-1';
            this.movesDeltaEl.classList.add('show-consume');
          }
          clearTimeout(this._deltaTimer);
          this._deltaTimer = setTimeout(() => {
            this.movesDeltaEl.classList.remove('show-consume', 'show-refund');
          }, 650);
        }
      }
    }

    setMutedIcon(muted) {
      this.muteBtn.textContent = muted ? '🔇' : '🔊';
      if (this.settingsMuteBtn) {
        this.settingsMuteBtn.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
      }
    }

    renderLevelGrid(summaries, clearedMap, bestTimes, bestMoves = {}) {
      this.levelGrid.innerHTML = '';
      summaries.forEach((s) => {
        const card = document.createElement('button');
        const isCleared = Boolean(clearedMap[s.index]);
        const isLocked = s.index > 0 && !clearedMap[s.index - 1];
        card.className = `level-card${isCleared ? ' cleared' : ''}${isLocked ? ' locked' : ''}`;
        card.disabled = isLocked;

        const bestTimeStr = bestTimes[s.index] !== undefined ? this.formatTime(bestTimes[s.index]) : '--:--';
        const bestMoveStr = bestMoves[s.index] !== undefined ? `${bestMoves[s.index]} moves` : '--';
        const metaText = isLocked
          ? '🔒 Complete Level 1 to unlock'
          : `${s.anemometerCount} Gauges • Best: ${bestTimeStr} • ${bestMoveStr}`;

        card.innerHTML = `
          <div class="level-card-code">${s.code} • LEVEL ${s.index + 1}</div>
          <div class="level-card-name">${s.name}</div>
          <div class="level-card-meta">${metaText}</div>
        `;
        if (!isLocked) {
          card.addEventListener('click', () => this.callbacks.onSelectLevel(s.index));
        }
        this.levelGrid.appendChild(card);
      });
    }

    showSectorComplete(level, elapsed, resets, movesUsed = 0, bestMoves = 0) {
      this.completeTitle.textContent = `${level.code} CLEARED`;
      this.completeStats.innerHTML = `
        <div>Sector: <strong>${level.name}</strong></div>
        <div>Clear Time: <strong>${this.formatTime(elapsed)}</strong></div>
        <div>Moves Used: <strong>${movesUsed}</strong> (Best: <strong>${bestMoves}</strong>)</div>
        <div>Checkpoint Respawns: <strong>${resets}</strong></div>
      `;
      this.showOverlay('complete');
    }

    showFailure(level, reason, canCheckpointRetry, movesUsed, elapsed) {
      this.failureTitle.textContent = `${level.code} FAILED`;
      this.failureReason.textContent = reason;
      this.failureStats.innerHTML = `
        <div>Sector: <strong>${level.name}</strong></div>
        <div>Moves Used: <strong>${movesUsed}</strong></div>
        <div>Elapsed Time: <strong>${this.formatTime(elapsed)}</strong></div>
      `;
      if (this.failureRetryBtn) {
        this.failureRetryBtn.textContent = canCheckpointRetry ? 'RETRY FROM CHECKPOINT' : 'RETRY SECTOR';
      }
      this.showOverlay('failure');
    }

    showVictory(totalTime, totalResets, bestMoves = {}) {
      const m1 = bestMoves[0] !== undefined ? `${bestMoves[0]}` : '--';
      const m2 = bestMoves[1] !== undefined ? `${bestMoves[1]}` : '--';
      this.victoryStats.innerHTML = `
        <div>Sectors Cleared: <strong>${global.GranaryLevels.getCount()} / ${global.GranaryLevels.getCount()}</strong></div>
        <div>Total Run Time: <strong>${this.formatTime(totalTime)}</strong></div>
        <div>Best Moves (L1 / L2): <strong>${m1} / ${m2}</strong></div>
        <div>Total Respawns: <strong>${totalResets}</strong></div>
      `;
      this.showOverlay('victory');
    }

    formatTime(sec) {
      const s = Math.max(0, Math.floor(sec));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    }
  }

  global.GranaryUI = UIController;
})(window);
