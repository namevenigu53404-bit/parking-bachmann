(function (global) {
  'use strict';

  var PG = (global.ParkingGame = global.ParkingGame || {});

  var AI_PALETTE = [
    { body: '#e2e8f0', roof: '#f8fafc', type: 'hatch', accent: '#94a3b8' },
    { body: '#475569', roof: '#64748b', type: 'sedan', accent: '#334155' },
    { body: '#dc2626', roof: '#ef4444', type: 'hatch', accent: '#991b1b' },
    { body: '#d97706', roof: '#f59e0b', type: 'suv', accent: '#92400e' },
    { body: '#059669', roof: '#10b981', type: 'wagon', accent: '#065f46' },
    { body: '#2563eb', roof: '#3b82f6', type: 'sedan', accent: '#1e40af' }
  ];

  var PED_COLORS = [
    '#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'
  ];

  function PlayerCar(spawn) {
    this.x = spawn.x;
    this.y = spawn.y;
    this.angle = spawn.angle;
    this.length = 68;
    this.width = 34;
    this.wheelbase = 44;
    this.speed = 0;
    this.steerAngle = 0;
    this.maxSteer = 0.56;
    this.maxForward = 240;
    this.maxReverse = -115;
    this.accel = 350;
    this.reverseAccel = 230;
    this.brakeDecel = 500;
    this.friction = 175;
    this.carCrashCooldown = 0;
    this.hitFlash = 0;
    this.braking = false;
    this.reversing = false;
    this.style = {
      body: '#0ea5e9',
      roof: '#38bdf8',
      accent: '#0369a1',
      type: 'sedan'
    };
  }

  PlayerCar.prototype.getCorners = function () {
    return PG.Physics.getOBBCorners(this.x, this.y, this.length, this.width, this.angle);
  };

  PlayerCar.prototype.update = function (dt, input, level, aiCars, pedestrians, callbacks, options) {
    var P = PG.Physics;
    var opts = options || {};
    var acActive = !!opts.acActive;
    var pedGuardActive = !!opts.pedGuardActive;

    if (this.carCrashCooldown > 0) this.carCrashCooldown = Math.max(0, this.carCrashCooldown - dt);
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);

    for (var pd0 = 0; pd0 < level.parkedCars.length; pd0++) {
      if (level.parkedCars[pd0]._pushedTimer > 0) {
        level.parkedCars[pd0]._pushedTimer = Math.max(0, level.parkedCars[pd0]._pushedTimer - dt);
      }
    }
    for (var ad0 = 0; ad0 < aiCars.length; ad0++) {
      if (aiCars[ad0]._pushedTimer > 0) {
        aiCars[ad0]._pushedTimer = Math.max(0, aiCars[ad0]._pushedTimer - dt);
      }
    }

    var keyThrottle = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    var keySteer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    var throttle = keyThrottle !== 0 ? keyThrottle : P.clamp(input.joyThrottle || 0, -1, 1);
    var steerInput = keySteer !== 0 ? keySteer : P.clamp(input.joySteer || 0, -1, 1);
    var handbrake = !!input.handbrake;

    // Płynny skręt kół przednich (mniejszy przy wyższej prędkości)
    var speedFactor = 1 - P.clamp(Math.abs(this.speed) / this.maxForward, 0, 1) * 0.28;
    var targetSteer = steerInput * this.maxSteer * speedFactor;
    this.steerAngle = P.lerp(this.steerAngle, targetSteer, Math.min(1, dt * 11));

    this.braking = handbrake;

    if (handbrake) {
      if (this.speed > 0) {
        this.speed = Math.max(0, this.speed - this.brakeDecel * dt);
      } else if (this.speed < 0) {
        this.speed = Math.min(0, this.speed + this.brakeDecel * dt);
      }
    } else if (throttle > 0.02) {
      if (this.speed < 0) {
        this.speed = Math.min(0, this.speed + this.brakeDecel * dt);
        this.braking = true;
      } else {
        var targetFwd = this.maxForward * throttle;
        if (this.speed <= targetFwd) {
          this.speed = Math.min(targetFwd, this.speed + this.accel * Math.max(0.35, throttle) * dt);
        } else {
          this.speed = Math.max(targetFwd, this.speed - this.friction * dt);
        }
      }
    } else if (throttle < -0.02) {
      var revMag = -throttle;
      if (this.speed > 5) {
        this.speed = Math.max(0, this.speed - this.brakeDecel * dt);
        this.braking = true;
      } else {
        var targetRev = this.maxReverse * revMag;
        if (this.speed >= targetRev) {
          this.speed = Math.max(targetRev, this.speed - this.reverseAccel * Math.max(0.35, revMag) * dt);
        } else {
          this.speed = Math.min(targetRev, this.speed + this.friction * dt);
        }
      }
    } else {
      if (this.speed > 0) {
        this.speed = Math.max(0, this.speed - this.friction * dt);
      } else if (this.speed < 0) {
        this.speed = Math.min(0, this.speed + this.friction * dt);
      }
    }

    this.reversing = this.speed < -6;

    // Kinematyka modelu rowerowego
    if (Math.abs(this.speed) > 1.5) {
      var angularVel = (this.speed / this.wheelbase) * Math.tan(this.steerAngle);
      this.angle = P.normalizeAngle(this.angle + angularVel * dt);
    }

    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;

    // Granice świata
    this.x = P.clamp(this.x, 36, level.width - 36);
    this.y = P.clamp(this.y, 36, level.height - 36);

    // Kolizje ze ścianami i krawężnikami wysepek (bez utraty żetonów)
    var solidRects = level.walls.concat(level.medians);

    for (var w = 0; w < solidRects.length; w++) {
      var corners = this.getCorners();
      var hit = P.satOBBvsAABB(corners, solidRects[w]);
      if (hit) {
        this.x += hit.nx * hit.overlap;
        this.y += hit.ny * hit.overlap;
        var vn = Math.cos(this.angle) * hit.nx + Math.sin(this.angle) * hit.ny;
        if (this.speed * vn < 0) {
          this.speed *= -0.15;
        }
      }
    }

    // Kolizje z zamkniętymi szlabanami (uszkodzenie i naprawa S&B za -3 Bachmanny)
    var gates = [];
    if (level.entryGate) gates.push(level.entryGate);
    if (level.exitGate) gates.push(level.exitGate);
    for (var g = 0; g < gates.length; g++) {
      var gate = gates[g];
      if (gate.openAmount >= 0.72 || gate.broken) continue;
      var gateCorners = this.getCorners();
      var gateHit = P.satOBBvsAABB(gateCorners, gate.barrierRect);
      if (gateHit) {
        this.x += gateHit.nx * (gateHit.overlap + 6);
        this.y += gateHit.ny * (gateHit.overlap + 6);
        var barrierImpact = Math.abs(this.speed);
        if (barrierImpact > 8 && this.carCrashCooldown <= 0) {
          this.speed = 0;
          this.carCrashCooldown = 1.0;
          this.hitFlash = 0.5;
          if (callbacks && callbacks.onBarrierCrash) {
            callbacks.onBarrierCrash(this.x, this.y, gate, gateHit);
          }
        } else {
          this.speed *= -0.25;
        }
      }
    }

    function resolveCarAgainstSolids(car) {
      car.x = P.clamp(car.x, 36, level.width - 36);
      car.y = P.clamp(car.y, 36, level.height - 36);
      for (var sw = 0; sw < solidRects.length; sw++) {
        var cCorners = P.getOBBCorners(car.x, car.y, car.length, car.width, car.angle);
        var sHit = P.satOBBvsAABB(cCorners, solidRects[sw]);
        if (sHit) {
          car.x += sHit.nx * sHit.overlap;
          car.y += sHit.ny * sHit.overlap;
        }
      }
    }

    function resolvePushedCar(car) {
      resolveCarAgainstSolids(car);
      var neighbors = level.parkedCars.concat(aiCars);
      for (var ni = 0; ni < neighbors.length; ni++) {
        var other = neighbors[ni];
        if (other === car) continue;
        if (typeof other.alpha === 'number' && other.alpha < 0.75) continue;
        if (P.dist(car.x, car.y, other.x, other.y) > 90) continue;
        var cCorners = P.getOBBCorners(car.x, car.y, car.length, car.width, car.angle);
        var oCorners = P.getOBBCorners(other.x, other.y, other.length, other.width, other.angle);
        var nMtv = P.satOBBvsOBB(cCorners, oCorners);
        if (nMtv) {
          other.x -= nMtv.nx * nMtv.overlap * 0.55;
          other.y -= nMtv.ny * nMtv.overlap * 0.55;
          car.x += nMtv.nx * nMtv.overlap * 0.45;
          car.y += nMtv.ny * nMtv.overlap * 0.45;
          resolveCarAgainstSolids(other);
        }
      }
      resolveCarAgainstSolids(car);
    }

    var pushDir = throttle > 0.15 ? 1 : throttle < -0.15 ? -1 : 0;
    var isPushingInput = pushDir !== 0 && !handbrake;
    var driveX = Math.cos(this.angle) * pushDir;
    var driveY = Math.sin(this.angle) * pushDir;

    // Kolizje z zaparkowanymi autami (-1 Bachmann przy pierwszym zderzeniu, możliwość przepychania)
    for (var p = 0; p < level.parkedCars.length; p++) {
      var pc = level.parkedCars[p];
      if (P.dist(this.x, this.y, pc.x, pc.y) > 95) continue;
      var myCorners = this.getCorners();
      var pcCorners = P.getOBBCorners(pc.x, pc.y, pc.length, pc.width, pc.angle);
      var mtv = P.satOBBvsOBB(myCorners, pcCorners);
      if (mtv) {
        var impactSpeed = Math.abs(this.speed);
        var wasPushing = (pc._pushedTimer || 0) > 0;
        var pushAlign = isPushingInput ? -(driveX * mtv.nx + driveY * mtv.ny) : 0;

        if (isPushingInput && pushAlign > 0.15) {
          pc.x -= mtv.nx * mtv.overlap * 0.85;
          pc.y -= mtv.ny * mtv.overlap * 0.85;
          this.x += mtv.nx * mtv.overlap * 0.15;
          this.y += mtv.ny * mtv.overlap * 0.15;

          var torqueCross = (this.x - pc.x) * (-mtv.ny) - (this.y - pc.y) * (-mtv.nx);
          var angleStep = P.clamp(torqueCross * 0.0018 * dt * 60, -0.035, 0.035);
          pc.angle = P.normalizeAngle(pc.angle + angleStep);

          resolvePushedCar(pc);

          var postPCorners = this.getCorners();
          var postPcCorners = P.getOBBCorners(pc.x, pc.y, pc.length, pc.width, pc.angle);
          var postMtv = P.satOBBvsOBB(postPCorners, postPcCorners);
          if (postMtv) {
            this.x += postMtv.nx * postMtv.overlap;
            this.y += postMtv.ny * postMtv.overlap;
          }

          this.speed = P.clamp(this.speed, -68, 88);
          if (this.speed * pushDir < 52) {
            this.speed = P.clamp(this.speed + pushDir * 180 * dt, -68, 88);
          }
          pc._pushedTimer = 0.4;
        } else {
          this.x += mtv.nx * mtv.overlap;
          this.y += mtv.ny * mtv.overlap;
          this.speed *= -0.25;
        }

        if (!wasPushing && impactSpeed > 12 && this.carCrashCooldown <= 0) {
          this.carCrashCooldown = 1.0;
          if (acActive) {
            if (callbacks && callbacks.onAcProtectedCrash) {
              callbacks.onAcProtectedCrash(this.x, this.y);
            }
          } else {
            this.hitFlash = 0.45;
            if (callbacks && callbacks.onCarCrash) {
              callbacks.onCarCrash(this.x, this.y);
            }
          }
        }
      }
    }

    // Kolizje z autami w ruchu AI (uderzenie przez inne auto lub Polisa AC bez kary, możliwość przepychania)
    for (var a = 0; a < aiCars.length; a++) {
      var ai = aiCars[a];
      if (ai.alpha < 0.75) continue;
      if (P.dist(this.x, this.y, ai.x, ai.y) > 95) continue;
      var pCorners = this.getCorners();
      var aCorners = ai.getCorners();
      var hitAi = P.satOBBvsOBB(pCorners, aCorners);
      if (hitAi) {
        // hitAi.nx, hitAi.ny wskazują od AI do gracza
        var playerIntoAi = -(Math.cos(this.angle) * this.speed * hitAi.nx + Math.sin(this.angle) * this.speed * hitAi.ny);
        var aiIntoPlayer = Math.cos(ai.angle) * ai.speed * hitAi.nx + Math.sin(ai.angle) * ai.speed * hitAi.ny;
        var otherCarHitPlayer = playerIntoAi <= 18 || aiIntoPlayer > playerIntoAi + 12;
        var relSpeed = Math.abs(this.speed) + Math.abs(ai.speed);
        var wasPushingAi = (ai._pushedTimer || 0) > 0;
        var pushAlignAi = isPushingInput ? -(driveX * hitAi.nx + driveY * hitAi.ny) : 0;

        if (isPushingInput && pushAlignAi > 0.15) {
          ai.x -= hitAi.nx * hitAi.overlap * 0.85;
          ai.y -= hitAi.ny * hitAi.overlap * 0.85;
          this.x += hitAi.nx * hitAi.overlap * 0.15;
          this.y += hitAi.ny * hitAi.overlap * 0.15;

          var aiTorque = (this.x - ai.x) * (-hitAi.ny) - (this.y - ai.y) * (-hitAi.nx);
          ai.angle = P.normalizeAngle(ai.angle + P.clamp(aiTorque * 0.0018 * dt * 60, -0.035, 0.035));

          resolvePushedCar(ai);

          var postPlayerC = this.getCorners();
          var postAiC = ai.getCorners();
          var postAiMtv = P.satOBBvsOBB(postPlayerC, postAiC);
          if (postAiMtv) {
            this.x += postAiMtv.nx * postAiMtv.overlap;
            this.y += postAiMtv.ny * postAiMtv.overlap;
          }

          this.speed = P.clamp(this.speed, -68, 88);
          if (this.speed * pushDir < 52) {
            this.speed = P.clamp(this.speed + pushDir * 180 * dt, -68, 88);
          }
          ai.speed = 0;
          ai.waitTimer = 0.5;
          ai._pushedTimer = 0.4;
        } else {
          this.x += hitAi.nx * hitAi.overlap * 0.65;
          this.y += hitAi.ny * hitAi.overlap * 0.65;
          ai.x -= hitAi.nx * hitAi.overlap * 0.35;
          ai.y -= hitAi.ny * hitAi.overlap * 0.35;
          this.speed *= otherCarHitPlayer ? 0.2 : -0.25;
          ai.speed = 0;
          ai.waitTimer = 0.85;
        }

        if (!wasPushingAi && relSpeed > 14 && this.carCrashCooldown <= 0) {
          this.carCrashCooldown = 1.0;
          var crashX = (this.x + ai.x) * 0.5;
          var crashY = (this.y + ai.y) * 0.5;
          if (otherCarHitPlayer) {
            if (callbacks && callbacks.onOtherCarHit) {
              callbacks.onOtherCarHit(crashX, crashY);
            }
          } else if (acActive) {
            if (callbacks && callbacks.onAcProtectedCrash) {
              callbacks.onAcProtectedCrash(crashX, crashY);
            }
          } else {
            this.hitFlash = 0.45;
            if (callbacks && callbacks.onCarCrash) {
              callbacks.onCarCrash(crashX, crashY);
            }
          }
        }
      }
    }

    // Ochrona pieszych: wykrywanie z wyprzedzeniem, hamowanie, klakson i ucieczka pieszego
    if (pedGuardActive) {
      var moveDir = this.speed >= -6 ? 1 : -1;
      var fx = Math.cos(this.angle) * moveDir;
      var fy = Math.sin(this.angle) * moveDir;
      var guardedAny = false;
      for (var pg = 0; pg < pedestrians.length; pg++) {
        var pGuard = pedestrians[pg];
        if (pGuard.hit) continue;
        var pDist = P.dist(this.x, this.y, pGuard.x, pGuard.y);
        if (pDist > 92) continue;
        var pdx = pGuard.x - this.x;
        var pdy = pGuard.y - this.y;
        var lenP = Math.hypot(pdx, pdy) || 1;
        var fwdDot = (pdx / lenP) * fx + (pdy / lenP) * fy;
        if (pDist <= 62 || fwdDot > 0.15) {
          pGuard.fleeFrom(this.x, this.y);
          guardedAny = true;
          if (callbacks && callbacks.onPedGuardTrigger) {
            callbacks.onPedGuardTrigger(pGuard);
          }
        }
      }
      if (guardedAny) {
        this.speed = 0;
        this.braking = true;
      }
    }

    // Kolizje z pieszymi (-2 Bachmanny jeśli gracz jedzie >= 15 px/s i brak ochrony pieszych)
    var playerCorners = this.getCorners();
    for (var i = 0; i < pedestrians.length; i++) {
      var ped = pedestrians[i];
      if (ped.hit) continue;
      if (P.dist(this.x, this.y, ped.x, ped.y) > 65) continue;
      var pedHit = P.obbVsCircle(playerCorners, ped.x, ped.y, ped.radius);
      if (pedHit) {
        ped.x += pedHit.nx * (pedHit.overlap + 2);
        ped.y += pedHit.ny * (pedHit.overlap + 2);
        if (pedGuardActive) {
          this.speed = 0;
          this.braking = true;
          ped.fleeFrom(this.x, this.y);
          if (callbacks && callbacks.onPedGuardTrigger) {
            callbacks.onPedGuardTrigger(ped);
          }
        } else if (Math.abs(this.speed) >= 15) {
          ped.hit = true;
          ped.dizzyTimer = 3.5;
          ped.knockbackVx = pedHit.nx * 165 + Math.cos(this.angle) * this.speed * 0.25;
          ped.knockbackVy = pedHit.ny * 165 + Math.sin(this.angle) * this.speed * 0.25;
          this.hitFlash = 0.55;
          if (callbacks && callbacks.onPedestrianHit) {
            callbacks.onPedestrianHit(ped);
          }
        }
      }
    }

    // Zbieranie żetonów Bachmann leżących na parkingu (+2 Bachmanny)
    if (level.tokens) {
      for (var t = 0; t < level.tokens.length; t++) {
        var token = level.tokens[t];
        if (token.collected) continue;
        if (P.dist(this.x, this.y, token.x, token.y) > 68) continue;
        if (P.obbVsCircle(playerCorners, token.x, token.y, token.radius + 6)) {
          token.collected = true;
          if (callbacks && callbacks.onTokenCollect) {
            callbacks.onTokenCollect(token);
          }
        }
      }
    }

    // Zbieranie skrzynek z Kartą Inwalidy
    if (level.handicapBoxes) {
      for (var hb = 0; hb < level.handicapBoxes.length; hb++) {
        var hbox = level.handicapBoxes[hb];
        if (hbox.collected) continue;
        if (P.dist(this.x, this.y, hbox.x, hbox.y) > 68) continue;
        if (P.obbVsCircle(playerCorners, hbox.x, hbox.y, hbox.radius + 6)) {
          hbox.collected = true;
          if (callbacks && callbacks.onHandicapBoxCollect) {
            callbacks.onHandicapBoxCollect(hbox);
          }
        }
      }
    }
  };

  var nextAiId = 1;

  function AICar(level, nodeIdx, speedMax, style) {
    this.id = nextAiId++;
    this.nodes = level.roadNodes;
    this.prevNodeIdx = nodeIdx;
    var neighbors = this.nodes[nodeIdx].neighbors;
    this.targetNodeIdx = neighbors[Math.floor(Math.random() * neighbors.length)];
    var p0 = this.nodes[this.prevNodeIdx];
    var p1 = this.nodes[this.targetNodeIdx];
    var dx = p1.x - p0.x;
    var dy = p1.y - p0.y;
    var d = Math.hypot(dx, dy) || 1;
    var nx = -dy / d;
    var ny = dx / d;

    this.laneOffset = 22;
    this.x = p0.x + dx * 0.2 + nx * this.laneOffset;
    this.y = p0.y + dy * 0.2 + ny * this.laneOffset;
    this.angle = Math.atan2(dy, dx);
    this.length = 66;
    this.width = 32;
    this.maxSpeed = speedMax;
    this.speed = speedMax * 0.6;
    this.steerAngle = 0;
    this.braking = false;
    this.waitTimer = 0;
    this.stuckTimer = 0;
    this.ghostTimer = 0;
    this.fadeState = 'active';
    this.alpha = 1;
    this.anchorX = this.x;
    this.anchorY = this.y;
    this.noProgressTimer = 0;
    this.style = style || AI_PALETTE[Math.floor(Math.random() * AI_PALETTE.length)];
  }

  AICar.prototype.getCorners = function () {
    return PG.Physics.getOBBCorners(this.x, this.y, this.length, this.width, this.angle);
  };

  AICar.prototype.chooseNextNode = function () {
    var curr = this.nodes[this.targetNodeIdx];
    var options = [];
    for (var i = 0; i < curr.neighbors.length; i++) {
      if (curr.neighbors[i] !== this.prevNodeIdx) {
        options.push(curr.neighbors[i]);
      }
    }
    if (options.length === 0) {
      options = curr.neighbors.slice();
    }
    this.prevNodeIdx = this.targetNodeIdx;
    this.targetNodeIdx = options[Math.floor(Math.random() * options.length)];
  };

  AICar.prototype.relocate = function (level, player, aiCars) {
    var P = PG.Physics;
    var nodes = (level && level.roadNodes) ? level.roadNodes : this.nodes;
    var bestNodeIdx = 0;
    var found = false;

    function isClear(node, minPlayerDist, minAiDist) {
      if (P.dist(node.x, node.y, player.x, player.y) < minPlayerDist) return false;
      for (var i = 0; i < aiCars.length; i++) {
        var other = aiCars[i];
        if (other === this || other.alpha < 0.3) continue;
        if (P.dist(node.x, node.y, other.x, other.y) < minAiDist) return false;
      }
      return true;
    }

    var candidates = [];
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].neighbors.length >= 2 && isClear(nodes[i], 260, 120)) {
        candidates.push(i);
      }
    }
    if (candidates.length === 0) {
      for (var j = 0; j < nodes.length; j++) {
        if (nodes[j].neighbors.length >= 1 && isClear(nodes[j], 180, 90)) {
          candidates.push(j);
        }
      }
    }
    if (candidates.length > 0) {
      bestNodeIdx = candidates[Math.floor(Math.random() * candidates.length)];
      found = true;
    }
    if (!found) {
      var maxDist = -1;
      for (var k = 0; k < nodes.length; k++) {
        if (nodes[k].neighbors.length === 0) continue;
        var pd = P.dist(nodes[k].x, nodes[k].y, player.x, player.y);
        if (pd > maxDist) {
          maxDist = pd;
          bestNodeIdx = k;
        }
      }
    }

    this.nodes = nodes;
    this.prevNodeIdx = bestNodeIdx;
    var nbs = nodes[bestNodeIdx].neighbors;
    this.targetNodeIdx = nbs[Math.floor(Math.random() * nbs.length)];
    var p0 = nodes[this.prevNodeIdx];
    var p1 = nodes[this.targetNodeIdx];
    var dx = p1.x - p0.x;
    var dy = p1.y - p0.y;
    var d = Math.hypot(dx, dy) || 1;
    var nx = -dy / d;
    var ny = dx / d;

    this.x = p0.x + dx * 0.18 + nx * this.laneOffset;
    this.y = p0.y + dy * 0.18 + ny * this.laneOffset;
    this.angle = Math.atan2(dy, dx);
    this.speed = this.maxSpeed * 0.5;
    this.steerAngle = 0;
    this.waitTimer = 0;
    this.stuckTimer = 0;
    this.ghostTimer = 0;
    this.noProgressTimer = 0;
    this.anchorX = this.x;
    this.anchorY = this.y;
    this.fadeState = 'in';
    this.alpha = 0;
  };

  AICar.prototype.reactToHorn = function (carX, carY) {
    if (this.fadeState === 'out') return;
    if (PG.Physics.dist(this.x, this.y, carX, carY) < 175 && this.speed < 18) {
      if (this.noProgressTimer > 1.2) {
        this.fadeState = 'out';
      } else {
        this.ghostTimer = 2.0;
      }
    }
  };

  AICar.prototype.update = function (dt, player, aiCars, pedestrians, level) {
    var P = PG.Physics;

    if (this.fadeState === 'out') {
      this.alpha = Math.max(0, this.alpha - dt * 2.5);
      this.braking = false;
      if (this.alpha <= 0) {
        this.relocate(level, player, aiCars);
      }
      return;
    }

    if (this.fadeState === 'in') {
      this.alpha = Math.min(1, this.alpha + dt * 2.2);
      if (this.alpha >= 1) {
        this.fadeState = 'active';
      }
    }

    if (this.ghostTimer > 0) {
      this.ghostTimer = Math.max(0, this.ghostTimer - dt);
    }

    if (this.waitTimer > 0) {
      this.waitTimer -= dt;
      this.braking = true;
      this.speed = P.lerp(this.speed, 0, Math.min(1, dt * 8));
      this.noProgressTimer += dt;
      if (this.noProgressTimer >= 4.2) {
        this.fadeState = 'out';
      }
      return;
    }

    var pPrev = this.nodes[this.prevNodeIdx];
    var pTarget = this.nodes[this.targetNodeIdx];
    var segDx = pTarget.x - pPrev.x;
    var segDy = pTarget.y - pPrev.y;
    var segLen = Math.hypot(segDx, segDy) || 1;
    var rx = -segDy / segLen;
    var ry = segDx / segLen;

    var aimX = pTarget.x + rx * this.laneOffset;
    var aimY = pTarget.y + ry * this.laneOffset;

    var distToTarget = P.dist(this.x, this.y, aimX, aimY);
    if (distToTarget < 34) {
      this.chooseNextNode();
      pPrev = this.nodes[this.prevNodeIdx];
      pTarget = this.nodes[this.targetNodeIdx];
      segDx = pTarget.x - pPrev.x;
      segDy = pTarget.y - pPrev.y;
      segLen = Math.hypot(segDx, segDy) || 1;
      rx = -segDy / segLen;
      ry = segDx / segLen;
      aimX = pTarget.x + rx * this.laneOffset;
      aimY = pTarget.y + ry * this.laneOffset;
    }

    var desiredAngle = Math.atan2(aimY - this.y, aimX - this.x);
    var diff = P.angleDiff(desiredAngle, this.angle);
    this.steerAngle = P.clamp(diff, -0.5, 0.5);

    // Wykrywanie przeszkód przed maską (gracz, inne AI, piesi)
    var fx = Math.cos(this.angle);
    var fy = Math.sin(this.angle);
    var blockedByPlayer = false;
    var blocked = false;

    function isAhead(ox, oy, range, corridorHalfW) {
      var dx = ox - this.x;
      var dy = oy - this.y;
      var fwd = dx * fx + dy * fy;
      if (fwd < 10 || fwd > range) return false;
      var side = Math.abs(-dx * fy + dy * fx);
      return side < corridorHalfW;
    }

    if (isAhead.call(this, player.x, player.y, 92, 28)) {
      blockedByPlayer = true;
      blocked = true;
    }

    if (!blocked && this.ghostTimer <= 0) {
      for (var i = 0; i < aiCars.length; i++) {
        var other = aiCars[i];
        if (other === this || other.alpha < 0.75 || other.ghostTimer > 0) continue;
        var dx = other.x - this.x;
        var dy = other.y - this.y;
        var fwd = dx * fx + dy * fy;
        if (fwd < 10 || fwd > 82) continue;
        var side = Math.abs(-dx * fy + dy * fx);
        if (side >= 22) continue;

        // Ignoruj auta jadące z naprzeciwka sąsiednim pasem
        var dotDir = fx * Math.cos(other.angle) + fy * Math.sin(other.angle);
        if (dotDir < -0.5 && side > 18) continue;

        // Rozwiązywanie patów na skrzyżowaniu: auto o niższym ID ma pierwszeństwo
        if (other.speed < 10 && this.id < other.id && fwd > 46) continue;

        blocked = true;
        break;
      }
    }

    if (!blocked) {
      for (var j = 0; j < pedestrians.length; j++) {
        var ped = pedestrians[j];
        if (ped.hit) continue;
        if (isAhead.call(this, ped.x, ped.y, 72, 22)) {
          blocked = true;
          break;
        }
      }
    }

    var targetSpeed = blocked ? 0 : this.maxSpeed * (Math.abs(diff) > 0.65 ? 0.65 : 1);
    this.braking = blocked || targetSpeed < this.speed - 10;
    this.speed = P.lerp(this.speed, targetSpeed, Math.min(1, dt * (blocked ? 7 : 3.4)));

    if (!blocked && Math.abs(diff) > 1.2 && this.speed <= 2) {
      this.angle = P.normalizeAngle(this.angle + P.clamp(diff, -2.5, 2.5) * Math.min(1, dt * 3.8));
    } else if (this.speed > 2) {
      this.angle = P.normalizeAngle(this.angle + P.clamp(diff, -2.5, 2.5) * Math.min(1, dt * 3.8));
      this.x += Math.cos(this.angle) * this.speed * dt;
      this.y += Math.sin(this.angle) * this.speed * dt;
    }

    // Monitor postępu: automatyczne rozładowanie zatoru i relokacja zablokowanych aut
    if (P.dist(this.x, this.y, this.anchorX, this.anchorY) > 22) {
      this.anchorX = this.x;
      this.anchorY = this.y;
      this.noProgressTimer = 0;
    } else {
      this.noProgressTimer += dt;
      if (this.noProgressTimer >= 1.8 && !blockedByPlayer && this.ghostTimer <= 0) {
        this.ghostTimer = 2.2;
      }
      if (this.noProgressTimer >= 4.2 && this.fadeState !== 'out') {
        this.fadeState = 'out';
      }
    }
  };

  function Pedestrian(level, index) {
    this.level = level;
    this.radius = 10;
    this.shirtColor = PED_COLORS[index % PED_COLORS.length];
    this.hairColor = index % 3 === 0 ? '#3f2e21' : index % 3 === 1 ? '#111827' : '#a16207';
    this.hasBag = index % 2 === 0;
    this.speed = 36 + Math.random() * 20;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.hit = false;
    this.dizzyTimer = 0;
    this.respawnTimer = 0;
    this.alertTimer = 0;
    this.fleeTimer = 0;
    this.fleeVx = 0;
    this.fleeVy = 0;
    this.knockbackVx = 0;
    this.knockbackVy = 0;
    this.spawnOnPath(Math.floor(Math.random() * level.pedestrianPaths.length));
  }

  Pedestrian.prototype.spawnOnPath = function (pathIdx) {
    var path = this.level.pedestrianPaths[pathIdx];
    this.pathIdx = pathIdx;
    var t = 0.15 + Math.random() * 0.7;
    this.x = path.x1 + (path.x2 - path.x1) * t;
    this.y = path.y1 + (path.y2 - path.y1) * t;
    this.forward = Math.random() < 0.5;
    this.tx = this.forward ? path.x2 : path.x1;
    this.ty = this.forward ? path.y2 : path.y1;
    this.angle = Math.atan2(this.ty - this.y, this.tx - this.x);
    this.hit = false;
    this.dizzyTimer = 0;
    this.fleeTimer = 0;
    this.fleeVx = 0;
    this.fleeVy = 0;
    this.knockbackVx = 0;
    this.knockbackVy = 0;
  };

  Pedestrian.prototype.fleeFrom = function (carX, carY) {
    if (this.hit) return;
    var dx = this.x - carX;
    var dy = this.y - carY;
    var d = Math.hypot(dx, dy);
    if (d < 1) {
      dx = Math.cos(this.angle + Math.PI * 0.5);
      dy = Math.sin(this.angle + Math.PI * 0.5);
      d = 1;
    }
    this.fleeVx = dx / d;
    this.fleeVy = dy / d;
    this.fleeTimer = 2.0;
    this.alertTimer = 0;
  };

  Pedestrian.prototype.reactToHorn = function (carX, carY) {
    if (this.hit) return;
    var d = PG.Physics.dist(this.x, this.y, carX, carY);
    if (d < 220) {
      this.fleeFrom(carX, carY);
      this.fleeTimer = 2.2;
    }
  };

  Pedestrian.prototype.update = function (dt, player) {
    var P = PG.Physics;

    if (this.hit) {
      this.x += this.knockbackVx * dt;
      this.y += this.knockbackVy * dt;
      this.knockbackVx *= Math.pow(0.06, dt);
      this.knockbackVy *= Math.pow(0.06, dt);
      this.dizzyTimer -= dt;
      if (this.dizzyTimer <= 0) {
        // Odrodzenie przy wejściu do galerii
        this.spawnOnPath(0);
      }
      return;
    }

    if (this.fleeTimer > 0) {
      this.fleeTimer = Math.max(0, this.fleeTimer - dt);
      if (P.dist(this.x, this.y, player.x, player.y) < 150) {
        var fdx = this.x - player.x;
        var fdy = this.y - player.y;
        var fd = Math.hypot(fdx, fdy) || 1;
        this.fleeVx = fdx / fd;
        this.fleeVy = fdy / fd;
      }
      this.x += this.fleeVx * this.speed * 2.4 * dt;
      this.y += this.fleeVy * this.speed * 2.4 * dt;

      var lb = this.level.lotBounds;
      var minY = this.level.building ? this.level.building.h + 14 : lb.y + 14;
      this.x = P.clamp(this.x, lb.x + 14, lb.x + lb.w - 14);
      this.y = P.clamp(this.y, minY, lb.y + lb.h - 14);

      var obstacles = (this.level.cutoutZones || []).concat(this.level.mazeBarriers || []);
      for (var oi = 0; oi < obstacles.length; oi++) {
        var rect = obstacles[oi];
        if (this.x > rect.x - 10 && this.x < rect.x + rect.w + 10 &&
            this.y > rect.y - 10 && this.y < rect.y + rect.h + 10) {
          var leftPen = this.x - (rect.x - 10);
          var rightPen = rect.x + rect.w + 10 - this.x;
          var topPen = this.y - (rect.y - 10);
          var botPen = rect.y + rect.h + 10 - this.y;
          var m = Math.min(leftPen, rightPen, topPen, botPen);
          if (m === leftPen) this.x = rect.x - 10;
          else if (m === rightPen) this.x = rect.x + rect.w + 10;
          else if (m === topPen) this.y = rect.y - 10;
          else this.y = rect.y + rect.h + 10;
        }
      }

      this.angle = Math.atan2(this.fleeVy, this.fleeVx);
      this.walkPhase += dt * 16;
      return;
    }

    if (this.alertTimer > 0) {
      this.alertTimer = Math.max(0, this.alertTimer - dt);
      return;
    }

    var dx = this.tx - this.x;
    var dy = this.ty - this.y;
    var d = Math.hypot(dx, dy);
    if (d < 8) {
      var path = this.level.pedestrianPaths[this.pathIdx];
      this.forward = !this.forward;
      this.tx = this.forward ? path.x2 : path.x1;
      this.ty = this.forward ? path.y2 : path.y1;
      dx = this.tx - this.x;
      dy = this.ty - this.y;
      d = Math.hypot(dx, dy) || 1;
    }

    var vx = dx / d;
    var vy = dy / d;

    // Omijanie stojącego auta gracza zamiast wchodzenia pod koła
    var distToPlayer = P.dist(this.x, this.y, player.x, player.y);
    if (distToPlayer < 64 && Math.abs(player.speed) < 15) {
      var ax = this.x - player.x;
      var ay = this.y - player.y;
      var alen = Math.hypot(ax, ay) || 1;
      vx += (ax / alen) * 1.6;
      vy += (ay / alen) * 1.6;
      var nlen = Math.hypot(vx, vy) || 1;
      vx /= nlen;
      vy /= nlen;
    }

    this.x += vx * this.speed * dt;
    this.y += vy * this.speed * dt;
    this.angle = Math.atan2(vy, vx);
    this.walkPhase += dt * 9;
  };

  function PoliceArrestSequence(level, player, onComplete) {
    this.level = level;
    this.player = player;
    this.onComplete = onComplete;
    this.elapsed = 0;
    this.maxDuration = 4.2;
    this.finished = false;
    this.sirenPhase = 0;
    this.officersSpawned = false;
    this.officers = [];

    // Wybierz 2 najbliższe węzły drogowe (lub wjazd) jako punkt przyjazdu radiowozów
    var nodes = level.roadNodes.slice().sort(function (a, b) {
      return PG.Physics.dist(a.x, a.y, player.x, player.y) - PG.Physics.dist(b.x, b.y, player.x, player.y);
    });

    var s1 = nodes[0] || { x: player.x - 160, y: player.y - 180 };
    var s2 = nodes[1] || { x: player.x + 160, y: player.y - 180 };

    // Pozycje blokujące w pobliżu auta gracza
    var leftFlankX = PG.Physics.clamp(player.x - 70, level.lotBounds.x + 40, level.lotBounds.x + level.lotBounds.w - 40);
    var rightFlankX = PG.Physics.clamp(player.x + 70, level.lotBounds.x + 40, level.lotBounds.x + level.lotBounds.w - 40);
    var frontY = PG.Physics.clamp(player.y - 68, level.lotBounds.y + 40, level.height - 60);
    var backY = PG.Physics.clamp(player.y + 68, level.lotBounds.y + 40, level.height - 60);

    // Jeśli gracz stoi w tunelu wjazdowym lub wyjazdowym, dostosuj X do środka pasa
    if (player.y > level.lotBounds.y + level.lotBounds.h) {
      leftFlankX = player.x - 12;
      rightFlankX = player.x + 12;
    }

    this.cars = [
      {
        x: s1.x,
        y: s1.y,
        targetX: leftFlankX,
        targetY: frontY,
        angle: Math.atan2(frontY - s1.y, leftFlankX - s1.x),
        length: 70,
        width: 34,
        arrived: false
      },
      {
        x: s2.x,
        y: s2.y,
        targetX: rightFlankX,
        targetY: backY,
        angle: Math.atan2(backY - s2.y, rightFlankX - s2.x),
        length: 70,
        width: 34,
        arrived: false
      }
    ];
  }

  PoliceArrestSequence.prototype.update = function (dt) {
    if (this.finished) return;
    this.elapsed += dt;
    this.sirenPhase += dt * 7;

    var allArrived = true;
    for (var i = 0; i < this.cars.length; i++) {
      var c = this.cars[i];
      if (!c.arrived) {
        var dx = c.targetX - c.x;
        var dy = c.targetY - c.y;
        var d = Math.hypot(dx, dy);
        if (d < 14 || this.elapsed > 2.3) {
          c.arrived = true;
        } else {
          allArrived = false;
          var desired = Math.atan2(dy, dx);
          c.angle = PG.Physics.normalizeAngle(c.angle + PG.Physics.angleDiff(desired, c.angle) * Math.min(1, dt * 6));
          var speed = Math.min(260, Math.max(120, d * 2.4));
          c.x += Math.cos(c.angle) * speed * dt;
          c.y += Math.sin(c.angle) * speed * dt;
        }
      }
    }

    if ((allArrived || this.elapsed > 2.3) && !this.officersSpawned) {
      this.officersSpawned = true;
      var doorX = this.player.x - Math.sin(this.player.angle) * 24;
      var doorY = this.player.y + Math.cos(this.player.angle) * 24;
      for (var k = 0; k < this.cars.length; k++) {
        this.officers.push({
          x: this.cars[k].x,
          y: this.cars[k].y,
          targetX: doorX + (k === 0 ? -12 : 12),
          targetY: doorY + (k === 0 ? -10 : 10),
          angle: 0,
          walkPhase: 0
        });
      }
    }

    for (var o = 0; o < this.officers.length; o++) {
      var off = this.officers[o];
      var odx = off.targetX - off.x;
      var ody = off.targetY - off.y;
      var od = Math.hypot(odx, ody);
      if (od > 6) {
        off.angle = Math.atan2(ody, odx);
        off.x += (odx / od) * 65 * dt;
        off.y += (ody / od) * 65 * dt;
        off.walkPhase += dt * 10;
      }
    }

    if (this.elapsed >= this.maxDuration) {
      this.finished = true;
      if (this.onComplete) this.onComplete();
    }
  };

  function BarrierRepairSequence(floor, gate, player, callbacks) {
    this.floor = floor;
    this.gate = gate;
    this.player = player;
    this.callbacks = callbacks || {};

    gate.broken = true;
    gate.reattachProgress = 0;

    var dx = gate.armEnd.x - gate.armStart.x;
    var armLen = Math.abs(dx);
    var baseAngle = dx >= 0 ? 0 : Math.PI;
    var midX = (gate.armStart.x + gate.armEnd.x) * 0.5;
    var midY = gate.armStart.y;
    var pushDirY = player.y >= gate.armStart.y ? -1 : 1;

    gate.detachedArm = {
      x: midX,
      y: midY,
      vx: dx >= 0 ? 35 : -35,
      vy: pushDirY * 95,
      angle: baseAngle,
      angularVel: dx >= 0 ? 2.8 : -2.8,
      length: armLen,
      carried: false
    };

    var startX = gate.type === 'entry'
      ? gate.housing.x - 95
      : gate.housing.x + gate.housing.w + 95;
    var startY = gate.housing.y - 24;

    this.tech = {
      x: startX,
      y: startY,
      homeX: startX,
      homeY: startY,
      angle: 0,
      walkPhase: 0,
      repairPhase: 0,
      carryingArm: false,
      visible: true
    };

    this.phase = 'to_arm'; // 'to_arm' | 'to_housing' | 'repairing' | 'leaving' | 'done'
    this.repairTimer = 0;
    this.repairDuration = 1.75;
    this.leaveTimer = 0;
    this.tickCooldown = 0;
    this.elapsed = 0;
    this.finished = false;
  }

  BarrierRepairSequence.prototype.update = function (dt) {
    if (this.finished) return;
    this.elapsed += dt;

    var gate = this.gate;
    var arm = gate.detachedArm;
    var tech = this.tech;

    if (arm && !arm.carried) {
      arm.x += arm.vx * dt;
      arm.y += arm.vy * dt;
      arm.angle += arm.angularVel * dt;
      var damp = Math.pow(0.04, dt);
      arm.vx *= damp;
      arm.vy *= damp;
      arm.angularVel *= damp;
    }

    if (this.phase === 'to_arm') {
      var targetArmX = arm ? arm.x : gate.housing.x;
      var targetArmY = arm ? arm.y : gate.housing.y;
      var adx = targetArmX - tech.x;
      var ady = targetArmY - tech.y;
      var ad = Math.hypot(adx, ady);

      if (ad < 18 || this.elapsed > 1.3) {
        if (arm) arm.carried = true;
        tech.carryingArm = true;
        this.phase = 'to_housing';
      } else {
        tech.angle = Math.atan2(ady, adx);
        tech.x += (adx / ad) * 125 * dt;
        tech.y += (ady / ad) * 125 * dt;
        tech.walkPhase += dt * 12;
      }
    } else if (this.phase === 'to_housing') {
      var hx = gate.housing.x + gate.housing.w * 0.5 + (gate.type === 'entry' ? -14 : 14);
      var hy = gate.housing.y + gate.housing.h * 0.5;
      var hdx = hx - tech.x;
      var hdy = hy - tech.y;
      var hd = Math.hypot(hdx, hdy);

      if (arm) {
        arm.x = tech.x;
        arm.y = tech.y;
        arm.angle = tech.angle + Math.PI * 0.5;
      }

      if (hd < 10) {
        this.phase = 'repairing';
        this.repairTimer = 0;
        this.tickCooldown = 0;
      } else {
        tech.angle = Math.atan2(hdy, hdx);
        tech.x += (hdx / hd) * 120 * dt;
        tech.y += (hdy / hd) * 120 * dt;
        tech.walkPhase += dt * 11;
      }
    } else if (this.phase === 'repairing') {
      tech.angle = Math.atan2(
        gate.housing.y + gate.housing.h * 0.5 - tech.y,
        gate.housing.x + gate.housing.w * 0.5 - tech.x
      );
      tech.repairPhase += dt * 14;
      this.repairTimer += dt;
      gate.reattachProgress = Math.min(1, this.repairTimer / this.repairDuration);

      if (arm) {
        arm.x = tech.x;
        arm.y = tech.y;
      }

      this.tickCooldown -= dt;
      if (this.tickCooldown <= 0) {
        this.tickCooldown = 0.42;
        if (this.callbacks.onTick) this.callbacks.onTick();
        if (this.callbacks.onSpark) this.callbacks.onSpark(gate.armStart.x, gate.armStart.y);
      }

      if (this.repairTimer >= this.repairDuration) {
        gate.broken = false;
        gate.detachedArm = null;
        gate.reattachProgress = 0;
        tech.carryingArm = false;
        this.phase = 'leaving';
        this.leaveTimer = 0.55;
      }
    } else if (this.phase === 'leaving') {
      this.leaveTimer -= dt;
      var ldx = tech.homeX - tech.x;
      var ldy = tech.homeY - tech.y;
      var ld = Math.hypot(ldx, ldy);
      if (ld > 4) {
        tech.angle = Math.atan2(ldy, ldx);
        tech.x += (ldx / ld) * 115 * dt;
        tech.y += (ldy / ld) * 115 * dt;
        tech.walkPhase += dt * 11;
      }
      if (this.leaveTimer <= 0) {
        this.phase = 'done';
        tech.visible = false;
        this.finished = true;
        if (this.callbacks.onComplete) this.callbacks.onComplete(gate);
      }
    }
  };

  function spawnTraffic(level) {
    var cars = [];
    var nodes = level.roadNodes;
    var nodeCount = nodes.length;

    // Policz liczbę unikalnych otwartych odcinków dróg, aby nie przepełniać labiryntu
    var openEdgeMap = {};
    var openEdgeCount = 0;
    for (var n = 0; n < nodeCount; n++) {
      var nbs = nodes[n].neighbors;
      for (var m = 0; m < nbs.length; m++) {
        var u = n;
        var v = nbs[m];
        var key = u < v ? u + '-' + v : v + '-' + u;
        if (!openEdgeMap[key]) {
          openEdgeMap[key] = true;
          openEdgeCount++;
        }
      }
    }

    var maxCars = Math.min(level.aiCount, Math.max(2, Math.floor(openEdgeCount * 0.55)));
    var candidates = [];
    for (var i = 0; i < nodeCount; i++) {
      if (nodes[i].neighbors.length >= 2) candidates.push(i);
    }
    for (var j = 0; j < nodeCount; j++) {
      if (nodes[j].neighbors.length === 1) candidates.push(j);
    }

    // Potasuj preferowane węzły, aby ruch był zróżnicowany
    for (var k = candidates.length - 1; k > 0; k--) {
      if (nodes[candidates[k]].neighbors.length >= 2) {
        var swapIdx = Math.floor(Math.random() * (k + 1));
        if (nodes[candidates[swapIdx]].neighbors.length >= 2) {
          var tmp = candidates[k];
          candidates[k] = candidates[swapIdx];
          candidates[swapIdx] = tmp;
        }
      }
    }

    for (var c = 0; c < candidates.length && cars.length < maxCars; c++) {
      var nodeIdx = candidates[c];
      var node = nodes[nodeIdx];
      var tooClose = false;
      for (var ec = 0; ec < cars.length; ec++) {
        if (PG.Physics.dist(node.x, node.y, cars[ec].x, cars[ec].y) < 130) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        cars.push(new AICar(level, nodeIdx, level.aiSpeed, AI_PALETTE[cars.length % AI_PALETTE.length]));
      }
    }

    // Jeśli nadal brakuje aut (mała mapa), dobierz z pozostałych węzłów
    for (var f = 0; f < candidates.length && cars.length < maxCars; f++) {
      var fNode = nodes[candidates[f]];
      var used = false;
      for (var ec2 = 0; ec2 < cars.length; ec2++) {
        if (PG.Physics.dist(fNode.x, fNode.y, cars[ec2].x, cars[ec2].y) < 75) {
          used = true;
          break;
        }
      }
      if (!used) {
        cars.push(new AICar(level, candidates[f], level.aiSpeed, AI_PALETTE[cars.length % AI_PALETTE.length]));
      }
    }

    return cars;
  }

  function spawnPedestrians(level) {
    var peds = [];
    for (var i = 0; i < level.pedCount; i++) {
      peds.push(new Pedestrian(level, i));
    }
    return peds;
  }

  PG.Entities = {
    PlayerCar: PlayerCar,
    AICar: AICar,
    Pedestrian: Pedestrian,
    PoliceArrestSequence: PoliceArrestSequence,
    BarrierRepairSequence: BarrierRepairSequence,
    spawnTraffic: spawnTraffic,
    spawnPedestrians: spawnPedestrians
  };
})(window);
