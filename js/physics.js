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
