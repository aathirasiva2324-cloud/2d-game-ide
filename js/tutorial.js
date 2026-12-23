/**
 * Interactive 8-Step Tutorial System for G0535: Granary Anemometer.
 * Displays contextual instruction panels, highlighted target objects,
 * animated 2D arrows, and allows skipping at any time.
 */
(function (global) {
  'use strict';

  const STEPS = [
    {
      id: 'move',
      title: '1. MOVE CHARACTER',
      body: 'Use A / D or Left / Right arrows to move across the granary floor.',
      target: 'player'
    },
    {
      id: 'jump',
      title: '2. JUMP & UPDRAFTS',
      body: 'Press Space (or W / ↑) to jump onto platforms and ride the updraft.',
      target: 'platform'
    },
    {
      id: 'valve',
      title: '3. ANEMOMETER VALVES',
      body: 'Walk up to the brass valve and press E to start Tower-1 airflow.',
      target: 'valve'
    },
    {
      id: 'rotate',
      title: '4. ROTATE CUP ROTORS',
      body: 'Press E near Rotor 1 or Click it to rotate the 3-cup turret in 45° steps.',
      target: 'rotor1'
    },
    {
      id: 'gauge',
      title: '5. WIND-SPEED GAUGES',
      body: 'Watch the dial needle: equalize every tower gauge to 65 KT (Green).',
      target: 'gauge1'
    },
    {
      id: 'match',
      title: '6. EXACT ROTOR MATCHES',
      body: 'Align Rotor 1 with the green 0° tick mark to channel 100% airflow.',
      target: 'rotor1'
    },
    {
      id: 'refund',
      title: '7. MOVE REFUNDS',
      body: 'Exact alignments grant +1 REFUND! Misaligned clicks cost 1 move.',
      target: 'rotor2'
    },
    {
      id: 'hopper',
      title: '8. CLOGGED AUGER HOPPERS',
      body: 'Hoppers cycle Safe → Warn → Danger in Sector 2. Watch amber beacons!',
      target: 'hopper'
    }
  ];

  class GranaryTutorial {
    constructor() {
      this.active = false;
      this.skipped = false;
      this.stepIndex = 0;
      this._startX = 0;

      this.panel = document.getElementById('tutorial-panel');
      this.stepEl = document.getElementById('tut-step');
      this.titleEl = document.getElementById('tut-title');
      this.bodyEl = document.getElementById('tut-body');
      this.nextBtn = document.getElementById('btn-tut-next');
      this.skipBtn = document.getElementById('btn-tut-skip');

      if (this.nextBtn) {
        this.nextBtn.addEventListener('click', () => this.nextStep());
      }
      if (this.skipBtn) {
        this.skipBtn.addEventListener('click', () => this.skip());
      }
    }

    startForLevel(levelIndex, player) {
      if (levelIndex !== 0 || this.skipped) {
        this.hide();
        return;
      }
      this.active = true;
      this.stepIndex = 0;
      this._startX = player ? player.x : 75;
      this._renderPanel();
    }

    hide() {
      this.active = false;
      if (this.panel) this.panel.classList.add('hidden');
    }

    skip() {
      this.skipped = true;
      this.hide();
    }

    nextStep() {
      if (!this.active) return;
      if (this.stepIndex + 1 >= STEPS.length) {
        this.hide();
      } else {
        this.stepIndex += 1;
        this._renderPanel();
      }
    }

    _renderPanel() {
      if (!this.panel) return;
      const step = STEPS[this.stepIndex];
      this.panel.classList.remove('hidden');
      this.stepEl.textContent = `TUTORIAL ${this.stepIndex + 1} / ${STEPS.length}`;
      this.titleEl.textContent = step.title;
      this.bodyEl.textContent = step.body;
      if (this.nextBtn) {
        this.nextBtn.textContent = this.stepIndex === STEPS.length - 1 ? 'FINISH' : 'NEXT';
      }
    }

    update(player, anemSystem) {
      if (!this.active || !player || !anemSystem) return;
      const step = STEPS[this.stepIndex];
      if (!step) return;

      let advance = false;
      if (step.id === 'move' && Math.abs(player.x - this._startX) > 38) {
        advance = true;
      } else if (step.id === 'jump' && (!player.onGround || player.y < 510)) {
        advance = true;
      } else if (step.id === 'valve' && anemSystem.valves[0] && anemSystem.valves[0].on) {
        advance = true;
      } else if (step.id === 'rotate' && anemSystem.movesUsed > 0) {
        advance = true;
      } else if (step.id === 'gauge' && anemSystem.rotors[0] && anemSystem.rotors[0].aligned) {
        advance = true;
      } else if (step.id === 'match' && anemSystem.rotors[0] && anemSystem.rotors[0].aligned) {
        advance = true;
      } else if (step.id === 'refund' && anemSystem.rotors[1] && anemSystem.rotors[1].aligned) {
        advance = true;
      }

      if (advance) {
        this.nextStep();
      }
    }

    _getTargetPoint(targetName, player, level, anemSystem, hazardSystem) {
      if (targetName === 'player' && player) {
        return { x: player.x + player.w / 2, y: player.y + player.h / 2, r: 30 };
      }
      if (targetName === 'platform') {
        return { x: 218, y: 585, r: 42 };
      }
      if (targetName === 'valve' && anemSystem.valves[0]) {
        const v = anemSystem.valves[0];
        return { x: v.x + v.w / 2, y: v.y + v.h / 2, r: 28 };
      }
      if (targetName === 'rotor1' && anemSystem.rotors[0]) {
        const r = anemSystem.rotors[0];
        return { x: r.x + r.w / 2, y: r.y + r.h / 2, r: 34 };
      }
      if (targetName === 'rotor2' && anemSystem.rotors[1]) {
        const r = anemSystem.rotors[1];
        return { x: r.x + r.w / 2, y: r.y + r.h / 2, r: 34 };
      }
      if (targetName === 'gauge1' && anemSystem.anemometers[0]) {
        const a = anemSystem.anemometers[0];
        return { x: a.x + a.w / 2, y: a.y - 44, r: 32 };
      }
      if (targetName === 'hopper' && hazardSystem.augerHoppers[0]) {
        const h = hazardSystem.augerHoppers[0];
        return { x: h.x + h.w / 2, y: h.y + h.h / 2, r: 40 };
      }
      return null;
    }

    draw(ctx, time, player, level, anemSystem, hazardSystem) {
      if (!this.active) return;
      const step = STEPS[this.stepIndex];
      const pt = this._getTargetPoint(step.target, player, level, anemSystem, hazardSystem);
      if (!pt) return;

      const pulse = 0.5 + 0.5 * Math.sin(time * 6);

      // Pulsing highlight ring around target object
      ctx.save();
      ctx.strokeStyle = `rgba(244, 193, 109, ${(0.55 + pulse * 0.4).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Animated bouncing pointer arrow above target
      const arrowY = pt.y - pt.r - 18 - pulse * 7;
      ctx.fillStyle = '#f4c16d';
      ctx.strokeStyle = '#14100c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pt.x, arrowY + 12);
      ctx.lineTo(pt.x - 9, arrowY - 2);
      ctx.lineTo(pt.x + 9, arrowY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  global.GranaryTutorial = GranaryTutorial;
})(window);
