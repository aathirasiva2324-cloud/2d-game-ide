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
