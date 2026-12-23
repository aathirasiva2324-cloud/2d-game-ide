/**
 * Level Management & Sector Definitions for G0535: Granary Anemometer.
 * World coordinate space is 1280 x 720 (fixed 2D side-view).
 */
(function (global) {
  'use strict';

  const LEVELS = [
    {
      code: 'G0535-A',
      name: 'Controlled Tutorial Room',
      moveBudget: 5,
      hint: 'Equalize both tower wind-speed gauges to 65 KT, then enter the unsealed hatch.',
      spawn: { x: 75, y: 590 },
      exit: { x: 1155, y: 570, w: 54, h: 80 },
      solids: [
        // Outer silo walls & floor
        { x: 0, y: 650, w: 1280, h: 70 },
        { x: 0, y: 0, w: 28, h: 720 },
        { x: 1252, y: 0, w: 28, h: 720 },
        { x: 0, y: 0, w: 1280, h: 28 },
        // Tower 1 stepping platform
        { x: 170, y: 575, w: 96, h: 20 },
        // Tower 2 upper duct deck
        { x: 360, y: 410, w: 420, h: 24 },
        // Tower 3 connecting catwalk (one-way)
        { x: 800, y: 495, w: 145, h: 16, oneWay: true },
        // Tower 3 upper perch
        { x: 985, y: 565, w: 110, h: 20 }
      ],
      fans: [
        // Tower 1 updraft
        { id: 'f1', x: 278, y: 616, w: 68, h: 34, dir: 'up', range: 330, strength: 900, active: true },
        // Tower 2 valve-controlled duct fan
        { id: 'f2', x: 445, y: 340, w: 34, h: 64, dir: 'right', range: 145, strength: 860, controlledBy: ['v1'] },
        // Tower 3 lower duct fan
        { id: 'f3', x: 690, y: 585, w: 34, h: 60, dir: 'right', range: 185, strength: 860, active: true }
      ],
      valves: [
        { id: 'v1', x: 392, y: 370, w: 32, h: 34, on: false }
      ],
      rotors: [
        { id: 'r1', x: 550, y: 345, angleDeg: 270, targetDeg: 0, range: 210, strength: 860 },
        { id: 'r2', x: 835, y: 592, angleDeg: 315, targetDeg: 0, range: 210, strength: 860 }
      ],
      anemometers: [
        { id: 'a1', label: 'TOWER-1', x: 715, y: 348, w: 40, h: 40, targetRpm: 65 },
        { id: 'a2', label: 'TOWER-2', x: 995, y: 595, w: 40, h: 40, targetRpm: 65 }
      ],
      crates: [],
      plates: [],
      gates: [],
      lifts: [],
      weevils: [],
      augers: [],
      steamVents: [],
      // Dormant auger hoppers (inactive in Tutorial Room)
      augerHoppers: [
        { x: 455, y: 608, w: 64, h: 42, disabled: true },
        { x: 565, y: 608, w: 64, h: 42, disabled: true }
      ],
      checkpoints: [
        { x: 372, y: 364 }
      ],
      ladders: [
        { x: 815, y: 495, w: 22, h: 155 }
      ],
      tutorialSigns: [
        { x: 55, y: 475, w: 195, h: 46, title: '1. MOVE & CLIMB', body: 'A/D to move, Space to jump & ride updraft' },
        { x: 355, y: 245, w: 185, h: 46, title: '2. OPEN VALVE [E]', body: 'Press E at valve to start Tower-1 airflow', check: 'valve' },
        { x: 515, y: 445, w: 215, h: 46, title: '3. ALIGN ROTOR 1 (0°)', body: 'Press E or Click rotor (+1 refund on 0°)', check: 'rotor1' },
        { x: 805, y: 380, w: 225, h: 46, title: '4. EQUALIZE BOTH (65 KT)', body: 'Align Rotor 2 to 0°, then enter OPEN hatch', check: 'exit' }
      ],
      warningLights: [
        { x: 1182, y: 552 }
      ]
    },

    {
      code: 'G0535-B',
      name: 'High-Pressure Finale',
      moveBudget: 8,
      hint: 'Equalize all 3 tower gauges (65 KT) across terraced silos while dodging active hazards.',
      spawn: { x: 60, y: 590 },
      exit: { x: 1170, y: 180, w: 54, h: 80 },
      solids: [
        // Outer silo walls & floor
        { x: 0, y: 650, w: 1280, h: 70 },
        { x: 0, y: 0, w: 28, h: 720 },
        { x: 1252, y: 0, w: 28, h: 720 },
        { x: 0, y: 0, w: 1280, h: 28 },
        // Lower-west stepping ledge
        { x: 110, y: 580, w: 80, h: 18 },
        // Mid-West Tower terrace
        { x: 140, y: 520, w: 415, h: 24 },
        // Narrow one-way stepping catwalks to Mid-East & back
        { x: 600, y: 475, w: 74, h: 16, oneWay: true },
        { x: 705, y: 430, w: 120, h: 20 },
        { x: 715, y: 565, w: 70, h: 16, oneWay: true },
        { x: 775, y: 500, w: 68, h: 16, oneWay: true },
        // Upper Crown Gallery
        { x: 665, y: 260, w: 587, h: 24 }
      ],
      valves: [
        { id: 'v1', x: 185, y: 480, w: 32, h: 34, on: false }
      ],
      fans: [
        // Tower 1 duct fan (controlled by v1) -> Rotor 1
        { id: 'f1', x: 240, y: 450, w: 34, h: 64, dir: 'right', range: 140, strength: 860, controlledBy: ['v1'] },
        // Tower 2 lower duct fan -> Rotor 2 (aims UP to a2)
        { id: 'f2', x: 740, y: 585, w: 34, h: 60, dir: 'right', range: 140, strength: 860, active: true },
        // Tower 3 crown duct fan -> Rotor 3 (aims RIGHT to a3)
        { id: 'f3', x: 830, y: 192, w: 34, h: 64, dir: 'right', range: 140, strength: 860, active: true }
      ],
      rotors: [
        { id: 'r1', x: 355, y: 455, angleDeg: 225, targetDeg: 0, range: 190, strength: 860 },
        { id: 'r2', x: 855, y: 588, angleDeg: 135, targetDeg: 270, range: 195, strength: 860 },
        { id: 'r3', x: 945, y: 198, angleDeg: 225, targetDeg: 0, range: 180, strength: 860 }
      ],
      anemometers: [
        { id: 'a1', label: 'TOWER-1', x: 505, y: 458, w: 40, h: 40, targetRpm: 65 },
        { id: 'a2', label: 'TOWER-2', x: 858, y: 435, w: 40, h: 40, targetRpm: 65 },
        { id: 'a3', label: 'TOWER-3', x: 1075, y: 200, w: 40, h: 40, targetRpm: 65 }
      ],
      lifts: [
        // Pneumatic elevator powered by TOWER-1, lifts player to Upper Crown Gallery
        {
          id: 'l1',
          x: 575,
          y: 515,
          startX: 575,
          startY: 515,
          endX: 575,
          endY: 262,
          w: 84,
          h: 20,
          oscillate: true,
          speed: 0.48,
          controlledBy: ['a1']
        }
      ],
      crates: [],
      plates: [],
      gates: [],
      weevils: [
        { x: 930, y: 626, minX: 915, maxX: 1180, speed: 110, dir: 1 }
      ],
      augers: [
        { x: 460, y: 632, r: 17, endX: 600, speed: 1.9 }
      ],
      steamVents: [
        { x: 750, y: 246, w: 28, h: 14, jetHeight: 88, cycle: 3.2, offset: 0 }
      ],
      augerHoppers: [
        { x: 265, y: 608, w: 64, h: 42, cycle: 4.0, offset: 0 },
        { x: 645, y: 608, w: 64, h: 42, cycle: 4.2, offset: 1.8 }
      ],
      movingBarriers: [
        { x: 425, y: 456, w: 22, h: 64, endY: 380, cycle: 3.6, offset: 0.5 }
      ],
      fallingDebris: [
        { x: 915, y: 38, floorY: 650, cycle: 3.6, offset: 1.1 }
      ],
      blockedWalkways: [
        { x: 1015, y: 216, w: 52, h: 44, cycle: 4.0, offset: 0.4 }
      ],
      checkpoints: [
        { x: 150, y: 474 },
        { x: 715, y: 384 },
        { x: 685, y: 214 }
      ],
      ladders: [
        { x: 725, y: 430, w: 22, h: 135 }
      ],
      warningLights: [
        { x: 1197, y: 162 }
      ]
    }
  ];

  global.GranaryLevels = {
    getCount() {
      return LEVELS.length;
    },
    getLevel(index) {
      const idx = Math.max(0, Math.min(LEVELS.length - 1, index));
      return JSON.parse(JSON.stringify(LEVELS[idx]));
    },
    getAllSummaries() {
      return LEVELS.map((lvl, idx) => ({
        index: idx,
        code: lvl.code,
        name: lvl.name,
        anemometerCount: lvl.anemometers.length
      }));
    }
  };
})(window);
