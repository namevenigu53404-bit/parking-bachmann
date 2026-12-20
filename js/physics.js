(function (global) {
  'use strict';

  var PG = (global.ParkingGame = global.ParkingGame || {});

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function angleDiff(a, b) {
    return normalizeAngle(a - b);
  }

  function dist(x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function pointInRect(px, py, rect) {
    return (
      px >= rect.x &&
      px <= rect.x + rect.w &&
      py >= rect.y &&
      py <= rect.y + rect.h
    );
  }

  function getOBBCorners(x, y, length, width, angle) {
    var cos = Math.cos(angle);
    var sin = Math.sin(angle);
    var hl = length * 0.5;
    var hw = width * 0.5;

    // 0: przód-prawy, 1: przód-lewy, 2: tył-lewy, 3: tył-prawy
    return [
      { x: x + cos * hl - sin * hw, y: y + sin * hl + cos * hw },
      { x: x + cos * hl + sin * hw, y: y + sin * hl - cos * hw },
      { x: x - cos * hl + sin * hw, y: y - sin * hl - cos * hw },
      { x: x - cos * hl - sin * hw, y: y - sin * hl + cos * hw }
    ];
  }

  function getPolyCenter(corners) {
    var sx = 0;
    var sy = 0;
    for (var i = 0; i < corners.length; i++) {
      sx += corners[i].x;
      sy += corners[i].y;
    }
    return { x: sx / corners.length, y: sy / corners.length };
  }

  function projectPolygon(corners, ax, ay) {
    var min = corners[0].x * ax + corners[0].y * ay;
    var max = min;
    for (var i = 1; i < corners.length; i++) {
      var p = corners[i].x * ax + corners[i].y * ay;
      if (p < min) min = p;
      if (p > max) max = p;
    }
    return { min: min, max: max };
  }

  function getAxes(corners) {
    var axes = [];
    for (var i = 0; i < 2; i++) {
      var p1 = corners[i];
      var p2 = corners[(i + 1) % corners.length];
      var ex = p2.x - p1.x;
      var ey = p2.y - p1.y;
      var len = Math.sqrt(ex * ex + ey * ey) || 1;
      axes.push({ x: -ey / len, y: ex / len });
    }
    return axes;
  }

  function satPolygons(cornersA, cornersB) {
    var axes = getAxes(cornersA).concat(getAxes(cornersB));
    var minOverlap = Infinity;
    var bestNx = 0;
    var bestNy = 0;

    for (var i = 0; i < axes.length; i++) {
      var ax = axes[i].x;
      var ay = axes[i].y;
      var projA = projectPolygon(cornersA, ax, ay);
      var projB = projectPolygon(cornersB, ax, ay);

      var overlap = Math.min(projA.max, projB.max) - Math.max(projA.min, projB.min);
      if (overlap <= 0) {
        return null;
      }
      if (overlap < minOverlap) {
        minOverlap = overlap;
        bestNx = ax;
        bestNy = ay;
      }
    }

    // Normalna wskazuje od B do A, aby wypchnąć A z kolizji
    var cA = getPolyCenter(cornersA);
    var cB = getPolyCenter(cornersB);
    var d = (cA.x - cB.x) * bestNx + (cA.y - cB.y) * bestNy;
    if (d < 0) {
      bestNx = -bestNx;
      bestNy = -bestNy;
    }

    return { overlap: minOverlap, nx: bestNx, ny: bestNy };
  }

  function satOBBvsOBB(cornersA, cornersB) {
    return satPolygons(cornersA, cornersB);
  }

  function satOBBvsAABB(cornersA, rect) {
    var cornersB = [
      { x: rect.x, y: rect.y },
      { x: rect.x + rect.w, y: rect.y },
      { x: rect.x + rect.w, y: rect.y + rect.h },
      { x: rect.x, y: rect.y + rect.h }
    ];
    return satPolygons(cornersA, cornersB);
  }

  // Zwraca MTV wypychające okrąg z OBB: (nx, ny) wskazuje od OBB do okręgu
  function obbVsCircle(corners, cx, cy, r) {
    var c = getPolyCenter(corners);
    // Wektor wzdłuż długości (od tyłu do przodu)
    var fx = (corners[0].x + corners[1].x) * 0.5 - c.x;
    var fy = (corners[0].y + corners[1].y) * 0.5 - c.y;
    var halfLen = Math.sqrt(fx * fx + fy * fy) || 1;
    var ux = fx / halfLen;
    var uy = fy / halfLen;

    // Wektor poprzeczny (od lewej do prawej)
    var rx = (corners[0].x + corners[3].x) * 0.5 - c.x;
    var ry = (corners[0].y + corners[3].y) * 0.5 - c.y;
    var halfWid = Math.sqrt(rx * rx + ry * ry) || 1;
    var vx = rx / halfWid;
    var vy = ry / halfWid;

    var dx = cx - c.x;
    var dy = cy - c.y;

    var localU = dx * ux + dy * uy;
    var localV = dx * vx + dy * vy;

    var clampedU = clamp(localU, -halfLen, halfLen);
    var clampedV = clamp(localV, -halfWid, halfWid);

    var diffU = localU - clampedU;
    var diffV = localV - clampedV;
    var distSq = diffU * diffU + diffV * diffV;

    if (distSq >= r * r) {
      return null;
    }

    if (distSq > 0.0001) {
      var d = Math.sqrt(distSq);
      var nLocalU = diffU / d;
      var nLocalV = diffV / d;
      return {
        overlap: r - d,
        nx: nLocalU * ux + nLocalV * vx,
        ny: nLocalU * uy + nLocalV * vy
      };
    }

    // Środek okręgu znajduje się wewnątrz OBB — wypchnij przez najbliższą ściankę
    var penU = halfLen - Math.abs(localU);
    var penV = halfWid - Math.abs(localV);
    if (penU < penV) {
      var signU = localU >= 0 ? 1 : -1;
      return {
        overlap: penU + r,
        nx: ux * signU,
        ny: uy * signU
      };
    }
    var signV = localV >= 0 ? 1 : -1;
    return {
      overlap: penV + r,
      nx: vx * signV,
      ny: vy * signV
    };
  }

  function checkParkingAlignment(car, bay) {
    var maxAngleDeg = bay.isHandicap ? 28 : 20;
    var maxAngleRad = (maxAngleDeg * Math.PI) / 180;
    var diffFwd = Math.abs(angleDiff(car.angle, bay.angle));
    var diffRev = Math.abs(angleDiff(car.angle, bay.angle + Math.PI));
    var angleOk = diffFwd <= maxAngleRad || diffRev <= maxAngleRad;

    var cos = Math.cos(bay.angle);
    var sin = Math.sin(bay.angle);
    var corners = getOBBCorners(car.x, car.y, car.length, car.width, car.angle);

    var halfDepth = bay.h * 0.5 + (bay.isHandicap ? 8 : 6);
    var halfWidth = bay.w * 0.5 + (bay.isHandicap ? 7 : 5);
    var allInside = true;

    for (var i = 0; i < corners.length; i++) {
      var dx = corners[i].x - bay.x;
      var dy = corners[i].y - bay.y;
      var along = dx * cos + dy * sin;
      var across = -dx * sin + dy * cos;
      if (Math.abs(along) > halfDepth || Math.abs(across) > halfWidth) {
        allInside = false;
        break;
      }
    }

    var speedOk = Math.abs(car.speed) < (bay.isHandicap ? 20 : 16);
    var distCenter = dist(car.x, car.y, bay.x, bay.y);
    var nearBay = distCenter < Math.max(bay.w, bay.h) * 1.15;

    return {
      nearBay: nearBay,
      angleOk: angleOk,
      allInside: allInside,
      speedOk: speedOk,
      ready: angleOk && allInside && speedOk
    };
  }

  PG.Physics = {
    clamp: clamp,
    lerp: lerp,
    normalizeAngle: normalizeAngle,
    angleDiff: angleDiff,
    dist: dist,
    pointInRect: pointInRect,
    getOBBCorners: getOBBCorners,
    satOBBvsOBB: satOBBvsOBB,
    satOBBvsAABB: satOBBvsAABB,
    obbVsCircle: obbVsCircle,
    checkParkingAlignment: checkParkingAlignment
  };
})(window);
