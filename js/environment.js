/**
 * Multi-Layer Parallax 2D Industrial Grain Elevator Environment
 * for G0535: Granary Anemometer.
 */
(function (global) {
  'use strict';

  const WORLD_W = 1280;
  const WORLD_H = 720;

  class GranaryEnvironment {
    constructor() {
      this.dustMotes = this._createDust(55);
      this.turbineAngle = 0;
      this.augerScroll = 0;
    }

    _createDust(count) {
      const list = [];
      for (let i = 0; i < count; i++) {
        list.push({
          x: Math.random() * WORLD_W,
          y: Math.random() * WORLD_H,
          r: 1 + Math.random() * 2.1,
          vx: -6 + Math.random() * 14,
          vy: -8 - Math.random() * 12,
          alpha: 0.14 + Math.random() * 0.28
        });
      }
      return list;
    }

    update(dt) {
      this.turbineAngle += dt * 0.75;
      this.augerScroll = (this.augerScroll + dt * 26) % 24;

      for (let i = 0; i < this.dustMotes.length; i++) {
        const m = this.dustMotes[i];
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < -10) m.y = WORLD_H + 10;
        if (m.x < -10) m.x = WORLD_W + 10;
        if (m.x > WORLD_W + 10) m.x = -10;
      }
    }

    /**
     * Draws all parallax background layers behind gameplay entities.
     * cameraOffsetX/Y are derived from player position for smooth depth parallax.
     */
    drawBackground(ctx, time, camX, camY) {
      // Base deep industrial gradient
      const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      sky.addColorStop(0, '#161311');
      sky.addColorStop(0.45, '#241c15');
      sky.addColorStop(1, '#120e0a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // LAYER 0: Clerestory windows & golden-hour sky glow (0.03x parallax)
      ctx.save();
      ctx.translate(-camX * 0.03, -camY * 0.02);
      this._drawClerestoryWindows(ctx);
      ctx.restore();

      // LAYER 1: Massive distant grain storage silos & wind turbines (0.08x parallax)
      ctx.save();
      ctx.translate(-camX * 0.08, -camY * 0.04);
      this._drawDistantSilosAndTurbines(ctx);
      ctx.restore();

      // LAYER 2: Mid-ground industrial pipes, ventilation ducts & anemometer arrays (0.18x parallax)
      ctx.save();
      ctx.translate(-camX * 0.18, -camY * 0.08);
      this._drawPipesAndVents(ctx, time);
      ctx.restore();

      // LAYER 3: Near-background auger hoppers, grain containers & warning lights (0.30x parallax)
      ctx.save();
      ctx.translate(-camX * 0.30, -camY * 0.12);
      this._drawHoppersAndContainers(ctx, time);
      ctx.restore();

      // Volumetric sunbeams & floating grain dust
      this._drawSunbeams(ctx);
      this._drawDust(ctx);
    }

    /**
     * Draws subtle atmospheric edge vignette & warm lighting falloff
     * over the scene without obscuring gameplay.
     */
    drawForegroundLighting(ctx) {
      const vig = ctx.createRadialGradient(
        WORLD_W / 2,
        WORLD_H / 2,
        WORLD_H * 0.42,
        WORLD_W / 2,
        WORLD_H / 2,
        WORLD_W * 0.65
      );
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, 'rgba(10, 7, 5, 0.36)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    _drawClerestoryWindows(ctx) {
      const winPositions = [110, 420, 760, 1050];
      for (let i = 0; i < winPositions.length; i++) {
        const wx = winPositions[i];
        const wy = 48;
        const ww = 130;
        const wh = 86;

        // Warm exterior sky glow
        const glow = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        glow.addColorStop(0, 'rgba(235, 168, 86, 0.22)');
        glow.addColorStop(1, 'rgba(130, 82, 42, 0.08)');
        ctx.fillStyle = glow;
        ctx.fillRect(wx, wy, ww, wh);

        // Window mullions
        ctx.strokeStyle = '#2d231a';
        ctx.lineWidth = 3;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.beginPath();
        ctx.moveTo(wx + ww / 2, wy);
        ctx.lineTo(wx + ww / 2, wy + wh);
        ctx.moveTo(wx, wy + wh / 2);
        ctx.lineTo(wx + ww, wy + wh / 2);
        ctx.stroke();
      }
    }

    _drawDistantSilosAndTurbines(ctx) {
      // Distant wind turbines on roof ridge
      const turbines = [
        { x: 240, y: 210, scale: 0.9 },
        { x: 890, y: 185, scale: 1.05 }
      ];
      for (let i = 0; i < turbines.length; i++) {
        const t = turbines[i];
        // Mast
        ctx.fillStyle = '#2b231c';
        ctx.fillRect(t.x - 4, t.y, 8, 220);
        // Rotor
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(this.turbineAngle + i * 1.1);
        ctx.fillStyle = '#42362b';
        for (let b = 0; b < 3; b++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath();
          ctx.moveTo(0, -3);
          ctx.lineTo(58 * t.scale, -1.5);
          ctx.lineTo(58 * t.scale, 1.5);
          ctx.lineTo(0, 3);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Massive twin & triple grain storage silos
      const silos = [
        { x: 70, y: 190, w: 120, h: 480 },
        { x: 198, y: 220, w: 105, h: 450 },
        { x: 520, y: 165, w: 150, h: 505 },
        { x: 678, y: 195, w: 130, h: 475 },
        { x: 990, y: 175, w: 145, h: 495 }
      ];

      for (let i = 0; i < silos.length; i++) {
        const s = silos[i];
        // Cylindrical shading
        const grad = ctx.createLinearGradient(s.x, 0, s.x + s.w, 0);
        grad.addColorStop(0, '#1e1813');
        grad.addColorStop(0.35, '#2d241c');
        grad.addColorStop(0.75, '#241c16');
        grad.addColorStop(1, '#17120e');
        ctx.fillStyle = grad;
        ctx.fillRect(s.x, s.y, s.w, s.h);

        // Conical silo roof
        ctx.fillStyle = '#332920';
        ctx.beginPath();
        ctx.moveTo(s.x - 6, s.y);
        ctx.lineTo(s.x + s.w / 2, s.y - 42);
        ctx.lineTo(s.x + s.w + 6, s.y);
        ctx.closePath();
        ctx.fill();

        // Horizontal steel reinforcement bands
        ctx.strokeStyle = 'rgba(184, 138, 68, 0.14)';
        ctx.lineWidth = 2;
        for (let y = s.y + 45; y < s.y + s.h; y += 52) {
          ctx.beginPath();
          ctx.moveTo(s.x, y);
          ctx.lineTo(s.x + s.w, y);
          ctx.stroke();
        }
      }

      // Elevated sky-bridge connecting silos
      ctx.fillStyle = '#241d16';
      ctx.fillRect(300, 250, 224, 18);
      ctx.fillRect(806, 235, 186, 18);
    }

    _drawPipesAndVents(ctx, time) {
      // Overhead horizontal ventilation trunk
      ctx.fillStyle = '#2a221b';
      ctx.fillRect(-40, 82, WORLD_W + 80, 24);
      ctx.strokeStyle = '#3e3227';
      ctx.lineWidth = 2;
      ctx.strokeRect(-40, 82, WORLD_W + 80, 24);

      // Vertical industrial pipe columns
      const pipes = [145, 455, 795, 1125];
      for (let i = 0; i < pipes.length; i++) {
        const px = pipes[i];
        ctx.fillStyle = '#272019';
        ctx.fillRect(px, 106, 18, 560);
        // Pipe flanges
        ctx.fillStyle = '#3f3327';
        for (let fy = 160; fy < 620; fy += 110) {
          ctx.fillRect(px - 4, fy, 26, 8);
        }
      }

      // Background anemometer array on mid-wall
      const arrays = [
        { x: 355, y: 185 },
        { x: 865, y: 170 }
      ];
      for (let i = 0; i < arrays.length; i++) {
        const a = arrays[i];
        ctx.strokeStyle = '#47392c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x, a.y + 38);
        ctx.stroke();

        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(time * (1.8 + i * 0.7));
        for (let c = 0; c < 3; c++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(12, 0);
          ctx.stroke();
          ctx.fillStyle = '#6b553e';
          ctx.beginPath();
          ctx.arc(12, 0, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawHoppersAndContainers(ctx, time) {
      // Auger hopper machinery (left-mid and right-mid)
      const hoppers = [
        { x: 265, y: 470, w: 84, h: 120 },
        { x: 935, y: 495, w: 88, h: 115 }
      ];

      for (let i = 0; i < hoppers.length; i++) {
        const h = hoppers[i];
        // Hopper funnel body
        ctx.fillStyle = '#2d241c';
        ctx.strokeStyle = '#4d3d2e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(h.x, h.y);
        ctx.lineTo(h.x + h.w, h.y);
        ctx.lineTo(h.x + h.w * 0.68, h.y + h.h * 0.65);
        ctx.lineTo(h.x + h.w * 0.68, h.y + h.h);
        ctx.lineTo(h.x + h.w * 0.32, h.y + h.h);
        ctx.lineTo(h.x + h.w * 0.32, h.y + h.h * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Visible auger screw spiral inside chute
        ctx.strokeStyle = '#70583f';
        ctx.lineWidth = 2;
        const cx = h.x + h.w * 0.5;
        for (let sy = h.y + h.h * 0.66; sy < h.y + h.h - 4; sy += 10) {
          const offset = ((sy + this.augerScroll) % 20) - 10;
          ctx.beginPath();
          ctx.moveTo(cx - 10, sy);
          ctx.lineTo(cx + 10, sy + offset * 0.3);
          ctx.stroke();
        }
      }

      // Corrugated grain storage containers in background
      const containers = [
        { x: 430, y: 555, w: 96, h: 95 },
        { x: 740, y: 565, w: 110, h: 85 }
      ];
      for (let i = 0; i < containers.length; i++) {
        const c = containers[i];
        ctx.fillStyle = '#28211a';
        ctx.strokeStyle = '#46382b';
        ctx.lineWidth = 2;
        ctx.fillRect(c.x, c.y, c.w, c.h);
        ctx.strokeRect(c.x, c.y, c.w, c.h);
        // Corrugation ribs
        ctx.strokeStyle = 'rgba(255, 220, 170, 0.06)';
        for (let rx = c.x + 12; rx < c.x + c.w; rx += 12) {
          ctx.beginPath();
          ctx.moveTo(rx, c.y + 4);
          ctx.lineTo(rx, c.y + c.h - 4);
          ctx.stroke();
        }
      }

      // Industrial warning lights (pulsing amber beacons)
      const beacons = [
        { x: 154, y: 120 },
        { x: 804, y: 120 },
        { x: 1134, y: 120 }
      ];
      const pulse = 0.45 + 0.55 * Math.sin(time * 4.2);
      for (let i = 0; i < beacons.length; i++) {
        const b = beacons[i];
        ctx.fillStyle = `rgba(230, 162, 60, ${(pulse * 0.22).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 195, 90, ${(0.5 + pulse * 0.5).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawSunbeams(ctx) {
      ctx.fillStyle = 'rgba(235, 180, 98, 0.045)';
      ctx.beginPath();
      ctx.moveTo(140, 0);
      ctx.lineTo(310, 0);
      ctx.lineTo(620, WORLD_H);
      ctx.lineTo(390, WORLD_H);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(760, 0);
      ctx.lineTo(910, 0);
      ctx.lineTo(1180, WORLD_H);
      ctx.lineTo(990, WORLD_H);
      ctx.closePath();
      ctx.fill();
    }

    _drawDust(ctx) {
      for (let i = 0; i < this.dustMotes.length; i++) {
        const m = this.dustMotes[i];
        ctx.fillStyle = `rgba(245, 212, 145, ${m.alpha})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    /**
     * Draws decorative ladders & catwalk railings that give architectural structure
     * without interfering with entity silhouettes.
     */
    drawLevelDecor(ctx, level, time) {
      // Decorative ladders
      const ladders = level.ladders || [];
      for (let i = 0; i < ladders.length; i++) {
        const l = ladders[i];
        ctx.strokeStyle = '#735c44';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(l.x, l.y + l.h);
        ctx.moveTo(l.x + l.w, l.y);
        ctx.lineTo(l.x + l.w, l.y + l.h);
        ctx.stroke();

        ctx.lineWidth = 2;
        for (let ry = l.y + 10; ry < l.y + l.h; ry += 16) {
          ctx.beginPath();
          ctx.moveTo(l.x, ry);
          ctx.lineTo(l.x + l.w, ry);
          ctx.stroke();
        }
      }

      // Warning lights on level props (if specified)
      const lights = level.warningLights || [];
      const pulse = 0.5 + 0.5 * Math.sin(time * 5.5);
      for (let i = 0; i < lights.length; i++) {
        const w = lights[i];
        ctx.fillStyle = `rgba(217, 91, 91, ${(pulse * 0.3).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(w.x, w.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff6b6b';
        ctx.beginPath();
        ctx.arc(w.x, w.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    /**
     * Draws interactive tutorial signposts for Level 1.
     */
    drawTutorialSignposts(ctx, level, anemSystem) {
      const signs = level.tutorialSigns || [];
      for (let i = 0; i < signs.length; i++) {
        const s = signs[i];
        let done = false;
        if (s.check === 'valve' && anemSystem.valves[0]) done = anemSystem.valves[0].on;
        if (s.check === 'rotor1' && anemSystem.rotors[0]) done = anemSystem.rotors[0].aligned;
        if (s.check === 'rotor2' && anemSystem.rotors[1]) done = anemSystem.rotors[1].aligned;
        if (s.check === 'exit') done = anemSystem.allAnemometersActive();

        ctx.save();
        ctx.fillStyle = 'rgba(20, 17, 14, 0.85)';
        ctx.strokeStyle = done ? '#69c97a' : '#b88a44';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(s.x, s.y, s.w, s.h, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = done ? '#69c97a' : '#e6a23c';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(done ? `✓ ${s.title}` : s.title, s.x + s.w / 2, s.y + 15);

        ctx.fillStyle = '#f3e8d2';
        ctx.font = '11px "Segoe UI", sans-serif';
        ctx.fillText(s.body, s.x + s.w / 2, s.y + 32);
        ctx.restore();
      }
    }

    /**
     * Renders playable platforms with high-contrast sunlit edges, rivets,
     * and metal catwalk grates so every playable surface is immediately readable.
     */
    drawPlayableSolids(ctx, solids) {
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        const isThinWalkway = s.h <= 26 && s.y > 40 && s.y < 640;

        if (isThinWalkway) {
          // Guardrail behind catwalk
          ctx.strokeStyle = 'rgba(155, 130, 96, 0.42)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(s.x + 4, s.y - 16);
          ctx.lineTo(s.x + s.w - 4, s.y - 16);
          for (let px = s.x + 6; px <= s.x + s.w - 6; px += 38) {
            ctx.moveTo(px, s.y);
            ctx.lineTo(px, s.y - 16);
          }
          ctx.stroke();

          // Metal catwalk body
          ctx.fillStyle = s.oneWay ? 'rgba(66, 54, 42, 0.72)' : '#42362a';
          ctx.fillRect(s.x, s.y, s.w, s.h);

          // Bright high-contrast playable top deck
          ctx.fillStyle = s.oneWay ? '#dfb068' : '#c49653';
          ctx.fillRect(s.x, s.y, s.w, 5);

          // Grate rivets
          ctx.fillStyle = '#755f47';
          for (let rx = s.x + 12; rx < s.x + s.w - 8; rx += 24) {
            ctx.fillRect(rx, s.y + 10, 6, 4);
          }

          ctx.strokeStyle = '#1b1510';
          ctx.lineWidth = 2;
          ctx.strokeRect(s.x, s.y, s.w, s.h);
        } else {
          // Heavy timber/concrete granary wall or floor
          ctx.fillStyle = '#362c22';
          ctx.fillRect(s.x, s.y, s.w, s.h);

          // Sunlit playable top edge
          if (s.y > 30) {
            ctx.fillStyle = '#b58747';
            ctx.fillRect(s.x, s.y, s.w, Math.min(6, s.h));
          }

          // Subtle structural paneling
          ctx.strokeStyle = 'rgba(255, 220, 170, 0.07)';
          ctx.lineWidth = 1;
          for (let px = s.x + 64; px < s.x + s.w; px += 64) {
            ctx.beginPath();
            ctx.moveTo(px, s.y + 6);
            ctx.lineTo(px, s.y + s.h);
            ctx.stroke();
          }

          ctx.strokeStyle = '#1c150f';
          ctx.lineWidth = 2;
          ctx.strokeRect(s.x, s.y, s.w, s.h);
        }
      }
    }
  }

  global.GranaryEnvironment = GranaryEnvironment;
})(window);
