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
