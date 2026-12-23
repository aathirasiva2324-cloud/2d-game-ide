/**
 * Anemometer, Wind Stream, Valve, Pressure Plate, Gate & Lift Mechanics
 * for G0535: Granary Anemometer.
 */
(function (global) {
  'use strict';

  const { aabbOverlap } = global.GranaryPhysics;

  const DIR_VECTORS = {
    right: { dx: 1, dy: 0 },
    left: { dx: -1, dy: 0 },
    up: { dx: 0, dy: -1 },
    down: { dx: 0, dy: 1 }
  };

  class AnemometerSystem {
    constructor(levelData) {
      this.fans = (levelData.fans || []).map((f) => ({
        ...f,
        active: f.active !== undefined ? f.active : true,
        baseActive: f.active !== undefined ? f.active : true,
        dx: DIR_VECTORS[f.dir].dx,
        dy: DIR_VECTORS[f.dir].dy,
        activeRect: null,
        bladeAngle: Math.random() * Math.PI * 2
      }));

      this.valves = (levelData.valves || []).map((v) => ({
        ...v,
        on: Boolean(v.on),
        wheelAngle: v.on ? Math.PI : 0
      }));

      this.plates = (levelData.plates || []).map((p) => ({
        ...p,
        pressed: false,
        wasPressed: false
      }));

      this.gates = (levelData.gates || []).map((g) => ({
        ...g,
        open: false,
        openProgress: 0, // 0 = closed, 1 = open
        baseY: g.y,
        baseH: g.h
      }));

      this.lifts = (levelData.lifts || []).map((l) => ({
        ...l,
        progress: 0, // 0 = start, 1 = end
        prevX: l.x,
        prevY: l.y,
        vx: 0,
        vy: 0
      }));

      this.anemometers = (levelData.anemometers || []).map((a) => ({
        ...a,
        rpm: 0,
        visualNeedleRpm: 0,
        targetRpm: a.targetRpm || 65,
        angle: Math.random() * Math.PI * 2,
        active: false,
        wasActive: false,
        receivingWind: false
      }));

      this.rotors = (levelData.rotors || []).map((r) => ({
        ...r,
        w: r.w || 46,
        h: r.h || 46,
        angleDeg: r.angleDeg !== undefined ? r.angleDeg : 0,
        visualAngleDeg: r.angleDeg !== undefined ? r.angleDeg : 0,
        targetDeg: r.targetDeg !== undefined ? r.targetDeg : 0,
        stepDeg: r.stepDeg || 45,
        range: r.range || 240,
        strength: r.strength || 860,
        aligned: false,
        wasAligned: false,
        receivingWind: false,
        spinAngle: 0,
        hovered: false,
        beamRect: null
      }));

      this.moveBudget = levelData.moveBudget !== undefined ? levelData.moveBudget : 5;
      this.movesRemaining = this.moveBudget;
      this.movesUsed = 0;
      this.moveRefunds = 0;
      this.lastMoveEvent = null; // { type: 'consume' | 'refund' | 'empty', seq: number }
      this._moveEventSeq = 0;
      this.floatingTexts = [];
      this.sparks = [];
      this.shockwaves = [];
      this.shakeRequest = 0;

      this.windParticles = [];
    }

    /**
     * Computes occluded wind rectangles against static solids, closed gates, and crates.
     */
    _computeFanRect(fan, blockers) {
      if (!fan.active) {
        fan.activeRect = null;
        return;
      }

      const range = fan.range || 320;
      let rx = fan.x;
      let ry = fan.y;
      let rw = fan.w;
      let rh = fan.h;

      if (fan.dir === 'right') {
        rx = fan.x + fan.w;
        rw = range;
      } else if (fan.dir === 'left') {
        rx = fan.x - range;
        rw = range;
      } else if (fan.dir === 'up') {
        ry = fan.y - range;
        rh = range;
      } else if (fan.dir === 'down') {
        ry = fan.y + fan.h;
        rh = range;
      }

      const beam = { x: rx, y: ry, w: rw, h: rh };

      // Truncate beam at nearest blocker along wind direction
      for (let i = 0; i < blockers.length; i++) {
        const b = blockers[i];
        if (b.passable || b.oneWay) continue;
        if (!aabbOverlap(beam, b)) continue;

        if (fan.dir === 'right') {
          const dist = Math.max(0, b.x - rx);
          beam.w = Math.min(beam.w, dist);
        } else if (fan.dir === 'left') {
          const rightEdge = fan.x;
          const dist = Math.max(0, rightEdge - (b.x + b.w));
          if (dist < beam.w) {
            beam.w = dist;
            beam.x = rightEdge - dist;
          }
        } else if (fan.dir === 'up') {
          const bottomEdge = fan.y;
          const dist = Math.max(0, bottomEdge - (b.y + b.h));
          if (dist < beam.h) {
            beam.h = dist;
            beam.y = bottomEdge - dist;
          }
        } else if (fan.dir === 'down') {
          const dist = Math.max(0, b.y - ry);
          beam.h = Math.min(beam.h, dist);
        }
      }

      if (beam.w <= 2 || beam.h <= 2) {
        fan.activeRect = null;
      } else {
        fan.activeRect = beam;
      }
    }

    _spawnSparks(x, y, count, color = '#ffcf5c') {
      if (this.sparks.length > 90) return;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 65 + Math.random() * 145;
        this.sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          color,
          life: 0,
          maxLife: 0.25 + Math.random() * 0.22
        });
      }
    }

    _spawnShockwave(x, y, color = '#69c97a') {
      this.shockwaves.push({
        x,
        y,
        r: 12,
        maxR: 58,
        color,
        life: 0,
        maxLife: 0.42
      });
    }

    toggleValve(valve) {
      valve.on = !valve.on;
      this._spawnSparks(valve.x + valve.w / 2, valve.y + valve.h / 2, 7, '#ffcf5c');
      this.shakeRequest = Math.max(this.shakeRequest, 0.07);
      global.GranaryAudio.playValve();
    }

    rotateRotor(rotor, stepMultiplier = 1) {
      if (this.movesRemaining <= 0) {
        this._moveEventSeq += 1;
        this.lastMoveEvent = { type: 'empty', seq: this._moveEventSeq };
        this.floatingTexts.push({
          x: rotor.x + rotor.w / 2,
          y: rotor.y - 16,
          text: 'NO MOVES',
          color: '#ff6b6b',
          life: 0,
          maxLife: 0.85
        });
        global.GranaryAudio.playGameOver();
        return false;
      }

      const step = rotor.stepDeg || 45;
      rotor.angleDeg = ((rotor.angleDeg + step * stepMultiplier) % 360 + 360) % 360;
      this.movesRemaining -= 1;
      this.movesUsed += 1;

      const exactAligned = this._shortestAngleDiff(rotor.angleDeg, rotor.targetDeg) === 0;
      const rcx = rotor.x + rotor.w / 2;
      const rcy = rotor.y + rotor.h / 2;
      if (exactAligned) {
        this.movesRemaining += 1;
        this.moveRefunds += 1;
        this._moveEventSeq += 1;
        this.lastMoveEvent = { type: 'refund', seq: this._moveEventSeq };
        this._spawnSparks(rcx, rcy, 14, '#69c97a');
        this._spawnShockwave(rcx, rcy, '#69c97a');
        this.shakeRequest = Math.max(this.shakeRequest, 0.11);
        this.floatingTexts.push({
          x: rcx,
          y: rotor.y - 18,
          text: '+1 REFUND',
          color: '#69c97a',
          life: 0,
          maxLife: 1.0
        });
        global.GranaryAudio.playAnemometerLock();
      } else {
        this._moveEventSeq += 1;
        this.lastMoveEvent = { type: 'consume', seq: this._moveEventSeq };
        this._spawnSparks(rcx, rcy, 5, '#e6a23c');
        this.floatingTexts.push({
          x: rcx,
          y: rotor.y - 18,
          text: '-1 MOVE',
          color: '#e6a23c',
          life: 0,
          maxLife: 0.8
        });
        global.GranaryAudio.playRotorClick();
      }
      return true;
    }

    _shortestAngleDiff(a, b) {
      let diff = ((a - b + 540) % 360) - 180;
      return Math.abs(diff);
    }

    _computeRotorBeam(rotor, blockers) {
      if (!rotor.receivingWind && !rotor.selfPowered) {
        rotor.beamRect = null;
        return;
      }
      const rad = (rotor.angleDeg * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const cx = rotor.x + rotor.w / 2;
      const cy = rotor.y + rotor.h / 2;

      const angleDiff = this._shortestAngleDiff(rotor.angleDeg, rotor.targetDeg);
      const maxDist = angleDiff <= 46 ? rotor.range : Math.min(110, rotor.range * 0.5);
      let actualDist = maxDist;

      for (let d = 26; d <= maxDist; d += 8) {
        const px = cx + dx * d;
        const py = cy + dy * d;
        const probe = { x: px - 6, y: py - 6, w: 12, h: 12 };
        let blocked = false;
        for (let i = 0; i < blockers.length; i++) {
          const b = blockers[i];
          if (b.passable || b.oneWay) continue;
          if (aabbOverlap(probe, b)) {
            blocked = true;
            break;
          }
        }
        if (blocked) {
          actualDist = Math.max(0, d - 10);
          break;
        }
      }

      if (actualDist < 12) {
        rotor.beamRect = null;
        return;
      }

      const endX = cx + dx * actualDist;
      const endY = cy + dy * actualDist;
      rotor.beamRect = {
        x: Math.min(cx, endX) - 18,
        y: Math.min(cy, endY) - 18,
        w: Math.abs(endX - cx) + 36,
        h: Math.abs(endY - cy) + 36,
        cx,
        cy,
        endX,
        endY,
        dx,
        dy,
        dist: actualDist
      };
    }

    _isSourcePowered(sourceId) {
      // Check valves
      for (let i = 0; i < this.valves.length; i++) {
        const v = this.valves[i];
        if (v.id === sourceId) return v.on;
      }
      // Check plates
      for (let i = 0; i < this.plates.length; i++) {
        const p = this.plates[i];
        if (p.id === sourceId) return p.pressed;
      }
      // Check anemometers
      for (let i = 0; i < this.anemometers.length; i++) {
        const a = this.anemometers[i];
        if (a.id === sourceId) return a.active;
      }
      return false;
    }

    update(dt, staticSolids, crates, player, audio) {
      // 1. Update Pressure Plates
      for (let i = 0; i < this.plates.length; i++) {
        const p = this.plates[i];
        const triggerBox = { x: p.x, y: p.y - 6, w: p.w, h: p.h + 8 };
        let pressed = aabbOverlap(triggerBox, player);
        if (!pressed) {
          for (let c = 0; c < crates.length; c++) {
            if (aabbOverlap(triggerBox, crates[c])) {
              pressed = true;
              break;
            }
          }
        }
        p.wasPressed = p.pressed;
        p.pressed = pressed;
        if (p.pressed !== p.wasPressed) {
          audio.playPlate(p.pressed);
        }
      }

      // 2. Animate Valves
      for (let i = 0; i < this.valves.length; i++) {
        const v = this.valves[i];
        const targetAngle = v.on ? Math.PI : 0;
        v.wheelAngle += (targetAngle - v.wheelAngle) * Math.min(1, dt * 10);
      }

      // 3. Update Fan Activation States (based on controlledBy or invertControlledBy)
      for (let i = 0; i < this.fans.length; i++) {
        const f = this.fans[i];
        if (f.controlledBy && f.controlledBy.length > 0) {
          const allOn = f.requireAll
            ? f.controlledBy.every((id) => this._isSourcePowered(id))
            : f.controlledBy.some((id) => this._isSourcePowered(id));
          f.active = f.invert ? !allOn : allOn;
        } else {
          f.active = f.baseActive;
        }

        if (f.active) {
          f.bladeAngle += dt * 14;
        }
      }

      // 4. Update Gates (open/close based on controlledBy)
      for (let i = 0; i < this.gates.length; i++) {
        const g = this.gates[i];
        const shouldOpen = g.controlledBy
          ? g.requireAll
            ? g.controlledBy.every((id) => this._isSourcePowered(id))
            : g.controlledBy.some((id) => this._isSourcePowered(id))
          : false;

        if (shouldOpen && !g.open) {
          audio.playDoorOpen();
        }
        g.open = shouldOpen;
        const target = g.open ? 1 : 0;
        g.openProgress += (target - g.openProgress) * Math.min(1, dt * 7);
        // Retract upward as it opens
        g.h = Math.max(6, g.baseH * (1 - g.openProgress * 0.92));
        g.passable = g.openProgress > 0.82;
      }

      // 5. Compute Wind Stream Rects with Occlusion
      const blockers = staticSolids.concat(this.gates, crates);
      for (let i = 0; i < this.fans.length; i++) {
        this._computeFanRect(this.fans[i], blockers);
      }

      // 5b. Update Silo-Chute Rotors (360-degree rotation, alignment & wind redirection)
      for (let i = 0; i < this.rotors.length; i++) {
        const r = this.rotors[i];
        const diff = ((r.angleDeg - r.visualAngleDeg + 540) % 360) - 180;
        r.visualAngleDeg = (r.visualAngleDeg + diff * Math.min(1, dt * 14) + 360) % 360;

        let windIn = false;
        for (let f = 0; f < this.fans.length; f++) {
          const fan = this.fans[f];
          if (fan.activeRect && aabbOverlap(r, fan.activeRect)) {
            windIn = true;
            break;
          }
        }
        r.receivingWind = windIn;
        r.wasAligned = r.aligned;
        r.aligned = this._shortestAngleDiff(r.angleDeg, r.targetDeg) <= 5;
        if (r.aligned && !r.wasAligned && (r.receivingWind || r.selfPowered)) {
          audio.playAnemometerLock();
        }
        r.spinAngle += dt * (r.receivingWind ? 9 : 1.5);
        this._computeRotorBeam(r, blockers);
      }

      // 6. Update Anemometers & Wind-Speed Gauges (calculate wind distribution from fans & rotors)
      for (let i = 0; i < this.anemometers.length; i++) {
        const a = this.anemometers[i];
        let windPower = 0;
        for (let f = 0; f < this.fans.length; f++) {
          const fan = this.fans[f];
          if (!fan.activeRect) continue;
          if (aabbOverlap(a, fan.activeRect)) {
            if (!a.dirFilter || a.dirFilter === fan.dir) {
              windPower = Math.max(windPower, fan.strength || 800);
            }
          }
        }
        for (let r = 0; r < this.rotors.length; r++) {
          const rot = this.rotors[r];
          if (rot.beamRect && aabbOverlap(a, rot.beamRect)) {
            const angleDiff = this._shortestAngleDiff(rot.angleDeg, rot.targetDeg);
            // Wind distribution factor: 100% when aligned, partial (~48%) at 45 deg, 0% beyond
            const distFactor = rot.aligned ? 1.0 : angleDiff <= 46 ? 0.48 : 0.0;
            windPower = Math.max(windPower, (rot.strength || 860) * distFactor);
          }
        }

        a.receivingWind = windPower > 0;
        // Scale windPower so nominal aligned fan/rotor hits targetRpm (65) cleanly
        const targetRpm = windPower > 0 ? Math.min(100, Math.round((windPower / 860) * a.targetRpm)) : 0;
        const rate = windPower > 0 ? 52 : 30;
        if (a.rpm < targetRpm) {
          a.rpm = Math.min(targetRpm, a.rpm + rate * dt);
        } else {
          a.rpm = Math.max(targetRpm, a.rpm - rate * dt);
        }

        // Smoothly damped gauge needle interpolation
        a.visualNeedleRpm += (a.rpm - a.visualNeedleRpm) * Math.min(1, dt * 10);

        a.angle += (0.8 + (a.rpm / 100) * 14) * dt;
        a.wasActive = a.active;
        a.active = Math.abs(a.rpm - a.targetRpm) <= 4;

        if (a.active && !a.wasActive) {
          audio.playAnemometerLock();
        }
      }

      // 7. Update Pneumatic Lifts
      for (let i = 0; i < this.lifts.length; i++) {
        const l = this.lifts[i];
        l.prevX = l.x;
        l.prevY = l.y;

        const powered = l.controlledBy
          ? l.controlledBy.every((id) => this._isSourcePowered(id))
          : true;

        const speed = l.speed || 0.45;
        if (powered) {
          if (l.oscillate) {
            l.phase = (l.phase || 0) + dt * speed;
            l.progress = 0.5 - 0.5 * Math.cos(l.phase * Math.PI);
          } else {
            l.progress = Math.min(1, l.progress + dt * speed);
          }
        } else if (!l.oscillate) {
          l.progress = Math.max(0, l.progress - dt * speed);
        }

        l.x = l.startX + (l.endX - l.startX) * l.progress;
        l.y = l.startY + (l.endY - l.startY) * l.progress;
        l.vx = (l.x - l.prevX) / Math.max(0.0001, dt);
        l.vy = (l.y - l.prevY) / Math.max(0.0001, dt);
      }

      // 8. Update Wind Particles, Sparks, Shockwaves & Floating Move Texts
      this._updateWindParticles(dt);
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        sp.vy += 420 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life += dt;
        if (sp.life >= sp.maxLife) this.sparks.splice(i, 1);
      }
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.life += dt;
        sw.r = 12 + (sw.maxR - 12) * (sw.life / sw.maxLife);
        if (sw.life >= sw.maxLife) this.shockwaves.splice(i, 1);
      }
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y -= 28 * dt;
        ft.life += dt;
        if (ft.life >= ft.maxLife) {
          this.floatingTexts.splice(i, 1);
        }
      }
    }

    _updateWindParticles(dt) {
      // Spawn particles in active wind streams
      for (let i = 0; i < this.fans.length; i++) {
        const f = this.fans[i];
        if (!f.activeRect) continue;
        if (Math.random() < 0.65) {
          const r = f.activeRect;
          let px = r.x + Math.random() * r.w;
          let py = r.y + Math.random() * r.h;
          if (f.dir === 'right') px = r.x + 4;
          if (f.dir === 'left') px = r.x + r.w - 4;
          if (f.dir === 'up') py = r.y + r.h - 4;
          if (f.dir === 'down') py = r.y + 4;

          this.windParticles.push({
            x: px,
            y: py,
            vx: f.dx * (260 + Math.random() * 140),
            vy: f.dy * (260 + Math.random() * 140),
            life: 0,
            maxLife: 0.45 + Math.random() * 0.4,
            rect: r
          });
        }
      }

      for (let i = this.windParticles.length - 1; i >= 0; i--) {
        const p = this.windParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life += dt;
        const inRect =
          p.x >= p.rect.x &&
          p.x <= p.rect.x + p.rect.w &&
          p.y >= p.rect.y &&
          p.y <= p.rect.y + p.rect.h;
        if (p.life >= p.maxLife || !inRect) {
          this.windParticles.splice(i, 1);
        }
      }
    }

    allAnemometersActive() {
      if (this.anemometers.length === 0) return true;
      return this.anemometers.every((a) => a.active);
    }

    allRotorsAligned() {
      if (this.rotors.length === 0) return true;
      return this.rotors.every((r) => r.aligned);
    }

    isSectorReadyToExit() {
      return this.allAnemometersActive() && this.allRotorsAligned();
    }

    draw(ctx, time) {
      // Wind Streams
      for (let i = 0; i < this.fans.length; i++) {
        const f = this.fans[i];
        if (!f.activeRect) continue;
        const r = f.activeRect;
        const grad =
          f.dir === 'up' || f.dir === 'down'
            ? ctx.createLinearGradient(r.x, f.dir === 'up' ? r.y + r.h : r.y, r.x, f.dir === 'up' ? r.y : r.y + r.h)
            : ctx.createLinearGradient(f.dir === 'right' ? r.x : r.x + r.w, r.y, f.dir === 'right' ? r.x + r.w : r.x, r.y);

        grad.addColorStop(0, 'rgba(94, 194, 183, 0.24)');
        grad.addColorStop(1, 'rgba(94, 194, 183, 0.03)');
        ctx.fillStyle = grad;
        ctx.fillRect(r.x, r.y, r.w, r.h);
      }

      // Wind Streaks
      ctx.lineWidth = 2;
      for (let i = 0; i < this.windParticles.length; i++) {
        const p = this.windParticles[i];
        const alpha = (1 - p.life / p.maxLife) * 0.65;
        ctx.strokeStyle = `rgba(190, 245, 238, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
        ctx.stroke();
      }

      // Fans
      for (let i = 0; i < this.fans.length; i++) {
        const f = this.fans[i];
        ctx.fillStyle = '#362d24';
        ctx.strokeStyle = f.active ? '#5ec2b7' : '#63523f';
        ctx.lineWidth = 2;
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.strokeRect(f.x, f.y, f.w, f.h);

        // Spinning turbine blades inside fan housing
        const cx = f.x + f.w / 2;
        const cy = f.y + f.h / 2;
        const rad = Math.min(f.w, f.h) * 0.34;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(f.bladeAngle);
        ctx.strokeStyle = f.active ? '#9ee8df' : '#7b6a56';
        ctx.lineWidth = 2.5;
        for (let b = 0; b < 3; b++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(rad, 0);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Pressure Plates
      for (let i = 0; i < this.plates.length; i++) {
        const p = this.plates[i];
        const sink = p.pressed ? 4 : 0;
        ctx.fillStyle = '#2b231b';
        ctx.fillRect(p.x - 2, p.y + p.h - 4, p.w + 4, 6);
        ctx.fillStyle = p.pressed ? '#69c97a' : '#d68938';
        ctx.fillRect(p.x, p.y + sink, p.w, p.h - sink);
      }

      // Valves
      for (let i = 0; i < this.valves.length; i++) {
        const v = this.valves[i];
        const cx = v.x + v.w / 2;
        const cy = v.y + v.h / 2;
        // Pipe stem
        ctx.fillStyle = '#4e4032';
        ctx.fillRect(cx - 4, cy, 8, v.h / 2 + 6);
        // Wheel
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(v.wheelAngle);
        ctx.strokeStyle = v.on ? '#69c97a' : '#e6a23c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(14, 0);
        ctx.moveTo(0, -14);
        ctx.lineTo(0, 14);
        ctx.stroke();
        ctx.restore();
      }

      // Gates
      for (let i = 0; i < this.gates.length; i++) {
        const g = this.gates[i];
        ctx.fillStyle = g.passable ? 'rgba(90, 75, 58, 0.35)' : '#544435';
        ctx.strokeStyle = g.open ? '#69c97a' : '#b88a44';
        ctx.lineWidth = 2;
        ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.strokeRect(g.x, g.y, g.w, g.h);
      }

      // Pneumatic Lifts
      for (let i = 0; i < this.lifts.length; i++) {
        const l = this.lifts[i];
        // Track rail
        ctx.strokeStyle = 'rgba(184, 138, 68, 0.3)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(l.startX + l.w / 2, l.startY + l.h / 2);
        ctx.lineTo(l.endX + l.w / 2, l.endY + l.h / 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#3d3124';
        ctx.strokeStyle = '#e6a23c';
        ctx.lineWidth = 2;
        ctx.fillRect(l.x, l.y, l.w, l.h);
        ctx.strokeRect(l.x, l.y, l.w, l.h);
      }

      // Silo-Chute Interactive 360-Degree Rotors
      for (let i = 0; i < this.rotors.length; i++) {
        const r = this.rotors[i];
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;

        // Redirected chute wind stream
        if (r.beamRect) {
          const b = r.beamRect;
          ctx.save();
          const grad = ctx.createLinearGradient(b.cx, b.cy, b.endX, b.endY);
          grad.addColorStop(0, r.aligned ? 'rgba(105, 201, 122, 0.36)' : 'rgba(94, 194, 183, 0.22)');
          grad.addColorStop(1, 'rgba(94, 194, 183, 0.02)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = r.aligned ? 28 : 18;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(b.cx, b.cy);
          ctx.lineTo(b.endX, b.endY);
          ctx.stroke();

          // Animated wind chevrons along chute direction
          const step = 36;
          const phase = (time * 140) % step;
          ctx.strokeStyle = r.aligned ? 'rgba(180, 255, 200, 0.75)' : 'rgba(190, 245, 238, 0.45)';
          ctx.lineWidth = 2;
          for (let d = 28 + phase; d < b.dist - 8; d += step) {
            const px = b.cx + b.dx * d;
            const py = b.cy + b.dy * d;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate((r.angleDeg * Math.PI) / 180);
            ctx.beginPath();
            ctx.moveTo(-5, -6);
            ctx.lineTo(4, 0);
            ctx.lineTo(-5, 6);
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();
        }

        // Outer 360-degree dial ring with 45-degree tick marks
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = r.hovered ? '#33291f' : '#241d16';
        ctx.strokeStyle = r.aligned ? '#69c97a' : r.hovered ? '#f4c16d' : '#b88a44';
        ctx.lineWidth = r.aligned ? 3 : 2;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 8 tick marks around 360 degrees
        for (let t = 0; t < 8; t++) {
          const ang = (t * Math.PI) / 4;
          const isTarget = Math.abs(t * 45 - r.targetDeg) < 1;
          ctx.strokeStyle = isTarget ? 'rgba(105, 201, 122, 0.8)' : 'rgba(243, 232, 210, 0.25)';
          ctx.lineWidth = isTarget ? 2.5 : 1.2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * 21, Math.sin(ang) * 21);
          ctx.lineTo(Math.cos(ang) * 26, Math.sin(ang) * 26);
          ctx.stroke();
        }

        // Wind direction indicator pointer (aimed angle)
        const aimRad = (r.visualAngleDeg * Math.PI) / 180;
        ctx.save();
        ctx.rotate(aimRad);
        ctx.fillStyle = r.aligned ? '#69c97a' : '#e6a23c';
        ctx.beginPath();
        ctx.moveTo(28, 0);
        ctx.lineTo(18, -6);
        ctx.lineTo(18, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Spinning 3-cup rotor inside turret
        ctx.rotate(r.spinAngle);
        ctx.strokeStyle = '#d9b372';
        ctx.lineWidth = 2;
        for (let c = 0; c < 3; c++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(13, 0);
          ctx.stroke();
          ctx.fillStyle = r.aligned ? '#69c97a' : '#5ec2b7';
          ctx.beginPath();
          ctx.arc(13, 0, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Angle & alignment badge
        ctx.fillStyle = r.aligned ? '#69c97a' : '#f3e8d2';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        const statusText = r.aligned ? `${Math.round(r.angleDeg)}° ALIGNED` : `${Math.round(r.angleDeg)}°`;
        ctx.fillText(statusText, cx, r.y - 10);
      }

      // Anemometers & Tower Wind-Speed Gauges
      for (let i = 0; i < this.anemometers.length; i++) {
        const a = this.anemometers[i];
        const cx = a.x + a.w / 2;
        const cy = a.y + a.h / 2;

        // Mounting bracket
        ctx.fillStyle = '#2d251d';
        ctx.strokeStyle = a.active ? '#69c97a' : '#d95b5b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 19, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 3-cup rotor
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a.angle);
        ctx.strokeStyle = '#d9b372';
        ctx.lineWidth = 2;
        for (let c = 0; c < 3; c++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(14, 0);
          ctx.stroke();
          ctx.fillStyle = a.active ? '#69c97a' : '#d95b5b';
          ctx.beginPath();
          ctx.arc(14, 0, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Tower Wind-Speed Dial Gauge mounted above anemometer
        const gx = cx;
        const gy = a.y - 44;
        const gr = 24;
        const startAng = Math.PI * 0.78;
        const sweepAng = Math.PI * 1.44;

        // Gauge housing
        ctx.fillStyle = '#19140f';
        ctx.strokeStyle = a.active ? '#69c97a' : '#d95b5b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(gx, gy, gr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Gauge scale arc
        ctx.strokeStyle = 'rgba(243, 232, 210, 0.22)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(gx, gy, gr - 5, startAng, startAng + sweepAng);
        ctx.stroke();

        // Target wind-speed green marker zone on dial
        const targetRatio = Math.min(1, a.targetRpm / 100);
        const targetAng = startAng + sweepAng * targetRatio;
        ctx.strokeStyle = '#69c97a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(gx, gy, gr - 5, targetAng - 0.12, targetAng + 0.12);
        ctx.stroke();

        // Animated Gauge Needle
        const needleRatio = Math.max(0, Math.min(1, a.visualNeedleRpm / 100));
        const needleAng = startAng + sweepAng * needleRatio;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(needleAng);
        ctx.strokeStyle = a.active ? '#69c97a' : '#ff6b6b';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(gr - 6, 0);
        ctx.stroke();
        ctx.fillStyle = '#e6a23c';
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Alignment status LED (Green = matched, Red = incorrect)
        ctx.fillStyle = a.active ? '#69c97a' : '#d95b5b';
        ctx.beginPath();
        ctx.arc(gx, gy + 12, 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Current & Target Wind-Speed Readout
        ctx.fillStyle = a.active ? '#69c97a' : '#ff8c8c';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(a.rpm)}/${a.targetRpm} KT`, gx, gy - gr - 6);
      }

      // Mechanical Sparks & Alignment Shockwaves
      for (let i = 0; i < this.shockwaves.length; i++) {
        const sw = this.shockwaves[i];
        const alpha = Math.max(0, 1 - sw.life / sw.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.8;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (let i = 0; i < this.sparks.length; i++) {
        const sp = this.sparks[i];
        const alpha = Math.max(0, 1 - sp.life / sp.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(sp.x - sp.vx * 0.03, sp.y - sp.vy * 0.03);
        ctx.stroke();
        ctx.restore();
      }

      // Floating Move / Refund Animations
      for (let i = 0; i < this.floatingTexts.length; i++) {
        const ft = this.floatingTexts[i];
        const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = ft.color;
        ctx.font = 'bold 12px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }
  }

  global.GranaryAnemometerSystem = AnemometerSystem;
})(window);
