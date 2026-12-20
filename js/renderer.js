/* Labirynt Sokobana — Zaawansowany średniowieczny renderer 2.5D (rycerz, pochodnie, runy, animacja uratowania księżniczki) */
(function () {
  "use strict";

  function easeOutCubic(t) {
    var f = 1 - t;
    return 1 - f * f * f;
  }

  function easeOutBack(t) {
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var f = t - 1;
    return 1 + c3 * f * f * f + c1 * f * f;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawHeart(ctx, cx, cy, size, fill, stroke) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.35);
    ctx.bezierCurveTo(-size * 0.9, -size * 0.25, -size * 0.65, -size * 0.95, 0, -size * 0.35);
    ctx.bezierCurveTo(size * 0.65, -size * 0.95, size * 0.9, -size * 0.25, 0, size * 0.35);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(1, size * 0.08);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawKissMark(ctx, cx, cy, size, angle) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle || -0.18);
    ctx.fillStyle = "#e11d48";
    ctx.strokeStyle = "#881337";
    ctx.lineWidth = Math.max(1, size * 0.08);
    // Upper lip
    ctx.beginPath();
    ctx.moveTo(-size * 0.55, 0);
    ctx.quadraticCurveTo(-size * 0.25, -size * 0.42, 0, -size * 0.12);
    ctx.quadraticCurveTo(size * 0.25, -size * 0.42, size * 0.55, 0);
    ctx.quadraticCurveTo(0, size * 0.08, -size * 0.55, 0);
    ctx.fill();
    ctx.stroke();
    // Lower lip
    ctx.beginPath();
    ctx.moveTo(-size * 0.5, size * 0.04);
    ctx.quadraticCurveTo(0, size * 0.52, size * 0.5, size * 0.04);
    ctx.quadraticCurveTo(0, size * 0.14, -size * 0.5, size * 0.04);
    ctx.fill();
    ctx.stroke();
    // Gloss highlight
    ctx.fillStyle = "rgba(255, 228, 230, 0.72)";
    ctx.beginPath();
    ctx.ellipse(-size * 0.14, size * 0.2, size * 0.14, size * 0.055, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStar(ctx, cx, cy, rOut, rIn, rot, color) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = rot + (i * Math.PI) / 5;
      var rad = i % 2 === 0 ? rOut : rIn;
      var px = cx + Math.cos(a) * rad;
      var py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawCrown(ctx, cx, cy, width, height) {
    ctx.save();
    ctx.translate(cx, cy);
    var grad = ctx.createLinearGradient(0, -height, 0, 0);
    grad.addColorStop(0, "#fef08a");
    grad.addColorStop(0.6, "#f59e0b");
    grad.addColorStop(1, "#b45309");
    ctx.fillStyle = grad;
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = Math.max(1.5, height * 0.09);
    ctx.beginPath();
    ctx.moveTo(-width * 0.5, 0);
    ctx.lineTo(-width * 0.56, -height * 0.85);
    ctx.lineTo(-width * 0.22, -height * 0.35);
    ctx.lineTo(0, -height);
    ctx.lineTo(width * 0.22, -height * 0.35);
    ctx.lineTo(width * 0.56, -height * 0.85);
    ctx.lineTo(width * 0.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crown jewels
    ctx.fillStyle = "#e11d48";
    ctx.beginPath();
    ctx.arc(0, -height * 0.25, height * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(-width * 0.28, -height * 0.22, height * 0.1, 0, Math.PI * 2);
    ctx.arc(width * 0.28, -height * 0.22, height * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function hash2D(r, c) {
    var n = Math.sin(r * 127.1 + c * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function hash3D(r, c, k) {
    var n = Math.sin(r * 127.1 + c * 311.7 + k * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function createRenderer(canvas) {
    var ctx = canvas.getContext("2d");
    var layout = {
      width: 600,
      height: 440,
      dpr: 1,
      tileSize: 48,
      offsetX: 0,
      offsetY: 0,
      rows: 0,
      cols: 0
    };
    var particles = [];
    var photoCache = {};
    var torches = [];
    var ambientMotes = [];
    for (var mi = 0; mi < 16; mi++) {
      ambientMotes.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.014,
        vy: -0.008 - Math.random() * 0.014,
        r: 1.0 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2
      });
    }

    var staticCanvas = document.createElement("canvas");
    var staticCtx = staticCanvas.getContext("2d");
    var staticCacheKey = "";

    var gatePhotos = window.SOKOBAN_GATE_PHOTOS || [];
    for (var pi = 0; pi < gatePhotos.length; pi++) {
      (function (photo) {
        var img = new Image();
        img.src = photo.src;
        photoCache[photo.src] = img;
      })(gatePhotos[pi]);
    }

    var knightPortraits = {
      hero: { src: "assets/characters/knight_hero.jpg", focalX: 0.5, focalY: 0.42 },
      lovestruck: { src: "assets/characters/knight_lovestruck.jpg", focalX: 0.5, focalY: 0.42 },
      awkward: { src: "assets/characters/knight_hero.jpg", focalX: 0.5, focalY: 0.42 }
    };
    var knightKeys = ["hero", "lovestruck", "awkward"];
    for (var ki = 0; ki < knightKeys.length; ki++) {
      var kSrc = knightPortraits[knightKeys[ki]].src;
      if (!photoCache[kSrc]) {
        var kImgInit = new Image();
        kImgInit.src = kSrc;
        photoCache[kSrc] = kImgInit;
      }
    }

    function getLoadedImage(photo) {
      if (!photo || !photo.src) return null;
      var img = photoCache[photo.src];
      if (!img) {
        img = new Image();
        img.src = photo.src;
        photoCache[photo.src] = img;
      }
      if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        return img;
      }
      return null;
    }

    function drawCoverImage(img, dx, dy, dw, dh, focalX, focalY) {
      var iw = img.naturalWidth;
      var ih = img.naturalHeight;
      var srcAspect = iw / ih;
      var dstAspect = dw / dh;
      var fx = typeof focalX === "number" ? focalX : 0.5;
      var fy = typeof focalY === "number" ? focalY : 0.4;

      var sx = 0;
      var sy = 0;
      var sw = iw;
      var sh = ih;

      if (srcAspect > dstAspect) {
        sw = ih * dstAspect;
        sx = clamp((iw - sw) * fx, 0, iw - sw);
      } else {
        sh = iw / dstAspect;
        sy = clamp((ih - sh) * fy, 0, ih - sh);
      }

      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    }

    function resize(rows, cols) {
      var rect = canvas.parentElement.getBoundingClientRect();
      var isCompact = window.innerWidth <= 900;
      var pad = isCompact ? 4 : 16;
      var availW = Math.max(240, rect.width - pad);
      var availH = isCompact
        ? Math.max(240, Math.min(window.innerHeight * 0.56, 520))
        : Math.max(200, rect.height - 16);
      var dpr = Math.min(window.devicePixelRatio || 1, 2);

      var tileW = Math.floor(availW / Math.max(1, cols));
      var tileH = Math.floor(availH / Math.max(1, rows));
      var tileSize = Math.max(20, Math.min(72, Math.min(tileW, tileH)));

      var drawW = tileSize * cols;
      var drawH = tileSize * rows;

      var canvasW = isCompact
        ? drawW + 4
        : Math.max(drawW + 16, Math.min(availW + 16, drawW + 24));
      var canvasH = isCompact
        ? drawH + 4
        : Math.max(drawH + 16, Math.min(availH + 16, drawH + 24));

      if (canvas.width !== Math.round(canvasW * dpr) || canvas.height !== Math.round(canvasH * dpr)) {
        canvas.width = Math.round(canvasW * dpr);
        canvas.height = Math.round(canvasH * dpr);
        canvas.style.width = canvasW + "px";
        canvas.style.height = canvasH + "px";
        staticCacheKey = "";
      }

      layout.width = canvasW;
      layout.height = canvasH;
      layout.dpr = dpr;
      layout.tileSize = tileSize;
      layout.rows = rows;
      layout.cols = cols;
      layout.offsetX = Math.floor((canvasW - drawW) / 2);
      layout.offsetY = Math.floor((canvasH - drawH) / 2);
    }

    function getTileAtClientPoint(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || layout.tileSize <= 0) return null;
      var scaleX = layout.width / rect.width;
      var scaleY = layout.height / rect.height;
      var cx = (clientX - rect.left) * scaleX;
      var cy = (clientY - rect.top) * scaleY;
      var c = Math.floor((cx - layout.offsetX) / layout.tileSize);
      var r = Math.floor((cy - layout.offsetY) / layout.tileSize);
      if (r < 0 || r >= layout.rows || c < 0 || c >= layout.cols) return null;
      return { r: r, c: c };
    }

    function spawnParticles(gridR, gridC, color, count, speedScale) {
      var speed = speedScale || 1;
      for (var i = 0; i < count; i++) {
        var angle = Math.random() * Math.PI * 2;
        var mag = (0.35 + Math.random() * 0.95) * speed;
        particles.push({
          gr: gridR + 0.5,
          gc: gridC + 0.5,
          vr: Math.sin(angle) * mag,
          vc: Math.cos(angle) * mag,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.45,
          size: 0.045 + Math.random() * 0.068,
          color: color
        });
      }
    }

    function clearParticles() {
      particles.length = 0;
    }

    function updateParticles(dt) {
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.gr += p.vr * dt;
        p.gc += p.vc * dt;
        p.vr *= 0.94;
        p.vc *= 0.94;
      }

      for (var m = 0; m < ambientMotes.length; m++) {
        var mt = ambientMotes[m];
        mt.x += mt.vx * dt;
        mt.y += mt.vy * dt;
        if (mt.y < -0.02) {
          mt.y = 1.02;
          mt.x = Math.random();
        }
        if (mt.x < -0.02) mt.x = 1.02;
        if (mt.x > 1.02) mt.x = -0.02;
      }
    }

    function selectTorches(state) {
      var candidates = [];
      for (var r = 0; r < state.rows - 1; r++) {
        for (var c = 1; c < state.cols - 1; c++) {
          if (state.walls[r][c] && !state.walls[r + 1][c]) {
            if (r + 1 === state.exit.r && c === state.exit.c) continue;
            candidates.push({ r: r, c: c, score: hash3D(r, c, state.def ? state.def.id : 1) });
          }
        }
      }
      candidates.sort(function (a, b) { return b.score - a.score; });

      var picked = [];
      for (var i = 0; i < candidates.length && picked.length < 5; i++) {
        var cand = candidates[i];
        var farEnough = true;
        for (var j = 0; j < picked.length; j++) {
          var dist = Math.abs(cand.r - picked[j].r) + Math.abs(cand.c - picked[j].c);
          if (dist < 4) {
            farEnough = false;
            break;
          }
        }
        if (farEnough) {
          picked.push({ r: cand.r, c: cand.c, phase: hash2D(cand.r, cand.c) * Math.PI * 2 });
        }
      }
      return picked;
    }

    function drawStaticFloorTile(tctx, walls, rows, cols, r, c, x, y, s, isExitAdjacent) {
      var n = hash2D(r, c);
      var isAlt = (r + c) % 2 === 0;

      var fGrad = tctx.createLinearGradient(x, y, x + s, y + s);
      if (isAlt) {
        fGrad.addColorStop(0, n > 0.5 ? "#29303d" : "#242b37");
        fGrad.addColorStop(1, "#1c222c");
      } else {
        fGrad.addColorStop(0, n > 0.5 ? "#232a36" : "#1f2530");
        fGrad.addColorStop(1, "#171c25");
      }
      tctx.fillStyle = fGrad;
      tctx.fillRect(x, y, s, s);

      // Subtle warm golden castle-floor border near Exit Gate
      if (isExitAdjacent) {
        tctx.fillStyle = "rgba(251, 191, 36, 0.055)";
        tctx.fillRect(x, y, s, s);
      }

      var gap = Math.max(1, s * 0.028);
      tctx.strokeStyle = "rgba(7, 9, 13, 0.58)";
      tctx.lineWidth = gap;
      tctx.strokeRect(x + gap * 0.5, y + gap * 0.5, s - gap, s - gap);

      tctx.strokeStyle = "rgba(225, 236, 255, 0.055)";
      tctx.lineWidth = Math.max(0.8, s * 0.02);
      tctx.beginPath();
      tctx.moveTo(x + gap, y + s - gap * 1.4);
      tctx.lineTo(x + gap, y + gap);
      tctx.lineTo(x + s - gap * 1.4, y + gap);
      tctx.stroke();

      for (var sp = 0; sp < 5; sp++) {
        var sx = x + s * (0.12 + hash3D(r, c, sp * 3 + 1) * 0.76);
        var sy = y + s * (0.12 + hash3D(r, c, sp * 3 + 2) * 0.76);
        var sr = Math.max(0.7, s * (0.014 + hash3D(r, c, sp * 3 + 3) * 0.018));
        tctx.fillStyle = sp % 2 === 0 ? "rgba(255, 245, 225, 0.036)" : "rgba(0, 0, 0, 0.18)";
        tctx.fillRect(sx, sy, sr, sr);
      }

      if (n > 0.76) {
        tctx.strokeStyle = "rgba(5, 7, 10, 0.36)";
        tctx.lineWidth = Math.max(0.8, s * 0.02);
        var cx0 = x + s * (0.2 + hash3D(r, c, 21) * 0.3);
        var cy0 = y + s * (0.15 + hash3D(r, c, 22) * 0.25);
        tctx.beginPath();
        tctx.moveTo(cx0, cy0);
        tctx.lineTo(cx0 + s * 0.18, cy0 + s * 0.22);
        tctx.lineTo(cx0 + s * 0.31, cy0 + s * 0.19);
        tctx.stroke();
      }

      var wUp = r > 0 && walls[r - 1][c];
      var wLeft = c > 0 && walls[r][c - 1];
      var wDown = r < rows - 1 && walls[r + 1][c];
      var wRight = c < cols - 1 && walls[r][c + 1];

      if (wUp) {
        var shUp = tctx.createLinearGradient(x, y, x, y + s * 0.38);
        shUp.addColorStop(0, "rgba(0, 0, 0, 0.58)");
        shUp.addColorStop(1, "rgba(0, 0, 0, 0)");
        tctx.fillStyle = shUp;
        tctx.fillRect(x, y, s, s * 0.38);
      }
      if (wLeft) {
        var shLeft = tctx.createLinearGradient(x, y, x + s * 0.3, y);
        shLeft.addColorStop(0, "rgba(0, 0, 0, 0.44)");
        shLeft.addColorStop(1, "rgba(0, 0, 0, 0)");
        tctx.fillStyle = shLeft;
        tctx.fillRect(x, y, s * 0.3, s);
      }
      if (wDown) {
        var shDown = tctx.createLinearGradient(x, y + s, x, y + s * 0.78);
        shDown.addColorStop(0, "rgba(0, 0, 0, 0.26)");
        shDown.addColorStop(1, "rgba(0, 0, 0, 0)");
        tctx.fillStyle = shDown;
        tctx.fillRect(x, y + s * 0.78, s, s * 0.22);
      }
      if (wRight) {
        var shRight = tctx.createLinearGradient(x + s, y, x + s * 0.8, y);
        shRight.addColorStop(0, "rgba(0, 0, 0, 0.24)");
        shRight.addColorStop(1, "rgba(0, 0, 0, 0)");
        tctx.fillStyle = shRight;
        tctx.fillRect(x + s * 0.8, y, s * 0.2, s);
      }

      // Subtle corner cobweb in select dark N-W interior corners
      if (wUp && wLeft && hash3D(r, c, 77) > 0.78) {
        tctx.strokeStyle = "rgba(226, 232, 240, 0.14)";
        tctx.lineWidth = Math.max(0.7, s * 0.015);
        tctx.beginPath();
        tctx.arc(x, y, s * 0.18, 0, Math.PI * 0.5);
        tctx.moveTo(x, y);
        tctx.lineTo(x + s * 0.22, y + s * 0.22);
        tctx.moveTo(x, y);
        tctx.lineTo(x + s * 0.25, y + s * 0.09);
        tctx.moveTo(x, y);
        tctx.lineTo(x + s * 0.09, y + s * 0.25);
        tctx.stroke();
      }
    }

    function drawStaticWallTile(tctx, walls, rows, cols, r, c, x, y, s) {
      var up = r > 0 && walls[r - 1][c];
      var down = r < rows - 1 && walls[r + 1][c];
      var left = c > 0 && walls[r][c - 1];
      var right = c < cols - 1 && walls[r][c + 1];

      var grad = tctx.createLinearGradient(x, y, x, y + s);
      grad.addColorStop(0, "#4e596e");
      grad.addColorStop(0.55, "#364050");
      grad.addColorStop(1, "#202733");
      tctx.fillStyle = grad;
      tctx.fillRect(x, y, s, s);

      var inset = Math.max(1.5, s * 0.065);
      var capL = left ? 0 : inset;
      var capR = right ? 0 : inset;
      var capT = up ? 0 : inset;
      var capB = down ? 0 : inset * 1.5;

      var capGrad = tctx.createLinearGradient(x, y + capT, x + s, y + s - capB);
      capGrad.addColorStop(0, "#556278");
      capGrad.addColorStop(0.6, "#3b4557");
      capGrad.addColorStop(1, "#2a3240");
      tctx.fillStyle = capGrad;
      tctx.fillRect(x + capL, y + capT, s - capL - capR, s - capT - capB);

      var midY = y + s * 0.48;
      tctx.strokeStyle = "rgba(9, 12, 17, 0.58)";
      tctx.lineWidth = Math.max(1, s * 0.032);
      tctx.beginPath();
      tctx.moveTo(x, midY);
      tctx.lineTo(x + s, midY);
      var topJoint = x + s * (r % 2 === 0 ? 0.56 : 0.32);
      tctx.moveTo(topJoint, y);
      tctx.lineTo(topJoint, midY);
      var botJoint = x + s * (r % 2 === 0 ? 0.28 : 0.68);
      tctx.moveTo(botJoint, midY);
      tctx.lineTo(botJoint, y + s);
      tctx.stroke();

      tctx.strokeStyle = "rgba(220, 234, 255, 0.09)";
      tctx.lineWidth = Math.max(0.7, s * 0.016);
      tctx.beginPath();
      tctx.moveTo(x + capL, midY + Math.max(1, s * 0.03));
      tctx.lineTo(x + s - capR, midY + Math.max(1, s * 0.03));
      tctx.stroke();

      for (var k = 0; k < 5; k++) {
        var gx = x + s * (0.1 + hash3D(r, c, k * 5 + 31) * 0.8);
        var gy = y + s * (0.1 + hash3D(r, c, k * 5 + 32) * 0.78);
        var gs = Math.max(1, s * (0.02 + hash3D(r, c, k * 5 + 33) * 0.03));
        tctx.fillStyle = k % 2 === 0 ? "rgba(255, 255, 255, 0.055)" : "rgba(0, 0, 0, 0.17)";
        tctx.fillRect(gx, gy, gs, gs * 0.8);
      }

      var edge = Math.max(2, s * 0.072);
      if (!up) {
        tctx.fillStyle = "rgba(232, 241, 255, 0.22)";
        tctx.fillRect(x, y, s, edge);
      }
      if (!left) {
        tctx.fillStyle = "rgba(232, 241, 255, 0.13)";
        tctx.fillRect(x, y, edge, s);
      }
      if (!right) {
        tctx.fillStyle = "rgba(8, 10, 14, 0.45)";
        tctx.fillRect(x + s - edge, y, edge, s);
      }
      if (!down) {
        var faceH = s * 0.17;
        var fFace = tctx.createLinearGradient(x, y + s - faceH, x, y + s);
        fFace.addColorStop(0, "rgba(20, 25, 34, 0.86)");
        fFace.addColorStop(1, "rgba(9, 12, 16, 0.97)");
        tctx.fillStyle = fFace;
        tctx.fillRect(x, y + s - faceH, s, faceH);

        if (hash3D(r, c, 99) > 0.68) {
          tctx.fillStyle = "rgba(52, 128, 82, 0.38)";
          tctx.beginPath();
          tctx.ellipse(
            x + s * (0.25 + hash3D(r, c, 100) * 0.5),
            y + s - faceH * 0.85,
            s * 0.11,
            s * 0.038,
            0,
            0,
            Math.PI * 2
          );
          tctx.fill();
        }
      }
    }

    function ensureStaticCache(state) {
      var key = [
        state.def ? state.def.id : 0,
        state.rows,
        state.cols,
        layout.width,
        layout.height,
        layout.tileSize,
        layout.dpr
      ].join("|");

      if (key === staticCacheKey) return;
      staticCacheKey = key;

      torches = selectTorches(state);

      staticCanvas.width = Math.round(layout.width * layout.dpr);
      staticCanvas.height = Math.round(layout.height * layout.dpr);

      staticCtx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
      staticCtx.clearRect(0, 0, layout.width, layout.height);

      var bgGrad = staticCtx.createRadialGradient(
        layout.width * 0.5,
        layout.height * 0.48,
        layout.tileSize * 0.6,
        layout.width * 0.5,
        layout.height * 0.5,
        Math.max(layout.width, layout.height) * 0.74
      );
      bgGrad.addColorStop(0, "#1d2431");
      bgGrad.addColorStop(0.75, "#11151d");
      bgGrad.addColorStop(1, "#090c11");
      staticCtx.fillStyle = bgGrad;
      staticCtx.fillRect(0, 0, layout.width, layout.height);

      var s = layout.tileSize;
      var ox = layout.offsetX;
      var oy = layout.offsetY;

      for (var r = 0; r < state.rows; r++) {
        for (var c = 0; c < state.cols; c++) {
          var tx = ox + c * s;
          var ty = oy + r * s;
          if (state.walls[r][c]) {
            drawStaticWallTile(staticCtx, state.walls, state.rows, state.cols, r, c, tx, ty, s);
          } else {
            var adjExit = Math.abs(r - state.exit.r) + Math.abs(c - state.exit.c) === 1;
            drawStaticFloorTile(staticCtx, state.walls, state.rows, state.cols, r, c, tx, ty, s, adjExit);
          }
        }
      }
    }

    function drawWallTorches(time) {
      var s = layout.tileSize;
      var ox = layout.offsetX;
      var oy = layout.offsetY;
      for (var i = 0; i < torches.length; i++) {
        var t = torches[i];
        var tx = ox + (t.c + 0.5) * s;
        var ty = oy + (t.r + 0.85) * s;
        var flick = 0.88 + 0.12 * Math.sin(time * 9.2 + t.phase) + 0.06 * Math.sin(time * 17.5 + t.phase * 2.1);

        // Warm pulsing radial torchlight pool over flagstones
        var lightR = s * 1.9 * flick;
        var lGrad = ctx.createRadialGradient(tx, ty + s * 0.15, s * 0.05, tx, ty + s * 0.15, lightR);
        lGrad.addColorStop(0, "rgba(251, 146, 60, 0.25)");
        lGrad.addColorStop(0.42, "rgba(245, 158, 11, 0.09)");
        lGrad.addColorStop(1, "rgba(245, 158, 11, 0)");
        ctx.fillStyle = lGrad;
        ctx.beginPath();
        ctx.arc(tx, ty + s * 0.15, lightR, 0, Math.PI * 2);
        ctx.fill();

        // Iron wall sconce bracket
        ctx.fillStyle = "#1e293b";
        ctx.strokeStyle = "#090d14";
        ctx.lineWidth = Math.max(1, s * 0.02);
        roundedRectPath(ctx, tx - s * 0.09, ty - s * 0.06, s * 0.18, s * 0.12, s * 0.03);
        ctx.fill();
        ctx.stroke();

        // Layered flickering flame
        var sway = Math.sin(time * 11 + t.phase) * s * 0.025;
        ctx.beginPath();
        ctx.arc(tx + sway * 0.5, ty - s * 0.07, s * 0.095 * flick, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(249, 115, 22, 0.92)";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(tx + sway, ty - s * 0.09, s * 0.055 * flick, 0, Math.PI * 2);
        ctx.fillStyle = "#fef08a";
        ctx.fill();
      }
    }

    function drawAmbientMotes(time) {
      for (var i = 0; i < ambientMotes.length; i++) {
        var mt = ambientMotes[i];
        var alpha = (0.18 + 0.18 * Math.sin(time * 2.2 + mt.phase));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "#fde68a";
        ctx.beginPath();
        ctx.arc(mt.x * layout.width, mt.y * layout.height, mt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawPlate(x, y, s, active, time) {
      var cx = x + s * 0.5;
      var cy = y + s * 0.5;
      var pulse = 0.5 + 0.5 * Math.sin(time * 3.4);

      var pad = s * 0.13;
      roundedRectPath(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, s * 0.14);
      var baseGrad = ctx.createLinearGradient(x + pad, y + pad, x + s - pad, y + s - pad);
      baseGrad.addColorStop(0, "#475569");
      baseGrad.addColorStop(1, "#0f172a");
      ctx.fillStyle = baseGrad;
      ctx.fill();
      ctx.strokeStyle = active ? "#6ee7b7" : "rgba(251, 191, 36, 0.55)";
      ctx.lineWidth = Math.max(1.4, s * 0.04);
      ctx.stroke();

      var inPad = s * 0.21;
      roundedRectPath(ctx, x + inPad, y + inPad, s - inPad * 2, s - inPad * 2, s * 0.09);
      ctx.fillStyle = "#0b0f16";
      ctx.fill();

      // Rotating medieval arcane rune ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(active ? time * 1.4 : time * 0.55);
      ctx.strokeStyle = active
        ? "rgba(110, 231, 183, 0.85)"
        : "rgba(251, 191, 36, " + (0.48 + pulse * 0.35).toFixed(3) + ")";
      ctx.lineWidth = Math.max(1.3, s * 0.036);
      ctx.setLineDash([s * 0.11, s * 0.075]);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Inner seal glow
      ctx.beginPath();
      ctx.arc(cx, cy, s * (active ? 0.17 : 0.13 + pulse * 0.025), 0, Math.PI * 2);
      ctx.fillStyle = active
        ? "rgba(16, 185, 129, 0.45)"
        : "rgba(245, 158, 11, " + (0.16 + pulse * 0.14).toFixed(3) + ")";
      ctx.fill();

      // Center diamond gem
      var d = s * 0.072;
      ctx.beginPath();
      ctx.moveTo(cx, cy - d);
      ctx.lineTo(cx + d, cy);
      ctx.lineTo(cx, cy + d);
      ctx.lineTo(cx - d, cy);
      ctx.closePath();
      ctx.fillStyle = active ? "#ecfdf5" : "#fde68a";
      ctx.fill();
    }

    function drawExitGate(x, y, s, unlocked, time, gatePhoto, showPhotoInsideOpen) {
      var cx = x + s * 0.5;
      var cy = y + s * 0.5;
      var pulse = 0.5 + 0.5 * Math.sin(time * (unlocked ? 4.2 : 2.6));
      var winX = x + s * 0.08;
      var winY = y + s * 0.08;
      var winS = s * 0.84;
      var winR = s * 0.16;
      var img = getLoadedImage(gatePhoto);

      if (unlocked) {
        var glow = ctx.createRadialGradient(cx, cy, s * 0.06, cx, cy, s * 0.85);
        glow.addColorStop(0, "rgba(110, 231, 183, 0.94)");
        glow.addColorStop(0.45, "rgba(16, 185, 129, 0.52)");
        glow.addColorStop(0.85, "rgba(245, 158, 11, 0.18)");
        glow.addColorStop(1, "rgba(5, 150, 105, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(x - s * 0.28, y - s * 0.28, s * 1.56, s * 1.56);

        roundedRectPath(ctx, winX, winY, winS, winS, winR);
        ctx.fillStyle = "rgba(6, 78, 59, 0.9)";
        ctx.fill();

        if (showPhotoInsideOpen && img) {
          ctx.save();
          roundedRectPath(ctx, winX + s * 0.04, winY + s * 0.04, winS - s * 0.08, winS - s * 0.08, winR * 0.85);
          ctx.clip();
          drawCoverImage(
            img,
            winX + s * 0.04,
            winY + s * 0.04,
            winS - s * 0.08,
            winS - s * 0.08,
            gatePhoto.focalX,
            gatePhoto.focalY
          );
          ctx.fillStyle = "rgba(16, 185, 129, 0.15)";
          ctx.fillRect(winX, winY, winS, winS);
          ctx.restore();
        } else {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(time * 1.8);
          for (var vi = 0; vi < 2; vi++) {
            ctx.beginPath();
            ctx.arc(0, 0, s * (0.21 + vi * 0.09 + pulse * 0.03), vi * Math.PI, vi * Math.PI + Math.PI * 1.35);
            ctx.strokeStyle = vi === 0 ? "rgba(254, 249, 195, 0.92)" : "rgba(110, 231, 183, 0.72)";
            ctx.lineWidth = Math.max(1.8, s * 0.044);
            ctx.stroke();
          }
          ctx.restore();
          drawStar(ctx, cx, cy, s * 0.15, s * 0.068, -time * 1.2, "#fef9c3");
        }

        roundedRectPath(ctx, winX, winY, winS, winS, winR);
        ctx.strokeStyle = "#a7f3d0";
        ctx.lineWidth = Math.max(2, s * 0.062);
        ctx.stroke();
      } else {
        var rGlow = ctx.createRadialGradient(cx, cy, s * 0.05, cx, cy, s * 0.66);
        rGlow.addColorStop(0, "rgba(244, 63, 94, " + (0.3 + pulse * 0.2).toFixed(3) + ")");
        rGlow.addColorStop(1, "rgba(244, 63, 94, 0)");
        ctx.fillStyle = rGlow;
        ctx.fillRect(x - s * 0.14, y - s * 0.14, s * 1.28, s * 1.28);

        ctx.save();
        roundedRectPath(ctx, winX, winY, winS, winS, winR);
        ctx.fillStyle = "#2b141a";
        ctx.fill();
        ctx.clip();

        if (img) {
          drawCoverImage(img, winX, winY, winS, winS, gatePhoto.focalX, gatePhoto.focalY);
          ctx.fillStyle = "rgba(43, 14, 22, 0.22)";
          ctx.fillRect(winX, winY, winS, winS);
        }

        // Forged metallic portcullis bars
        var barXs = [0.27, 0.5, 0.73];
        var barW = Math.max(2, s * 0.05);
        for (var b = 0; b < barXs.length; b++) {
          var bx = x + s * barXs[b] - barW / 2;
          var barGrad = ctx.createLinearGradient(bx, winY, bx + barW, winY);
          barGrad.addColorStop(0, "#140e12");
          barGrad.addColorStop(0.45, "#7c5763");
          barGrad.addColorStop(1, "#140e12");
          ctx.fillStyle = barGrad;
          ctx.fillRect(bx, winY, barW, winS);
        }
        ctx.fillStyle = "rgba(18, 11, 14, 0.72)";
        ctx.fillRect(winX, y + s * 0.74, winS, Math.max(2, s * 0.048));
        ctx.restore();

        roundedRectPath(ctx, winX, winY, winS, winS, winR);
        ctx.strokeStyle = "rgba(251, 113, 133, " + (0.72 + pulse * 0.24).toFixed(3) + ")";
        ctx.lineWidth = Math.max(2, s * 0.06);
        ctx.stroke();

        // Padlock badge
        var lcX = x + s * 0.78;
        var lcY = y + s * 0.78;
        var badgeR = s * 0.16;
        ctx.beginPath();
        ctx.arc(lcX, lcY, badgeR, 0, Math.PI * 2);
        ctx.fillStyle = "#2b141a";
        ctx.fill();
        ctx.strokeStyle = "#fb7185";
        ctx.lineWidth = Math.max(1.2, s * 0.032);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(lcX, lcY - badgeR * 0.12, badgeR * 0.36, Math.PI, 0, false);
        ctx.strokeStyle = "#fda4af";
        ctx.lineWidth = Math.max(1.2, s * 0.028);
        ctx.stroke();

        roundedRectPath(ctx, lcX - badgeR * 0.44, lcY - badgeR * 0.12, badgeR * 0.88, badgeR * 0.68, badgeR * 0.16);
        ctx.fillStyle = "#fb7185";
        ctx.fill();
      }
    }

    function drawBox(x, y, s, onPlate, time) {
      var pad = s * 0.085;
      var bx = x + pad;
      var by = y + pad;
      var bw = s - pad * 2;
      var bh = s - pad * 2;
      var r = s * 0.1;

      ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
      roundedRectPath(ctx, bx + s * 0.04, by + s * 0.085, bw, bh, r);
      ctx.fill();

      if (onPlate) {
        var pulse = 0.5 + 0.5 * Math.sin(time * 4.0);
        ctx.save();
        ctx.shadowColor = "rgba(52, 211, 153, " + (0.68 + pulse * 0.28).toFixed(3) + ")";
        ctx.shadowBlur = s * 0.28;
        roundedRectPath(ctx, bx, by, bw, bh, r);
        ctx.fillStyle = "#065f46";
        ctx.fill();
        ctx.restore();
      }

      var frameGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      if (onPlate) {
        frameGrad.addColorStop(0, "#6ee7b7");
        frameGrad.addColorStop(0.5, "#10b981");
        frameGrad.addColorStop(1, "#047857");
      } else {
        frameGrad.addColorStop(0, "#d89c52");
        frameGrad.addColorStop(0.55, "#9c6026");
        frameGrad.addColorStop(1, "#5e3310");
      }
      roundedRectPath(ctx, bx, by, bw, bh, r);
      ctx.fillStyle = frameGrad;
      ctx.fill();

      var innerPad = s * 0.085;
      var ix = bx + innerPad;
      var iy = by + innerPad;
      var iw = bw - innerPad * 2;
      var ih = bh - innerPad * 2;
      ctx.save();
      roundedRectPath(ctx, ix, iy, iw, ih, s * 0.045);
      ctx.clip();

      var panelGrad = ctx.createLinearGradient(ix, iy, ix, iy + ih);
      if (onPlate) {
        panelGrad.addColorStop(0, "#0f766e");
        panelGrad.addColorStop(1, "#053f31");
      } else {
        panelGrad.addColorStop(0, "#874e1e");
        panelGrad.addColorStop(1, "#552d0d");
      }
      ctx.fillStyle = panelGrad;
      ctx.fillRect(ix, iy, iw, ih);

      ctx.strokeStyle = "rgba(28, 14, 4, 0.48)";
      ctx.lineWidth = Math.max(0.9, s * 0.022);
      for (var pl = 1; pl <= 2; pl++) {
        var pyLine = iy + (ih * pl) / 3;
        ctx.beginPath();
        ctx.moveTo(ix, pyLine);
        ctx.lineTo(ix + iw, pyLine);
        ctx.stroke();
      }

      // Iron-studded medieval cross-straps
      ctx.strokeStyle = onPlate ? "rgba(167, 243, 208, 0.7)" : "rgba(235, 185, 115, 0.48)";
      ctx.lineWidth = Math.max(2, s * 0.072);
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ix + iw, iy + ih);
      ctx.moveTo(ix + iw, iy);
      ctx.lineTo(ix, iy + ih);
      ctx.stroke();
      ctx.restore();

      // Forged dark-iron corner straps
      var leg = Math.max(4, s * 0.15);
      var thick = Math.max(2, s * 0.055);
      ctx.fillStyle = onPlate ? "#d1fae5" : "#475569";
      ctx.fillRect(bx, by, leg, thick);
      ctx.fillRect(bx, by, thick, leg);
      ctx.fillRect(bx + bw - leg, by, leg, thick);
      ctx.fillRect(bx + bw - thick, by, thick, leg);
      ctx.fillRect(bx, by + bh - thick, leg, thick);
      ctx.fillRect(bx, by + bh - leg, thick, leg);
      ctx.fillRect(bx + bw - leg, by + bh - thick, leg, thick);
      ctx.fillRect(bx + bw - thick, by + bh - leg, thick, leg);

      roundedRectPath(ctx, bx, by, bw, bh, r);
      ctx.strokeStyle = onPlate ? "#a7f3d0" : "#2e1707";
      ctx.lineWidth = Math.max(1.4, s * 0.032);
      ctx.stroke();

      // Brass corner studs
      var rivOffset = s * 0.058;
      var rivR = Math.max(1.4, s * 0.03);
      ctx.fillStyle = onPlate ? "#ecfdf5" : "#fbbf24";
      var corners = [
        [bx + rivOffset, by + rivOffset],
        [bx + bw - rivOffset, by + rivOffset],
        [bx + rivOffset, by + bh - rivOffset],
        [bx + bw - rivOffset, by + bh - rivOffset]
      ];
      for (var i = 0; i < corners.length; i++) {
        ctx.beginPath();
        ctx.arc(corners[i][0], corners[i][1], rivR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (onPlate) {
        var cx = x + s * 0.5;
        var cy = y + s * 0.5;
        var d = s * 0.115;
        ctx.beginPath();
        ctx.moveTo(cx, cy - d);
        ctx.lineTo(cx + d, cy);
        ctx.lineTo(cx, cy + d);
        ctx.lineTo(cx - d, cy);
        ctx.closePath();
        ctx.fillStyle = "#ecfdf5";
        ctx.fill();
        ctx.strokeStyle = "#047857";
        ctx.lineWidth = Math.max(1, s * 0.022);
        ctx.stroke();
      }
    }

    function drawSteelGreaveBoot(bx, by, s, facingX, isRear) {
      ctx.save();
      ctx.translate(bx, by);
      var edge = Math.max(0.8, s * 0.015);
      var darkShade = isRear ? 0.85 : 1;

      // Steel knee cop (poleyn) & tapered shin greave
      var gGrad = ctx.createLinearGradient(-s * 0.055, -s * 0.14, s * 0.055, -s * 0.01);
      gGrad.addColorStop(0, isRear ? "#64748b" : "#cbd5e1");
      gGrad.addColorStop(0.42, isRear ? "#475569" : "#94a3b8");
      gGrad.addColorStop(0.8, "#334155");
      gGrad.addColorStop(1, "#0f172a");
      ctx.fillStyle = gGrad;
      ctx.strokeStyle = "rgba(9, 13, 20, 0.78)";
      ctx.lineWidth = edge;
      ctx.beginPath();
      ctx.moveTo(-s * 0.046, -s * 0.145);
      ctx.lineTo(s * 0.046, -s * 0.145);
      ctx.lineTo(s * 0.04, 0);
      ctx.lineTo(-s * 0.04, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Knee poleyn ridge
      ctx.fillStyle = isRear ? "#94a3b8" : "#e2e8f0";
      ctx.beginPath();
      ctx.ellipse(facingX * s * 0.01, -s * 0.125, s * 0.042, s * 0.025, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pointed forged steel sabaton foot
      var toeX = facingX * s * 0.042;
      var fGrad = ctx.createLinearGradient(-s * 0.048, -s * 0.02, toeX + s * 0.068, s * 0.052);
      fGrad.addColorStop(0, isRear ? "#475569" : "#94a3b8");
      fGrad.addColorStop(0.45, isRear ? "#64748b" : "#cbd5e1");
      fGrad.addColorStop(1, "#1e293b");
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.moveTo(-s * 0.042, -s * 0.02);
      ctx.lineTo(s * 0.042, -s * 0.02);
      ctx.quadraticCurveTo(toeX + s * 0.058, -s * 0.004, toeX + s * 0.062 * darkShade, s * 0.032);
      ctx.lineTo(-s * 0.044, s * 0.042);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Articulated lame ridge lines on sabaton
      ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
      ctx.lineWidth = Math.max(0.6, s * 0.01);
      ctx.beginPath();
      ctx.moveTo(-s * 0.015 + toeX * 0.2, -s * 0.012);
      ctx.lineTo(-s * 0.01 + toeX * 0.2, s * 0.036);
      ctx.moveTo(s * 0.015 + toeX * 0.45, -s * 0.008);
      ctx.lineTo(s * 0.02 + toeX * 0.45, s * 0.034);
      ctx.stroke();

      // Subtle vertical specular glint along shin greave
      if (!isRear) {
        ctx.strokeStyle = "rgba(241, 245, 249, 0.55)";
        ctx.lineWidth = Math.max(0.7, s * 0.012);
        ctx.beginPath();
        ctx.moveTo(facingX * s * 0.016, -s * 0.11);
        ctx.lineTo(facingX * s * 0.012, -s * 0.018);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawMedievalShield(sx, sy, s, tilt, isSide) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(tilt || 0);
      var w = isSide ? s * 0.16 : s * 0.2;
      var h = s * 0.3;

      ctx.beginPath();
      ctx.moveTo(-w * 0.5, -h * 0.45);
      ctx.quadraticCurveTo(0, -h * 0.52, w * 0.5, -h * 0.45);
      ctx.lineTo(w * 0.46, h * 0.06);
      ctx.quadraticCurveTo(w * 0.3, h * 0.38, 0, h * 0.54);
      ctx.quadraticCurveTo(-w * 0.3, h * 0.38, -w * 0.46, h * 0.06);
      ctx.closePath();

      // Midnight-iron painted steel heater shield
      var shGrad = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
      shGrad.addColorStop(0, "#1e3a5f");
      shGrad.addColorStop(0.55, "#15263d");
      shGrad.addColorStop(1, "#0b1220");
      ctx.fillStyle = shGrad;
      ctx.fill();

      // Forged riveted steel border rim
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = Math.max(1.2, s * 0.022);
      ctx.stroke();
      ctx.strokeStyle = "rgba(9, 13, 20, 0.8)";
      ctx.lineWidth = Math.max(0.7, s * 0.012);
      ctx.stroke();

      // Weathered antique-gold heraldic cross
      var gGrad = ctx.createLinearGradient(-w * 0.28, -h * 0.26, w * 0.28, h * 0.28);
      gGrad.addColorStop(0, "#f3d58d");
      gGrad.addColorStop(0.55, "#c2923c");
      gGrad.addColorStop(1, "#7c5618");
      ctx.fillStyle = gGrad;
      ctx.fillRect(-w * 0.075, -h * 0.34, w * 0.15, h * 0.68);
      ctx.fillRect(-w * 0.28, -h * 0.12, w * 0.56, h * 0.13);

      // Steel center boss & subtle warm rim reflection
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(0, -h * 0.055, Math.max(1.5, s * 0.02), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(251, 191, 36, 0.14)";
      ctx.beginPath();
      ctx.ellipse(-w * 0.16, -h * 0.26, w * 0.16, h * 0.08, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawMedievalSword(hx, hy, s, angle) {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(angle);
      var edge = Math.max(0.7, s * 0.012);

      // Dark leather scabbard hanging diagonally behind hip
      var scGrad = ctx.createLinearGradient(-s * 0.022, 0, s * 0.022, s * 0.28);
      scGrad.addColorStop(0, "#3b2314");
      scGrad.addColorStop(1, "#1c110b");
      ctx.fillStyle = scGrad;
      ctx.strokeStyle = "rgba(9, 13, 20, 0.78)";
      ctx.lineWidth = edge;
      roundedRectPath(ctx, -s * 0.02, 0, s * 0.04, s * 0.32, s * 0.015);
      ctx.fill();
      ctx.stroke();

      // Aged bronze scabbard chape & collar
      ctx.fillStyle = "#b08434";
      ctx.fillRect(-s * 0.022, s * 0.01, s * 0.044, s * 0.032);
      ctx.fillRect(-s * 0.018, s * 0.27, s * 0.036, s * 0.042);

      // Forged iron crossguard
      ctx.fillStyle = "#64748b";
      ctx.strokeStyle = "#0f172a";
      ctx.fillRect(-s * 0.075, -s * 0.018, s * 0.15, s * 0.028);
      ctx.strokeRect(-s * 0.075, -s * 0.018, s * 0.15, s * 0.028);

      // Dark wire-wrapped grip & antique bronze wheel pommel
      ctx.fillStyle = "#291811";
      ctx.fillRect(-s * 0.016, -s * 0.105, s * 0.032, s * 0.09);
      ctx.fillStyle = "#d4a24c";
      ctx.strokeStyle = "#5c3d0d";
      ctx.beginPath();
      ctx.arc(0, -s * 0.118, Math.max(2, s * 0.028), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function drawHorsehairCrest(px, py, s, time, isStraining, sweepDir) {
      ctx.save();
      ctx.translate(px, py);
      var flutter = Math.sin(time * (isStraining ? 22 : 5.4)) * s * 0.018;
      var dx = sweepDir;

      // Dark oxblood-to-burgundy horsehair crest plume
      var pGrad = ctx.createLinearGradient(0, 0, dx * s * 0.22, -s * 0.12);
      pGrad.addColorStop(0, "#7f1d1d");
      pGrad.addColorStop(0.55, "#450a0a");
      pGrad.addColorStop(1, "#260707");
      ctx.fillStyle = pGrad;
      ctx.strokeStyle = "rgba(15, 23, 42, 0.72)";
      ctx.lineWidth = Math.max(0.7, s * 0.012);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(dx * s * 0.05, -s * 0.12 + flutter * 0.4, dx * s * 0.19, -s * 0.08 + flutter);
      ctx.quadraticCurveTo(dx * s * 0.25, s * 0.01 + flutter, dx * s * 0.16, s * 0.13 + flutter * 0.8);
      ctx.quadraticCurveTo(dx * s * 0.08, s * 0.04, dx * s * 0.02, -s * 0.01);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Fine silk strand highlight
      ctx.strokeStyle = "rgba(220, 110, 110, 0.34)";
      ctx.lineWidth = Math.max(0.6, s * 0.01);
      ctx.beginPath();
      ctx.moveTo(dx * s * 0.02, -s * 0.02);
      ctx.quadraticCurveTo(dx * s * 0.11, -s * 0.08 + flutter * 0.4, dx * s * 0.18, -s * 0.01 + flutter);
      ctx.stroke();

      // Antique bronze crest socket
      ctx.fillStyle = "#c2923c";
      ctx.strokeStyle = "#4a320b";
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(1.8, s * 0.024), Math.max(1.4, s * 0.018), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function drawKnight(x, y, s, dir, time, pose) {
      var cx = x + s * 0.5;
      var cy = y + s * 0.5;
      var isStraining = pose.strainProgress > 0;
      var isPushing = pose.isPushing;
      var stride = pose.stride;
      var moveArc = pose.moving ? pose.moveArc : 0;
      var isBack = dir === "up";
      var isFront = dir === "down";
      var isSide = dir === "left" || dir === "right";
      var mirror = dir === "left" ? -1 : 1;
      var edge = Math.max(0.85, s * 0.015);

      var breathe = (isStraining || pose.moving) ? 0 : Math.sin(time * 3.1) * s * 0.01;
      // Grounded weighted stride transfer (no bouncy cartoon hop!)
      var stepSink = (isPushing || isStraining) ? moveArc * s * 0.018 : -moveArc * s * 0.028;
      var pushLean = isStraining ? s * 0.045 : (isPushing ? s * 0.048 * moveArc : 0);
      var shakeX = isStraining ? Math.sin(time * 46) * s * 0.012 * pose.strainProgress : 0;

      // Warm torch/lantern light cone aligned with facing direction
      var coneAngle = 0;
      if (dir === "up") coneAngle = -Math.PI / 2;
      else if (dir === "down") coneAngle = Math.PI / 2;
      else if (dir === "left") coneAngle = Math.PI;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(coneAngle);
      var coneGrad = ctx.createRadialGradient(s * 0.08, 0, s * 0.04, s * 0.44, 0, s * 1.18);
      coneGrad.addColorStop(0, "rgba(251, 191, 36, 0.28)");
      coneGrad.addColorStop(0.45, "rgba(217, 119, 6, 0.1)");
      coneGrad.addColorStop(1, "rgba(217, 119, 6, 0)");
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, s * 1.24, -0.54, 0.54);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Grounded elliptical contact shadow beneath sabatons
      ctx.fillStyle = "rgba(0, 0, 0, 0.56)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + s * 0.365, s * (0.28 - moveArc * 0.025), s * 0.095, 0, 0, Math.PI * 2);
      ctx.fill();

      // === UPRIGHT 3/4 REALISTIC MEDIEVAL KNIGHT ===
      ctx.save();
      ctx.translate(cx + shakeX, cy + breathe + stepSink);
      if (isSide) {
        ctx.scale(mirror, 1);
        ctx.translate(pushLean * 0.55, 0);
        if (isPushing || isStraining) {
          ctx.rotate(0.14 * (isStraining ? pose.strainProgress : moveArc));
        }
      } else if (isFront) {
        ctx.translate(0, pushLean * 0.35);
      } else if (isBack) {
        ctx.translate(0, -pushLean * 0.35);
      }

      var cloakWave = Math.sin(time * 4.8) * s * 0.026 + (pose.moving ? stride * s * 0.026 : 0);

      // === 1. DEEP OXBLOOD WOOL CLOAK (behind shoulders on front/side) ===
      if (!isBack) {
        var cGrad = ctx.createLinearGradient(-s * 0.22, -s * 0.18, s * 0.18, s * 0.34);
        cGrad.addColorStop(0, "#7f1d1d");
        cGrad.addColorStop(0.55, "#450a0a");
        cGrad.addColorStop(1, "#260707");
        ctx.fillStyle = cGrad;
        ctx.strokeStyle = "rgba(9, 13, 20, 0.78)";
        ctx.lineWidth = edge;
        ctx.beginPath();
        if (isSide) {
          ctx.moveTo(-s * 0.07, -s * 0.15);
          ctx.quadraticCurveTo(-s * 0.24, s * 0.06 + cloakWave * 0.4, -s * 0.31 - moveArc * s * 0.04, s * 0.31 + cloakWave);
          ctx.quadraticCurveTo(-s * 0.16, s * 0.34 + cloakWave * 0.5, -s * 0.05, s * 0.26);
        } else {
          ctx.moveTo(-s * 0.2, -s * 0.14);
          ctx.quadraticCurveTo(-s * 0.27, s * 0.09, -s * 0.24 + cloakWave * 0.5, s * 0.31);
          ctx.quadraticCurveTo(cloakWave * 0.3, s * 0.34, s * 0.24 + cloakWave * 0.5, s * 0.31);
          ctx.quadraticCurveTo(s * 0.27, s * 0.09, s * 0.2, -s * 0.14);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Aged bronze cloak hem accent
        ctx.strokeStyle = "rgba(184, 137, 53, 0.65)";
        ctx.lineWidth = Math.max(0.9, s * 0.015);
        ctx.beginPath();
        if (isSide) {
          ctx.moveTo(-s * 0.3 - moveArc * s * 0.04, s * 0.3 + cloakWave);
          ctx.quadraticCurveTo(-s * 0.16, s * 0.33 + cloakWave * 0.5, -s * 0.06, s * 0.25);
        } else {
          ctx.moveTo(-s * 0.23 + cloakWave * 0.5, s * 0.3);
          ctx.quadraticCurveTo(cloakWave * 0.3, s * 0.33, s * 0.23 + cloakWave * 0.5, s * 0.3);
        }
        ctx.stroke();
      }

      // === 2. LONG SWORD SCABBARD AT HIP (rear layer on front/side) ===
      if (!isBack) {
        drawMedievalSword(isSide ? -s * 0.08 : s * 0.16, s * 0.05, s, isSide ? 0.52 : -0.32);
      }

      // === 3. ARTICULATED STEEL GREAVES & SABATONS ===
      if (isSide) {
        var rearX = isStraining ? -s * 0.13 : (isPushing ? -s * 0.1 : -stride * s * 0.1 - s * 0.04);
        var frontX = isStraining ? s * 0.075 : (isPushing ? s * 0.065 : stride * s * 0.1 + s * 0.035);
        drawSteelGreaveBoot(rearX, s * 0.315, s, 1, true);
        drawSteelGreaveBoot(frontX, s * 0.335, s, 1, false);
      } else {
        var lBootY = s * 0.325 + (isStraining ? -s * 0.015 : stride * s * 0.055);
        var rBootY = s * 0.325 + (isStraining ? s * 0.015 : -stride * s * 0.055);
        drawSteelGreaveBoot(-s * 0.095, lBootY, s, -0.35, false);
        drawSteelGreaveBoot(s * 0.095, rBootY, s, 0.35, false);
      }

      // === 4. REAR ARM (when bracing forward in side view) ===
      if (isSide && (isPushing || isStraining)) {
        var reachB = s * (isStraining ? 0.21 : 0.18);
        ctx.fillStyle = "#475569";
        ctx.strokeStyle = "rgba(9, 13, 20, 0.8)";
        ctx.lineWidth = edge;
        roundedRectPath(ctx, s * 0.03, -s * 0.11, reachB, s * 0.072, s * 0.03);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#94a3b8";
        ctx.beginPath();
        ctx.arc(s * 0.04 + reachB, -s * 0.075, s * 0.042, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // === 5. CHAINMAIL HAUBERK SKIRT & STEEL TASSETS ===
      var skirtW = isSide ? s * 0.22 : s * 0.3;
      var mailGrad = ctx.createLinearGradient(-skirtW / 2, s * 0.08, skirtW / 2, s * 0.21);
      mailGrad.addColorStop(0, "#1e293b");
      mailGrad.addColorStop(0.5, "#475569");
      mailGrad.addColorStop(1, "#0f172a");
      ctx.fillStyle = mailGrad;
      ctx.strokeStyle = "rgba(9, 13, 20, 0.8)";
      ctx.lineWidth = edge;
      roundedRectPath(ctx, -skirtW / 2, s * 0.08, skirtW, s * 0.125, s * 0.025);
      ctx.fill();
      ctx.stroke();

      // Subtle chainmail crosshatch texture
      ctx.strokeStyle = "rgba(203, 213, 225, 0.22)";
      ctx.lineWidth = Math.max(0.5, s * 0.008);
      for (var mxi = -3; mxi <= 3; mxi++) {
        var mx = mxi * (skirtW / 7);
        ctx.beginPath();
        ctx.moveTo(mx, s * 0.095);
        ctx.lineTo(mx + s * 0.015, s * 0.195);
        ctx.stroke();
      }

      // Sculpted steel hip tassets (front/side)
      if (!isBack) {
        var tSides = isSide ? [0.15] : [-1, 1];
        for (var ti = 0; ti < tSides.length; ti++) {
          var ts = tSides[ti];
          var tx = isSide ? -s * 0.01 : ts * s * 0.095;
          var tGrad = ctx.createLinearGradient(tx - s * 0.05, s * 0.06, tx + s * 0.05, s * 0.17);
          tGrad.addColorStop(0, "#cbd5e1");
          tGrad.addColorStop(0.55, "#64748b");
          tGrad.addColorStop(1, "#1e293b");
          ctx.fillStyle = tGrad;
          ctx.strokeStyle = "rgba(9, 13, 20, 0.78)";
          ctx.lineWidth = edge;
          roundedRectPath(ctx, tx - s * 0.058, s * 0.055, s * 0.116, s * 0.11, s * 0.02);
          ctx.fill();
          ctx.stroke();
          // Tasset articulation lame line
          ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
          ctx.beginPath();
          ctx.moveTo(tx - s * 0.05, s * 0.105);
          ctx.lineTo(tx + s * 0.05, s * 0.105);
          ctx.stroke();
        }
      }

      // === 6. BROAD FLUTED GOTHIC STEEL BREASTPLATE (cuirass) ===
      var torsoW = isSide ? s * 0.25 : s * 0.36;
      var torsoTopY = -s * 0.165;
      var torsoBotY = s * 0.075;
      var waistHalf = isSide ? s * 0.098 : s * 0.135;

      var cuirassGrad = ctx.createLinearGradient(-torsoW / 2, torsoTopY, torsoW / 2, torsoBotY);
      cuirassGrad.addColorStop(0, "#e2e8f0");
      cuirassGrad.addColorStop(0.32, "#94a3b8");
      cuirassGrad.addColorStop(0.68, "#475569");
      cuirassGrad.addColorStop(1, "#1e293b");
      ctx.fillStyle = cuirassGrad;
      ctx.strokeStyle = "rgba(9, 13, 20, 0.82)";
      ctx.lineWidth = edge;
      ctx.beginPath();
      ctx.moveTo(-torsoW * 0.5, torsoTopY + s * 0.02);
      ctx.quadraticCurveTo(0, torsoTopY - s * 0.025, torsoW * 0.5, torsoTopY + s * 0.02);
      ctx.lineTo(waistHalf, torsoBotY);
      ctx.lineTo(-waistHalf, torsoBotY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Center steel keel ridge & warm torch bounce highlight
      if (!isBack) {
        var ridgeX = isSide ? s * 0.048 : 0;
        ctx.strokeStyle = "rgba(248, 250, 252, 0.58)";
        ctx.lineWidth = Math.max(0.8, s * 0.014);
        ctx.beginPath();
        ctx.moveTo(ridgeX, torsoTopY + s * 0.015);
        ctx.lineTo(ridgeX, torsoBotY - s * 0.02);
        ctx.stroke();

        // Narrow antique-gold breastplate trim collar
        ctx.strokeStyle = "#d4a24c";
        ctx.lineWidth = Math.max(0.9, s * 0.016);
        ctx.beginPath();
        ctx.moveTo(-torsoW * 0.36, torsoTopY + s * 0.015);
        ctx.quadraticCurveTo(ridgeX, torsoTopY + s * 0.075, torsoW * 0.36, torsoTopY + s * 0.015);
        ctx.stroke();

        // Subtle warm torchlight rim glint on flank
        ctx.strokeStyle = "rgba(251, 191, 36, 0.24)";
        ctx.lineWidth = Math.max(0.8, s * 0.014);
        ctx.beginPath();
        ctx.moveTo(torsoW * 0.44, torsoTopY + s * 0.035);
        ctx.lineTo(waistHalf - s * 0.01, torsoBotY - s * 0.015);
        ctx.stroke();

        // Deep leather waist belt & aged bronze buckle
        ctx.fillStyle = "#291811";
        ctx.fillRect(-waistHalf, torsoBotY - s * 0.028, waistHalf * 2, s * 0.045);
        ctx.fillStyle = "#c2923c";
        ctx.strokeStyle = "#4a320b";
        ctx.lineWidth = Math.max(0.7, s * 0.01);
        ctx.fillRect(ridgeX - s * 0.026, torsoBotY - s * 0.034, s * 0.052, s * 0.056);
        ctx.strokeRect(ridgeX - s * 0.026, torsoBotY - s * 0.034, s * 0.052, s * 0.056);
      }

      // === 7. HEAVY DRAPED BURGUNDY CLOAK ACROSS BACK (when facing UP) ===
      if (isBack) {
        var bcGrad = ctx.createLinearGradient(-s * 0.22, -s * 0.16, s * 0.22, s * 0.32);
        bcGrad.addColorStop(0, "#7f1d1d");
        bcGrad.addColorStop(0.5, "#450a0a");
        bcGrad.addColorStop(1, "#260707");
        ctx.fillStyle = bcGrad;
        ctx.strokeStyle = "rgba(9, 13, 20, 0.82)";
        ctx.lineWidth = edge;
        ctx.beginPath();
        ctx.moveTo(-s * 0.2, -s * 0.155);
        ctx.quadraticCurveTo(-s * 0.27, s * 0.08, -s * 0.24 + cloakWave * 0.55, s * 0.295 + (isStraining ? -s * 0.03 : 0));
        ctx.quadraticCurveTo(cloakWave * 0.4, s * 0.34 + (isStraining ? -s * 0.04 : 0), s * 0.24 + cloakWave * 0.55, s * 0.295 + (isStraining ? -s * 0.03 : 0));
        ctx.quadraticCurveTo(s * 0.27, s * 0.08, s * 0.2, -s * 0.155);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Realistic vertical wool drapery fold shading
        ctx.strokeStyle = "rgba(18, 4, 4, 0.6)";
        ctx.lineWidth = Math.max(0.8, s * 0.016);
        ctx.beginPath();
        ctx.moveTo(-s * 0.09, -s * 0.1);
        ctx.quadraticCurveTo(-s * 0.12, s * 0.1, -s * 0.11 + cloakWave * 0.25, s * 0.3);
        ctx.moveTo(s * 0.09, -s * 0.1);
        ctx.quadraticCurveTo(s * 0.12, s * 0.1, s * 0.11 + cloakWave * 0.25, s * 0.3);
        ctx.stroke();
        ctx.strokeStyle = "rgba(220, 90, 90, 0.16)";
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.12);
        ctx.quadraticCurveTo(cloakWave * 0.2, s * 0.08, cloakWave * 0.35, s * 0.3);
        ctx.stroke();

        // Aged gold cloak hem trim & subtle woven cross
        ctx.strokeStyle = "rgba(184, 137, 53, 0.72)";
        ctx.lineWidth = Math.max(0.9, s * 0.016);
        ctx.beginPath();
        ctx.moveTo(-s * 0.22 + cloakWave * 0.55, s * 0.285 + (isStraining ? -s * 0.03 : 0));
        ctx.quadraticCurveTo(cloakWave * 0.4, s * 0.325 + (isStraining ? -s * 0.04 : 0), s * 0.22 + cloakWave * 0.55, s * 0.285 + (isStraining ? -s * 0.03 : 0));
        ctx.stroke();

        ctx.fillStyle = "rgba(212, 162, 76, 0.72)";
        ctx.fillRect(-s * 0.018, -s * 0.02, s * 0.036, s * 0.14);
        ctx.fillRect(-s * 0.058, s * 0.022, s * 0.116, s * 0.032);
      }

      // === 8. LAYERED PAULDRONS, VAMBRACES & STEEL GAUNTLETS ===
      var pSides = isSide ? [1] : [-1, 1];
      for (var psi = 0; psi < pSides.length; psi++) {
        var side = pSides[psi];
        var px = isSide ? -s * 0.02 : side * s * 0.205;
        var py = -s * 0.115;
        var armSwing = (isPushing || isStraining) ? 0 : (isSide ? stride * s * 0.042 : side * stride * s * 0.036);

        // Articulated vambrace + steel gauntlet
        ctx.save();
        ctx.fillStyle = "#64748b";
        ctx.strokeStyle = "rgba(9, 13, 20, 0.82)";
        ctx.lineWidth = edge;
        if (isSide && (isPushing || isStraining)) {
          var reachF = s * (isStraining ? 0.24 : 0.2);
          var aGrad = ctx.createLinearGradient(px, py + s * 0.01, px, py + s * 0.09);
          aGrad.addColorStop(0, "#cbd5e1");
          aGrad.addColorStop(1, "#334155");
          ctx.fillStyle = aGrad;
          roundedRectPath(ctx, px + s * 0.02, py + s * 0.015, reachF, s * 0.075, s * 0.03);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#e2e8f0";
          ctx.beginPath();
          ctx.arc(px + s * 0.038 + reachF, py + s * 0.052, s * 0.044, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          var vGrad = ctx.createLinearGradient(px - s * 0.04, py + s * 0.04, px + s * 0.04, py + s * 0.18);
          vGrad.addColorStop(0, "#94a3b8");
          vGrad.addColorStop(1, "#1e293b");
          ctx.fillStyle = vGrad;
          roundedRectPath(ctx, px - s * 0.042, py + s * 0.035 + armSwing, s * 0.084, s * 0.155, s * 0.032);
          ctx.fill();
          ctx.stroke();
          // Articulated knuckle gauntlet
          ctx.fillStyle = "#cbd5e1";
          ctx.beginPath();
          ctx.arc(px, py + s * 0.19 + armSwing, s * 0.043, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();

        // Sculpted layered steel pauldron
        var pdGrad = ctx.createRadialGradient(px - s * 0.02, py - s * 0.025, s * 0.01, px, py + s * 0.01, s * 0.11);
        pdGrad.addColorStop(0, "#e2e8f0");
        pdGrad.addColorStop(0.5, "#64748b");
        pdGrad.addColorStop(1, "#1e293b");
        ctx.fillStyle = pdGrad;
        ctx.strokeStyle = "rgba(9, 13, 20, 0.84)";
        ctx.lineWidth = edge;
        ctx.beginPath();
        ctx.ellipse(px, py + s * 0.01, s * 0.09, s * 0.072, side * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Articulation seam & antique bronze rivet
        ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
        ctx.lineWidth = Math.max(0.6, s * 0.01);
        ctx.beginPath();
        ctx.arc(px, py + s * 0.01, s * 0.062, Math.PI * 0.18, Math.PI * 0.82);
        ctx.stroke();
        ctx.fillStyle = "#d4a24c";
        ctx.beginPath();
        ctx.arc(px + side * s * 0.02, py, Math.max(1.1, s * 0.014), 0, Math.PI * 2);
        ctx.fill();
      }

      // Sword scabbard peeking cleanly behind cloak on UP view
      if (isBack) {
        drawMedievalSword(s * 0.17, s * 0.06, s, -0.35);
      }

      // Medieval steel-rimmed heater shield on flank (tucked while bracing to push)
      if (!isPushing && !isStraining) {
        if (isSide) {
          drawMedievalShield(s * 0.045, s * 0.035 + stride * s * 0.02, s, -0.1, true);
        } else if (isFront) {
          drawMedievalShield(-s * 0.215, s * 0.04 - stride * s * 0.02, s, -0.16, false);
        } else if (isBack) {
          drawMedievalShield(-s * 0.21, s * 0.03 + stride * s * 0.02, s, 0.14, false);
        }
      }

      // === 9. PROPORTIONATE FORGED-STEEL ARMET HELMET (closed visor) ===
      var headY = -s * 0.255;
      var headR = s * 0.145;
      var headSway = pose.moving ? -stride * 0.03 : Math.sin(time * 2.0) * 0.016;

      ctx.save();
      ctx.translate(0, headY);
      ctx.rotate(headSway);

      // Steel gorget collar beneath helmet
      ctx.fillStyle = "#334155";
      ctx.strokeStyle = "rgba(9, 13, 20, 0.8)";
      ctx.lineWidth = edge;
      roundedRectPath(ctx, -headR * 0.88, headR * 0.56, headR * 1.76, headR * 0.45, headR * 0.16);
      ctx.fill();
      ctx.stroke();

      // Dark-burgundy horsehair crest plume
      var plumeDir = isSide ? -1 : (isBack ? 0.35 : -0.65);
      drawHorsehairCrest(isSide ? -headR * 0.25 : 0, -headR * 0.92, s, time, isStraining, plumeDir);

      // Sculpted steel helmet skull dome
      var domeGrad = ctx.createRadialGradient(-headR * 0.25, -headR * 0.36, headR * 0.08, 0, 0, headR * 1.18);
      domeGrad.addColorStop(0, "#f1f5f9");
      domeGrad.addColorStop(0.38, "#94a3b8");
      domeGrad.addColorStop(0.75, "#475569");
      domeGrad.addColorStop(1, "#0f172a");
      ctx.fillStyle = domeGrad;
      ctx.strokeStyle = "rgba(9, 13, 20, 0.84)";
      ctx.lineWidth = edge;
      ctx.beginPath();
      ctx.ellipse(0, 0, headR * (isSide ? 1.02 : 0.92), headR * 1.04, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isBack) {
        // Raised forged sagittal ridge & rear bevor hinge
        ctx.strokeStyle = "rgba(226, 232, 240, 0.55)";
        ctx.lineWidth = Math.max(0.9, s * 0.016);
        ctx.beginPath();
        ctx.moveTo(0, -headR * 0.96);
        ctx.lineTo(0, headR * 0.6);
        ctx.stroke();
        ctx.strokeStyle = "#b08434";
        ctx.lineWidth = Math.max(0.9, s * 0.015);
        ctx.beginPath();
        ctx.arc(0, headR * 0.22, headR * 0.86, Math.PI * 0.16, Math.PI * 0.84);
        ctx.stroke();
      } else if (isSide) {
        // Pointed hinged armet visor profile jutting forward
        var vGrad = ctx.createLinearGradient(-headR * 0.1, -headR * 0.3, headR * 1.25, headR * 0.4);
        vGrad.addColorStop(0, "#cbd5e1");
        vGrad.addColorStop(0.45, "#64748b");
        vGrad.addColorStop(1, "#1e293b");
        ctx.fillStyle = vGrad;
        ctx.beginPath();
        ctx.moveTo(headR * 0.05, -headR * 0.38);
        ctx.lineTo(headR * 1.22, -headR * 0.02);
        ctx.lineTo(headR * 0.94, headR * 0.56);
        ctx.lineTo(-headR * 0.05, headR * 0.62);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Dark narrow ocular eye slit + warm amber reflection
        ctx.fillStyle = "#090d14";
        ctx.beginPath();
        ctx.moveTo(headR * 0.25, -headR * 0.18);
        ctx.lineTo(headR * 1.06, -headR * 0.05);
        ctx.lineTo(headR * 1.0, headR * 0.08);
        ctx.lineTo(headR * 0.22, -headR * 0.03);
        ctx.closePath();
        ctx.fill();

        if (isStraining) {
          ctx.fillStyle = "rgba(251, 146, 60, 0.72)";
          ctx.fillRect(headR * 0.54, -headR * 0.08, headR * 0.26, headR * 0.06);
        }

        // Antique bronze visor pivot rivet & ridge glint
        ctx.fillStyle = "#d4a24c";
        ctx.beginPath();
        ctx.arc(headR * 0.05, headR * 0.16, Math.max(1.2, s * 0.016), 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(248, 250, 252, 0.65)";
        ctx.lineWidth = Math.max(0.8, s * 0.013);
        ctx.beginPath();
        ctx.moveTo(headR * 0.18, -headR * 0.32);
        ctx.lineTo(headR * 1.14, -headR * 0.03);
        ctx.stroke();
      } else {
        // Front 3/4 pointed armet faceplate with vertical keel
        var vfGrad = ctx.createLinearGradient(-headR * 0.75, -headR * 0.2, headR * 0.75, headR * 0.5);
        vfGrad.addColorStop(0, "#cbd5e1");
        vfGrad.addColorStop(0.5, "#64748b");
        vfGrad.addColorStop(1, "#1e293b");
        ctx.fillStyle = vfGrad;
        ctx.beginPath();
        ctx.moveTo(-headR * 0.8, -headR * 0.28);
        ctx.lineTo(headR * 0.8, -headR * 0.28);
        ctx.lineTo(headR * 0.66, headR * 0.58);
        ctx.lineTo(0, headR * 0.8);
        ctx.lineTo(-headR * 0.66, headR * 0.58);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Twin narrow dark ocular eye slits
        ctx.fillStyle = "#090d14";
        ctx.beginPath();
        ctx.moveTo(-headR * 0.64, -headR * 0.12);
        ctx.lineTo(-headR * 0.08, -headR * 0.06);
        ctx.lineTo(-headR * 0.1, headR * 0.08);
        ctx.lineTo(-headR * 0.6, headR * 0.01);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(headR * 0.64, -headR * 0.12);
        ctx.lineTo(headR * 0.08, -headR * 0.06);
        ctx.lineTo(headR * 0.1, headR * 0.08);
        ctx.lineTo(headR * 0.6, headR * 0.01);
        ctx.closePath();
        ctx.fill();

        // Breathing slit notches on chin bevor
        ctx.fillStyle = "rgba(9, 13, 20, 0.78)";
        for (var bvi = -2; bvi <= 2; bvi++) {
          if (bvi === 0) continue;
          ctx.fillRect(bvi * headR * 0.18 - headR * 0.025, headR * 0.28, headR * 0.05, headR * 0.18);
        }

        // Specular center ridge & bronze brow line
        ctx.strokeStyle = "rgba(248, 250, 252, 0.6)";
        ctx.lineWidth = Math.max(0.8, s * 0.014);
        ctx.beginPath();
        ctx.moveTo(0, -headR * 0.92);
        ctx.lineTo(0, headR * 0.74);
        ctx.stroke();

        ctx.strokeStyle = "rgba(212, 162, 76, 0.85)";
        ctx.lineWidth = Math.max(0.8, s * 0.014);
        ctx.beginPath();
        ctx.moveTo(-headR * 0.78, -headR * 0.27);
        ctx.lineTo(headR * 0.78, -headR * 0.27);
        ctx.stroke();
      }

      // Subtle warm torch bounce along top dome edge
      ctx.strokeStyle = "rgba(251, 191, 36, 0.28)";
      ctx.lineWidth = Math.max(0.7, s * 0.012);
      ctx.beginPath();
      ctx.arc(0, -headR * 0.04, headR * 0.84, -Math.PI * 0.78, -Math.PI * 0.28);
      ctx.stroke();

      ctx.restore(); // end helmet
      ctx.restore(); // end upright knight

      // Subtle effort feedback: fine droplets & dark-slate bronze "Uff!" badge while straining
      if (isStraining) {
        ctx.save();
        ctx.globalAlpha = clamp(pose.strainProgress * 1.15, 0, 1);
        var dropTravel = s * (0.24 + pose.strainPhase * 0.22);
        var dropAngles = [-2.4, -0.78, -1.56];
        ctx.fillStyle = "rgba(186, 230, 253, 0.9)";
        ctx.strokeStyle = "rgba(14, 116, 144, 0.75)";
        ctx.lineWidth = 0.9;
        for (var di = 0; di < dropAngles.length; di++) {
          var da = dropAngles[di];
          var dDist = dropTravel * (0.85 + di * 0.14);
          var dx = cx + Math.cos(da) * dDist;
          var dy = cy - s * 0.22 + Math.sin(da) * dDist;
          ctx.beginPath();
          ctx.arc(dx, dy, Math.max(1.8, s * 0.035 * (1 - pose.strainPhase * 0.35)), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        var bubbleText = "Uff!";
        var fontSize = clamp(Math.round(s * 0.24), 11, 14);
        ctx.font = "700 " + fontSize + "px 'Segoe UI', system-ui, sans-serif";
        var tw = ctx.measureText(bubbleText).width;
        var bw = tw + 14;
        var bh = fontSize + 7;
        var bx = clamp(cx - bw / 2, 6, layout.width - bw - 6);
        var by = clamp(cy - s * 0.66 - pose.strainPhase * s * 0.08, 6, layout.height - bh - 6);

        roundedRectPath(ctx, bx, by, bw, bh, 6);
        ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
        ctx.fill();
        ctx.strokeStyle = "#b08434";
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = "#f3d58d";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(bubbleText, bx + bw / 2, by + bh / 2 + 0.5);
        ctx.restore();
      }
    }

    function drawLiberationOverlay(lib, nowMs) {
      var elapsed = nowMs - lib.start;
      if (elapsed < 0 || elapsed >= lib.duration) return;
      var t = elapsed / lib.duration;

      var s = layout.tileSize;
      var startX = layout.offsetX + (lib.fromC + 0.5) * s;
      var startY = layout.offsetY + (lib.fromR + 0.5) * s;

      var targetSize = clamp(Math.min(layout.width, layout.height) * 0.36, 108, 196);
      var targetX = clamp(layout.width * 0.5, targetSize * 0.65, layout.width - targetSize * 0.65);
      var targetY = clamp(layout.height * 0.46, targetSize * 0.65, layout.height - targetSize * 0.85);

      var moveT = easeOutBack(clamp(t / 0.34, 0, 1));
      var floatOffset = Math.sin(t * Math.PI * 4) * 5 * (t > 0.28 ? 1 : 0);
      var cx = startX + (targetX - startX) * clamp(t / 0.3, 0, 1);
      var cy = startY + (targetY - startY) * clamp(t / 0.3, 0, 1) + floatOffset;

      var size = s * 0.85 + (targetSize - s * 0.85) * moveT;
      if (size < 16) size = 16;

      var fadeAlpha = 1;
      if (t > 0.76) fadeAlpha = clamp((1 - t) / 0.24, 0, 1);

      ctx.save();
      ctx.globalAlpha = fadeAlpha;

      var bgAlpha = 0.42 * (t < 0.2 ? t / 0.2 : 1) * fadeAlpha;
      ctx.fillStyle = "rgba(6, 18, 16, " + bgAlpha.toFixed(3) + ")";
      ctx.fillRect(0, 0, layout.width, layout.height);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * Math.PI * 1.4);
      var rayCount = 12;
      for (var ri = 0; ri < rayCount; ri++) {
        ctx.rotate((Math.PI * 2) / rayCount);
        var rayGrad = ctx.createLinearGradient(0, 0, size * 1.05, 0);
        rayGrad.addColorStop(0, "rgba(253, 230, 138, 0.55)");
        rayGrad.addColorStop(0.55, "rgba(52, 211, 153, 0.22)");
        rayGrad.addColorStop(1, "rgba(52, 211, 153, 0)");
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(size * 1.05, -size * 0.14);
        ctx.lineTo(size * 1.05, size * 0.14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      var px = cx - size / 2;
      var py = cy - size / 2;
      var pr = Math.max(12, size * 0.16);

      ctx.save();
      ctx.shadowColor = "rgba(52, 211, 153, 0.8)";
      ctx.shadowBlur = 28;
      roundedRectPath(ctx, px - 5, py - 5, size + 10, size + 10, pr + 4);
      var ringGrad = ctx.createLinearGradient(px, py, px + size, py + size);
      ringGrad.addColorStop(0, "#fde68a");
      ringGrad.addColorStop(0.5, "#6ee7b7");
      ringGrad.addColorStop(1, "#f59e0b");
      ctx.fillStyle = ringGrad;
      ctx.fill();
      ctx.restore();

      var img = getLoadedImage(lib.photo);
      ctx.save();
      roundedRectPath(ctx, px, py, size, size, pr);
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.clip();
      if (img) drawCoverImage(img, px, py, size, size, lib.photo.focalX, lib.photo.focalY);
      ctx.restore();

      var bannerText = "UWOLNIONO!";
      var fontSize = clamp(Math.round(targetSize * 0.14), 13, 22);
      ctx.font = "800 " + fontSize + "px 'Segoe UI', system-ui, sans-serif";
      var tw = ctx.measureText(bannerText).width;
      var bw = tw + 30;
      var bh = fontSize + 14;
      var bx = cx - bw / 2;
      var by = cy + size / 2 + 12;

      roundedRectPath(ctx, bx, by, bw, bh, bh / 2);
      var bGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
      bGrad.addColorStop(0, "#059669");
      bGrad.addColorStop(0.5, "#10b981");
      bGrad.addColorStop(1, "#d97706");
      ctx.fillStyle = bGrad;
      ctx.fill();
      ctx.strokeStyle = "#fef3c7";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(bannerText, cx, by + bh / 2 + 1);

      if (lib.promptEnterGate) {
        var subText = "Wejdź do bramy!";
        var subSize = clamp(Math.round(fontSize * 0.8), 12, 17);
        ctx.font = "700 " + subSize + "px 'Segoe UI', system-ui, sans-serif";
        var stw = ctx.measureText(subText).width;
        var sbw = stw + 22;
        var sbh = subSize + 10;
        var sbx = cx - sbw / 2;
        var sby = by + bh + 8;

        roundedRectPath(ctx, sbx, sby, sbw, sbh, sbh / 2);
        ctx.fillStyle = "rgba(6, 78, 59, 0.9)";
        ctx.fill();
        ctx.strokeStyle = "#6ee7b7";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = "#ecfdf5";
        ctx.fillText(subText, cx, sby + sbh / 2 + 0.5);
      }

      ctx.restore();
    }

    function drawComicSpeechPill(cx, cy, text, bg, border, textColor, fontSize, scale) {
      ctx.save();
      var sc = typeof scale === "number" ? scale : 1;
      ctx.font = "800 " + fontSize + "px 'Segoe UI', system-ui, sans-serif";
      var tw = ctx.measureText(text).width;
      var bw = tw + Math.max(14, fontSize * 1.1);
      var bh = fontSize + Math.max(9, fontSize * 0.6);
      var bx = clamp(cx - bw / 2, 8, layout.width - bw - 8);
      var by = clamp(cy - bh / 2, 8, layout.height - bh - 8);
      var midX = bx + bw / 2;
      var midY = by + bh / 2;
      if (sc !== 1) {
        ctx.translate(midX, midY);
        ctx.scale(sc, sc);
        ctx.translate(-midX, -midY);
      }

      ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      roundedRectPath(ctx, bx, by, bw, bh, bh / 2);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = textColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, midX, midY + 0.5);
      ctx.restore();
    }

    function drawComicPocketWatch(cx, cy, r, time) {
      ctx.save();
      var jiggle = Math.sin(time * 34) * 0.14;
      ctx.translate(cx, cy);
      ctx.rotate(jiggle);

      // Hanging chain loop & crown winder
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.beginPath();
      ctx.arc(0, -r * 1.16, r * 0.24, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#78350f";
      ctx.lineWidth = 1.5;
      roundedRectPath(ctx, -r * 0.16, -r * 1.12, r * 0.32, r * 0.24, r * 0.08);
      ctx.fill();
      ctx.stroke();

      // Golden outer case
      ctx.save();
      ctx.shadowColor = "rgba(251, 191, 36, 0.65)";
      ctx.shadowBlur = 14;
      var caseGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.05);
      caseGrad.addColorStop(0, "#fef08a");
      caseGrad.addColorStop(0.55, "#f59e0b");
      caseGrad.addColorStop(1, "#92400e");
      ctx.fillStyle = caseGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = "#78350f";
      ctx.lineWidth = Math.max(1.5, r * 0.08);
      ctx.stroke();

      // Ivory dial face
      var faceR = r * 0.8;
      var faceGrad = ctx.createRadialGradient(-faceR * 0.25, -faceR * 0.25, 1, 0, 0, faceR);
      faceGrad.addColorStop(0, "#fffbeb");
      faceGrad.addColorStop(1, "#fde68a");
      ctx.fillStyle = faceGrad;
      ctx.beginPath();
      ctx.arc(0, 0, faceR, 0, Math.PI * 2);
      ctx.fill();

      // Hour ticks
      ctx.strokeStyle = "#451a03";
      ctx.lineWidth = Math.max(1.2, r * 0.06);
      for (var ti = 0; ti < 12; ti++) {
        var ta = (ti * Math.PI) / 6;
        var inner = ti % 3 === 0 ? faceR * 0.62 : faceR * 0.74;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ta) * inner, Math.sin(ta) * inner);
        ctx.lineTo(Math.cos(ta) * faceR * 0.88, Math.sin(ta) * faceR * 0.88);
        ctx.stroke();
      }

      // Rapidly spinning hands
      var minAngle = time * 14 - Math.PI / 2;
      var hrAngle = time * 2.4 - Math.PI / 3;
      ctx.lineCap = "round";
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = Math.max(1.8, r * 0.09);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(minAngle) * faceR * 0.68, Math.sin(minAngle) * faceR * 0.68);
      ctx.stroke();

      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = Math.max(2, r * 0.11);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(hrAngle) * faceR * 0.44, Math.sin(hrAngle) * faceR * 0.44);
      ctx.stroke();

      ctx.fillStyle = "#b45309";
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, r * 0.1), 0, Math.PI * 2);
      ctx.fill();

      // Motion ticks around watch
      ctx.strokeStyle = "rgba(254, 240, 138, 0.85)";
      ctx.lineWidth = 2;
      for (var ai = -1; ai <= 1; ai += 2) {
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.28, ai > 0 ? -0.45 : Math.PI - 0.45, ai > 0 ? 0.45 : Math.PI + 0.45);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawComicStormCloud(cx, cy, w, time, t) {
      ctx.save();
      var drift = Math.sin(time * 2.5) * w * 0.04;
      ctx.translate(cx + drift, cy);
      var h = w * 0.48;

      // Animated falling raindrops
      ctx.strokeStyle = "rgba(125, 211, 252, 0.85)";
      ctx.lineWidth = Math.max(1.6, w * 0.028);
      ctx.lineCap = "round";
      for (var ri = 0; ri < 7; ri++) {
        var rt = (t * 2.6 + ri * 0.17) % 1;
        var rx = -w * 0.34 + (ri / 6) * w * 0.68 - rt * w * 0.08;
        var ry = h * 0.12 + rt * w * 0.9;
        ctx.globalAlpha = 1 - rt * 0.55;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - w * 0.035, ry + w * 0.14);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Cloud silhouette puffs
      var cloudGrad = ctx.createLinearGradient(0, -h * 0.8, 0, h * 0.25);
      cloudGrad.addColorStop(0, "#64748b");
      cloudGrad.addColorStop(0.55, "#334155");
      cloudGrad.addColorStop(1, "#0f172a");
      ctx.fillStyle = cloudGrad;
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-w * 0.26, -h * 0.06, w * 0.21, Math.PI * 0.5, Math.PI * 1.48);
      ctx.arc(-w * 0.04, -h * 0.34, w * 0.25, Math.PI * 0.92, Math.PI * 1.92);
      ctx.arc(w * 0.24, -h * 0.12, w * 0.21, Math.PI * 1.15, Math.PI * 0.45);
      ctx.lineTo(-w * 0.26, h * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny periodic lightning glint
      if (Math.sin(time * 9) > 0.72) {
        ctx.fillStyle = "#fde047";
        ctx.beginPath();
        ctx.moveTo(0, h * 0.08);
        ctx.lineTo(-w * 0.08, h * 0.42);
        ctx.lineTo(w * 0.01, h * 0.42);
        ctx.lineTo(-w * 0.05, h * 0.72);
        ctx.lineTo(w * 0.1, h * 0.33);
        ctx.lineTo(0, h * 0.33);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawAngerMark(cx, cy, size, pulse) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pulse, pulse);
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = Math.max(2.2, size * 0.2);
      ctx.lineCap = "round";
      var dirs = [
        [-1, -1, 0],
        [1, -1, Math.PI / 2],
        [1, 1, Math.PI],
        [-1, 1, -Math.PI / 2]
      ];
      for (var i = 0; i < dirs.length; i++) {
        ctx.save();
        ctx.rotate(dirs[i][2]);
        ctx.beginPath();
        ctx.arc(-size * 0.6, -size * 0.6, size * 0.42, 0.12 * Math.PI, 0.38 * Math.PI);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawKnightPortraitMedallion(cx, cy, radius, time, t, mood, kissed) {
      var r = radius;
      var s = r * 2;
      var isLovestruck = mood === "lovestruck";
      var isHeroic = mood === "heroic";
      var isConfused = mood === "confused";
      var isAwkward = mood === "awkward";

      // Select matching 3D Pixar/Disney-style Knight portrait for the current reaction
      var kPhoto = knightPortraits.hero;
      if (isLovestruck && kissed) {
        kPhoto = knightPortraits.lovestruck;
      } else if (isAwkward || isConfused) {
        kPhoto = knightPortraits.awkward;
      }
      var kImg = getLoadedImage(kPhoto);

      var frameAccent = isLovestruck
        ? "#fb7185"
        : isHeroic
          ? "#fde047"
          : isConfused
            ? "#c084fc"
            : "#94a3b8";
      var frameGlow = isLovestruck
        ? "rgba(251, 113, 133, 0.85)"
        : isHeroic
          ? "rgba(253, 224, 71, 0.82)"
          : isConfused
            ? "rgba(192, 132, 252, 0.72)"
            : "rgba(148, 163, 184, 0.65)";

      ctx.save();
      ctx.translate(cx, cy);

      // Subtle joyful pop when swapping into the kissed smitten portrait
      var kissPop = 1;
      if (isLovestruck && kissed) {
        var popT = clamp((t - 0.42) / 0.16, 0, 1);
        kissPop = 1 + Math.sin(popT * Math.PI) * 0.1;
      }
      var tilt = isLovestruck && kissed
        ? Math.sin(time * 5.2) * 0.06
        : isAwkward
          ? -0.055 + Math.sin(time * 4.2) * 0.02
          : isConfused
            ? -0.08 + Math.sin(time * 3.2) * 0.028
            : Math.sin(time * 4.0) * 0.022;
      ctx.rotate(tilt);
      ctx.scale(kissPop, kissPop);

      // Matching glowing brushed-steel & royal-gold outer medallion frame
      ctx.save();
      ctx.shadowColor = frameGlow;
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
      var rimGrad = ctx.createLinearGradient(-r, -r, r, r);
      rimGrad.addColorStop(0, "#fef08a");
      rimGrad.addColorStop(0.5, frameAccent);
      rimGrad.addColorStop(1, isAwkward ? "#475569" : "#f59e0b");
      ctx.fillStyle = rimGrad;
      ctx.fill();
      ctx.restore();

      // Clipped 3D portrait interior (matches Princess medallion fidelity)
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = "#1e293b";
      ctx.fillRect(-r, -r, s, s);
      if (kImg) {
        drawCoverImage(kImg, -r, -r, s, s, kPhoto.focalX, kPhoto.focalY);
      } else {
        // Minimal neutral silhouette while image finishes loading
        var fbGrad = ctx.createRadialGradient(0, -r * 0.15, r * 0.08, 0, 0, r);
        fbGrad.addColorStop(0, "#475569");
        fbGrad.addColorStop(1, "#0f172a");
        ctx.fillStyle = fbGrad;
        ctx.fillRect(-r, -r, s, s);
        ctx.fillStyle = "#94a3b8";
        ctx.beginPath();
        ctx.arc(0, -r * 0.14, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#dc2626";
        ctx.beginPath();
        ctx.ellipse(0, r * 0.62, r * 0.56, r * 0.42, 0, Math.PI, 0, false);
        ctx.fill();
      }

      // Mood-tuned cinematic color washes (no artificial vector face pasted on top)
      if (isLovestruck && kissed) {
        ctx.fillStyle = "rgba(251, 113, 133, 0.08)";
        ctx.fillRect(-r, -r, s, s);
      } else if (isAwkward) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.24)";
        ctx.fillRect(-r, -r, s, s);
      } else if (isConfused) {
        ctx.fillStyle = "rgba(88, 28, 135, 0.14)";
        ctx.fillRect(-r, -r, s, s);
      }

      // Diagonal heroic glint sweeping across the polished steel medallion
      if (isHeroic) {
        var sweepX = -r * 1.45 + ((t * 1.7) % 1) * r * 2.9;
        ctx.save();
        ctx.translate(sweepX, 0);
        ctx.rotate(0.45);
        var shineGrad = ctx.createLinearGradient(-r * 0.18, 0, r * 0.18, 0);
        shineGrad.addColorStop(0, "rgba(255,255,255,0)");
        shineGrad.addColorStop(0.5, "rgba(255,251,235,0.34)");
        shineGrad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = shineGrad;
        ctx.fillRect(-r * 0.18, -r * 1.25, r * 0.36, r * 2.5);
        ctx.restore();
      }

      // Animated comic sweat drop on temple when awkward/apologetic
      if (isAwkward) {
        var dropSlide = ((time * 1.35) % 1) * r * 0.22;
        var dx = -r * 0.44;
        var dy = -r * 0.34 + dropSlide;
        ctx.save();
        ctx.globalAlpha = clamp(1.15 - dropSlide / (r * 0.26), 0.25, 0.96);
        ctx.fillStyle = "#38bdf8";
        ctx.strokeStyle = "#0369a1";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(dx, dy - r * 0.1);
        ctx.bezierCurveTo(dx + r * 0.08, dy + r * 0.01, dx + r * 0.07, dy + r * 0.09, dx, dy + r * 0.1);
        ctx.bezierCurveTo(dx - r * 0.07, dy + r * 0.09, dx - r * 0.08, dy + r * 0.01, dx, dy - r * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "rgba(224, 242, 254, 0.9)";
        ctx.beginPath();
        ctx.arc(dx - r * 0.018, dy + r * 0.02, r * 0.018, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Soft inner circular vignette matching the Princess medallion framing
      var vigGrad = ctx.createRadialGradient(0, 0, r * 0.66, 0, 0, r);
      vigGrad.addColorStop(0, "rgba(0,0,0,0)");
      vigGrad.addColorStop(1, "rgba(15, 23, 42, 0.36)");
      ctx.fillStyle = vigGrad;
      ctx.fillRect(-r, -r, s, s);

      ctx.restore(); // End clip

      // Subtle orbiting golden stars after kiss (outside rim)
      if (isLovestruck && kissed) {
        for (var si = 0; si < 3; si++) {
          var sa = time * 4.2 + (si * Math.PI * 2) / 3;
          drawStar(
            ctx,
            Math.cos(sa) * r * 0.92,
            -r * 1.08 + Math.sin(sa) * r * 0.14,
            r * 0.13,
            r * 0.055,
            sa,
            "#fde047"
          );
        }
      } else if (isConfused) {
        var qBob = Math.sin(time * 5.2) * r * 0.08;
        ctx.save();
        ctx.font = "900 " + Math.round(r * 0.48) + "px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = "#4c1d95";
        ctx.lineWidth = Math.max(3, r * 0.07);
        ctx.strokeText("?", r * 0.78, -r * 0.85 + qBob);
        ctx.fillStyle = "#fde047";
        ctx.fillText("?", r * 0.78, -r * 0.85 + qBob);
        ctx.restore();
      }

      ctx.restore();
    }

    function drawRescueCelebration(anim, time, nowMs) {
      var elapsed = nowMs - anim.start;
      if (elapsed < 0 || elapsed >= anim.duration) return;
      var t = clamp(elapsed / anim.duration, 0, 1);
      var variant = anim.variant || "kiss";
      var isKiss = variant === "kiss";
      var isCheer = variant === "cheer";
      var isWeird = variant === "weird";
      var isPout = variant === "pout";
      var isWatch = variant === "watch";
      var isDespair = variant === "despair";

      var W = layout.width;
      var H = layout.height;
      // Scale twin medallions cleanly to fit even 320px-wide mobile screens with zero clipping
      var pR = clamp(Math.min((W - 44) * 0.23, H * 0.19), 44, 82);
      var pSize = pR * 2;
      var unit = pR * 2.18;
      var centerGap = clamp(W * 0.05, 10, 32);

      var fadeIn = clamp(t / 0.1, 0, 1);
      var fadeOut = t > 0.89 ? clamp((1 - t) / 0.11, 0, 1) : 1;
      var alpha = fadeIn * fadeOut;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Mood-tuned spotlight backdrop
      var spotColor = "rgba(131, 24, 67, 0.74)";
      var rayColor = "rgba(251, 113, 133, 0.13)";
      var knightMood = "lovestruck";
      if (isCheer) {
        spotColor = "rgba(6, 78, 59, 0.74)";
        rayColor = "rgba(253, 224, 71, 0.13)";
        knightMood = "heroic";
      } else if (isWeird) {
        spotColor = "rgba(88, 28, 135, 0.74)";
        rayColor = "rgba(251, 191, 36, 0.12)";
        knightMood = "confused";
      } else if (isPout) {
        spotColor = "rgba(76, 29, 75, 0.76)";
        rayColor = "rgba(244, 114, 182, 0.1)";
        knightMood = "awkward";
      } else if (isWatch) {
        spotColor = "rgba(124, 45, 18, 0.76)";
        rayColor = "rgba(251, 146, 60, 0.13)";
        knightMood = "awkward";
      } else if (isDespair) {
        spotColor = "rgba(30, 41, 59, 0.82)";
        rayColor = "rgba(148, 163, 184, 0.08)";
        knightMood = "awkward";
      }

      var bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.44, pR * 0.4, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      bgGrad.addColorStop(0, spotColor);
      bgGrad.addColorStop(1, "rgba(10, 12, 20, 0.9)");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Rotating sunbeams behind the couple
      ctx.save();
      ctx.translate(W * 0.5, H * 0.45);
      ctx.rotate(time * (isDespair ? 0.18 : isWatch ? 0.85 : 0.5));
      for (var ri = 0; ri < 14; ri++) {
        ctx.rotate((Math.PI * 2) / 14);
        ctx.fillStyle = rayColor;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.max(W, H) * 0.82, -pR * 0.45);
        ctx.lineTo(Math.max(W, H) * 0.82, pR * 0.45);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Slide Knight (left) & Princess (right) twin portrait medallions inward
      var enterT = easeOutBack(clamp(t / 0.27, 0, 1));
      var knightTargetX = clamp(W * 0.5 - centerGap * 0.5 - pR, pR + 12, W * 0.5 - pR);
      var princessTargetX = clamp(W * 0.5 + centerGap * 0.5 + pR, W * 0.5 + pR, W - pR - 12);

      var knightX = -pR * 1.4 + (knightTargetX + pR * 1.4) * enterT;
      var princessBaseX = W + pR * 1.4 + (princessTargetX - (W + pR * 1.4)) * enterT;

      var baseY = clamp(H * 0.44, pR * 1.55, H * 0.48);
      var knightHop = isKiss && t > 0.42
        ? Math.abs(Math.sin((t - 0.42) * Math.PI * 4.5)) * pR * 0.11
        : isCheer
          ? Math.abs(Math.sin(t * Math.PI * 5.8)) * pR * 0.18
          : 0;
      var knightY = baseY - knightHop;

      // Princess movement & body language per reaction
      var lean = 0;
      var pOffsetX = 0;
      var pOffsetY = 0;
      var pRot = 0;
      var pScaleX = 1;
      var pScaleY = 1;

      if (isKiss) {
        if (t > 0.27 && t < 0.6) {
          lean = Math.sin(((t - 0.27) / 0.33) * Math.PI);
        }
        pOffsetX = -lean * (pR * 0.52 + centerGap * 0.5);
        pRot = -lean * 0.18;
      } else if (isCheer) {
        pOffsetY = -Math.abs(Math.sin(t * Math.PI * 6.5)) * pR * 0.32;
        pRot = Math.sin(t * Math.PI * 6.5) * 0.09;
      } else if (isWeird) {
        var wobble = Math.sin(t * Math.PI * 7.5);
        pRot = wobble * 0.14;
        pScaleX = 1 + wobble * 0.06;
        pScaleY = 1 - wobble * 0.05;
        pOffsetY = Math.sin(t * Math.PI * 10) * pR * 0.06;
      } else if (isPout) {
        var turnAway = easeOutBack(clamp((t - 0.24) / 0.22, 0, 1));
        pOffsetX = Math.min(turnAway * pR * 0.14, W - pR - 10 - princessTargetX);
        pRot = turnAway * 0.22 + Math.sin(time * 9) * 0.025;
      } else if (isWatch) {
        pOffsetY = -Math.abs(Math.sin(t * Math.PI * 8)) * pR * 0.06;
        pRot = Math.sin(t * Math.PI * 10) * 0.05;
      } else if (isDespair) {
        var slump = easeOutCubic(clamp((t - 0.2) / 0.32, 0, 1));
        pOffsetY = slump * pR * 0.2 + Math.sin(time * 12) * pR * 0.02;
        pScaleX = 1 + slump * 0.06;
        pScaleY = 1 - slump * 0.08;
        pRot = slump * 0.12;
      }

      var princessX = princessBaseX + pOffsetX;
      var princessY = baseY + pOffsetY;

      // Ambient reaction particles behind medallions
      if (isKiss && t > 0.36) {
        for (var hi = 0; hi < 11; hi++) {
          var ht = ((t - 0.36) * 1.45 + hi * 0.11) % 1;
          var hx = W * 0.5 + Math.sin(hi * 2.3 + ht * 5) * pR * 1.45;
          var hy = baseY - ht * pR * 2.4;
          var hs = pR * (0.18 + (hi % 3) * 0.06) * (1 - ht * 0.32);
          ctx.save();
          ctx.globalAlpha = alpha * (1 - ht * 0.72);
          drawHeart(ctx, hx, hy, hs, hi % 2 === 0 ? "#fb7185" : "#f43f5e", "#fff1f2");
          ctx.restore();
        }
      } else if (isCheer) {
        var confColors = ["#fde047", "#6ee7b7", "#fb7185", "#60a5fa", "#c084fc"];
        for (var ci = 0; ci < 20; ci++) {
          var ct = (t * 0.92 + ci * 0.085) % 1;
          var ccx = W * (0.08 + ((ci * 37) % 84) / 100) + Math.sin(ct * 8 + ci) * 14;
          var ccy = ct * H * 0.9;
          ctx.save();
          ctx.translate(ccx, ccy);
          ctx.rotate(ct * 10 + ci);
          ctx.fillStyle = confColors[ci % confColors.length];
          ctx.fillRect(-5, -3, 10, 6);
          ctx.restore();
        }
        ctx.font = "800 " + Math.round(pR * 0.44) + "px 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = "#fde047";
        ctx.textAlign = "center";
        for (var ni = 0; ni < 3; ni++) {
          var ny = H * 0.2 + Math.sin(time * 6 + ni * 1.9) * pR * 0.16;
          var nx = W * (0.26 + ni * 0.24);
          ctx.fillText(ni % 2 === 0 ? "♪" : "♫", nx, ny);
        }
      } else if (isWeird) {
        var wobSymbols = ["?", "!", "~", "?", "!"];
        ctx.font = "900 " + Math.round(pR * 0.34) + "px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        for (var wi = 0; wi < wobSymbols.length; wi++) {
          var wt = (t * 1.1 + wi * 0.2) % 1;
          ctx.save();
          ctx.globalAlpha = alpha * Math.sin(wt * Math.PI);
          ctx.fillStyle = wi % 2 === 0 ? "#fde047" : "#e879f9";
          ctx.fillText(
            wobSymbols[wi],
            W * (0.14 + wi * 0.18),
            baseY - pR * (0.9 + wt * 0.9)
          );
          ctx.restore();
        }
      } else if (isPout) {
        // Subtle floating grumble puffs behind Princess
        for (var pi = 0; pi < 5; pi++) {
          var pt = ((t * 1.2) + pi * 0.22) % 1;
          ctx.save();
          ctx.globalAlpha = alpha * (1 - pt) * 0.5;
          ctx.fillStyle = "#f472b6";
          ctx.beginPath();
          ctx.arc(princessTargetX + Math.sin(pi * 2) * pR * 0.5, baseY - pR * (0.7 + pt * 0.9), pR * 0.12 * (1 - pt * 0.3), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Draw realistic painterly Knight portrait medallion on the left
      drawKnightPortraitMedallion(knightX, knightY, pR, time, t, knightMood, isKiss && t > 0.42);

      // Draw Princess portrait inside matching golden crowned medallion on the right
      ctx.save();
      ctx.translate(princessX, princessY);
      ctx.rotate(pRot);
      ctx.scale(pScaleX, pScaleY);

      var pRimAccent = isKiss
        ? "#fb7185"
        : isCheer
          ? "#6ee7b7"
          : isWeird
            ? "#c084fc"
            : isPout
              ? "#f472b6"
              : isWatch
                ? "#fb923c"
                : "#94a3b8";
      var pGlow = isKiss
        ? "rgba(251, 113, 133, 0.85)"
        : isCheer
          ? "rgba(253, 224, 71, 0.85)"
          : isWeird
            ? "rgba(192, 132, 252, 0.8)"
            : isPout
              ? "rgba(244, 114, 182, 0.78)"
              : isWatch
                ? "rgba(251, 146, 60, 0.82)"
                : "rgba(100, 116, 139, 0.72)";

      ctx.save();
      ctx.shadowColor = pGlow;
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(0, 0, pR + 6, 0, Math.PI * 2);
      var mGrad = ctx.createLinearGradient(-pR, -pR, pR, pR);
      mGrad.addColorStop(0, "#fef08a");
      mGrad.addColorStop(0.5, pRimAccent);
      mGrad.addColorStop(1, isDespair ? "#475569" : "#f59e0b");
      ctx.fillStyle = mGrad;
      ctx.fill();
      ctx.restore();

      var img = getLoadedImage(anim.photo);
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, pR, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(-pR, -pR, pSize, pSize);
      if (img) {
        drawCoverImage(img, -pR, -pR, pSize, pSize, anim.photo.focalX, anim.photo.focalY);
      }
      // Subtle mood color wash over portrait
      if (isPout) {
        ctx.fillStyle = "rgba(190, 24, 93, 0.2)";
        ctx.fillRect(-pR, -pR, pSize, pSize);
      } else if (isDespair) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.32)";
        ctx.fillRect(-pR, -pR, pSize, pSize);
      } else if (isWatch) {
        ctx.fillStyle = "rgba(234, 88, 12, 0.14)";
        ctx.fillRect(-pR, -pR, pSize, pSize);
      }
      ctx.restore();

      // Golden crown perched on top (tilted comically for weird/pout/despair!)
      ctx.save();
      if (isWeird) {
        ctx.translate(pR * 0.18, -pR + 2);
        ctx.rotate(0.32 + Math.sin(time * 8) * 0.08);
        drawCrown(ctx, 0, 0, pSize * 0.44, pSize * 0.26);
      } else if (isDespair) {
        ctx.translate(-pR * 0.2, -pR + 6);
        ctx.rotate(-0.42);
        drawCrown(ctx, 0, 0, pSize * 0.42, pSize * 0.24);
      } else if (isPout) {
        ctx.translate(pR * 0.1, -pR + 2);
        ctx.rotate(0.18);
        drawCrown(ctx, 0, 0, pSize * 0.45, pSize * 0.27);
      } else {
        drawCrown(ctx, 0, -pR + 2, pSize * 0.46, pSize * 0.28);
      }
      ctx.restore();
      ctx.restore();

      // Foreground comic props & bubbles per variant
      var bubbleFont = clamp(Math.round(pR * 0.24), 12, 16);
      if (isWeird && t > 0.22) {
        drawComicSpeechPill(
          princessTargetX,
          princessY - pR * 1.48,
          "Eee...?",
          "#fdf4ff",
          "#c084fc",
          "#581c87",
          bubbleFont
        );
      } else if (isPout && t > 0.22) {
        var puffScale = 1 + Math.sin(time * 8) * 0.05;
        drawComicSpeechPill(
          princessTargetX,
          princessY - pR * 1.46,
          "Hmph!",
          "#fff1f2",
          "#e11d48",
          "#881337",
          bubbleFont,
          puffScale
        );
        drawAngerMark(princessTargetX - pR * 0.72, princessY - pR * 0.85, pR * 0.16, 0.9 + Math.sin(time * 12) * 0.15);
      } else if (isWatch && t > 0.18) {
        var watchR = clamp(pR * 0.42, 20, 34);
        drawComicPocketWatch(W * 0.5, baseY - pR * 1.05, watchR, time);
        drawComicSpeechPill(
          W * 0.5,
          baseY - pR * 1.05 - watchR * 1.65,
          "TIK-TAK!",
          "#fff7ed",
          "#ea580c",
          "#9a3412",
          bubbleFont
        );
        drawAngerMark(princessTargetX - pR * 0.68, princessY - pR * 0.82, pR * 0.18, 0.92 + Math.sin(time * 14) * 0.16);
      } else if (isDespair && t > 0.14) {
        drawComicStormCloud(princessTargetX, baseY - pR * 1.18, pR * 1.45, time, t);
        drawComicSpeechPill(
          knightTargetX,
          knightY - pR * 1.5,
          "Ups...",
          "#f1f5f9",
          "#64748b",
          "#1e293b",
          clamp(Math.round(pR * 0.21), 11, 14)
        );
      }

      // Celebratory banner pill underneath
      var mainText = "Buziak dla dzielnego Rycerza! 💋";
      var gradA = "#be123c";
      var gradB = "#e11d48";
      var gradC = "#d97706";
      if (isCheer) {
        mainText = "Hurra! Nareszcie wolna! 🎉";
        gradA = "#047857";
        gradB = "#10b981";
        gradC = "#d97706";
      } else if (isWeird) {
        mainText = "Eee... to Ty jesteś tym księciem?! 🤪";
        gradA = "#6d28d9";
        gradB = "#9333ea";
        gradC = "#d97706";
      } else if (isPout) {
        mainText = "Foch! Dłużej się już nie dało? 😤";
        gradA = "#831843";
        gradB = "#be185d";
        gradC = "#6b21a8";
      } else if (isWatch) {
        mainText = "Ile można czekać?! Patrz na zegarek! ⌚";
        gradA = "#b45309";
        gradB = "#dc2626";
        gradC = "#9a3412";
      } else if (isDespair) {
        mainText = "Tyle ruchów?! Myślałam, że się zestarzeję! 😩";
        gradA = "#334155";
        gradB = "#475569";
        gradC = "#1e293b";
      }

      var princessName = anim.photo && anim.photo.name ? anim.photo.name : "";
      var showMovesHint = (isDespair || isWatch || isPout) &&
        typeof anim.moves === "number" &&
        typeof anim.optimalMoves === "number";
      var subText = showMovesHint
        ? anim.moves + " ruchów (cel: " + anim.optimalMoves + ")" + (princessName ? " • " + princessName : "")
        : princessName;

      // Shrink banner font smoothly if text exceeds mobile width
      var mainSize = clamp(Math.round(unit * 0.145), 12, 21);
      ctx.font = "800 " + mainSize + "px 'Segoe UI', system-ui, sans-serif";
      var tw = ctx.measureText(mainText).width;
      var maxTextW = Math.max(150, W - 52);
      if (tw > maxTextW) {
        mainSize = Math.max(11, Math.floor(mainSize * (maxTextW / tw)));
        ctx.font = "800 " + mainSize + "px 'Segoe UI', system-ui, sans-serif";
        tw = ctx.measureText(mainText).width;
      }

      var subSize = clamp(Math.round(mainSize * 0.78), 10, 14);
      var subW = 0;
      if (subText) {
        ctx.font = "700 " + subSize + "px 'Segoe UI', system-ui, sans-serif";
        subW = ctx.measureText(subText).width;
        if (subW > maxTextW) {
          subSize = Math.max(10, Math.floor(subSize * (maxTextW / subW)));
          ctx.font = "700 " + subSize + "px 'Segoe UI', system-ui, sans-serif";
          subW = ctx.measureText(subText).width;
        }
      }

      var bw = clamp(Math.max(tw, subW) + 34, 180, W - 20);
      var bh = mainSize + (subText ? subSize + 24 : 18);
      var bx = (W - bw) / 2;
      var by = clamp(Math.max(baseY + pR + 20, H * 0.72), H * 0.62, H - bh - 12);

      roundedRectPath(ctx, bx, by, bw, bh, 18);
      var bGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
      bGrad.addColorStop(0, gradA);
      bGrad.addColorStop(0.5, gradB);
      bGrad.addColorStop(1, gradC);
      ctx.fillStyle = bGrad;
      ctx.fill();
      ctx.strokeStyle = "#fef3c7";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "800 " + mainSize + "px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(mainText, W * 0.5, by + (subText ? mainSize * 0.92 : bh * 0.52));

      if (subText) {
        ctx.font = "700 " + subSize + "px 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = "#fef3c7";
        ctx.fillText(subText, W * 0.5, by + bh - subSize * 0.98);
      }

      ctx.restore();
    }

    function drawParticles() {
      var s = layout.tileSize;
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var alpha = Math.max(0, 1 - p.life / p.maxLife);
        var px = layout.offsetX + p.gc * s;
        var py = layout.offsetY + p.gr * s;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size * s * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function render(state, anim, timeSec, dt) {
      if (!state) return;
      updateParticles(dt);
      ensureStaticCache(state);

      var nowMs = performance.now();
      var dpr = layout.dpr;
      var s = layout.tileSize;
      var ox = layout.offsetX;
      var oy = layout.offsetY;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(staticCanvas, 0, 0, layout.width, layout.height);

      // Flickering medieval wall torches & warm light pools
      drawWallTorches(timeSec);

      var boxSet = {};
      for (var bi = 0; bi < state.boxes.length; bi++) {
        var b0 = state.boxes[bi];
        boxSet[b0.r + "," + b0.c] = true;
      }

      state.plates.forEach(function (key) {
        var parts = key.split(",");
        var pr = parseInt(parts[0], 10);
        var pc = parseInt(parts[1], 10);
        drawPlate(ox + pc * s, oy + pr * s, s, Boolean(boxSet[key]), timeSec);
      });

      var unlocked = state.isUnlocked();
      var showPhotoInsideOpen = state.plates.size === 0 && !state.won && !state.liberated;
      drawExitGate(
        ox + state.exit.c * s,
        oy + state.exit.r * s,
        s,
        unlocked,
        timeSec,
        state.gatePhoto,
        showPhotoInsideOpen
      );

      var moveT = 1;
      var isMoving = false;
      var isPushing = false;
      var stepSign = 1;
      if (anim && anim.type === "move" && anim.duration > 0) {
        moveT = Math.min(1, (nowMs - anim.start) / anim.duration);
        isMoving = moveT < 1;
        isPushing = Boolean(anim.isPushing && moveT < 1);
        stepSign = anim.stepParity ? 1 : -1;
      }
      var easedMove = easeOutCubic(moveT);
      var moveArc = isMoving ? Math.sin(moveT * Math.PI) : 0;

      var bumpOffR = 0;
      var bumpOffC = 0;
      var strainProgress = 0;
      var strainPhase = 0;
      var strainBoxR = 0;
      var strainBoxC = 0;
      if (anim && anim.type === "bump" && anim.duration > 0) {
        var bt = Math.min(1, (nowMs - anim.start) / anim.duration);
        var recoil = Math.sin(bt * Math.PI) * 0.16;
        bumpOffR = anim.dr * recoil;
        bumpOffC = anim.dc * recoil;
      } else if (anim && anim.type === "strain" && anim.duration > 0) {
        strainPhase = clamp((nowMs - anim.start) / anim.duration, 0, 1);
        strainProgress = Math.sin(strainPhase * Math.PI);
        var tremble = Math.sin(strainPhase * Math.PI * 12) * 0.035 * strainProgress;
        bumpOffR = anim.dr * 0.22 * strainProgress + anim.dc * tremble;
        bumpOffC = anim.dc * 0.22 * strainProgress - anim.dr * tremble;

        var boxRattle = Math.sin(strainPhase * Math.PI * 16) * 0.025 * strainProgress;
        strainBoxR = anim.dr * 0.045 * strainProgress + anim.dc * boxRattle;
        strainBoxC = anim.dc * 0.045 * strainProgress - anim.dr * boxRattle;
      }

      for (var i = 0; i < state.boxes.length; i++) {
        var box = state.boxes[i];
        var drawR = box.r;
        var drawC = box.c;
        if (anim && anim.type === "move" && anim.pushedBoxId === box.id && moveT < 1) {
          drawR = anim.boxFromR + (box.r - anim.boxFromR) * easedMove;
          drawC = anim.boxFromC + (box.c - anim.boxFromC) * easedMove;
        } else if (anim && anim.type === "strain" && anim.boxId === box.id) {
          drawR += strainBoxR;
          drawC += strainBoxC;
        }
        var onPlate = state.plates.has(box.r + "," + box.c);
        drawBox(ox + drawC * s, oy + drawR * s, s, onPlate, timeSec);
      }

      var pR = state.player.r;
      var pC = state.player.c;
      if (anim && anim.type === "move" && moveT < 1) {
        pR = anim.fromR + (state.player.r - anim.fromR) * easedMove;
        pC = anim.fromC + (state.player.c - anim.fromC) * easedMove;
      } else if (anim && (anim.type === "bump" || anim.type === "strain")) {
        pR += bumpOffR;
        pC += bumpOffC;
      }

      drawKnight(ox + pC * s, oy + pR * s, s, state.player.dir, timeSec, {
        moving: isMoving,
        isPushing: isPushing,
        moveArc: moveArc,
        stride: isMoving ? moveArc * stepSign : 0,
        strainProgress: strainProgress,
        strainPhase: strainPhase
      });

      drawAmbientMotes(timeSec);
      drawParticles();

      if (state.liberation) {
        if (nowMs - state.liberation.start >= state.liberation.duration) {
          state.liberation = null;
        } else {
          drawLiberationOverlay(state.liberation, nowMs);
        }
      }

      if (state.rescueAnim) {
        if (nowMs - state.rescueAnim.start >= state.rescueAnim.duration) {
          state.rescueAnim = null;
        } else {
          drawRescueCelebration(state.rescueAnim, timeSec, nowMs);
        }
      }
    }

    return {
      resize: resize,
      render: render,
      spawnParticles: spawnParticles,
      clearParticles: clearParticles,
      getTileAtClientPoint: getTileAtClientPoint,
      getLayout: function () {
        return layout;
      }
    };
  }

  window.SokobanRenderer = {
    create: createRenderer
  };
})();
