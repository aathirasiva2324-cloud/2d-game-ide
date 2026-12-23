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
