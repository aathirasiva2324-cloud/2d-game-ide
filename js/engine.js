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
      } else {
        this.state = 'victory';
        this.ui.showHUD(false);
        this.ui.showVictory(this.totalRunTime, this.totalResets);
      }
    }

    setPaused(paused) {
      if (paused) {
        this.state = 'paused';
        this.previousState = 'paused';
        this.audio.setWindIntensity(0);
        this.audio.setMachineryActive(false);
        this.ui.showOverlay('pause');
      } else {
        this.state = 'playing';
        this.audio.setMachineryActive(true);
        this.ui.hideAllOverlays();
      }
    }

    goToTitle() {
      this.state = 'title';
      this.previousState = 'title';
      this.audio.setWindIntensity(0);
      this.audio.setMachineryActive(false);
      this.tutorial.hide();
      this.ui.showHUD(false);
      this.ui.showOverlay('title');
    }

    _loop(now) {
      const frameDt = Math.min(0.05, (now - this._lastTime) / 1000);
      this._lastTime = now;

      if (this.state === 'playing') {
        this._accumulator += frameDt;
        while (this._accumulator >= FIXED_DT) {
          this._updateFixed(FIXED_DT);
          this._accumulator -= FIXED_DT;
        }
      } else {
        // Gentle ambient dust & turbine animation on menus
        this.environment.update(frameDt);
      }

      this._render(now / 1000);
      requestAnimationFrame((t) => this._loop(t));
    }

    _updateDust(dt) {
      for (let i = 0; i < this.ambientDust.length; i++) {
        const m = this.ambientDust[i];
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < 0) m.y = WORLD_H;
        if (m.x < 0) m.x = WORLD_W;
        if (m.x > WORLD_W) m.x = 0;
      }
    }

    _updateFixed(dt) {
      this.levelTimer += dt;
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.fadeAlpha > 0) this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 2.6);
      this.environment.update(dt);

      // Smooth player-driven parallax offset
      const targetCamX = this.player ? this.player.x - WORLD_W / 2 : 0;
      const targetCamY = this.player ? this.player.y - WORLD_H / 2 : 0;
      this.camParallaxX += (targetCamX - this.camParallaxX) * Math.min(1, dt * 6);
      this.camParallaxY += (targetCamY - this.camParallaxY) * Math.min(1, dt * 6);

      const bounds = { w: WORLD_W, h: WORLD_H };
      const hazardSolids = this.hazardSystem.getSolidObstacles();
      const allSolids = this.level.solids.concat(this.anemSystem.gates, this.anemSystem.lifts, hazardSolids);

      // Update crates
      global.GranaryPhysics.updateCrates(
        this.crates,
        allSolids,
        this.anemSystem.fans,
        bounds,
        dt
      );

      // Update player
      this.player.update(
        dt,
        this.input,
        this.level.solids,
        this.crates,
        this.anemSystem,
        bounds,
        this.audio,
        hazardSolids
      );

      // Checkpoints
      for (let i = 0; i < this.checkpoints.length; i++) {
        const cp = this.checkpoints[i];
        if (!cp.activated && global.GranaryPhysics.aabbOverlap(this.player, cp)) {
          cp.activated = true;
          this.activeCheckpoint = { x: cp.x, y: cp.y + cp.h - this.player.h };
          this.audio.playPlate(true);
          this.ui.showNotification('CHECKPOINT ACTIVATED', 'success');
        }
      }

      // Clear single-frame edge triggers
      this.input.jumpPressed = false;
      this.input.interactPressed = false;

      // Update anemometers, wind, plates, gates, lifts
      this.anemSystem.update(dt, this.level.solids, this.crates, this.player, this.audio);
      this.tutorial.update(this.player, this.anemSystem);
      if (this.anemSystem.shakeRequest > 0) {
        this.shakeTimer = Math.max(this.shakeTimer, this.anemSystem.shakeRequest);
        this.anemSystem.shakeRequest = 0;
      }

      // Lose Condition 1: Out of moves before all rotors are aligned
      if (this.anemSystem.movesRemaining <= 0 && !this.anemSystem.allRotorsAligned()) {
        this._outOfMovesTimer = (this._outOfMovesTimer || 0) + dt;
        if (this._outOfMovesTimer >= 0.65) {
          this._outOfMovesTimer = 0;
          this.audio.playGameOver();
          this.triggerFailure('You ran out of moves before aligning all rotors.', false);
          return;
        }
      } else {
        this._outOfMovesTimer = 0;
      }

      // Update enemies & hazards + Lose Condition 2 & 3: Hazard collision or Fall out of bounds
      this.hazardSystem.update(dt);
      if (this.player.isDead) {
        if (this.player.deathTimer >= 0.75) {
          this.triggerFailure(this._pendingFailReason || 'Touched an active industrial hazard.', true);
          return;
        }
      } else if (this.player.y > WORLD_H + 16) {
        this.player.health = 0;
        this.player.triggerDeath();
        this._pendingFailReason = 'Fell into a dangerous machinery pit.';
        this.audio.playGameOver();
        this.shakeTimer = 0.24;
      } else if (this.hazardSystem.checkPlayerCollision(this.player)) {
        this.player.health = 0;
        this.player.triggerDeath();
        this._pendingFailReason = 'Struck by an active industrial hazard.';
        this.audio.playGameOver();
        this.shakeTimer = 0.24;
      }

      // Update HUD
      this.ui.updateHUD(
        this.anemSystem.anemometers,
        this.player,
        this.levelTimer,
        this.anemSystem
      );

      // Win Condition: All gauges equalized + all rotors aligned + player reaches exit
      const exitUnlocked = this.anemSystem.isSectorReadyToExit();
      if (exitUnlocked && global.GranaryPhysics.aabbOverlap(this.player, this.level.exit)) {
        this._completeSector();
      }
    }

    _loadProgress() {
      try {
        const raw = localStorage.getItem('g0535_progress');
        if (raw) {
          const parsed = JSON.parse(raw);
          this.clearedLevels = parsed.clearedLevels || {};
          this.bestTimes = parsed.bestTimes || {};
          this.bestMoves = parsed.bestMoves || {};
        }
      } catch (_) {}
    }

    _saveProgress() {
      try {
        localStorage.setItem(
          'g0535_progress',
          JSON.stringify({
            clearedLevels: this.clearedLevels,
            bestTimes: this.bestTimes,
            bestMoves: this.bestMoves
          })
        );
      } catch (_) {}
    }

    _completeSector() {
      this.audio.setWindIntensity(0);
      this.audio.setMachineryActive(false);
      this.audio.playWin();

      this.clearedLevels[this.currentLevelIndex] = true;
      const prevBest = this.bestTimes[this.currentLevelIndex];
      if (prevBest === undefined || this.levelTimer < prevBest) {
        this.bestTimes[this.currentLevelIndex] = this.levelTimer;
      }
      const movesUsed = this.anemSystem ? this.anemSystem.movesUsed : 0;
      const prevBestMoves = this.bestMoves[this.currentLevelIndex];
      if (prevBestMoves === undefined || movesUsed < prevBestMoves) {
        this.bestMoves[this.currentLevelIndex] = movesUsed;
      }
      this._saveProgress();
      this.totalRunTime += this.levelTimer;

      this.ui.renderLevelGrid(
        global.GranaryLevels.getAllSummaries(),
        this.clearedLevels,
        this.bestTimes,
        this.bestMoves
      );

      if (this.currentLevelIndex + 1 >= global.GranaryLevels.getCount()) {
        this.state = 'victory';
        this.ui.showHUD(false);
        this.ui.showVictory(this.totalRunTime, this.totalResets, this.bestMoves);
      } else {
        this.state = 'complete';
        this.ui.showSectorComplete(
          this.level,
          this.levelTimer,
          this.levelResets,
          movesUsed,
          this.bestMoves[this.currentLevelIndex]
        );
      }
    }

    _render(time) {
      const ctx = this.ctx;
      ctx.save();

      if (this.shakeTimer > 0) {
        const mag = 5 * (this.shakeTimer / 0.22);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      this.environment.drawBackground(ctx, time, this.camParallaxX, this.camParallaxY);

      if (this.level) {
        this.environment.drawLevelDecor(ctx, this.level, time);
        this.environment.drawTutorialSignposts(ctx, this.level, this.anemSystem);
        this._drawCheckpoints(ctx, this.checkpoints);
        this._drawExitHatch(ctx, this.level.exit, this.anemSystem.isSectorReadyToExit());
        this.anemSystem.draw(ctx, time);
        this.environment.drawPlayableSolids(ctx, this.level.solids);
        this._drawCrates(ctx, this.crates);
        this.hazardSystem.draw(ctx, time);
        this.player.draw(ctx);
        this.tutorial.draw(ctx, time, this.player, this.level, this.anemSystem, this.hazardSystem);
        this.environment.drawForegroundLighting(ctx);
      }

      ctx.restore();

      // Smooth fade-in transition curtain
      if (this.fadeAlpha > 0.01) {
        ctx.fillStyle = `rgba(14, 11, 8, ${this.fadeAlpha.toFixed(2)})`;
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }
    }

    _drawBackground(ctx) {
      // Warm industrial granary interior
      const bg = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      bg.addColorStop(0, '#19140f');
      bg.addColorStop(0.6, '#231b14');
      bg.addColorStop(1, '#15100c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Vertical silo wall ribs
      ctx.strokeStyle = 'rgba(255, 220, 170, 0.035)';
      ctx.lineWidth = 2;
      for (let x = 64; x < WORLD_W; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, WORLD_H);
        ctx.stroke();
      }

      // Diagonal granary sunbeams
      ctx.fillStyle = 'rgba(230, 175, 95, 0.04)';
      ctx.beginPath();
      ctx.moveTo(180, 0);
      ctx.lineTo(360, 0);
      ctx.lineTo(640, WORLD_H);
      ctx.lineTo(420, WORLD_H);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(760, 0);
      ctx.lineTo(900, 0);
      ctx.lineTo(1160, WORLD_H);
      ctx.lineTo(980, WORLD_H);
      ctx.closePath();
      ctx.fill();

      // Floating grain dust motes
      for (let i = 0; i < this.ambientDust.length; i++) {
        const m = this.ambientDust[i];
        ctx.fillStyle = `rgba(245, 210, 140, ${m.alpha})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawSolids(ctx, solids) {
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        ctx.fillStyle = '#362c22';
        ctx.fillRect(s.x, s.y, s.w, s.h);

        // Top timber/steel trim
        ctx.fillStyle = '#5a4735';
        ctx.fillRect(s.x, s.y, s.w, Math.min(6, s.h));

        ctx.strokeStyle = '#211a13';
        ctx.lineWidth = 2;
        ctx.strokeRect(s.x, s.y, s.w, s.h);
      }
    }

    _drawCrates(ctx, crates) {
      for (let i = 0; i < crates.length; i++) {
        const c = crates[i];
        ctx.fillStyle = c.light ? '#c9a45c' : '#7d5630';
        ctx.strokeStyle = c.light ? '#f2d388' : '#b88a44';
        ctx.lineWidth = 2;
        ctx.fillRect(c.x, c.y, c.w, c.h);
        ctx.strokeRect(c.x, c.y, c.w, c.h);

        // Diagonal brace
        ctx.beginPath();
        ctx.moveTo(c.x + 4, c.y + 4);
        ctx.lineTo(c.x + c.w - 4, c.y + c.h - 4);
        ctx.moveTo(c.x + c.w - 4, c.y + 4);
        ctx.lineTo(c.x + 4, c.y + c.h - 4);
        ctx.stroke();
      }
    }

    _drawCheckpoints(ctx, checkpoints) {
      for (let i = 0; i < checkpoints.length; i++) {
        const cp = checkpoints[i];
        const cx = cp.x + cp.w / 2;
        ctx.fillStyle = '#3d3126';
        ctx.fillRect(cx - 3, cp.y + 10, 6, cp.h - 10);
        ctx.fillStyle = cp.activated ? '#69c97a' : '#5ec2b7';
        ctx.strokeStyle = '#b88a44';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cp.y + 10, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = cp.activated ? '#b8f2c2' : '#b09e82';
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(cp.activated ? 'CP OK' : 'CP', cx, cp.y - 4);
      }
    }

    _drawExitHatch(ctx, exit, unlocked) {
      ctx.fillStyle = unlocked ? 'rgba(105, 201, 122, 0.2)' : '#261f18';
      ctx.strokeStyle = unlocked ? '#69c97a' : '#80694f';
      ctx.lineWidth = 3;
      ctx.fillRect(exit.x, exit.y, exit.w, exit.h);
      ctx.strokeRect(exit.x, exit.y, exit.w, exit.h);

      // Status lamp above hatch
      ctx.fillStyle = unlocked ? '#69c97a' : '#d95b5b';
      ctx.beginPath();
      ctx.arc(exit.x + exit.w / 2, exit.y - 10, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = unlocked ? '#b8f2c2' : '#9c8a74';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(unlocked ? 'OPEN' : 'SEALED', exit.x + exit.w / 2, exit.y + exit.h / 2 + 4);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    global.GranaryGame = new GranaryEngine();
  });
})(window);
