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

      // Push Crates horizontally when walking into them
      if (moveDir !== 0) {
        const probe = {
          x: this.x + moveDir * 3,
          y: this.y + 4,
          w: this.w,
          h: this.h - 8
        };
        for (let i = 0; i < crates.length; i++) {
          const c = crates[i];
          if (aabbOverlap(probe, c)) {
            const pushSpeed = c.light ? 195 : 145;
            c.vx = moveDir * pushSpeed;
          }
        }
      }

      // Combine all solid colliders (static + closed gates + lifts + crates + active hazard barriers)
      const allSolids = solids.concat(anemSystem.gates, anemSystem.lifts, crates, extraSolids);
      const preImpactVy = this.vy;
      moveAndCollide(this, allSolids, dt);

      // Track falling & peak height
      if (!this.onGround) {
        this.peakY = Math.min(this.peakY, this.y);
        this.isFalling = this.vy > 20;
      } else {
        this.peakY = this.y;
        this.isFalling = false;
      }

      // Landing detection & safe-landing squash animation
      if (this.onGround && !this.wasOnGround) {
        this.lastFallDistance = Math.max(0, this.y - this.peakY);
        this.safeLanded = this.lastFallDistance < 420 && preImpactVy < 820;
        audio.playLand();
        if (preImpactVy > 180) {
          this.landTimer = this.safeLanded ? 0.14 : 0.22;
          this._spawnDust(this.x + this.w / 2, this.y + this.h, 6, 65);
        }
        this.peakY = this.y;
        this.isFalling = false;
      }

      // Footstep SFX & running dust
      const absVx = Math.abs(this.vx);
      if (this.onGround && absVx > 35) {
        this.stepTimer += dt;
        const stepInterval = absVx >= WALK_RUN_THRESHOLD ? 0.21 : 0.30;
        if (this.stepTimer > stepInterval) {
          this.stepTimer = 0;
          audio.playStep();
          if (absVx >= WALK_RUN_THRESHOLD) {
            this._spawnDust(this.x + this.w / 2 - this.facing * 6, this.y + this.h, 2, 25);
          }
        }
      } else {
        this.stepTimer = 0.18;
      }

      this.scarfPhase += dt * (4 + windIntensity * 10 + absVx * 0.02);

      // Clamp to horizontal world bounds
      if (this.x < 0) {
        this.x = 0;
        this.vx = 0;
      } else if (this.x + this.w > worldBounds.w) {
        this.x = worldBounds.w - this.w;
        this.vx = 0;
      }

      // Valve & Silo-Chute Rotor proximity check & interaction
      this.nearbyValve = null;
      this.nearbyRotor = null;
      const interactBox = { x: this.x - 16, y: this.y - 12, w: this.w + 32, h: this.h + 24 };
      for (let i = 0; i < anemSystem.valves.length; i++) {
        const v = anemSystem.valves[i];
        if (aabbOverlap(interactBox, v)) {
          this.nearbyValve = v;
          break;
        }
      }
      if (!this.nearbyValve) {
        for (let i = 0; i < anemSystem.rotors.length; i++) {
          const r = anemSystem.rotors[i];
          if (aabbOverlap(interactBox, r)) {
            this.nearbyRotor = r;
            break;
          }
        }
      }

      if (input.interactPressed) {
        if (this.nearbyValve) {
          anemSystem.toggleValve(this.nearbyValve);
          this.interactTimer = 0.28;
        } else if (this.nearbyRotor) {
          anemSystem.rotateRotor(this.nearbyRotor, 1);
          this.interactTimer = 0.28;
        }
      }

      // Resolve animation state priority
      if (this.interactTimer > 0) {
        this.animState = 'interact';
      } else if (!this.onGround) {
        this.animState = this.vy < 0 ? 'jump' : 'fall';
      } else if (this.landTimer > 0) {
        this.animState = 'land';
      } else if (absVx >= WALK_RUN_THRESHOLD) {
        this.animState = 'run';
      } else if (absVx > 20) {
        this.animState = 'walk';
      } else {
        this.animState = 'idle';
      }
    }

    takeDamage(knockDir, audio) {
      if (this.invulnTimer > 0 || this.isDead) return false;
      this.health = Math.max(0, this.health - 1);
      this.invulnTimer = 1.25;
      audio.playDamage();
      if (this.health <= 0) {
        this.triggerDeath();
      } else {
        this.vy = -340;
        this.vx = knockDir * 220;
      }
      return true;
    }

    draw(ctx) {
      // Draw dust puffs behind/around feet
      for (let i = 0; i < this.dustPuffs.length; i++) {
        const p = this.dustPuffs[i];
        const alpha = (1 - p.life / p.maxLife) * 0.55;
        ctx.fillStyle = `rgba(225, 195, 145, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Blink during non-lethal invulnerability
      if (!this.isDead && this.invulnTimer > 0 && Math.floor(this.invulnTimer * 14) % 2 === 0) {
        return;
      }

      const cx = this.x + this.w / 2;
      const bottomY = this.y + this.h;

      // Pose parameters per animation state
      let scaleX = 1;
      let scaleY = 1;
      let lean = 0;
      let bobY = 0;
      let legA = 0;
      let legB = 0;
      let armFront = 0;
      let armBack = 0;
      let collapseRot = 0;

      switch (this.animState) {
        case 'idle': {
          bobY = Math.sin(this.animTime * 3.2) * 1.4;
          armFront = Math.sin(this.animTime * 2.1) * 0.08;
          armBack = -armFront;
          break;
        }
        case 'walk': {
          const cyc = this.animTime * 10;
          bobY = Math.abs(Math.sin(cyc)) * -2.2;
          lean = this.facing * 0.06;
          legA = Math.sin(cyc) * 6.5;
          legB = -legA;
          armFront = -Math.sin(cyc) * 0.45;
          armBack = Math.sin(cyc) * 0.45;
          break;
        }
        case 'run': {
          const cyc = this.animTime * 16;
          bobY = Math.abs(Math.sin(cyc)) * -3.5;
          lean = this.facing * 0.16;
          scaleX = 1.04;
          scaleY = 0.96;
          legA = Math.sin(cyc) * 10;
          legB = -legA;
          armFront = -Math.sin(cyc) * 0.85;
          armBack = Math.sin(cyc) * 0.85;
          break;
        }
        case 'jump': {
          scaleX = 0.92;
          scaleY = 1.08;
          lean = this.facing * 0.08;
          legA = 4;
          legB = -5;
          armFront = -1.25;
          armBack = -0.8;
          break;
        }
        case 'fall': {
          scaleX = 0.96;
          scaleY = 1.04;
          lean = this.facing * -0.05;
          legA = -3;
          legB = 4;
          armFront = -2.1;
          armBack = -1.9;
          break;
        }
        case 'land': {
          scaleX = 1.16;
          scaleY = 0.84;
          bobY = 3;
          legA = 4;
          legB = -4;
          armFront = 0.45;
          armBack = -0.45;
          break;
        }
        case 'interact': {
          lean = this.facing * 0.14;
          const reach = Math.sin((1 - this.interactTimer / 0.28) * Math.PI);
          armFront = -0.9 - reach * 0.5;
          armBack = 0.25;
          break;
        }
        case 'death': {
          const t = Math.min(1, this.deathTimer / 0.45);
          collapseRot = this.facing * (-Math.PI / 2) * t;
          bobY = t * 14;
          armFront = -0.7 * t;
          armBack = 0.8 * t;
          break;
        }
      }

      ctx.save();
      ctx.translate(cx, bottomY);
      this.visualLean += (lean - this.visualLean) * 0.24;
      ctx.rotate(collapseRot + this.visualLean);
      ctx.scale(scaleX, scaleY);
      ctx.translate(0, -this.h + bobY);

      // Fluttering scarf
      ctx.strokeStyle = '#d95b5b';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 16);
      const scarfLift = this.animState === 'fall' ? -7 : 3;
      ctx.quadraticCurveTo(
        -this.facing * 12,
        14 + Math.sin(this.scarfPhase) * 4 + scarfLift * 0.4,
        -this.facing * 21,
        17 + Math.cos(this.scarfPhase) * 5 + scarfLift
      );
      ctx.stroke();

      // Back arm
      this._drawArm(ctx, 0, 18, armBack * this.facing, '#8f622c');

      // Legs
      ctx.strokeStyle = '#3a2f25';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, 31);
      ctx.lineTo(-4 + legA, this.h - 1);
      ctx.moveTo(4, 31);
      ctx.lineTo(4 + legB, this.h - 1);
      ctx.stroke();

      // Canvas Coat Body
      ctx.fillStyle = '#c88d44';
      ctx.strokeStyle = '#5e401d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-11, 14, 22, 20, 4);
      ctx.fill();
      ctx.stroke();

      // Front arm
      this._drawArm(ctx, this.facing * 2, 18, armFront * this.facing, '#dba055');

      // Head
      ctx.fillStyle = '#f2cfa0';
      ctx.beginPath();
      ctx.arc(0, 9, 8.5, 0, Math.PI * 2);
      ctx.fill();

      // Technician Cap & Brass Goggles
      ctx.fillStyle = '#4e3c2c';
      ctx.beginPath();
      ctx.arc(0, 6, 9, Math.PI, 0);
      ctx.fill();

      const goggleX = this.facing > 0 ? 4 : -4;
      ctx.fillStyle = this.isDead ? '#6e4949' : '#5ec2b7';
      ctx.strokeStyle = '#e6a23c';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(goggleX, 8, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      // Prompt above nearby valve or rotor
      const promptTarget = this.nearbyValve || this.nearbyRotor;
      if (promptTarget && !this.isDead) {
        const vx = promptTarget.x + promptTarget.w / 2;
        const vy = promptTarget.y - 24;
        ctx.fillStyle = 'rgba(20, 17, 14, 0.88)';
        ctx.strokeStyle = '#e6a23c';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(vx - 14, vy - 12, 28, 18, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f3e8d2';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('E', vx, vy + 1);
      }
    }

    _drawArm(ctx, ox, oy, angle, color) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(angle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 12);
      ctx.stroke();
      ctx.restore();
    }
  }

  global.GranaryPlayer = Player;
})(window);
