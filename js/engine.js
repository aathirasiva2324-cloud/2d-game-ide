/**
 * Core 2D Game Engine for G0535: Granary Anemometer.
 * Fixed side-view 2D camera (1280x720), responsive HTML5 Canvas, 60 FPS fixed-timestep loop.
 */
(function (global) {
  'use strict';

  const WORLD_W = 1280;
  const WORLD_H = 720;
  const FIXED_DT = 1 / 60;

  class GranaryEngine {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');

      this.audio = global.GranaryAudio;
      this.state = 'title'; // 'title' | 'playing' | 'paused' | 'complete' | 'victory'
      this.previousState = 'title';

      this.currentLevelIndex = 0;
      this.level = null;
      this.player = null;
      this.anemSystem = null;
      this.hazardSystem = null;
      this.crates = [];

      this.levelTimer = 0;
      this.levelResets = 0;
      this.totalRunTime = 0;
      this.totalResets = 0;
      this.clearedLevels = {};
      this.bestTimes = {};
      this.bestMoves = {};
      this._loadProgress();

      this.shakeTimer = 0;
      this.fadeAlpha = 1;
      this.environment = new global.GranaryEnvironment();
      this.tutorial = new global.GranaryTutorial();
      this.camParallaxX = 0;
      this.camParallaxY = 0;

      this.input = {
        left: false,
        right: false,
        jumpHeld: false,
        jumpPressed: false,
        interactPressed: false
      };

      this.ui = new global.GranaryUI({
        onStartGame: () => this.startLevel(0),
        onSelectLevel: (idx) => this.startLevel(idx),
        onBackFromLevels: () => {
          this.ui.showOverlay(this.previousState === 'paused' ? 'pause' : 'title');
        },
        onResume: () => this.setPaused(false),
        onRestart: () => this.restartLevel(),
        onFailureRetry: () => this.retryAfterFailure(),
        onNextLevel: () => this.nextLevel(),
        onMainMenu: () => this.goToTitle(),
        onToggleMute: () => {
          this.audio.init();
          const muted = this.audio.toggleMute();
          this.ui.setMutedIcon(muted);
        },
        onResetProgress: () => {
          this.clearedLevels = {};
          this.bestTimes = {};
          this.bestMoves = {};
          this._saveProgress();
          this.ui.renderLevelGrid(
            global.GranaryLevels.getAllSummaries(),
            this.clearedLevels,
            this.bestTimes,
            this.bestMoves
          );
          this.ui.showNotification('PROGRESS RESET', 'warn');
        },
        onExitGame: () => {
          window.close();
          this.ui.showOverlay('exit');
        },
        onTogglePause: () => {
          if (this.state === 'playing') this.setPaused(true);
          else if (this.state === 'paused') this.setPaused(false);
        }
      });

      this._bindInput();
      this._handleResize();
      global.addEventListener('resize', () => this._handleResize());

      this.ui.renderLevelGrid(
        global.GranaryLevels.getAllSummaries(),
        this.clearedLevels,
        this.bestTimes,
        this.bestMoves
      );

      this._lastTime = performance.now();
      this._accumulator = 0;
      requestAnimationFrame((t) => this._loop(t));
    }

    _createDustMotes(count) {
      const motes = [];
      for (let i = 0; i < count; i++) {
        motes.push({
          x: Math.random() * WORLD_W,
          y: Math.random() * WORLD_H,
          r: 1 + Math.random() * 2.2,
          vy: -6 - Math.random() * 10,
          vx: -5 + Math.random() * 10,
          alpha: 0.12 + Math.random() * 0.25
        });
      }
      return motes;
    }

    _handleResize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = WORLD_W * dpr;
      this.canvas.height = WORLD_H * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Maintain exact 16:9 aspect ratio inside available stage area
      const stage = document.getElementById('canvas-stage');
      if (stage && stage.clientWidth && stage.clientHeight) {
        const availW = Math.max(240, stage.clientWidth - 20);
        const availH = Math.max(135, stage.clientHeight - 20);
        const scale = Math.min(availW / WORLD_W, availH / WORLD_H);
        this.canvas.style.width = `${Math.floor(WORLD_W * scale)}px`;
        this.canvas.style.height = `${Math.floor(WORLD_H * scale)}px`;
      }
    }

    _bindInput() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }

        if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.input.left = true;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') this.input.right = true;
        if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'Space') {
          if (!this.input.jumpHeld) this.input.jumpPressed = true;
          this.input.jumpHeld = true;
        }
        if ((e.code === 'KeyE' || e.code === 'KeyF') && !e.repeat) {
          this.input.interactPressed = true;
        }
        if (e.code === 'KeyR' && !e.repeat && this.state === 'playing') {
          this.restartLevel();
        }
        if (e.code === 'KeyM' && !e.repeat) {
          this.audio.init();
          this.ui.setMutedIcon(this.audio.toggleMute());
        }
        if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
          if (this.state === 'playing') this.setPaused(true);
          else if (this.state === 'paused') this.setPaused(false);
        }
      });

      window.addEventListener('keyup', (e) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.input.left = false;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') this.input.right = false;
        if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'Space') {
          this.input.jumpHeld = false;
        }
      });

      // Mouse interaction for 360-degree Silo-Chute Rotors
      const toWorld = (clientX, clientY) => {
        const rect = this.canvas.getBoundingClientRect();
        return {
          x: ((clientX - rect.left) / rect.width) * WORLD_W,
          y: ((clientY - rect.top) / rect.height) * WORLD_H
        };
      };

      this.canvas.addEventListener('mousemove', (e) => {
        if (this.state !== 'playing' || !this.anemSystem) return;
        const pt = toWorld(e.clientX, e.clientY);
        let anyHover = false;
        for (let i = 0; i < this.anemSystem.rotors.length; i++) {
          const r = this.anemSystem.rotors[i];
          const cx = r.x + r.w / 2;
          const cy = r.y + r.h / 2;
          const dist = Math.hypot(pt.x - cx, pt.y - cy);
          r.hovered = dist <= 34;
          if (r.hovered) anyHover = true;
        }
        this.canvas.style.cursor = anyHover ? 'pointer' : 'default';
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (this.state !== 'playing' || !this.anemSystem) return;
        this.audio.init();
        const pt = toWorld(e.clientX, e.clientY);
        for (let i = 0; i < this.anemSystem.rotors.length; i++) {
          const r = this.anemSystem.rotors[i];
          const cx = r.x + r.w / 2;
          const cy = r.y + r.h / 2;
          if (Math.hypot(pt.x - cx, pt.y - cy) <= 34) {
            const stepDir = e.button === 2 ? -1 : 1;
            this.anemSystem.rotateRotor(r, stepDir);
            break;
          }
        }
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      // Touch-based rotor rotation on canvas
      this.canvas.addEventListener(
        'touchstart',
        (e) => {
          if (this.state !== 'playing' || !this.anemSystem) return;
          this.audio.init();
          const touch = e.changedTouches[0];
          if (!touch) return;
          const pt = toWorld(touch.clientX, touch.clientY);
          for (let i = 0; i < this.anemSystem.rotors.length; i++) {
            const r = this.anemSystem.rotors[i];
            const cx = r.x + r.w / 2;
            const cy = r.y + r.h / 2;
            if (Math.hypot(pt.x - cx, pt.y - cy) <= 42) {
              e.preventDefault();
              this.anemSystem.rotateRotor(r, 1);
              break;
            }
          }
        },
        { passive: false }
      );

      // Mobile on-screen directional, jump & interact buttons
      const bindHold = (id, onDown, onUp) => {
        const el = document.getElementById(id);
        if (!el) return;
        const start = (e) => {
          e.preventDefault();
          this.audio.init();
          el.classList.add('pressed');
          onDown();
        };
        const end = (e) => {
          e.preventDefault();
          el.classList.remove('pressed');
          onUp();
        };
        el.addEventListener('touchstart', start, { passive: false });
        el.addEventListener('touchend', end, { passive: false });
        el.addEventListener('touchcancel', end, { passive: false });
        el.addEventListener('mousedown', start);
        el.addEventListener('mouseup', end);
        el.addEventListener('mouseleave', end);
      };

      bindHold('touch-left', () => { this.input.left = true; }, () => { this.input.left = false; });
      bindHold('touch-right', () => { this.input.right = true; }, () => { this.input.right = false; });
      bindHold(
        'touch-jump',
        () => {
          if (!this.input.jumpHeld) this.input.jumpPressed = true;
          this.input.jumpHeld = true;
        },
        () => { this.input.jumpHeld = false; }
      );
      bindHold('touch-interact', () => { this.input.interactPressed = true; }, () => {});
    }

    startLevel(index) {
      this.audio.init();
      this.currentLevelIndex = index;
      if (index === 0) {
        this.totalRunTime = 0;
        this.totalResets = 0;
      }
      this.levelResets = 0;
      this._loadCurrentLevel();
      this.state = 'playing';
      this.previousState = 'playing';
      this.audio.setMachineryActive(true);
      this.ui.hideAllOverlays();
      this.ui.showHUD(true);
    }

    _loadCurrentLevel() {
      this.level = global.GranaryLevels.getLevel(this.currentLevelIndex);
      this.crates = (this.level.crates || []).map((c) => ({ ...c }));
      this.anemSystem = new global.GranaryAnemometerSystem(this.level);
      this.hazardSystem = new global.GranaryHazardSystem(this.level);
      this.player = new global.GranaryPlayer(this.level.spawn.x, this.level.spawn.y);
      this.activeCheckpoint = { x: this.level.spawn.x, y: this.level.spawn.y };
      this.checkpoints = (this.level.checkpoints || []).map((cp) => ({
        ...cp,
        w: cp.w || 26,
        h: cp.h || 46,
        activated: false
      }));
      this.levelTimer = 0;
      this.shakeTimer = 0;
      this.fadeAlpha = 1;
      this.ui.setLevelInfo(this.level);
      this.tutorial.startForLevel(this.currentLevelIndex, this.player);
    }

    restartLevel() {
      if (!this.level) return;
      this.levelResets += 1;
      this.totalResets += 1;
      this._loadCurrentLevel();
      this.state = 'playing';
      this.ui.hideAllOverlays();
      this.ui.showHUD(true);
    }

    respawnAtCheckpoint() {
      if (!this.level) return;
      this.levelResets += 1;
      this.totalResets += 1;
      this.player.reset(this.activeCheckpoint.x, this.activeCheckpoint.y);
      this.player.invulnTimer = 1.0;
    }

    triggerFailure(reason, canCheckpointRetry = true) {
      this.state = 'failure';
      this._failureCanCheckpoint = canCheckpointRetry;
      this.audio.setWindIntensity(0);
      this.audio.setMachineryActive(false);
      this.tutorial.hide();
      this.ui.showFailure(
        this.level,
        reason,
        canCheckpointRetry,
        this.anemSystem ? this.anemSystem.movesUsed : 0,
        this.levelTimer
      );
    }

    retryAfterFailure() {
      if (!this.level) return;
      if (this._failureCanCheckpoint) {
        this.respawnAtCheckpoint();
        this.state = 'playing';
        this.audio.setMachineryActive(true);
        this.ui.hideAllOverlays();
        this.tutorial.startForLevel(this.currentLevelIndex, this.player);
      } else {
        this.restartLevel();
      }
    }

    nextLevel() {
      if (this.currentLevelIndex + 1 < global.GranaryLevels.getCount()) {
        this.startLevel(this.currentLevelIndex + 1);
