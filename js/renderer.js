(function (global) {
  'use strict';

  var PG = (global.ParkingGame = global.ParkingGame || {});

  function createPatternCanvas(size, drawFn) {
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    var g = c.getContext('2d');
    drawFn(g, size);
    return c;
  }

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(2, global.devicePixelRatio || 1);
    this.width = 0;
    this.height = 0;

    this.camX = 0;
    this.camY = 0;
    this.camZoom = 1.05;
    this.shake = 0;

    this.patterns = this.buildPatterns();
    this.logoLoaded = false;
    this.bachmannLogo = new Image();
    var self = this;
    this.bachmannLogo.onload = function () {
      self.logoLoaded = true;
    };
    this.bachmannLogo.src = 'assets/bachmann-logo.png';
    this.resize();
  }

  Renderer.prototype.buildPatterns = function () {
    var ctx = this.ctx;

    var asphaltCanvas = createPatternCanvas(96, function (g, s) {
      g.fillStyle = '#2d333b';
      g.fillRect(0, 0, s, s);
      for (var i = 0; i < 240; i++) {
        var x = Math.random() * s;
        var y = Math.random() * s;
        g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
        g.fillRect(x, y, 2, 2);
      }
    });

    var kostkaCanvas = createPatternCanvas(48, function (g, s) {
      g.fillStyle = '#7b8087';
      g.fillRect(0, 0, s, s);
      var rows = 4;
      var cols = 3;
      var h = s / rows;
      var w = s / cols;
      for (var r = 0; r < rows; r++) {
        var offset = (r % 2) * (w * 0.5);
        for (var c = -1; c <= cols; c++) {
          var shade = ((r * 7 + c * 13) & 3) * 5;
          g.fillStyle = 'rgb(' + (126 + shade) + ',' + (130 + shade) + ',' + (136 + shade) + ')';
          g.fillRect(c * w + offset + 1, r * h + 1, w - 2, h - 2);
        }
      }
    });

    var grassCanvas = createPatternCanvas(64, function (g, s) {
      g.fillStyle = '#3f6e34';
      g.fillRect(0, 0, s, s);
      for (var i = 0; i < 120; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(134,239,172,0.09)' : 'rgba(20,45,16,0.14)';
        g.fillRect(Math.random() * s, Math.random() * s, 2, 4);
      }
    });

    return {
      asphalt: ctx.createPattern(asphaltCanvas, 'repeat'),
      kostka: ctx.createPattern(kostkaCanvas, 'repeat'),
      grass: ctx.createPattern(grassCanvas, 'repeat')
    };
  };

  Renderer.prototype.resize = function () {
    this.dpr = Math.min(2, global.devicePixelRatio || 1);
    this.width = global.innerWidth;
    this.height = global.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
  };

  Renderer.prototype.getBaseZoom = function () {
    var minDim = Math.min(this.width || 900, this.height || 700);
    return minDim >= 680 ? 1.06 : PG.Physics.clamp(minDim / 650, 0.72, 1.04);
  };

  Renderer.prototype.resetCamera = function (targetX, targetY) {
    this.camX = targetX;
    this.camY = targetY;
    this.camZoom = this.getBaseZoom();
    this.shake = 0;
  };

  Renderer.prototype.addShake = function (amount) {
    this.shake = Math.min(22, Math.max(this.shake, amount));
  };

  Renderer.prototype.updateCamera = function (dt, player) {
    var lookAhead = Math.min(70, Math.abs(player.speed) * 0.25);
    var dir = player.speed < -10 ? -1 : 1;
    var tx = player.x + Math.cos(player.angle) * lookAhead * dir;
    var ty = player.y + Math.sin(player.angle) * lookAhead * dir;

    var t = Math.min(1, dt * 6.5);
    this.camX += (tx - this.camX) * t;
    this.camY += (ty - this.camY) * t;

    var targetZoom = this.getBaseZoom() - Math.min(0.14, Math.abs(player.speed) / 1400);
    this.camZoom += (targetZoom - this.camZoom) * Math.min(1, dt * 3);

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 38);
    }
  };

  Renderer.prototype.render = function (state) {
    var ctx = this.ctx;
    var floor = state.floor || state.level;
    var player = state.player;
    if (!floor || !player) return;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.fillStyle = floor.theme === 'underground' ? '#12161c' : '#181c22';
    ctx.fillRect(0, 0, this.width, this.height);

    // Kamera świata
    var sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    var sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;

    ctx.save();
    ctx.translate(this.width * 0.5 + sx, this.height * 0.5 + sy);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-this.camX, -this.camY);

    this.drawWorld(ctx, floor, state);
    if (floor.ramps && floor.ramps.length > 0) {
      this.drawRamps(ctx, floor, state.time);
    }
    if (floor.payStations && floor.payStations.length > 0) {
      this.drawPayStations(ctx, floor, state);
    }

    // Ślady opon i cząsteczki pod autami
    this.drawSkidsAndRings(ctx, state);

    // Żetony Bachmann i skrzynki z Kartą Inwalidy leżące na parkingu
    if (floor.tokens) {
      this.drawTokens(ctx, floor.tokens, state.time);
    }
    if (floor.handicapBoxes) {
      this.drawHandicapBoxes(ctx, floor.handicapBoxes, state.time);
    }

    // Zaparkowane auta
    for (var p = 0; p < floor.parkedCars.length; p++) {
      this.drawCar(ctx, floor.parkedCars[p], false, false);
    }

    // Auta AI w ruchu
    for (var a = 0; a < state.aiCars.length; a++) {
      this.drawCar(ctx, state.aiCars[a], false, false);
    }

    // Auto gracza
    this.drawCar(ctx, player, true, state.hornPulseTimer > 0, {
      acActive: state.acTimer > 0,
      pedGuardActive: state.pedGuardTimer > 0,
      time: state.time
    });

    // Radiowozy i policjanci (podczas aresztowania)
    if (state.policeSeq) {
      for (var pc = 0; pc < state.policeSeq.cars.length; pc++) {
        this.drawPoliceCar(ctx, state.policeSeq.cars[pc], state.policeSeq.sirenPhase);
      }
      for (var po = 0; po < state.policeSeq.officers.length; po++) {
        this.drawPoliceOfficer(ctx, state.policeSeq.officers[po]);
      }
    }

    // Piesi
    for (var i = 0; i < state.pedestrians.length; i++) {
      this.drawPedestrian(ctx, state.pedestrians[i], state.time);
    }

    // Szlabany i automaty Scheidt & Bachmann (ponad maską na warstwie górnej)
    var entryPromptActive = state.mode === 'ENTERING' && !state.hasTicket;
    var exitPromptActive = state.mode === 'PARKED_EXITING' && !state.exitTicketInserted;
    if (floor.entryGate) {
      this.drawGate(ctx, floor.entryGate, state.time, entryPromptActive);
    }
    if (floor.exitGate) {
      this.drawGate(ctx, floor.exitGate, state.time, exitPromptActive);
    }

    // Serwisant S&B naprawiający uszkodzony szlaban
    if (state.barrierRepairSeq) {
      this.drawBarrierTechnician(ctx, state.barrierRepairSeq, state.time);
    }

    // Iskry i pływające teksty
    this.drawParticles(ctx, state.particles);
    this.drawPopups(ctx, state.popups);

    ctx.restore();

    // Wskaźnik kierunku (rampa lub wyjazd)
    if (state.mode === 'SEARCHING' || state.mode === 'PARKED_EXITING') {
      this.drawNavigationArrow(ctx, state);
    }

    // Minimapa w prawym dolnym rogu
    if (state.mode !== 'MENU') {
      this.drawMinimap(ctx, floor, player, state);
    }

    // Efekt przejścia między piętrami
    if (state.floorTransition && state.floorTransition.timer > 0) {
      this.drawFloorTransition(ctx, state.floorTransition);
    }

    ctx.restore();
  };

  Renderer.prototype.drawWorld = function (ctx, level, state) {
    // Tło poza parkingiem (trawnik i beton)
    ctx.fillStyle = level.theme === 'underground' ? '#151a22' : '#242930';
    ctx.fillRect(-400, -400, level.width + 800, level.height + 800);

    // Główny asfalt parkingu
    ctx.fillStyle = this.patterns.asphalt;
    ctx.fillRect(level.lotBounds.x, level.lotBounds.y, level.lotBounds.w, level.lotBounds.h);

    if (level.theme === 'underground') {
      ctx.save();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.font = '900 72px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        level.floorLabel.toUpperCase(),
        level.lotBounds.x + level.lotBounds.w * 0.5,
        level.lotBounds.y + level.lotBounds.h * 0.5
      );
      ctx.restore();
    }

    // Pasy wjazdowy i wyjazdowy z kostki brukowej
    ctx.fillStyle = this.patterns.kostka;
    if (level.entryApron) {
      ctx.fillRect(level.entryApron.x, level.entryApron.y, level.entryApron.w, level.entryApron.h);
    }
    if (level.exitApron) {
      ctx.fillRect(level.exitApron.x, level.exitApron.y, level.exitApron.w, level.exitApron.h);
    }

    // Trawa wokół pasów wjazdowych i wyjazdowych
    if (level.grassIslands && level.grassIslands.length > 0) {
      ctx.fillStyle = level.theme === 'underground' ? '#252b34' : this.patterns.grass;
      for (var gi = 0; gi < level.grassIslands.length; gi++) {
        var g = level.grassIslands[gi];
        ctx.fillRect(g.x, g.y, g.w, g.h);
      }
    }

    // Betonowe krawężniki
    ctx.fillStyle = '#9ca3af';
    for (var ci = 0; ci < level.curbs.length; ci++) {
      var c = level.curbs[ci];
      ctx.fillRect(c.x, c.y, c.w, c.h);
    }

    // Chodnik pod galerią handlową
    ctx.fillStyle = this.patterns.kostka;
    ctx.fillRect(level.sidewalk.x, level.sidewalk.y, level.sidewalk.w, level.sidewalk.h);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(level.sidewalk.x, level.sidewalk.y + level.sidewalk.h - 5, level.sidewalk.w, 5);

    // Górna ściana / budynek handlowy
    var b = level.building;
    ctx.fillStyle = level.theme === 'underground' ? '#181c23' : '#1f2329';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    for (var rx = b.x + 12; rx < b.x + b.w; rx += 16) {
      ctx.beginPath();
      ctx.moveTo(rx, b.y);
      ctx.lineTo(rx, b.y + b.h);
      ctx.stroke();
    }

    if (level.theme === 'underground') {
      // Podziemny pas ostrzegawczy i tabliczka piętra
      ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
      ctx.fillRect(level.lotBounds.x, b.h - 10, level.lotBounds.w, 6);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 14px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'PARKING PODZIEMNY • ' + level.floorLabel.toUpperCase(),
        b.x + b.w * 0.5,
        b.h - 24
      );
    } else {
      // Wejście szklane do galerii
      for (var di = 0; di < b.doors.length; di++) {
        var door = b.doors[di];
        ctx.fillStyle = '#38bdf8';
        ctx.globalAlpha = 0.28;
        ctx.fillRect(door.x, door.y, door.w, door.h);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#94a3b8';
        ctx.strokeRect(door.x, door.y, door.w, door.h);

        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 13px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('GALERIA HANDLOWA', door.x + door.w * 0.5, door.y - 10);
      }
    }

    // Słupki ochronne przed chodnikiem
    for (var bi = 0; bi < level.bollards.length; bi++) {
      var bol = level.bollards[bi];
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(bol.x, bol.y, bol.r + 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(bol.x, bol.y, bol.r - 1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Zebra / przejścia dla pieszych
    ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
    for (var cwi = 0; cwi < level.crosswalks.length; cwi++) {
      var cw = level.crosswalks[cwi];
      for (var sx = cw.x + 3; sx < cw.x + cw.w - 4; sx += 11) {
        ctx.fillRect(sx, cw.y, 6, cw.h);
      }
    }

    // Miejsca parkingowe (linie i ograniczniki kół)
    for (var i = 0; i < level.bays.length; i++) {
      var bay = level.bays[i];
      this.drawBay(ctx, bay, state);
    }

    // Wysepki rozdzielające rzędy miejsc
    for (var mi = 0; mi < level.medians.length; mi++) {
      var m = level.medians[mi];
      ctx.fillStyle = '#64748b';
      ctx.fillRect(m.x, m.y, m.w, m.h);
      ctx.fillStyle = '#475569';
      ctx.fillRect(m.x + 2, m.y + 2, m.w - 4, m.h - 4);
    }

    // Wycięcia kształtu parkingu (zielone dziedzińce lub aneksy budynku)
    if (level.cutoutZones) {
      for (var czi = 0; czi < level.cutoutZones.length; czi++) {
        var cz = level.cutoutZones[czi];
        ctx.save();
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cz.x, cz.y, cz.w, cz.h);
        if (cz.kind === 'garden') {
          ctx.fillStyle = this.patterns.grass;
          ctx.fillRect(cz.x + 6, cz.y + 6, cz.w - 12, cz.h - 12);
          var treeXs = [cz.x + cz.w * 0.28, cz.x + cz.w * 0.52, cz.x + cz.w * 0.74];
          for (var tri = 0; tri < treeXs.length; tri++) {
            var ty = cz.y + cz.h * (tri === 1 ? 0.62 : 0.38);
            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.beginPath();
            ctx.arc(treeXs[tri] + 4, ty + 5, 22, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#15803d';
            ctx.beginPath();
            ctx.arc(treeXs[tri], ty, 22, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#22c55e';
            ctx.beginPath();
            ctx.arc(treeXs[tri] - 4, ty - 4, 14, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = '#1f2329';
          ctx.fillRect(cz.x + 5, cz.y + 5, cz.w - 10, cz.h - 10);
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.lineWidth = 2;
          ctx.strokeRect(cz.x + 12, cz.y + 12, cz.w - 24, cz.h - 24);
        }
        ctx.restore();
      }
    }

    // Przegrody labiryntu (żółto-czarne zapory drogowe)
    if (level.mazeBarriers) {
      for (var mbi = 0; mbi < level.mazeBarriers.length; mbi++) {
        var bar = level.mazeBarriers[mbi];
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.fillRect(bar.x + 3, bar.y + 4, bar.w, bar.h);

        ctx.fillStyle = '#111827';
        ctx.fillRect(bar.x, bar.y, bar.w, bar.h);

        ctx.beginPath();
        ctx.rect(bar.x + 2, bar.y + 2, bar.w - 4, bar.h - 4);
        ctx.clip();
        ctx.fillStyle = '#facc15';
        var span = bar.w + bar.h;
        for (var st = -span; st < span; st += 18) {
          ctx.beginPath();
          ctx.moveTo(bar.x + st, bar.y + bar.h);
          ctx.lineTo(bar.x + st + 9, bar.y + bar.h);
          ctx.lineTo(bar.x + st + 9 + bar.h, bar.y);
          ctx.lineTo(bar.x + st + bar.h, bar.y);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bar.x, bar.y, bar.w, bar.h);
        ctx.restore();
      }
    }

    // Oznaczenia WJAZD i WYJAZD na kostce brukowej
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.font = 'bold 16px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    if (level.entryApron) {
      ctx.fillText('WJAZD ▲', level.entryApron.x + level.entryApron.w * 0.5, level.entryApron.y + 245);
    }
    if (level.exitApron) {
      ctx.fillText('WYJAZD ▼', level.exitApron.x + level.exitApron.w * 0.5, level.exitApron.y + 225);
    }
    ctx.restore();

    // Delikatna strefa zatrzymania po bilecik przy wjeździe
    if (!state.hasTicket && state.mode === 'ENTERING' && level.entryGate) {
      var tz = level.entryGate.ticketZone;
      var pulse = 0.35 + Math.sin(state.time * 4.5) * 0.2;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, ' + pulse + ')';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(tz.x + 8, tz.y + 8, tz.w - 16, tz.h - 16);
      ctx.restore();
    }

    // Strefa włożenia biletu przy wyjeździe
    if (state.mode === 'PARKED_EXITING' && !state.exitTicketInserted && level.exitGate) {
      var etz = level.exitGate.ticketZone;
      var epulse = 0.4 + Math.sin(state.time * 5) * 0.25;
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 197, 94, ' + epulse + ')';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(etz.x + 8, etz.y + 8, etz.w - 16, etz.h - 16);
      ctx.restore();
    }
  };

  Renderer.prototype.drawBay = function (ctx, bay, state) {
    var hw = bay.w * 0.5;
    var hh = bay.h * 0.5;

    ctx.save();
    ctx.translate(bay.x, bay.y);

    if (bay.isHandicap) {
      // Pas transferowy po lewej stronie miejsca inwalidzkiego
      if (bay.accessStrip) {
        var sw = bay.accessStrip.w;
        ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
        ctx.fillRect(-hw - sw, -hh, sw, bay.h);
        ctx.strokeStyle = 'rgba(147, 197, 253, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (var sy = -hh + 8; sy < hh - 4; sy += 12) {
          ctx.moveTo(-hw - sw + 3, sy);
          ctx.lineTo(-hw - 3, sy + 8);
        }
        ctx.stroke();
        ctx.strokeRect(-hw - sw, -hh, sw, bay.h);
      }

      // Niebieskie tło miejsca dla inwalidów
      ctx.fillStyle = 'rgba(37, 99, 235, 0.30)';
      ctx.fillRect(-hw + 1, -hh + 1, bay.w - 2, bay.h - 2);
    }

    // Podświetlenie tylko gdy gracz podjeżdża bardzo blisko wolnego miejsca
    var isTarget = false;
    var showNoPermitHint = false;
    if (!bay.occupied && state.mode === 'SEARCHING') {
      var d = PG.Physics.dist(state.player.x, state.player.y, bay.x, bay.y);
      if (d < 130) {
        if (bay.isHandicap && !state.hasHandicapPermit) {
          showNoPermitHint = true;
          ctx.fillStyle = 'rgba(239, 68, 68, 0.24)';
          ctx.fillRect(-hw + 2, -hh + 2, bay.w - 4, bay.h - 4);
        } else {
          isTarget = state.parkingBay && state.parkingBay.id === bay.id;
          ctx.fillStyle = isTarget ? 'rgba(34, 197, 94, 0.26)' : 'rgba(56, 189, 248, 0.14)';
          ctx.fillRect(-hw + 2, -hh + 2, bay.w - 4, bay.h - 4);
        }
      }
    }

    if (bay.parkedByPlayer) {
      ctx.fillStyle = 'rgba(34, 197, 94, 0.18)';
      ctx.fillRect(-hw + 2, -hh + 2, bay.w - 4, bay.h - 4);
    }

    // Linie zatoki
    ctx.strokeStyle = bay.isHandicap ? '#93c5fd' : 'rgba(241, 245, 249, 0.78)';
    ctx.lineWidth = bay.isHandicap ? 3 : 2.5;
    ctx.beginPath();
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(-hw, hh);
    ctx.moveTo(hw, -hh);
    ctx.lineTo(hw, hh);
    ctx.stroke();

    // Symbol wózka inwalidzkiego na środku miejsca
    if (bay.isHandicap) {
      this.drawWheelchairSymbol(ctx, 0, 2, 1.05, '#ffffff');
    }

    // Ogranicznik kół po wewnętrznej stronie
    var stopY = bay.angle > 0 ? hh - 10 : -hh + 10;
    ctx.fillStyle = bay.isHandicap ? '#dbeafe' : '#cbd5e1';
    ctx.fillRect(-hw + 8, stopY - 2.5, bay.w - 16, 5);

    if (showNoPermitHint) {
      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 10px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Wymagana Karta ♿', 0, hh + 14);
    }

    ctx.restore();
  };

  Renderer.prototype.drawWheelchairSymbol = function (ctx, cx, cy, scale, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.strokeStyle = color || '#ffffff';
    ctx.fillStyle = color || '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Głowa
    ctx.beginPath();
    ctx.arc(0, -10, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Tułów i nogi
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(0, 2);
    ctx.lineTo(7, 2);
    ctx.lineTo(9, 9);
    ctx.stroke();

    // Koło
    ctx.beginPath();
    ctx.arc(-1.5, 4, 6.2, 0.35, Math.PI * 1.65);
    ctx.stroke();

    ctx.restore();
  };

  Renderer.prototype.drawRamps = function (ctx, floor, time) {
    for (var i = 0; i < floor.ramps.length; i++) {
      var ramp = floor.ramps[i];
      var tr = ramp.tunnelRect;

      ctx.save();
      // Tło tunelu rampy
      var grad = ctx.createLinearGradient(
        ramp.side === 'right' ? tr.x : tr.x + tr.w,
        tr.y,
        ramp.side === 'right' ? tr.x + tr.w : tr.x,
        tr.y
      );
      grad.addColorStop(0, '#334155');
      grad.addColorStop(0.55, '#1e293b');
      grad.addColorStop(1, '#090d14');
      ctx.fillStyle = grad;
      ctx.fillRect(tr.x, tr.y, tr.w, tr.h);

      // Poprzeczne rowki zjazdu/wjazdu
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 2;
      for (var rx = tr.x + 12; rx < tr.x + tr.w - 8; rx += 16) {
        ctx.beginPath();
        ctx.moveTo(rx, tr.y + 8);
        ctx.lineTo(rx, tr.y + tr.h - 8);
        ctx.stroke();
      }

      // Żółto-czarne krawężniki ochronne
      ctx.fillStyle = '#facc15';
      ctx.fillRect(tr.x, tr.y - 4, tr.w, 6);
      ctx.fillRect(tr.x, tr.y + tr.h - 2, tr.w, 6);

      // Animowane strzałki kierunku jazdy
      var dirSign = ramp.side === 'right' ? 1 : -1;
      var chevronPhase = (time * 2.2) % 1;
      for (var c = 0; c < 3; c++) {
        var frac = ((c / 3) + chevronPhase) % 1;
        var cx = ramp.side === 'right'
          ? tr.x + 18 + frac * (tr.w - 42)
          : tr.x + tr.w - 18 - frac * (tr.w - 42);
        var cy = tr.y + tr.h * 0.5;
        ctx.strokeStyle = ramp.dir === 'down' ? '#38bdf8' : '#4ade80';
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(frac * Math.PI);
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(cx - dirSign * 7, cy - 10);
        ctx.lineTo(cx + dirSign * 6, cy);
        ctx.lineTo(cx - dirSign * 7, cy + 10);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Tabliczka nad rampą
      var badgeX = tr.x + tr.w * 0.5;
      var badgeY = tr.y - 14;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = ramp.dir === 'down' ? '#38bdf8' : '#4ade80';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(badgeX - 64, badgeY - 12, 128, 20, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 10.5px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ramp.label, badgeX, badgeY - 2);
      ctx.restore();
    }
  };

  Renderer.prototype.drawPayStations = function (ctx, floor, state) {
    for (var i = 0; i < floor.payStations.length; i++) {
      var kasa = floor.payStations[i];
      var z = kasa.zone;
      var pulse = 0.38 + Math.sin(state.time * 4) * 0.18;

      ctx.save();
      // Strefa podjazdu do Kasy
      ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.strokeStyle = 'rgba(250, 204, 21, ' + pulse + ')';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(z.x, z.y, z.w, z.h);
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.font = 'bold 10px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KASA', z.x + z.w * 0.5, z.y + z.h - 8);

      // Obudowa Kasy Parkingowej Scheidt & Bachmann (wg zdjęcia: biała obudowa, grafitowy panel frontowy, ekran, terminal zbliżeniowy, cennik)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.beginPath();
      ctx.roundRect(kasa.x + 3, kasa.y + 4, kasa.w, kasa.h, 5);
      ctx.fill();

      // Zewnętrzna jasnoszara/biała obudowa
      ctx.fillStyle = '#eceef1';
      ctx.beginPath();
      ctx.roundRect(kasa.x, kasa.y, kasa.w, kasa.h, 5);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Wpuszczony ciemnografitowy panel centralny
      var px = kasa.x + 4;
      var py = kasa.y + 4;
      var pw = kasa.w - 8;
      var ph = kasa.h - 14;
      ctx.fillStyle = '#3b3e42';
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 2.5);
      ctx.fill();

      // Lewa strona: pionowy ekran dotykowy z zielonym nagłówkiem i 3 przyciskami
      var scrX = px + 2.5;
      var scrY = py + 2.5;
      var scrW = 15;
      var scrH = 22;
      ctx.fillStyle = '#e8eef2';
      ctx.fillRect(scrX, scrY, scrW, scrH);
      ctx.fillStyle = '#1e2a5a';
      ctx.fillRect(scrX, scrY, scrW, 2.5);
      ctx.fillStyle = '#2f9e5b';
      ctx.fillRect(scrX, scrY + 2.5, scrW, 3);
      for (var sb = 0; sb < 3; sb++) {
        ctx.fillStyle = '#2f8f54';
        ctx.fillRect(scrX + 2, scrY + 13 + sb * 2.7, scrW - 4, 1.8);
      }

      // Moduł biletu pod ekranem (niebieska etykieta + srebrna szczelina)
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(scrX + 2, scrY + scrH + 1.5, 11, 3.5);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(scrX + 3.5, scrY + scrH + 5.5, 8, 2.5);

      // Kropki głośnika i wrzut monet pośrodku góry
      ctx.fillStyle = '#111827';
      ctx.fillRect(px + 20, py + 3, 4, 4);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(px + 19, py + 12, 5, 3);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(px + 24.5, py + 12, 2, 4);

      // Prawa góra: terminal zbliżeniowy z niebieskim ekranem
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.roundRect(px + 29, py + 9, 9, 12, 1.5);
      ctx.fill();
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(px + 30.2, py + 10.2, 6.6, 8);

      // Środek-dół: biała tabliczka cennika z niebieskim znakiem P + wrzut banknotów po prawej
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(px + 21, py + 24, 12, 13);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px + 22, py + 25, 3.5, 3.5);
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(px + 22, py + 30, 4.5, 5);
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(px + 27.5, py + 30, 4.5, 5);

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px + 34.5, py + 26, 6, 4);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(px + 35, py + 31, 5, 3);

      // Dolna wnęka reszty (RESZTA) po lewej stronie panelu
      ctx.fillStyle = '#1f2328';
      ctx.fillRect(px + 2, py + ph - 8.5, 16, 6.5);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(px + 7, py + ph - 10.5, 6, 2);

      // Dolny biały pas obudowy z napisem SCHEIDT&BACHMANN i zamkiem
      ctx.fillStyle = '#111827';
      ctx.font = '900 4.6px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SCHEIDT&BACHMANN', kasa.x + kasa.w * 0.5 - 2, kasa.y + kasa.h - 3.5);
      ctx.fillStyle = '#27272a';
      ctx.fillRect(kasa.x + kasa.w - 9, kasa.y + kasa.h - 6.5, 4.5, 2.5);

      // Etykieta liczby dostępnych opcji nad obudową
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(kasa.x + kasa.w * 0.5 - 20, kasa.y - 13, 40, 11, 4);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 7.5px Segoe UI, sans-serif';
      ctx.fillText('KASA ' + kasa.items.length + '/3', kasa.x + kasa.w * 0.5, kasa.y - 5);
      ctx.restore();
    }
  };

  Renderer.prototype.drawHandicapBoxes = function (ctx, boxes, time) {
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i];
      if (box.collected) continue;

      var bob = Math.sin(time * 4 + box.phase) * 2.5;
      var pulse = 1 + Math.sin(time * 5 + box.phase) * 0.08;

      ctx.save();
      ctx.translate(box.x, box.y + bob);

      var halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 26 * pulse);
      halo.addColorStop(0, 'rgba(59, 130, 246, 0.55)');
      halo.addColorStop(1, 'rgba(59, 130, 246, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.roundRect(-12, -10 - bob * 0.5, 28, 28, 6);
      ctx.fill();

      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.roundRect(-14, -14, 28, 28, 6);
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#93c5fd';
      ctx.stroke();

      this.drawWheelchairSymbol(ctx, 0, 1, 0.8, '#ffffff');
      ctx.restore();
    }
  };

  Renderer.prototype.drawGate = function (ctx, gate, time, highlightButton) {
    // 1. Automat biletowy Scheidt & Bachmann (wg zdjęcia: ciemnoszara góra, biała podstawa z ostrzeżeniem i napisem SB)
    var k = gate.kiosk;
    var pedY = k.y + Math.floor(k.h * 0.56);
    var pedH = k.y + k.h - pedY;
    var headX = k.x - 2;
    var headY = k.y;
    var headW = k.w + 4;
    var headH = Math.ceil(k.h * 0.60);

    ctx.save();
    // Cień całego automatu
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.roundRect(k.x + 4, k.y + 5, k.w, k.h, 3);
    ctx.fill();

    // Biała dolna kolumna
    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(k.x, pedY, k.w, pedH);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(k.x, pedY, k.w, pedH);

    // Naklejka zakazu (czerwone kółko przekreślone po lewej stronie podstawy)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(k.x + 4, pedY + 6, 12, 16);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(k.x + 10, pedY + 15, 4.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(k.x + 7, pedY + 12);
    ctx.lineTo(k.x + 13, pedY + 18);
    ctx.stroke();

    // Pionowy napis SCHEIDT&BACHMANN / SB po prawej stronie białej podstawy
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(k.x + k.w - 8, pedY + 6, 2.2, pedH - 10);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 5px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SB', k.x + k.w - 6, pedY + 5);

    // Wystająca ciemnoszara górna głowica z zaokrąglonymi rogami
    ctx.fillStyle = '#44494f';
    ctx.beginPath();
    ctx.roundRect(headX, headY, headW, headH, 4);
    ctx.fill();
    ctx.strokeStyle = '#272b30';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Srebrno-szary ekran LCD (AVISTA PARKING)
    ctx.fillStyle = '#cfd8dc';
    ctx.fillRect(headX + 8, headY + 4, headW - 16, 10);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(headX + 18, headY + 6, 8, 6);

    // Kratka głośnika w prawym górnym rogu
    ctx.fillStyle = '#1f2937';
    for (var sr = 0; sr < 3; sr++) {
      for (var sc = 0; sc < 3; sc++) {
        ctx.fillRect(headX + headW - 6 + sc * 1.5, headY + 4 + sr * 1.5, 1, 1);
      }
    }

    // Rząd 5 małych białych przycisków pod ekranem + niebieski pasek INTERCOM
    for (var bi = 0; bi < 5; bi++) {
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(headX + 7 + bi * 5, headY + 15.5, 3, 2.4);
    }
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(headX + headW - 13, headY + 18.5, 9, 2);

    // Chromowana szczelina wydawania/wkładania biletu
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.roundRect(headX + 10, headY + 20.5, headW - 20, 4.5, 1.5);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.fillRect(headX + 12, headY + 22, headW - 24, 1.5);

    // Okrągły srebrny przycisk pod szczeliną (pulsuje gdy gracz jest w strefie)
    if (highlightButton) {
      var glowAlpha = 0.45 + Math.sin(time * 7) * 0.3;
      ctx.fillStyle = 'rgba(56, 189, 248, ' + glowAlpha + ')';
      ctx.beginPath();
      ctx.arc(headX + headW * 0.5, headY + 28, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.arc(headX + headW * 0.5, headY + 28, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Niebieska etykieta POBIERZ / WŁÓŻ BILET + skaner po lewej i czytnik NFC po prawej
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(headX + 11, headY + 31.5, headW - 22, 2.2);
    ctx.fillStyle = '#111827';
    ctx.fillRect(headX + 5, headY + headH - 9, 7, 5);
    ctx.fillStyle = '#2d3238';
    ctx.fillRect(headX + headW - 11, headY + headH - 11, 6, 8);
    ctx.restore();

    // 2. Biała kolumna napędu szlabanu z ciemnoszarą pokrywą i fotokomórką (wg zdjęcia 2)
    var h = gate.housing;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.roundRect(h.x + 3, h.y + 4, h.w, h.h, 3);
    ctx.fill();

    // Biała obudowa główna
    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(h.x, h.y + 5, h.w, h.h - 5);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(h.x, h.y + 5, h.w, h.h - 5);

    // Zaokrąglona ciemnoszara pokrywa górna
    ctx.fillStyle = '#3f444a';
    ctx.beginPath();
    ctx.roundRect(h.x - 1, h.y, h.w + 2, 10, [4, 4, 1, 1]);
    ctx.fill();

    // Czarna okrągła zaślepka osi i wystająca fotokomórka
    ctx.fillStyle = gate.broken ? '#dc2626' : '#111827';
    ctx.beginPath();
    ctx.arc(h.x + h.w * 0.35, h.y + 15, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#272b30';
    ctx.fillRect(h.x + h.w * 0.5 - 3.5, h.y + 22, 7, 9);
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(h.x + h.w * 0.5 - 1.5, h.y + 34, 3, 4);

    // Migająca lampka awarii na kolumnie podczas naprawy
    if (gate.broken) {
      var warnBright = Math.sin(time * 12) > 0;
      ctx.fillStyle = warnBright ? '#f59e0b' : '#dc2626';
      ctx.beginPath();
      ctx.arc(h.x + h.w * 0.5, h.y + 4, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. Aluminiowe ramię szlabanu (lub odpięte ramię na ziemi / w trakcie montażu)
    if (gate.broken) {
      if (gate.reattachProgress > 0.35) {
        var fracAttach = (gate.reattachProgress - 0.35) / 0.65;
        var dxAttach = gate.armEnd.x - gate.armStart.x;
        var curTipX = gate.armStart.x + dxAttach * fracAttach;
        var curTipY = gate.armStart.y - (1 - fracAttach) * 14;
        this.drawBarrierArmBar(ctx, gate.armStart.x, gate.armStart.y, curTipX, curTipY, null, time);
      } else if (gate.detachedArm && !gate.detachedArm.carried) {
        var arm = gate.detachedArm;
        var hl = arm.length * 0.5;
        var cosA = Math.cos(arm.angle);
        var sinA = Math.sin(arm.angle);
        this.drawBarrierArmBar(
          ctx,
          arm.x - cosA * hl,
          arm.y - sinA * hl,
          arm.x + cosA * hl,
          arm.y + sinA * hl,
          null,
          time
        );
      }
      return;
    }

    var lift = gate.openAmount;
    var dx = gate.armEnd.x - gate.armStart.x;
    var fullLen = Math.abs(dx);
    var dir = dx >= 0 ? 1 : -1;

    var tipX = gate.armStart.x + dir * fullLen * (1 - lift * 0.75);
    var tipY = gate.armStart.y - lift * 54;

    // Cień ramienia na kostce brukowej
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(gate.armStart.x, gate.armStart.y + 9);
    ctx.lineTo(gate.armStart.x + dir * fullLen * (1 - lift * 0.72), gate.armStart.y + 9 - lift * 12);
    ctx.stroke();
    ctx.restore();

    var led = gate.state === 'open' || gate.openAmount > 0.65 ? '#22c55e' : '#ff3b3b';
    this.drawBarrierArmBar(ctx, gate.armStart.x, gate.armStart.y, tipX, tipY, led, time);
  };

  Renderer.prototype.drawBarrierArmBar = function (ctx, x1, y1, x2, y2, ledColor, time) {
    var armSpanX = x2 - x1;
    var armSpanY = y2 - y1;

    ctx.save();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    var redBands = [
      [0.06, 0.145], [0.155, 0.24],
      [0.41, 0.495], [0.505, 0.59],
      [0.76, 0.845], [0.855, 0.94]
    ];
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 4.6;
    for (var rb = 0; rb < redBands.length; rb++) {
      var t0 = redBands[rb][0];
      var t1 = redBands[rb][1];
      ctx.beginPath();
      ctx.moveTo(x1 + armSpanX * t0, y1 + armSpanY * t0);
      ctx.lineTo(x1 + armSpanX * t1, y1 + armSpanY * t1);
      ctx.stroke();
    }

    if (ledColor) {
      ctx.strokeStyle = ledColor;
      ctx.shadowColor = ledColor;
      ctx.shadowBlur = 11 + Math.sin(time * 6) * 2;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1 + 4.5);
      ctx.lineTo(x2, y2 + 4.5);
      ctx.stroke();
    }
    ctx.restore();
  };

  Renderer.prototype.drawBarrierTechnician = function (ctx, repairSeq, time) {
    var tech = repairSeq.tech;
    if (!tech || !tech.visible) return;

    // Niesione ramię szlabanu (pod serwisantem/przed rękami)
    if (tech.carryingArm && repairSeq.gate && repairSeq.gate.detachedArm && repairSeq.phase !== 'repairing') {
      var arm = repairSeq.gate.detachedArm;
      var hl = arm.length * 0.42;
      var perp = tech.angle + Math.PI * 0.5;
      var ax = tech.x + Math.cos(tech.angle) * 8;
      var ay = tech.y + Math.sin(tech.angle) * 8;
      this.drawBarrierArmBar(
        ctx,
        ax - Math.cos(perp) * hl,
        ay - Math.sin(perp) * hl,
        ax + Math.cos(perp) * hl,
        ay + Math.sin(perp) * hl,
        null,
        time
      );
    }

    ctx.save();
    ctx.translate(tech.x, tech.y);
    ctx.rotate(tech.angle);

    // Cień
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.arc(2, 2, 10, 0, Math.PI * 2);
    ctx.fill();

    // Buty robocze
    var step = Math.sin(tech.walkPhase) * 3.2;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(step, -5, 3, 0, Math.PI * 2);
    ctx.arc(-step, 5, 3, 0, Math.PI * 2);
    ctx.fill();

    // Granatowy kombinezon S&B + żółta kamizelka odblaskowa
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2, -7);
    ctx.lineTo(-2, 7);
    ctx.moveTo(2, -7);
    ctx.lineTo(2, 7);
    ctx.stroke();

    // Klucz francuski w prawej ręce podczas naprawy
    if (repairSeq.phase === 'repairing') {
      var wrenchSwing = Math.sin(tech.repairPhase) * 0.55;
      ctx.save();
      ctx.translate(6, 5);
      ctx.rotate(wrenchSwing);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, -1.5, 11, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(11, 0, 3, 0.4, Math.PI * 1.6);
      ctx.fill();
      ctx.restore();
    }

    // Kask / czapka serwisowa z niebieskim paskiem S&B
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(1, 0, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(3.5, -2.5, 3, 5);
    ctx.restore();

    // Etykieta SERWIS S&B
    ctx.save();
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 10px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.strokeText('SERWIS S&B', tech.x, tech.y - 16);
    ctx.fillText('SERWIS S&B', tech.x, tech.y - 16);
    ctx.restore();

    // Pierścień postępu naprawy nad kolumną szlabanu
    if (repairSeq.phase === 'repairing') {
      var h = repairSeq.gate.housing;
      var cx = h.x + h.w * 0.5;
      var cy = h.y - 14;
      var prog = Math.min(1, repairSeq.repairTimer / repairSeq.repairDuration);

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 18, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * prog);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.lineWidth = 3;
      ctx.strokeText('Naprawa szlabanu...', cx, cy - 24);
      ctx.fillText('Naprawa szlabanu...', cx, cy - 24);
      ctx.restore();
    }
  };

  Renderer.prototype.drawCar = function (ctx, car, isPlayer, hornActive, buffs) {
    var len = car.length || 68;
    var wid = car.width || 34;
    var style = car.style || { body: '#64748b', roof: '#94a3b8', accent: '#334155', type: 'sedan' };

    ctx.save();
    if (typeof car.alpha === 'number' && car.alpha < 1) {
      ctx.globalAlpha = PG.Physics.clamp(car.alpha, 0, 1);
    }
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);

    // Ochronna tarcza Polisy AC wokół auta gracza
    if (isPlayer && buffs && buffs.acActive) {
      var acPulse = 0.55 + Math.sin((buffs.time || 0) * 5) * 0.25;
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, ' + acPulse + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, len * 0.62, wid * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Radar Ochrony pieszych przed autem gracza
    if (isPlayer && buffs && buffs.pedGuardActive) {
      var pgPulse = 0.45 + Math.sin((buffs.time || 0) * 6) * 0.25;
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 197, 94, ' + pgPulse + ')';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(len * 0.35, 0, 42, -0.55, 0.55);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(len * 0.35, 0, 56, -0.45, 0.45);
      ctx.stroke();
      ctx.restore();
    }

    // Kółka przednie (skrętne) i tylne
    var wheelOffsetX = len * 0.3;
    var wheelOffsetY = wid * 0.48;
    ctx.fillStyle = '#111827';
    // Tylne
    ctx.fillRect(-wheelOffsetX - 7, -wheelOffsetY - 2, 14, 4);
    ctx.fillRect(-wheelOffsetX - 7, wheelOffsetY - 2, 14, 4);
    // Przednie ze skrętem
    var sa = car.steerAngle || 0;
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.translate(wheelOffsetX, s * wheelOffsetY);
      ctx.rotate(sa);
      ctx.fillRect(-7, -2, 14, 4);
      ctx.restore();
    }

    // Cień nadwozia
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.roundRect(-len * 0.5 + 3, -wid * 0.5 + 4, len, wid, 7);
    ctx.fill();

    // Karoseria
    ctx.fillStyle = style.body;
    ctx.beginPath();
    ctx.roundRect(-len * 0.5, -wid * 0.5, len, wid, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Błysk przy uderzeniu
    if (isPlayer && car.hitFlash > 0) {
      ctx.fillStyle = 'rgba(239, 68, 68, ' + (car.hitFlash * 0.8) + ')';
      ctx.beginPath();
      ctx.roundRect(-len * 0.5, -wid * 0.5, len, wid, 7);
      ctx.fill();
    }

    // Szyba przednia i tylna
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-len * 0.28, -wid * 0.39, len * 0.55, wid * 0.78, 4);
    ctx.fill();

    // Dach
    ctx.fillStyle = style.roof;
    var roofLen = style.type === 'van' || style.type === 'wagon' ? len * 0.42 : len * 0.32;
    ctx.beginPath();
    ctx.roundRect(-len * 0.19, -wid * 0.34, roofLen, wid * 0.68, 3);
    ctx.fill();

    // Lusterka boczne
    ctx.fillStyle = style.accent;
    ctx.fillRect(len * 0.1, -wid * 0.5 - 3, 5, 3);
    ctx.fillRect(len * 0.1, wid * 0.5, 5, 3);

    // Reflektory przednie
    ctx.fillStyle = isPlayer ? '#fef08a' : '#fef9c3';
    ctx.fillRect(len * 0.5 - 3, -wid * 0.38, 3, 6);
    ctx.fillRect(len * 0.5 - 3, wid * 0.38 - 6, 3, 6);

    if (isPlayer) {
      // Delikatne stożki świateł przednich
      var beam = ctx.createLinearGradient(len * 0.5, 0, len * 0.5 + 95, 0);
      beam.addColorStop(0, 'rgba(254, 240, 138, 0.22)');
      beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(len * 0.5, -wid * 0.36);
      ctx.lineTo(len * 0.5 + 95, -wid * 1.1);
      ctx.lineTo(len * 0.5 + 95, wid * 1.1);
      ctx.lineTo(len * 0.5, wid * 0.36);
      ctx.closePath();
      ctx.fill();
    }

    // Światła stopu i cofania
    ctx.fillStyle = car.braking ? '#ff2a2a' : '#991b1b';
    ctx.fillRect(-len * 0.5, -wid * 0.38, 3, 6);
    ctx.fillRect(-len * 0.5, wid * 0.38 - 6, 3, 6);
    if (car.reversing) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-len * 0.5, -4, 3, 8);
    }

    ctx.restore();

    if (hornActive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(car.x, car.y, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  };

  Renderer.prototype.drawPoliceCar = function (ctx, car, sirenPhase) {
    var len = car.length;
    var wid = car.width;

    ctx.save();
    if (typeof car.alpha === 'number' && car.alpha < 1) {
      ctx.globalAlpha = PG.Physics.clamp(car.alpha, 0, 1);
    }
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);

    // Cień
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.roundRect(-len * 0.5 + 3, -wid * 0.5 + 4, len, wid, 7);
    ctx.fill();

    // Srebrny radiowóz polskiej Policji
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.roundRect(-len * 0.5, -wid * 0.5, len, wid, 7);
    ctx.fill();

    // Niebieski pas odblaskowy
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(-len * 0.45, -wid * 0.5, len * 0.9, 5);
    ctx.fillRect(-len * 0.45, wid * 0.5 - 5, len * 0.9, 5);

    // Szyby i dach
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-len * 0.28, -wid * 0.38, len * 0.55, wid * 0.76, 4);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(-len * 0.16, -wid * 0.32, len * 0.3, wid * 0.64, 3);
    ctx.fill();

    // Kogut policyjny (migający niebieski i czerwony)
    var blueBright = Math.sin(sirenPhase) > 0;
    ctx.fillStyle = blueBright ? '#3b82f6' : '#1e3a8a';
    ctx.fillRect(-4, -wid * 0.28, 8, wid * 0.28);
    ctx.fillStyle = !blueBright ? '#ef4444' : '#7f1d1d';
    ctx.fillRect(-4, 0, 8, wid * 0.28);

    // Łuna syren
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = blueBright ? '#3b82f6' : '#ef4444';
    ctx.beginPath();
    ctx.arc(0, blueBright ? -10 : 10, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.restore();

    // Napis POLICJA ponad radiowozem
    ctx.save();
    ctx.fillStyle = '#93c5fd';
    ctx.font = 'bold 10px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POLICJA', car.x, car.y - 24);
    ctx.restore();
  };

  Renderer.prototype.drawPoliceOfficer = function (ctx, off) {
    ctx.save();
    ctx.translate(off.x, off.y);
    ctx.rotate(off.angle);

    var step = Math.sin(off.walkPhase) * 3;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(step, -5, 3, 0, Math.PI * 2);
    ctx.arc(-step, 5, 3, 0, Math.PI * 2);
    ctx.fill();

    // Granatowy mundur
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Czapka policyjna
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(1, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(4, -2, 2.5, 4);

    ctx.restore();
  };

  Renderer.prototype.drawPedestrian = function (ctx, ped, time) {
    ctx.save();
    ctx.translate(ped.x, ped.y);

    if (ped.hit) {
      ctx.rotate(time * 4);
      ctx.fillStyle = ped.shirtColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      for (var s = 0; s < 3; s++) {
        var ang = time * 6 + s * ((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 14, Math.sin(ang) * 14, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    ctx.rotate(ped.angle);
    var swing = Math.sin(ped.walkPhase) * 3.5;

    // Cień
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.arc(2, 2, 9, 0, Math.PI * 2);
    ctx.fill();

    // Stopy
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(swing, -4.5, 2.8, 0, Math.PI * 2);
    ctx.arc(-swing, 4.5, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Tułów
    ctx.fillStyle = ped.shirtColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Torba z zakupami
    if (ped.hasBag) {
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-3, 8, 6, 4);
    }

    // Głowa
    ctx.fillStyle = '#fcd5b5';
    ctx.beginPath();
    ctx.arc(1.5, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ped.hairColor;
    ctx.beginPath();
    ctx.arc(0, 0, 4.6, Math.PI * 0.45, Math.PI * 1.55);
    ctx.fill();

    ctx.restore();

    // Wykrzyknik po użyciu klaksonu lub podczas ucieczki
    if (ped.fleeTimer > 0) {
      ctx.save();
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 16px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!!', ped.x, ped.y - 14);
      ctx.restore();
    } else if (ped.alertTimer > 0) {
      ctx.save();
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 16px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', ped.x, ped.y - 14);
      ctx.restore();
    }
  };

  Renderer.prototype.drawSkidsAndRings = function (ctx, state) {
    // Pierścień postępu parkowania
    if (state.parkingBay && state.parkingProgress > 0) {
      var bay = state.parkingBay;
      ctx.save();
      ctx.beginPath();
      ctx.arc(bay.x, bay.y, 34, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(
        bay.x,
        bay.y,
        34,
        -Math.PI * 0.5,
        -Math.PI * 0.5 + Math.PI * 2 * state.parkingProgress
      );
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Parkowanie...', bay.x, bay.y - 44);
      ctx.restore();
    }
  };

  Renderer.prototype.drawTokens = function (ctx, tokens, time) {
    for (var i = 0; i < tokens.length; i++) {
      var token = tokens[i];
      if (token.collected) continue;

      var bob = Math.sin(time * 4 + token.phase) * 2.5;
      var pulse = 1 + Math.sin(time * 5 + token.phase) * 0.08;

      ctx.save();
      ctx.translate(token.x, token.y + bob);

      // Złota poświata pod żetonem
      var halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 26 * pulse);
      halo.addColorStop(0, 'rgba(250, 204, 21, 0.55)');
      halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Cień na asfalcie
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.arc(2, 4 - bob * 0.5, 16, 0, Math.PI * 2);
      ctx.fill();

      // Biały krążek ze złotą obwódką
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#f59e0b';
      ctx.stroke();

      if (this.logoLoaded) {
        ctx.drawImage(this.bachmannLogo, -12, -11, 24, 22);
      } else {
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 11px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SB', 0, 1);
      }

      ctx.restore();
    }
  };

  Renderer.prototype.drawParticles = function (ctx, particles) {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  Renderer.prototype.drawPopups = function (ctx, popups) {
    for (var i = 0; i < popups.length; i++) {
      var pop = popups[i];
      var alpha = Math.min(1, pop.life / 0.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 17px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  };

  Renderer.prototype.drawNavigationArrow = function (ctx, state) {
    var floor = state.floor;
    if (!floor) return;

    var tx = null;
    var ty = null;
    var label = '';
    var color = '#22c55e';
    var textColor = '#bbf7d0';

    if (state.mode === 'SEARCHING') {
      var hasPlayableSpotHere =
        floor.freeSpotsCount > 0 || (state.hasHandicapPermit && floor.handicapFreeCount > 0);
      if (hasPlayableSpotHere || !state.level.isMultiFloor) return;

      for (var r = 0; r < floor.ramps.length; r++) {
        if (floor.ramps[r].dir === 'down') {
          var tr = floor.ramps[r].tunnelRect;
          tx = tr.x + tr.w * 0.5;
          ty = tr.y + tr.h * 0.5;
          label = floor.ramps[r].label;
          color = '#38bdf8';
          textColor = '#bae6fd';
          break;
        }
      }
    } else if (state.mode === 'PARKED_EXITING') {
      if (state.activeFloorIdx === state.level.exitFloorIdx && floor.exitGate) {
        tx = floor.exitGate.armStart.x - 45;
        ty = floor.exitGate.armStart.y;
        label = 'WYJAZD';
      } else {
        var neededDir = state.level.exitFloorIdx < state.activeFloorIdx ? 'up' : 'down';
        for (var r2 = 0; r2 < floor.ramps.length; r2++) {
          if (floor.ramps[r2].dir === neededDir) {
            var tr2 = floor.ramps[r2].tunnelRect;
            tx = tr2.x + tr2.w * 0.5;
            ty = tr2.y + tr2.h * 0.5;
            label = floor.ramps[r2].label;
            break;
          }
        }
      }
    }

    if (tx === null || ty === null) return;

    var dx = tx - this.camX;
    var dy = ty - this.camY;
    var dist = Math.hypot(dx, dy);
    if (dist < 220) return;

    var ang = Math.atan2(dy, dx);
    var rDist = Math.min(this.width, this.height) * 0.36;
    var ax = this.width * 0.5 + Math.cos(ang) * rDist;
    var ay = this.height * 0.5 + Math.sin(ang) * rDist;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = textColor;
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, -16);
    ctx.restore();
  };

  Renderer.prototype.drawFloorTransition = function (ctx, transition) {
    var alpha = Math.min(0.88, (transition.timer / transition.duration) * 0.88);
    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 20, ' + alpha + ')';
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.fillStyle = 'rgba(248, 250, 252, ' + Math.min(1, alpha * 1.4) + ')';
    ctx.font = '800 32px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(transition.label.toUpperCase(), this.width * 0.5, this.height * 0.5);
    ctx.restore();
  };

  Renderer.prototype.drawMinimap = function (ctx, level, player, state) {
    var showExitHighlight = state.mode === 'PARKED_EXITING';
    var compactLayout = !!(state.touchEnabled || this.width <= 860);
    var maxW = compactLayout ? 116 : 165;
    var maxH = compactLayout ? 98 : 140;
    var scale = Math.min(maxW / level.width, maxH / level.height);
    var mw = level.width * scale;
    var mh = level.height * scale;
    var mx = this.width - mw - (compactLayout ? 12 : 16);
    var my = compactLayout ? 86 : this.height - mh - 16;

    ctx.save();
    ctx.fillStyle = 'rgba(13, 18, 26, 0.85)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(mx - 6, my - 22, mw + 12, mh + 28, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px Segoe UI, sans-serif';
    var mapTitle = state.level && state.level.isMultiFloor
      ? 'MAPA — ' + level.floorLabel.toUpperCase()
      : 'MAPA PARKINGU';
    ctx.fillText(mapTitle, mx, my - 8);

    // Plac
    ctx.fillStyle = '#2b323d';
    ctx.fillRect(
      mx + level.lotBounds.x * scale,
      my + level.lotBounds.y * scale,
      level.lotBounds.w * scale,
      level.lotBounds.h * scale
    );

    // Budynek
    ctx.fillStyle = '#14181f';
    ctx.fillRect(mx, my, level.building.w * scale, level.building.h * scale);

    // Rzędy miejsc (z zaznaczeniem miejsca dla inwalidów na niebiesko, bez zdradzania zwykłych wolnych miejsc)
    for (var i = 0; i < level.bays.length; i++) {
      var b = level.bays[i];
      ctx.fillStyle = b.isHandicap ? '#2563eb' : '#475569';
      ctx.fillRect(
        mx + (b.x - b.w * 0.45) * scale,
        my + (b.y - b.h * 0.45) * scale,
        b.w * 0.9 * scale,
        b.h * 0.9 * scale
      );
    }

    // Wycięcia kształtu i przegrody labiryntu na minimapie
    if (level.cutoutZones) {
      for (var czi = 0; czi < level.cutoutZones.length; czi++) {
        var cz = level.cutoutZones[czi];
        ctx.fillStyle = cz.kind === 'garden' ? '#244726' : '#14181f';
        ctx.fillRect(mx + cz.x * scale, my + cz.y * scale, cz.w * scale, cz.h * scale);
      }
    }
    if (level.mazeBarriers) {
      ctx.fillStyle = '#f59e0b';
      for (var mbi = 0; mbi < level.mazeBarriers.length; mbi++) {
        var bar = level.mazeBarriers[mbi];
        ctx.fillRect(
          mx + bar.x * scale,
          my + bar.y * scale,
          Math.max(2, bar.w * scale),
          Math.max(2, bar.h * scale)
        );
      }
    }

    // Rampy na minimapie
    if (level.ramps) {
      for (var ri = 0; ri < level.ramps.length; ri++) {
        var rmp = level.ramps[ri];
        ctx.fillStyle = rmp.dir === 'down' ? '#38bdf8' : '#a855f7';
        ctx.fillRect(
          mx + rmp.tunnelRect.x * scale,
          my + rmp.tunnelRect.y * scale,
          Math.max(4, rmp.tunnelRect.w * scale),
          Math.max(4, rmp.tunnelRect.h * scale)
        );
      }
    }

    // Kasa Parkingowa na minimapie
    if (level.payStations) {
      ctx.fillStyle = '#facc15';
      for (var ki = 0; ki < level.payStations.length; ki++) {
        var ks = level.payStations[ki];
        ctx.fillRect(
          mx + ks.x * scale,
          my + ks.y * scale,
          Math.max(5, ks.w * scale),
          Math.max(5, ks.h * scale)
        );
      }
    }

    // Wjazd i wyjazd
    if (level.entryApron) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(
        mx + level.entryApron.x * scale,
        my + level.entryApron.y * scale,
        level.entryApron.w * scale,
        level.entryApron.h * scale * 0.6
      );
    }
    if (level.exitApron) {
      ctx.fillStyle = showExitHighlight ? '#22c55e' : '#f59e0b';
      ctx.fillRect(
        mx + level.exitApron.x * scale,
        my + level.exitApron.y * scale,
        level.exitApron.w * scale,
        level.exitApron.h * scale * 0.6
      );
    }

    // Pozycja gracza
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(mx + player.x * scale, my + player.y * scale, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  };

  PG.Renderer = Renderer;
})(window);
