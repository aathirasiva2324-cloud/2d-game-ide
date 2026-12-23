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
          h.screwPhase += dt * 2;
        } else if (ratio < 0.68) {
          h.state = 'warn';
          h.shakeOffset = Math.sin(h.timer * 48) * 2.5;
          h.screwPhase += dt * 6;
        } else {
          h.state = 'danger';
          h.shakeOffset = Math.sin(h.timer * 64) * 3.5;
          h.screwPhase += dt * 16;
        }
        if (h.state !== prev && h.state === 'warn') global.GranaryAudio.playWarningAlarm();
        if (h.state !== prev && h.state === 'danger') global.GranaryAudio.playHazardActivate();
      }

      // Moving Mechanical Barriers
      for (let i = 0; i < this.movingBarriers.length; i++) {
        const b = this.movingBarriers[i];
        b.timer = (b.timer + dt) % b.cycle;
        const ratio = b.timer / b.cycle;
        if (ratio < 0.40) {
          b.state = 'open';
          b.progress = Math.max(0, b.progress - dt * 3.5);
        } else if (ratio < 0.62) {
          b.state = 'warn';
        } else {
          b.state = 'closed';
          b.progress = Math.min(1, b.progress + dt * 5.0);
        }
        b.y = b.startY + (b.endY - b.startY) * b.progress;
      }

      // Falling Debris Chutes
      for (let i = 0; i < this.fallingDebris.length; i++) {
        const d = this.fallingDebris[i];
        d.timer = (d.timer + dt) % d.cycle;
        const ratio = d.timer / d.cycle;
        if (ratio < 0.45) {
          d.state = 'idle';
          d.curY = d.y;
          d.vy = 0;
        } else if (ratio < 0.68) {
          d.state = 'warn';
          d.curY = d.y;
          d.vy = 0;
        } else {
          d.state = 'falling';
          d.vy = Math.min(620, d.vy + 1280 * dt);
          d.curY = Math.min(d.floorY - d.h, d.curY + d.vy * dt);
        }
      }

      // Temporary Blocked Walkways
      for (let i = 0; i < this.blockedWalkways.length; i++) {
        const bw = this.blockedWalkways[i];
        bw.timer = (bw.timer + dt) % bw.cycle;
        const ratio = bw.timer / bw.cycle;
        if (ratio < 0.45) {
          bw.state = 'clear';
          bw.passable = true;
        } else if (ratio < 0.68) {
          bw.state = 'warn';
          bw.passable = true;
        } else {
          bw.state = 'blocked';
          bw.passable = false;
        }
      }
    }

    checkPlayerCollision(player) {
      if (player.invulnTimer > 0 || player.isDead) return false;

      // Weevils
      for (let i = 0; i < this.weevils.length; i++) {
        if (aabbOverlap(player, this.weevils[i])) return true;
      }

      // Augers
      for (let i = 0; i < this.augers.length; i++) {
        const a = this.augers[i];
        if (circleAabbOverlap(a.x, a.y, a.r - 3, player)) return true;
      }

      // Steam Vents
      for (let i = 0; i < this.steamVents.length; i++) {
        const s = this.steamVents[i];
        if (s.state === 'active') {
          const jetBox = { x: s.x + 3, y: s.y - s.jetHeight, w: s.w - 6, h: s.jetHeight };
          if (aabbOverlap(player, jetBox)) return true;
        }
      }

      // Clogged Auger Hoppers (dangerous state only)
      for (let i = 0; i < this.augerHoppers.length; i++) {
        const h = this.augerHoppers[i];
        if (h.state === 'danger') {
          const dangerBox = { x: h.x + 4, y: h.y - 12, w: h.w - 8, h: h.h + 12 };
          if (aabbOverlap(player, dangerBox)) return true;
        }
      }

      // Moving Mechanical Barriers (crushing/active when closed or closing)
      for (let i = 0; i < this.movingBarriers.length; i++) {
        const b = this.movingBarriers[i];
        if (b.progress > 0.25 && aabbOverlap(player, b)) return true;
      }

      // Falling Debris (while falling & above floor impact)
      for (let i = 0; i < this.fallingDebris.length; i++) {
        const d = this.fallingDebris[i];
        if (d.state === 'falling' && d.curY < d.floorY - d.h - 2) {
          const debBox = { x: d.x, y: d.curY, w: d.w, h: d.h };
          if (aabbOverlap(player, debBox)) return true;
        }
      }

      return false;
    }

    _drawWarningBeacon(ctx, x, y, state, time) {
      if (state === 'warn') {
        const pulse = 0.5 + 0.5 * Math.sin(time * 18);
        ctx.fillStyle = `rgba(230, 162, 60, ${(0.25 + pulse * 0.4).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffcf5c';
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (state === 'danger' || state === 'active' || state === 'closed' || state === 'blocked' || state === 'falling') {
        ctx.fillStyle = 'rgba(217, 91, 91, 0.35)';
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff5e5e';
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#473b2f';
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    draw(ctx, time = 0) {
      // 1. Temporary Blocked Walkways
      for (let i = 0; i < this.blockedWalkways.length; i++) {
        const bw = this.blockedWalkways[i];
        if (bw.state === 'blocked') {
          ctx.fillStyle = '#5c2d2d';
          ctx.strokeStyle = '#ff6b6b';
          ctx.lineWidth = 2;
          ctx.fillRect(bw.x, bw.y, bw.w, bw.h);
          ctx.strokeRect(bw.x, bw.y, bw.w, bw.h);
          // Hazard stripes
          ctx.strokeStyle = 'rgba(255, 207, 92, 0.55)';
          ctx.beginPath();
          for (let sx = bw.x + 10; sx < bw.x + bw.w; sx += 16) {
            ctx.moveTo(sx, bw.y + 4);
            ctx.lineTo(sx - 8, bw.y + bw.h - 4);
          }
          ctx.stroke();
        } else {
          ctx.strokeStyle = bw.state === 'warn' ? 'rgba(230, 162, 60, 0.55)' : 'rgba(184, 138, 68, 0.2)';
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(bw.x, bw.y, bw.w, bw.h);
          ctx.setLineDash([]);
        }
        this._drawWarningBeacon(ctx, bw.x + bw.w / 2, bw.y - 10, bw.state, time);
      }

      // 2. Clogged Auger Hoppers
      for (let i = 0; i < this.augerHoppers.length; i++) {
        const h = this.augerHoppers[i];
        const hx = h.x + h.shakeOffset;
        ctx.fillStyle = h.state === 'danger' ? '#572824' : '#332920';
        ctx.strokeStyle = h.state === 'danger' ? '#ff6b6b' : h.state === 'warn' ? '#e6a23c' : '#6e5842';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hx, h.y);
        ctx.lineTo(hx + h.w, h.y);
        ctx.lineTo(hx + h.w - 10, h.y + h.h);
        ctx.lineTo(hx + 10, h.y + h.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Churning auger spiral inside hopper
        ctx.strokeStyle = h.state === 'danger' ? '#ff9b7a' : '#9c7e5a';
        ctx.lineWidth = 2.5;
        for (let sx = hx + 12; sx < hx + h.w - 12; sx += 12) {
          const yOff = Math.sin(h.screwPhase + sx * 0.2) * 5;
          ctx.beginPath();
          ctx.moveTo(sx, h.y + 8 + yOff);
          ctx.lineTo(sx + 6, h.y + h.h - 8 - yOff);
          ctx.stroke();
        }

        // Dangerous grain eruption particles
        if (h.state === 'danger') {
          ctx.fillStyle = 'rgba(255, 130, 90, 0.45)';
          ctx.fillRect(hx + 6, h.y - 12, h.w - 12, 12);
        }
        this._drawWarningBeacon(ctx, h.x + h.w / 2, h.y - 18, h.state, time);
      }

      // 3. Moving Mechanical Barriers
      for (let i = 0; i < this.movingBarriers.length; i++) {
        const b = this.movingBarriers[i];
        // Piston rod
        ctx.fillStyle = '#5c4c3c';
        ctx.fillRect(b.x + b.w / 2 - 4, Math.min(b.startY, b.endY) - 18, 8, Math.abs(b.endY - b.startY) + 24);
        // Barrier block
        ctx.fillStyle = b.state === 'closed' ? '#63312d' : '#3d3126';
        ctx.strokeStyle = b.state === 'closed' ? '#ff6b6b' : '#b88a44';
        ctx.lineWidth = 2;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeRect(b.x, b.y, b.w, b.h);
        this._drawWarningBeacon(ctx, b.x + b.w / 2, Math.min(b.startY, b.endY) - 24, b.state, time);
      }

      // 4. Falling Debris Chutes
      for (let i = 0; i < this.fallingDebris.length; i++) {
        const d = this.fallingDebris[i];
        // Ceiling chute
        ctx.fillStyle = '#332920';
        ctx.fillRect(d.x - 4, d.y - 10, d.w + 8, 12);
        this._drawWarningBeacon(ctx, d.x + d.w / 2, d.y - 16, d.state, time);

        if (d.state === 'warn') {
          // Drop-zone telegraph line & floor shadow
          ctx.strokeStyle = 'rgba(230, 162, 60, 0.45)';
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(d.x + d.w / 2, d.y + 4);
          ctx.lineTo(d.x + d.w / 2, d.floorY);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (d.state === 'falling') {
          ctx.fillStyle = '#8c5230';
          ctx.strokeStyle = '#ff8c66';
          ctx.lineWidth = 2;
          ctx.fillRect(d.x, d.curY, d.w, d.h);
          ctx.strokeRect(d.x, d.curY, d.w, d.h);
        }
      }

      // 5. Steam Vents
      for (let i = 0; i < this.steamVents.length; i++) {
        const s = this.steamVents[i];
        ctx.fillStyle = '#4a3d31';
        ctx.strokeStyle = '#8b7355';
        ctx.lineWidth = 2;
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.strokeRect(s.x, s.y, s.w, s.h);
        this._drawWarningBeacon(ctx, s.x + s.w / 2, s.y + s.h + 8, s.state, time);

        if (s.state === 'warn') {
          ctx.fillStyle = 'rgba(230, 162, 60, 0.35)';
          ctx.fillRect(s.x + 4, s.y - 24, s.w - 8, 24);
        } else if (s.state === 'active') {
          const grad = ctx.createLinearGradient(s.x, s.y, s.x, s.y - s.jetHeight);
          grad.addColorStop(0, 'rgba(255, 225, 190, 0.85)');
          grad.addColorStop(0.5, 'rgba(217, 91, 91, 0.55)');
          grad.addColorStop(1, 'rgba(217, 91, 91, 0.05)');
          ctx.fillStyle = grad;
          ctx.fillRect(s.x + 2, s.y - s.jetHeight, s.w - 4, s.jetHeight);
        }
      }

      // 6. Thresher Augers (Rotating Industrial Machinery)
      for (let i = 0; i < this.augers.length; i++) {
        const a = this.augers[i];
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.angle);
        ctx.fillStyle = '#8e3b3b';
        ctx.strokeStyle = '#e07a7a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const teeth = 8;
        for (let t = 0; t < teeth * 2; t++) {
          const rad = t % 2 === 0 ? a.r : a.r * 0.68;
          const ang = (t * Math.PI) / teeth;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (t === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#2b231b';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. Clockwork Weevils
      for (let i = 0; i < this.weevils.length; i++) {
        const w = this.weevils[i];
        const cx = w.x + w.w / 2;
        const cy = w.y + w.h / 2;

        ctx.strokeStyle = '#b88a44';
        ctx.lineWidth = 2;
        for (let l = -1; l <= 1; l++) {
          const swing = Math.sin(w.legPhase + l * 1.4) * 4;
          ctx.beginPath();
          ctx.moveTo(cx + l * 8, w.y + w.h - 6);
          ctx.lineTo(cx + l * 9 + swing, w.y + w.h);
          ctx.stroke();
        }

        ctx.fillStyle = '#6f322c';
        ctx.strokeStyle = '#d98a5f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(w.x, w.y, w.w, w.h - 4, 8);
        ctx.fill();
        ctx.stroke();

        const eyeX = w.dir > 0 ? w.x + w.w - 8 : w.x + 8;
        ctx.fillStyle = '#ffcf5c';
        ctx.beginPath();
        ctx.arc(eyeX, cy - 3, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  global.GranaryHazardSystem = HazardSystem;
})(window);
