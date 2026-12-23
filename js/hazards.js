/**
 * Industrial Hazard & Enemy Systems for G0535: Granary Anemometer.
 * Includes:
 *  - Clogged Auger Hoppers (safe -> warning -> dangerous cycle)
 *  - Rotating Industrial Machinery (Thresher Augers)
 *  - Moving Mechanical Barriers (piston/sliding crushers with warning beacons)
 *  - Dangerous Grain-Processing Equipment (Steam / Chaff Vents)
 *  - Falling Debris (telegraphed ceiling drop chutes)
 *  - Temporary Blocked Walkways (clear -> warning -> blocked shutter grates)
 *  - Patrolling Clockwork Weevils
 */
(function (global) {
  'use strict';

  const { aabbOverlap, circleAabbOverlap } = global.GranaryPhysics;

  class HazardSystem {
    constructor(levelData) {
      this.weevils = (levelData.weevils || []).map((w) => ({
        x: w.x,
        y: w.y,
        w: w.w || 32,
        h: w.h || 24,
        minX: w.minX,
        maxX: w.maxX,
        speed: w.speed || 90,
        dir: w.dir || 1,
        legPhase: Math.random() * Math.PI * 2
      }));

      // Rotating Industrial Machinery (Thresher Augers)
      this.augers = (levelData.augers || []).map((a) => ({
        x: a.x,
        y: a.y,
        r: a.r || 18,
        angle: 0,
        startX: a.x,
        endX: a.endX !== undefined ? a.endX : a.x,
        speed: a.speed || 0,
        phase: 0
      }));

      // Dangerous Grain-Processing Equipment (Steam / Chaff Vents)
      this.steamVents = (levelData.steamVents || []).map((s) => ({
        x: s.x,
        y: s.y,
        w: s.w || 28,
        h: s.h || 14,
        jetHeight: s.jetHeight || 95,
        cycle: s.cycle || 3.4,
        timer: s.offset || 0,
        state: 'idle' // 'idle' | 'warn' | 'active'
      }));

      // Clogged Auger Hoppers (cycle between safe -> warn -> dangerous, or stay dormant if disabled)
      this.augerHoppers = (levelData.augerHoppers || []).map((h) => ({
        x: h.x,
        y: h.y,
        w: h.w || 64,
        h: h.h || 42,
        cycle: h.cycle || 4.2,
        timer: h.offset || 0,
        disabled: Boolean(h.disabled),
        state: 'safe', // 'safe' | 'warn' | 'danger'
        screwPhase: 0,
        shakeOffset: 0
      }));

      // Moving Mechanical Barriers
      this.movingBarriers = (levelData.movingBarriers || []).map((b) => ({
        x: b.x,
        y: b.y,
        w: b.w || 24,
        h: b.h || 64,
        startY: b.y,
        endY: b.endY !== undefined ? b.endY : b.y - 70,
        cycle: b.cycle || 3.6,
        timer: b.offset || 0,
        state: 'open', // 'open' | 'warn' | 'closed'
        progress: 0
      }));

      // Falling Debris Chutes
      this.fallingDebris = (levelData.fallingDebris || []).map((d) => ({
        x: d.x,
        y: d.y || 36,
        w: d.w || 22,
        h: d.h || 22,
        floorY: d.floorY || 650,
        cycle: d.cycle || 3.8,
        timer: d.offset || 0,
        state: 'idle', // 'idle' | 'warn' | 'falling'
        curY: d.y || 36,
        vy: 0
      }));

      // Temporary Blocked Walkways
      this.blockedWalkways = (levelData.blockedWalkways || []).map((bw) => ({
        x: bw.x,
        y: bw.y,
        w: bw.w || 76,
        h: bw.h || 44,
        cycle: bw.cycle || 4.0,
        timer: bw.offset || 0,
        state: 'clear', // 'clear' | 'warn' | 'blocked'
        passable: true
      }));
    }

    /**
     * Returns temporary solid obstacles (e.g. closed blocked walkways / lowered barriers)
     * so the player cannot walk through them while active.
     */
    getSolidObstacles() {
      const list = [];
      for (let i = 0; i < this.blockedWalkways.length; i++) {
        const bw = this.blockedWalkways[i];
        if (bw.state === 'blocked') {
          list.push({ x: bw.x, y: bw.y, w: bw.w, h: bw.h, passable: false });
        }
      }
      return list;
    }

    update(dt) {
      // Patrolling Clockwork Weevils
      for (let i = 0; i < this.weevils.length; i++) {
        const w = this.weevils[i];
        w.x += w.dir * w.speed * dt;
        w.legPhase += dt * 14;
        if (w.x <= w.minX) {
          w.x = w.minX;
          w.dir = 1;
        } else if (w.x + w.w >= w.maxX) {
          w.x = w.maxX - w.w;
          w.dir = -1;
        }
      }

      // Rotating Industrial Machinery (Augers)
      for (let i = 0; i < this.augers.length; i++) {
        const a = this.augers[i];
        a.angle += dt * 8.5;
        if (a.endX !== a.startX && a.speed > 0) {
          a.phase += dt * a.speed;
          const t = 0.5 - 0.5 * Math.cos(a.phase);
          a.x = a.startX + (a.endX - a.startX) * t;
        }
      }

      // Steam / Chaff Vents
      for (let i = 0; i < this.steamVents.length; i++) {
        const s = this.steamVents[i];
        const prev = s.state;
        s.timer = (s.timer + dt) % s.cycle;
        const ratio = s.timer / s.cycle;
        s.state = ratio < 0.45 ? 'idle' : ratio < 0.68 ? 'warn' : 'active';
        if (s.state !== prev && s.state === 'warn') global.GranaryAudio.playWarningAlarm();
        if (s.state !== prev && s.state === 'active') global.GranaryAudio.playHazardActivate();
      }

      // Clogged Auger Hoppers (safe -> warn -> danger)
      for (let i = 0; i < this.augerHoppers.length; i++) {
        const h = this.augerHoppers[i];
        if (h.disabled) {
          h.state = 'safe';
          h.shakeOffset = 0;
          continue;
        }
        const prev = h.state;
        h.timer = (h.timer + dt) % h.cycle;
        const ratio = h.timer / h.cycle;
        if (ratio < 0.45) {
          h.state = 'safe';
          h.shakeOffset = 0;
