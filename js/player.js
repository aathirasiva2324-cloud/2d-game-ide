/**
 * Fully Animated 2D Player Controller for G0535: Granary Anemometer.
 * States: idle, walk, run, jump, fall, land, interact, death.
 * Features smooth acceleration, gravity, coyote time, jump buffering,
 * variable jump height, crate pushing, wind aerodynamics, and valve interaction.
 */
(function (global) {
  'use strict';

  const { GRAVITY, MAX_FALL_SPEED, aabbOverlap, moveAndCollide, applyMovingPlatform } = global.GranaryPhysics;

  const MOVE_ACCEL = 1950;
  const AIR_ACCEL = 1450;
  const MAX_RUN_SPEED = 285;
  const WALK_RUN_THRESHOLD = 175;
  const JUMP_VELOCITY = -575;
  const COYOTE_TIME = 0.11;
  const JUMP_BUFFER_TIME = 0.12;

  class Player {
    constructor(x, y) {
      this.spawnX = x;
      this.spawnY = y;
      this.w = 28;
      this.h = 44;
      this.reset(x, y);
    }

    reset(x = this.spawnX, y = this.spawnY) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;
      this.onGround = false;
      this.wasOnGround = false;
      this.groundRef = null;
      this.isFalling = false;
      this.peakY = y;
      this.lastFallDistance = 0;
      this.safeLanded = true;
      this.dropThroughOneWay = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.health = 3;
      this.maxHealth = 3;
      this.invulnTimer = 0;
      this.stepTimer = 0;

      // Animation state machine
      this.animState = 'idle'; // idle | walk | run | jump | fall | land | interact | death
      this.animTime = 0;
      this.landTimer = 0;
      this.interactTimer = 0;
      this.deathTimer = 0;
      this.isDead = false;
      this.dustPuffs = [];
      this.scarfPhase = 0;
      this.visualLean = 0;
      this.inUpdraft = false;
      this.nearbyValve = null;
      this.nearbyRotor = null;
    }

    _spawnDust(x, y, count, spreadVx = 55) {
      for (let i = 0; i < count; i++) {
        this.dustPuffs.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y - Math.random() * 4,
          vx: (Math.random() - 0.5) * spreadVx * 2,
          vy: -18 - Math.random() * 32,
          r: 2.5 + Math.random() * 2.5,
          life: 0,
          maxLife: 0.28 + Math.random() * 0.18
        });
      }
    }

    _updateDust(dt) {
      for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
        const p = this.dustPuffs[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.dustPuffs.splice(i, 1);
        }
      }
    }

    triggerDeath() {
      if (this.isDead) return;
      this.isDead = true;
      this.animState = 'death';
      this.deathTimer = 0;
      this.vx = -this.facing * 90;
      this.vy = -240;
      this._spawnDust(this.x + this.w / 2, this.y + this.h / 2, 12, 110);
    }

    update(dt, input, solids, crates, anemSystem, worldBounds, audio, extraSolids = []) {
      this.animTime += dt;
      this._updateDust(dt);

      // Death state: play collapse physics & animation
      if (this.isDead) {
        this.deathTimer += dt;
        this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * dt);
        this.vx *= Math.pow(0.08, dt);
        const allSolids = solids.concat(anemSystem.gates, anemSystem.lifts, crates);
        moveAndCollide(this, allSolids, dt);
        this.animState = 'death';
        return;
      }

      this.wasOnGround = this.onGround;

      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      }
      if (this.landTimer > 0) {
        this.landTimer = Math.max(0, this.landTimer - dt);
      }
      if (this.interactTimer > 0) {
        this.interactTimer = Math.max(0, this.interactTimer - dt);
      }

      // Ride moving lift if standing on it
      applyMovingPlatform(this, dt);

      // Horizontal input & smooth acceleration
      let moveDir = 0;
      if (input.left) moveDir -= 1;
      if (input.right) moveDir += 1;
      if (moveDir !== 0) this.facing = moveDir;

      const accel = this.onGround ? MOVE_ACCEL : AIR_ACCEL;
      if (moveDir !== 0) {
        this.vx += moveDir * accel * dt;
        if (Math.abs(this.vx) > MAX_RUN_SPEED) {
          this.vx += (moveDir * MAX_RUN_SPEED - this.vx) * Math.min(1, dt * 12);
        }
      } else {
        const friction = this.onGround ? 14 : 4.5;
        this.vx -= this.vx * Math.min(1, friction * dt);
        if (Math.abs(this.vx) < 4) this.vx = 0;
      }

      // Coyote & Jump Buffer
      if (this.onGround) {
        this.coyoteTimer = COYOTE_TIME;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      if (input.jumpPressed) {
        this.jumpBufferTimer = JUMP_BUFFER_TIME;
      } else {
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      }

      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.vy = JUMP_VELOCITY;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.landTimer = 0;
        this._spawnDust(this.x + this.w / 2, this.y + this.h, 5, 45);
        audio.playJump();
      }

      // Variable jump height
      if (!input.jumpHeld && this.vy < -180 && !this.inUpdraft) {
        this.vy *= Math.pow(0.08, dt);
      }

      // Gravity
      this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * dt);

      // Wind Aerodynamics
      this.inUpdraft = false;
      let windIntensity = 0;
      for (let i = 0; i < anemSystem.fans.length; i++) {
        const fan = anemSystem.fans[i];
        if (!fan.activeRect) continue;
        if (aabbOverlap(this, fan.activeRect)) {
          windIntensity = Math.max(windIntensity, (fan.strength || 800) / 900);
          if (fan.dir === 'up') {
            this.inUpdraft = true;
            const lift = input.jumpHeld ? 2150 : 1720;
            this.vy = Math.max(-420, this.vy - lift * dt);
          } else if (fan.dir === 'down') {
            this.vy = Math.min(MAX_FALL_SPEED, this.vy + 750 * dt);
          } else {
            this.vx += fan.dx * (fan.strength || 800) * 0.72 * dt;
          }
        }
      }
      audio.setWindIntensity(windIntensity);

