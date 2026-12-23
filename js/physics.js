/**
 * Reliable 2D Platformer Physics & Collision Engine for G0535: Granary Anemometer.
 * Features:
 *  - Sub-stepped AABB collision to prevent tunneling through thin platforms
 *  - Gravity, terminal velocity, and aerodynamic wind force integration
 *  - Solid platform & wall collision (X/Y axis-separated)
 *  - One-way platform collision (pass through from below, land on top)
 *  - Moving platform carry & vertical snap
 *  - Ground, falling, and safe-landing detection
 *  - Hazard AABB and circle-vs-AABB collision helpers
 */
(function (global) {
  'use strict';

  const GRAVITY = 1520; // px/s^2
  const MAX_FALL_SPEED = 860;
  const MAX_STEP_DISPLACEMENT = 10; // px per physics sub-step (prevents tunneling)

  function aabbOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function circleAabbOverlap(cx, cy, r, rect) {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < r * r;
  }

  function aabbIntersection(a, b) {
    const x1 = Math.max(a.x, b.x);
    const y1 = Math.max(a.y, b.y);
    const x2 = Math.min(a.x + a.w, b.x + b.w);
    const y2 = Math.min(a.y + a.h, b.y + b.h);
    if (x2 <= x1 || y2 <= y1) return null;
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }

  /**
   * Single sub-step of axis-separated AABB resolution.
   * Supports solid colliders and one-way platforms (s.oneWay === true).
   */
  function _stepCollision(entity, solids, stepDt) {
    const prevBottom = entity.y + entity.h;

    // 1. Horizontal pass (skip one-way platforms)
    entity.x += entity.vx * stepDt;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s === entity || s.passable || s.oneWay) continue;
      if (aabbOverlap(entity, s)) {
        if (entity.vx > 0) {
          entity.x = s.x - entity.w;
          entity.vx = 0;
          entity.hitWallRight = true;
        } else if (entity.vx < 0) {
          entity.x = s.x + s.w;
          entity.vx = 0;
          entity.hitWallLeft = true;
        }
      }
    }

    // 2. Vertical pass (handle both solid & one-way platforms)
    entity.y += entity.vy * stepDt;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s === entity || s.passable) continue;

      if (s.oneWay) {
        // Land on one-way platform only when descending from above its top surface
        if (
          entity.vy >= 0 &&
          !entity.dropThroughOneWay &&
          prevBottom <= s.y + 5 &&
          aabbOverlap(entity, s)
        ) {
          entity.y = s.y - entity.h;
          entity.vy = 0;
          entity.onGround = true;
          entity.groundRef = s;
        }
        continue;
      }

      if (aabbOverlap(entity, s)) {
        if (entity.vy > 0) {
          entity.y = s.y - entity.h;
          entity.vy = 0;
          entity.onGround = true;
          entity.groundRef = s;
        } else if (entity.vy < 0) {
          entity.y = s.y + s.h;
          entity.vy = 0;
          entity.hitCeiling = true;
        }
      }
    }
  }

  /**
   * Sub-stepped movement & collision resolution.
   * Guarantees entities never tunnel through thin platforms or walls at high velocity.
   */
  function moveAndCollide(entity, solids, dt) {
    entity.onGround = false;
    entity.groundRef = null;
    entity.hitWallLeft = false;
    entity.hitWallRight = false;
    entity.hitCeiling = false;

    const dx = Math.abs(entity.vx * dt);
    const dy = Math.abs(entity.vy * dt);
    const steps = Math.max(1, Math.ceil(Math.max(dx, dy) / MAX_STEP_DISPLACEMENT));
    const stepDt = dt / steps;

    for (let i = 0; i < steps; i++) {
      _stepCollision(entity, solids, stepDt);
    }

    // Ground snap check for downward-moving platforms
    if (!entity.onGround && entity.vy >= 0) {
      const feetProbe = { x: entity.x + 2, y: entity.y + entity.h, w: entity.w - 4, h: 3 };
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (s === entity || s.passable) continue;
        if (aabbOverlap(feetProbe, s) && Math.abs(entity.y + entity.h - s.y) <= 3) {
          entity.y = s.y - entity.h;
          entity.vy = 0;
          entity.onGround = true;
          entity.groundRef = s;
          break;
        }
      }
    }
  }

  /**
   * Applies moving platform displacement to an entity standing on it.
   */
  function applyMovingPlatform(entity, dt) {
    if (entity.onGround && entity.groundRef && (entity.groundRef.vx || entity.groundRef.vy)) {
      entity.x += entity.groundRef.vx * dt;
      entity.y += entity.groundRef.vy * dt;
    }
  }

  /**
   * Updates movable crates (grain crates & light chaff bales).
   */
  function updateCrates(crates, solids, windZones, worldBounds, dt) {
    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      c.inWind = false;
      applyMovingPlatform(c, dt);

      const gravScale = c.light ? 0.72 : 1.0;
      c.vy = Math.min(MAX_FALL_SPEED, c.vy + GRAVITY * gravScale * dt);

      for (let w = 0; w < windZones.length; w++) {
        const wz = windZones[w];
        if (!wz.activeRect) continue;
        if (aabbOverlap(c, wz.activeRect)) {
          c.inWind = true;
          const massFactor = c.light ? 1.35 : 0.42;
          c.vx += wz.dx * wz.strength * massFactor * dt;
          c.vy += wz.dy * wz.strength * massFactor * dt;
        }
      }

      if (c.onGround) {
        c.vx *= Math.pow(0.0012, dt);
      } else {
        c.vx *= Math.pow(0.25, dt);
      }
      if (Math.abs(c.vx) < 2) c.vx = 0;

      const otherSolids = solids.concat(crates.filter((other) => other !== c));
      moveAndCollide(c, otherSolids, dt);

      if (c.x < 0) {
        c.x = 0;
        c.vx = 0;
      } else if (c.x + c.w > worldBounds.w) {
        c.x = worldBounds.w - c.w;
        c.vx = 0;
      }
    }
  }

  global.GranaryPhysics = {
    GRAVITY,
    MAX_FALL_SPEED,
    aabbOverlap,
    circleAabbOverlap,
    aabbIntersection,
    moveAndCollide,
    applyMovingPlatform,
    updateCrates
  };
})(window);
