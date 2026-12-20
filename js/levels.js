(function (global) {
  'use strict';

  var PG = (global.ParkingGame = global.ParkingGame || {});

  var LEVEL_SPECS = [
    {
      level: 1,
      name: 'Mały Parking',
      blocks: 2,
      wings: 1,
      baysPerWing: 6,
      freeSpots: 3,
      aiCount: 2,
      aiSpeed: 92,
      pedCount: 7,
      tokenCount: 3,
      mazeMode: 'open',
      floorCount: 1,
      exitFloorIdx: 0,
      handicapBoxesTotal: 1
    },
    {
      level: 2,
      name: 'Zakręt Osiedlowy',
      blocks: 2,
      wings: 2,
      baysPerWing: 5,
      freeSpots: 3,
      aiCount: 4,
      aiSpeed: 106,
      pedCount: 12,
      tokenCount: 4,
      mazeMode: 'l-bend',
      floorCount: 1,
      exitFloorIdx: 0,
      handicapBoxesTotal: 1
    },
    {
      level: 3,
      name: 'Parking Podziemny',
      blocks: 2,
      wings: 2,
      baysPerWing: 6,
      freeSpots: 2,
      aiCount: 6,
      aiSpeed: 118,
      pedCount: 18,
      tokenCount: 5,
      mazeMode: 's-curve',
      floorCount: 2,
      exitFloorIdx: 1,
      handicapBoxesTotal: 2
    },
    {
      level: 4,
      name: 'Dwupoziomowy Labirynt',
      blocks: 3,
      wings: 2,
      baysPerWing: 5,
      freeSpots: 2,
      aiCount: 9,
      aiSpeed: 130,
      pedCount: 24,
      tokenCount: 6,
      mazeMode: 'maze',
      floorCount: 2,
      exitFloorIdx: 0,
      handicapBoxesTotal: 2
    },
    {
      level: 5,
      name: 'Trzypoziomowa Galeria',
      blocks: 3,
      wings: 2,
      baysPerWing: 6,
      freeSpots: 1,
      aiCount: 12,
      aiSpeed: 142,
      pedCount: 30,
      tokenCount: 7,
      mazeMode: 'maze',
      floorCount: 3,
      exitFloorIdx: 0,
      handicapBoxesTotal: 2
    }
  ];

  function getSpec(levelNum) {
    if (levelNum <= LEVEL_SPECS.length) {
      return LEVEL_SPECS[levelNum - 1];
    }
    var extra = levelNum - LEVEL_SPECS.length;
    return {
      level: levelNum,
      name: 'Wielopoziomowy Labirynt #' + levelNum,
      blocks: 3 + Math.min(2, Math.floor(extra / 2)),
      wings: 2 + (extra >= 2 ? 1 : 0),
      baysPerWing: 6 + Math.min(2, Math.floor(extra / 2)),
      freeSpots: 1,
      aiCount: 12 + extra * 2,
      aiSpeed: Math.min(182, 144 + extra * 6),
      pedCount: 30 + extra * 5,
      tokenCount: Math.min(10, 7 + extra),
      mazeMode: 'maze',
      floorCount: 3,
      exitFloorIdx: levelNum % 2 === 0 ? 0 : 1,
      handicapBoxesTotal: 2
    };
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function distPointToRect(px, py, rect) {
    var cx = Math.max(rect.x, Math.min(px, rect.x + rect.w));
    var cy = Math.max(rect.y, Math.min(py, rect.y + rect.h));
    return Math.hypot(px - cx, py - cy);
  }

  function getFloorLabel(floorIndex) {
    if (floorIndex === 0) return 'Parter (0)';
    return 'Poziom -' + floorIndex;
  }

  function splitVerticalWallAroundOpenings(x, w, yStart, yEnd, openings) {
    var sorted = openings.slice().sort(function (a, b) {
      return a.y1 - b.y1;
    });
    var segments = [];
    var curY = yStart;
    for (var i = 0; i < sorted.length; i++) {
      var op = sorted[i];
      if (op.y1 > curY) {
        segments.push({ x: x, y: curY, w: w, h: op.y1 - curY });
      }
      curY = Math.max(curY, op.y2);
    }
    if (curY < yEnd) {
      segments.push({ x: x, y: curY, w: w, h: yEnd - curY });
    }
    return segments;
  }

  function buildPayStationPresets(spec) {
    if (spec.floorCount === 1) {
      return [['pay_stay', 'ac_policy', 'ped_guard']];
    }
    if (spec.floorCount === 2) {
      if (spec.level === 3) {
        return [
          ['ac_policy', 'ped_guard'],
          ['pay_stay', 'ac_policy']
        ];
      }
      var variants2 = [
        [['pay_stay', 'ped_guard'], ['ac_policy']],
        [['ac_policy', 'ped_guard'], ['pay_stay']],
        [['pay_stay', 'ac_policy'], ['ped_guard', 'pay_stay']]
      ];
      return variants2[spec.level % variants2.length];
    }
    var variants3 = [
      [['ac_policy', 'ped_guard'], ['pay_stay'], ['pay_stay', 'ac_policy']],
      [['ped_guard'], ['pay_stay', 'ac_policy'], ['pay_stay', 'ped_guard']],
      [['pay_stay', 'ped_guard'], ['ac_policy'], ['pay_stay']]
    ];
    return variants3[spec.level % variants3.length];
  }

  var PARKED_PALETTE = [
    { body: '#d9dde3', roof: '#eef1f5', type: 'hatch', accent: '#94a3b8' },
    { body: '#374151', roof: '#4b5563', type: 'sedan', accent: '#1f2937' },
    { body: '#b91c1c', roof: '#dc2626', type: 'hatch', accent: '#7f1d1d' },
    { body: '#1e3a8a', roof: '#2563eb', type: 'wagon', accent: '#172554' },
    { body: '#9ca3af', roof: '#cbd5e1', type: 'suv', accent: '#64748b' },
    { body: '#0f766e', roof: '#14b8a6', type: 'sedan', accent: '#115e59' },
    { body: '#78350f', roof: '#b45309', type: 'suv', accent: '#451a03' },
    { body: '#4338ca', roof: '#6366f1', type: 'hatch', accent: '#312e81' },
    { body: '#e5e7eb', roof: '#ffffff', type: 'van', accent: '#9ca3af' },
    { body: '#1f2937', roof: '#334155', type: 'wagon', accent: '#0f172a' }
  ];

  function generateFloor(spec, floorCfg) {
    var floorIndex = floorCfg.floorIndex;
    var floorLabel = getFloorLabel(floorIndex);
    var theme = floorIndex === 0 ? 'surface' : 'underground';

    var bayW = 50;
    var bayH = 88;
    var medianH = 12;
    var blockH = bayH * 2 + medianH;
    var aisleH = 128;
    var roadW = 136;

    var hasRamps = floorCfg.hasDownRamp || floorCfg.hasUpRamp;
    var sideMargin = hasRamps ? 180 : 90;

    var baysPerWing = spec.baysPerWing;
    var wingW = baysPerWing * bayW;
    var lotInnerW = spec.wings * wingW + (spec.wings + 1) * roadW;
    var lotLeft = sideMargin;
    var lotRight = lotLeft + lotInnerW;
    var worldW = lotRight + sideMargin;

    var buildingH = 130;
    var sidewalkH = 70;
    var lotTop = buildingH + sidewalkH; // 200
    var lotInnerH = aisleH * (spec.blocks + 1) + blockH * spec.blocks;
    var lotBottom = lotTop + lotInnerH;
    var apronLen = 300;
    var worldH = lotBottom + apronLen + 40;

    var wingStartXs = [];
    for (var wi = 0; wi < spec.wings; wi++) {
      wingStartXs.push(lotLeft + roadW + wi * (wingW + roadW));
    }

    var roadXs = [];
    for (var ri = 0; ri <= spec.wings; ri++) {
      roadXs.push(lotLeft + roadW * 0.5 + ri * (wingW + roadW));
    }

    var leftRoadX = roadXs[0];
    var rightRoadX = roadXs[roadXs.length - 1];

    var entryLaneW = 114;
    var exitLaneW = 114;
    var entryCenterX = leftRoadX;
    var exitCenterX = rightRoadX;

    var building = {
      x: 0,
      y: 0,
      w: worldW,
      h: buildingH,
      doors: [
        { x: worldW * 0.5 - 75, y: buildingH - 12, w: 150, h: 12 }
      ]
    };

    var sidewalk = {
      x: lotLeft,
      y: buildingH,
      w: lotInnerW,
      h: sidewalkH
    };

    var lotBounds = {
      x: lotLeft,
      y: lotTop,
      w: lotInnerW,
      h: lotInnerH
    };

    var entryApron = floorCfg.hasEntry
      ? {
          x: entryCenterX - entryLaneW * 0.5,
          y: lotBottom,
          w: entryLaneW,
          h: apronLen
        }
      : null;

    var exitApron = floorCfg.hasExit
      ? {
          x: exitCenterX - exitLaneW * 0.5,
          y: lotBottom,
          w: exitLaneW,
          h: apronLen
        }
      : null;

    var grassIslands = [];
    var curbs = [];
    if (entryApron) {
      grassIslands.push({ x: entryApron.x - 86, y: lotBottom + 6, w: 80, h: apronLen - 20 });
      grassIslands.push({ x: entryApron.x + entryApron.w + 6, y: lotBottom + 6, w: 72, h: apronLen - 20 });
      curbs.push({ x: entryApron.x - 6, y: lotBottom, w: 6, h: apronLen });
      curbs.push({ x: entryApron.x + entryApron.w, y: lotBottom, w: 6, h: apronLen });
    }
    if (exitApron) {
      grassIslands.push({ x: exitApron.x - 78, y: lotBottom + 6, w: 72, h: apronLen - 20 });
      grassIslands.push({ x: exitApron.x + exitApron.w + 6, y: lotBottom + 6, w: 86, h: apronLen - 20 });
      curbs.push({ x: exitApron.x - 6, y: lotBottom, w: 6, h: apronLen });
      curbs.push({ x: exitApron.x + exitApron.w, y: lotBottom, w: 6, h: apronLen });
    }

    var aisleYs = [];
    for (var a = 0; a <= spec.blocks; a++) {
      aisleYs.push(lotTop + a * (aisleH + blockH) + aisleH * 0.5);
    }

    // Rampy międzypoziomowe
    var ramps = [];
    var leftOpenings = [];
    var rightOpenings = [];
    var rampTunnelWalls = [];

    if (floorCfg.hasDownRamp) {
      var downAisleIdx = floorIndex === 0 ? 0 : Math.min(1, aisleYs.length - 1);
      var downY = aisleYs[downAisleIdx];
      var downTunnel = { x: lotRight, y: downY - 46, w: 136, h: 92 };
      var downTrigger = { x: lotRight + 68, y: downY - 44, w: 68, h: 88 };
      var downTarget = floorIndex + 1;
      ramps.push({
        id: 'ramp_down_' + floorIndex,
        dir: 'down',
        targetFloor: downTarget,
        label: 'ZJAZD ▼ ' + getFloorLabel(downTarget).toUpperCase(),
        side: 'right',
        tunnelRect: downTunnel,
        triggerRect: downTrigger,
        spawnPoint: { x: lotRight + 16, y: downY, angle: Math.PI }
      });
      rightOpenings.push({ y1: downTunnel.y, y2: downTunnel.y + downTunnel.h });
      rampTunnelWalls.push({ x: downTunnel.x, y: downTunnel.y - 16, w: downTunnel.w, h: 16 });
      rampTunnelWalls.push({ x: downTunnel.x, y: downTunnel.y + downTunnel.h, w: downTunnel.w, h: 16 });
      rampTunnelWalls.push({ x: downTunnel.x + downTunnel.w, y: downTunnel.y - 16, w: 16, h: downTunnel.h + 32 });
    }

    if (floorCfg.hasUpRamp) {
      var upAisleIdx = 0;
      var upY = aisleYs[upAisleIdx];
      var upTunnel = { x: lotLeft - 136, y: upY - 46, w: 136, h: 92 };
      var upTrigger = { x: lotLeft - 136, y: upY - 44, w: 68, h: 88 };
      var upTarget = floorIndex - 1;
      ramps.push({
        id: 'ramp_up_' + floorIndex,
        dir: 'up',
        targetFloor: upTarget,
        label: 'WJAZD ▲ ' + getFloorLabel(upTarget).toUpperCase(),
        side: 'left',
        tunnelRect: upTunnel,
        triggerRect: upTrigger,
        spawnPoint: { x: lotLeft - 16, y: upY, angle: 0 }
      });
      leftOpenings.push({ y1: upTunnel.y, y2: upTunnel.y + upTunnel.h });
      rampTunnelWalls.push({ x: upTunnel.x, y: upTunnel.y - 16, w: upTunnel.w, h: 16 });
      rampTunnelWalls.push({ x: upTunnel.x, y: upTunnel.y + upTunnel.h, w: upTunnel.w, h: 16 });
      rampTunnelWalls.push({ x: upTunnel.x - 16, y: upTunnel.y - 16, w: 16, h: upTunnel.h + 32 });
    }

    // Kasa Parkingowa na górnym chodniku przy pierwszej alejce
    var numRoads = roadXs.length;
    var kasaRoadCol = numRoads >= 3 ? Math.floor(numRoads / 2) : 1;
    var kasaCenterX = numRoads >= 3 ? roadXs[kasaRoadCol] : Math.round((roadXs[0] + roadXs[1]) * 0.5);
    var kasaW = 50;
    var kasaH = 62;
    var kasaX = kasaCenterX - kasaW * 0.5;
    var kasaY = lotTop - 64;

    var payStations = [
      {
        id: 'kasa_f' + floorIndex,
        x: kasaX,
        y: kasaY,
        w: kasaW,
        h: kasaH,
        zone: { x: kasaX - 22, y: lotTop + 2, w: kasaW + 44, h: 66 },
        items: floorCfg.payStationItems.slice()
      }
    ];

    // Słupki przed galerią z przerwami na przejścia dla pieszych oraz kasę
    var crosswalkXs = roadXs.slice();
    var bollards = [];
    for (var bx = lotLeft + 24; bx <= lotRight - 24; bx += 42) {
      var nearCross = false;
      for (var ci = 0; ci < crosswalkXs.length; ci++) {
        if (Math.abs(bx - crosswalkXs[ci]) < 48) {
          nearCross = true;
          break;
        }
      }
      if (!nearCross && Math.abs(bx - kasaCenterX) >= 46) {
        bollards.push({ x: bx, y: lotTop - 5, r: 5 });
      }
    }

    // Bramki wjazdowa i wyjazdowa Scheidt & Bachmann
    var entryBarrierY = lotBottom + 34;
    var exitBarrierY = lotBottom + 102;

    var entryGate = entryApron
      ? {
          type: 'entry',
          label: 'WJAZD',
          kiosk: { x: entryApron.x - 42, y: lotBottom + 104, w: 34, h: 64 },
          housing: { x: entryApron.x - 28, y: entryBarrierY - 22, w: 26, h: 40 },
          armStart: { x: entryApron.x - 2, y: entryBarrierY },
          armEnd: { x: entryApron.x + entryApron.w - 4, y: entryBarrierY },
          barrierRect: { x: entryApron.x, y: entryBarrierY - 7, w: entryApron.w, h: 14 },
          ticketZone: { x: entryApron.x + 4, y: lotBottom + 54, w: entryApron.w - 8, h: 120 },
          passLineY: lotBottom + 8,
          openAmount: 0,
          state: 'closed',
          ledColor: '#ef4444',
          broken: false,
          detachedArm: null,
          reattachProgress: 0
        }
      : null;

    var exitGate = exitApron
      ? {
          type: 'exit',
          label: 'WYJAZD',
          kiosk: { x: exitApron.x + exitApron.w + 8, y: lotBottom + 14, w: 34, h: 64 },
          housing: { x: exitApron.x + exitApron.w + 2, y: exitBarrierY - 22, w: 26, h: 40 },
          armStart: { x: exitApron.x + exitApron.w + 2, y: exitBarrierY },
          armEnd: { x: exitApron.x + 4, y: exitBarrierY },
          barrierRect: { x: exitApron.x, y: exitBarrierY - 7, w: exitApron.w, h: 14 },
          ticketZone: { x: exitApron.x + 4, y: lotBottom - 14, w: exitApron.w - 8, h: 106 },
          passLineY: lotBottom + 188,
          openAmount: 0,
          state: 'closed',
          ledColor: '#ef4444',
          broken: false,
          detachedArm: null,
          reattachProgress: 0
        }
      : null;

    // Ściany zewnętrzne parkingu
    var walls = [{ x: 0, y: 0, w: worldW, h: buildingH }];
    walls = walls.concat(splitVerticalWallAroundOpenings(0, lotLeft, buildingH, worldH, leftOpenings));
    walls = walls.concat(splitVerticalWallAroundOpenings(lotRight, worldW - lotRight, buildingH, worldH, rightOpenings));
    walls = walls.concat(rampTunnelWalls);

    // Dolna ściana z wycięciami tylko na obecne pasy wjazdowy / wyjazdowy
    var bottomAprons = [];
    if (entryApron) bottomAprons.push(entryApron);
    if (exitApron) bottomAprons.push(exitApron);
    bottomAprons.sort(function (a1, b1) {
      return a1.x - b1.x;
    });

    var curBottomX = lotLeft;
    for (var ba = 0; ba < bottomAprons.length; ba++) {
      var ap = bottomAprons[ba];
      if (ap.x > curBottomX) {
        walls.push({ x: curBottomX, y: lotBottom, w: ap.x - curBottomX, h: worldH - lotBottom });
      }
      curBottomX = ap.x + ap.w;
    }
    if (curBottomX < lotRight) {
      walls.push({ x: curBottomX, y: lotBottom, w: lotRight - curBottomX, h: worldH - lotBottom });
    }
    if (entryApron) {
      walls.push({ x: entryApron.x - 10, y: lotBottom + apronLen - 8, w: entryApron.w + 20, h: 50 });
    }

    // Wycięcia kształtu parkingu
    var cutoutMap = {};
    if (spec.mazeMode === 'l-bend') {
      if (spec.wings >= 2) cutoutMap['0_1'] = true;
    } else if (spec.mazeMode === 's-curve') {
      if (spec.wings >= 2) cutoutMap['0_1'] = true;
      if (spec.blocks >= 3) cutoutMap['2_0'] = true;
    } else if (spec.mazeMode === 'maze') {
      if (spec.blocks === 3) {
        if (spec.wings >= 3) {
          cutoutMap['0_2'] = true;
          cutoutMap['2_1'] = true;
        } else if (spec.wings >= 2) {
          cutoutMap['0_1'] = true;
          cutoutMap['1_0'] = true;
        }
      } else {
        if (spec.wings >= 3) cutoutMap['0_2'] = true;
        cutoutMap['1_0'] = true;
        if (spec.wings >= 2 && spec.blocks >= 4) cutoutMap['3_1'] = true;
      }
    }

    // Wybierz blok i skrzydło dla szerokiego miejsca dla inwalidów (jak najbliżej wyjazdu)
    var handicapTarget = null;
    if (floorCfg.hasHandicapBay) {
      var bestDist = Infinity;
      for (var hb = spec.blocks - 1; hb >= 0; hb--) {
        for (var hwIdx = spec.wings - 1; hwIdx >= 0; hwIdx--) {
          if (cutoutMap[hb + '_' + hwIdx]) continue;
          var hBlockTopY = lotTop + aisleH * (hb + 1) + blockH * hb;
          var hBayCenterY = hBlockTopY + bayH + medianH + bayH * 0.5;
          var hBayCenterX = wingStartXs[hwIdx] + (baysPerWing - 1) * bayW;
          var dExit = Math.hypot(hBayCenterX - exitCenterX, hBayCenterY - lotBottom);
          if (dExit < bestDist) {
            bestDist = dExit;
            handicapTarget = { b: hb, wIdx: hwIdx };
          }
        }
      }
    }

    var cutoutZones = [];
    var bays = [];
    var medians = [];
    var bayId = 1;

    for (var b = 0; b < spec.blocks; b++) {
      var blockTopY = lotTop + aisleH * (b + 1) + blockH * b;
      var medianY = blockTopY + bayH;

      for (var wIdx = 0; wIdx < wingStartXs.length; wIdx++) {
        var wx = wingStartXs[wIdx];
        if (cutoutMap[b + '_' + wIdx]) {
          var cutout = {
            x: wx,
            y: blockTopY,
            w: wingW,
            h: blockH,
            kind: theme === 'surface' && (b + wIdx) % 2 === 0 ? 'garden' : 'annex'
          };
          cutoutZones.push(cutout);
          walls.push({ x: cutout.x, y: cutout.y, w: cutout.w, h: cutout.h });
          continue;
        }

        medians.push({
          x: wx,
          y: medianY,
          w: wingW,
          h: medianH
        });

        var isHandicapSlot = handicapTarget && handicapTarget.b === b && handicapTarget.wIdx === wIdx;

        for (var s = 0; s < baysPerWing; s++) {
          var bxCenter = wx + s * bayW + bayW * 0.5;
          bays.push({
            id: bayId++,
            x: bxCenter,
            y: blockTopY + bayH * 0.5,
            w: bayW,
            h: bayH,
            angle: Math.PI * 0.5,
            occupied: true,
            parkedByPlayer: false,
            isHandicap: false,
            rowIndex: b * 2,
            facingAisleIdx: b
          });

          if (isHandicapSlot && s === baysPerWing - 2) {
            // Połącz dwa skrajne miejsca w jedno szerokie miejsce dla inwalidów + pas transferowy 24px
            var stripW = 24;
            var hBayW = bayW * 2 - stripW; // 76px
            var hBayX = wx + (baysPerWing - 2) * bayW + stripW + hBayW * 0.5;
            bays.push({
              id: bayId++,
              x: hBayX,
              y: medianY + medianH + bayH * 0.5,
              w: hBayW,
              h: bayH,
              angle: -Math.PI * 0.5,
              occupied: false,
              parkedByPlayer: false,
              isHandicap: true,
              accessStrip: { side: 'left', w: stripW },
              rowIndex: b * 2 + 1,
              facingAisleIdx: b + 1
            });
            s += 1; // pomiń sąsiedni slot w tym dolnym rzędzie
          } else {
            bays.push({
              id: bayId++,
              x: bxCenter,
              y: medianY + medianH + bayH * 0.5,
              w: bayW,
              h: bayH,
              angle: -Math.PI * 0.5,
              occupied: true,
              parkedByPlayer: false,
              isHandicap: false,
              rowIndex: b * 2 + 1,
              facingAisleIdx: b + 1
            });
          }
        }
      }
    }

    // Graf drogowy i przegrody labiryntu
    var numAisles = aisleYs.length;
    var roadNodes = [];
    var nodeGrid = [];

    for (var r = 0; r < numAisles; r++) {
      var rowNodes = [];
      for (var c = 0; c < numRoads; c++) {
        var idx = roadNodes.length;
        roadNodes.push({
          id: idx,
          r: r,
          c: c,
          x: roadXs[c],
          y: aisleYs[r],
          neighbors: []
        });
        rowNodes.push(idx);
      }
      nodeGrid.push(rowNodes);
    }

    var allEdges = [];
    for (var rr = 0; rr < numAisles; rr++) {
      for (var cc = 0; cc < numRoads; cc++) {
        var uId = nodeGrid[rr][cc];
        if (cc < numRoads - 1) {
          allEdges.push({ u: uId, v: nodeGrid[rr][cc + 1], r: rr, c: cc, dir: 'h' });
        }
        if (rr < numAisles - 1) {
          allEdges.push({ u: uId, v: nodeGrid[rr + 1][cc], r: rr, c: cc, dir: 'v' });
        }
      }
    }

    function edgeKey(u, v) {
      return u < v ? u + '-' + v : v + '-' + u;
    }

    function isGraphConnected(openSetObj) {
      var adj = {};
      for (var n = 0; n < roadNodes.length; n++) adj[n] = [];
      for (var ei = 0; ei < allEdges.length; ei++) {
        var ed = allEdges[ei];
        if (openSetObj[edgeKey(ed.u, ed.v)]) {
          adj[ed.u].push(ed.v);
          adj[ed.v].push(ed.u);
        }
      }
      var start = nodeGrid[numAisles - 1][0];
      var visited = {};
      var queue = [start];
      visited[start] = true;
      var count = 0;
      while (queue.length > 0) {
        var cur = queue.shift();
        count++;
        var nbs = adj[cur];
        for (var k = 0; k < nbs.length; k++) {
          if (!visited[nbs[k]]) {
            visited[nbs[k]] = true;
            queue.push(nbs[k]);
          }
        }
      }
      return count === roadNodes.length;
    }

    var openSet = {};
    for (var e0 = 0; e0 < allEdges.length; e0++) {
      openSet[edgeKey(allEdges[e0].u, allEdges[e0].v)] = true;
    }

    function tryCloseEdge(r1, c1, r2, c2) {
      if (r1 < 0 || r2 >= numAisles || c1 < 0 || c2 >= numRoads) return;
      var k = edgeKey(nodeGrid[r1][c1], nodeGrid[r2][c2]);
      if (!openSet[k]) return;
      delete openSet[k];
      if (!isGraphConnected(openSet)) {
        openSet[k] = true;
      }
    }

    if (spec.mazeMode === 'l-bend') {
      tryCloseEdge(1, 0, 2, 0);
      tryCloseEdge(1, 1, 1, 2);
      tryCloseEdge(0, 1, 1, 1);
    } else if (spec.mazeMode === 's-curve') {
      tryCloseEdge(2, 0, 3, 0);
      tryCloseEdge(2, 1, 2, 2);
      tryCloseEdge(1, 2, 2, 2);
      tryCloseEdge(1, 0, 1, 1);
      tryCloseEdge(0, 0, 1, 0);
    } else if (spec.mazeMode === 'maze') {
      openSet = {};
      var fullAdj = {};
      for (var ni = 0; ni < roadNodes.length; ni++) fullAdj[ni] = [];
      for (var ae = 0; ae < allEdges.length; ae++) {
        fullAdj[allEdges[ae].u].push(allEdges[ae].v);
        fullAdj[allEdges[ae].v].push(allEdges[ae].u);
      }
      var vis = {};
      var entryNode = nodeGrid[numAisles - 1][0];
      var stack = [entryNode];
      vis[entryNode] = true;
      while (stack.length > 0) {
        var top = stack[stack.length - 1];
        var candNbs = [];
        var fList = fullAdj[top];
        for (var fi = 0; fi < fList.length; fi++) {
          if (!vis[fList[fi]]) candNbs.push(fList[fi]);
        }
        if (candNbs.length === 0) {
          stack.pop();
        } else {
          var nextId = candNbs[Math.floor(Math.random() * candNbs.length)];
          vis[nextId] = true;
          openSet[edgeKey(top, nextId)] = true;
          stack.push(nextId);
        }
      }
      var closedEdges = [];
      for (var ce = 0; ce < allEdges.length; ce++) {
        var ek = edgeKey(allEdges[ce].u, allEdges[ce].v);
        if (!openSet[ek]) closedEdges.push(ek);
      }
      shuffle(closedEdges);
      var reopenCount = Math.max(2, Math.floor(closedEdges.length * 0.25));
      for (var rc = 0; rc < reopenCount && rc < closedEdges.length; rc++) {
        openSet[closedEdges[rc]] = true;
      }
    }

    var mazeBarriers = [];
    for (var ei2 = 0; ei2 < allEdges.length; ei2++) {
      var edge = allEdges[ei2];
      var k2 = edgeKey(edge.u, edge.v);
      if (openSet[k2]) {
        roadNodes[edge.u].neighbors.push(edge.v);
        roadNodes[edge.v].neighbors.push(edge.u);
      } else {
        var barrier;
        if (edge.dir === 'v') {
          barrier = {
            x: roadXs[edge.c] - roadW * 0.5 + 4,
            y: (aisleYs[edge.r] + aisleYs[edge.r + 1]) * 0.5 - 13,
            w: roadW - 8,
            h: 26,
            orientation: 'h'
          };
        } else {
          var seamX = wingStartXs[edge.c] + Math.floor(baysPerWing / 2) * bayW;
          barrier = {
            x: seamX - 9,
            y: aisleYs[edge.r] - aisleH * 0.5 + 4,
            w: 18,
            h: aisleH - 8,
            orientation: 'v',
            aisleIdx: edge.r
          };
        }
        mazeBarriers.push(barrier);
        walls.push({ x: barrier.x, y: barrier.y, w: barrier.w, h: barrier.h });
      }
    }

    // Wybór zwykłych wolnych miejsc (z wykluczeniem miejsc inwalidzkich oraz zatok przy barierach)
    var candidateBays = [];
    for (var bi0 = 0; bi0 < bays.length; bi0++) {
      var testBay = bays[bi0];
      if (testBay.isHandicap) continue;
      var blockedByBarrier = false;
      for (var mbi = 0; mbi < mazeBarriers.length; mbi++) {
        var mb = mazeBarriers[mbi];
        if (mb.orientation === 'v' && mb.aisleIdx === testBay.facingAisleIdx) {
          var mbCenterX = mb.x + mb.w * 0.5;
          if (Math.abs(testBay.x - mbCenterX) < bayW * 1.05) {
            blockedByBarrier = true;
            break;
          }
        }
      }
      if (!blockedByBarrier) candidateBays.push(testBay);
    }
    if (candidateBays.length < floorCfg.normalFreeSpots) {
      candidateBays = bays.filter(function (bItem) {
        return !bItem.isHandicap;
      });
    }

    if (spec.level >= 2 && candidateBays.length > 0) {
      candidateBays.sort(function (a1, b1) {
        var da = Math.hypot(a1.x - entryCenterX, a1.y - lotBottom);
        var db = Math.hypot(b1.x - entryCenterX, b1.y - lotBottom);
        return db - da;
      });
      var farPoolSize = Math.max(
        floorCfg.normalFreeSpots * 2,
        Math.floor(candidateBays.length * 0.55)
      );
      candidateBays = candidateBays.slice(0, farPoolSize);
    }
    shuffle(candidateBays);

    var freeCount = Math.min(floorCfg.normalFreeSpots, candidateBays.length);
    for (var f = 0; f < freeCount; f++) {
      candidateBays[f].occupied = false;
    }

    var handicapFreeCount = 0;
    for (var hbc = 0; hbc < bays.length; hbc++) {
      if (bays[hbc].isHandicap && !bays[hbc].occupied) {
        handicapFreeCount += 1;
      }
    }

    // Zaparkowane auta w zajętych zatokach
    var parkedCars = [];
    for (var bi = 0; bi < bays.length; bi++) {
      var bay = bays[bi];
      if (!bay.occupied) continue;
      var style = PARKED_PALETTE[Math.floor(Math.random() * PARKED_PALETTE.length)];
      var flip = Math.random() < 0.3 ? Math.PI : 0;
      var jitterAngle = (Math.random() - 0.5) * 0.08;
      var jitterX = (Math.random() - 0.5) * 3.5;
      var jitterY = (Math.random() - 0.5) * 3.5;
      parkedCars.push({
        x: bay.x + jitterX,
        y: bay.y + jitterY,
        angle: bay.angle + flip + jitterAngle,
        length: style.type === 'van' ? 74 : style.type === 'suv' ? 71 : 66,
        width: style.type === 'suv' || style.type === 'van' ? 35 : 32,
        style: style
      });
    }

    // Pasy (przejścia dla pieszych)
    var crosswalks = [];
    for (var cw = 0; cw < crosswalkXs.length; cw++) {
      crosswalks.push({
        x: crosswalkXs[cw] - 32,
        y: lotTop + 8,
        w: 64,
        h: 36
      });
    }

    // Ścieżki pieszych
    var pedestrianPaths = [];
    pedestrianPaths.push({
      x1: lotLeft + 30,
      y1: buildingH + sidewalkH * 0.52,
      x2: lotRight - 30,
      y2: buildingH + sidewalkH * 0.52
    });
    for (var pei = 0; pei < allEdges.length; pei++) {
      var pedEdge = allEdges[pei];
      if (!openSet[edgeKey(pedEdge.u, pedEdge.v)]) continue;
      var n1 = roadNodes[pedEdge.u];
      var n2 = roadNodes[pedEdge.v];
      var offsetX = pedEdge.dir === 'v' ? (pedEdge.c === 0 ? -38 : 38) : 0;
      var offsetY = pedEdge.dir === 'h' ? (pedEdge.r % 2 === 0 ? -38 : 38) : 0;
      pedestrianPaths.push({
        x1: n1.x + offsetX,
        y1: n1.y + offsetY,
        x2: n2.x + offsetX,
        y2: n2.y + offsetY
      });
    }

    // Kandydaci na żetony i skrzynki inwalidzkie (wyłącznie na otwartych odcinkach dróg)
    var roadCandidates = [];
    for (var tei = 0; tei < allEdges.length; tei++) {
      var tokEdge = allEdges[tei];
      if (!openSet[edgeKey(tokEdge.u, tokEdge.v)]) continue;
      var tn1 = roadNodes[tokEdge.u];
      var tn2 = roadNodes[tokEdge.v];
      var fracs = [0.32, 0.5, 0.68];
      for (var fi2 = 0; fi2 < fracs.length; fi2++) {
        var frac = fracs[fi2];
        roadCandidates.push({
          x: tn1.x + (tn2.x - tn1.x) * frac + (tokEdge.dir === 'v' ? (fi2 % 2 === 0 ? 14 : -14) : 0),
          y: tn1.y + (tn2.y - tn1.y) * frac + (tokEdge.dir === 'h' ? (fi2 % 2 === 0 ? 14 : -14) : 0)
        });
      }
    }
    shuffle(roadCandidates);

    function isRoadSpotClear(cand, existingItems, minSpacing) {
      for (var mbc = 0; mbc < mazeBarriers.length; mbc++) {
        if (distPointToRect(cand.x, cand.y, mazeBarriers[mbc]) < 42) return false;
      }
      for (var czc = 0; czc < cutoutZones.length; czc++) {
        if (distPointToRect(cand.x, cand.y, cutoutZones[czc]) < 36) return false;
      }
      for (var ksc = 0; ksc < payStations.length; ksc++) {
        if (distPointToRect(cand.x, cand.y, payStations[ksc].zone) < 35) return false;
      }
      for (var ei3 = 0; ei3 < existingItems.length; ei3++) {
        if (Math.hypot(cand.x - existingItems[ei3].x, cand.y - existingItems[ei3].y) < minSpacing) {
          return false;
        }
      }
      return true;
    }

    var tokens = [];
    for (var tci = 0; tci < roadCandidates.length && tokens.length < floorCfg.tokenCount; tci++) {
      var cand = roadCandidates[tci];
      if (isRoadSpotClear(cand, tokens, 110)) {
        tokens.push({
          id: tokens.length + 1,
          x: cand.x,
          y: cand.y,
          radius: 18,
          collected: false,
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    // Skrzynki z Kartą Inwalidy
    var handicapBoxes = [];
    var boxCandidates = roadCandidates.slice().sort(function (a1, b1) {
      var da = Math.hypot(a1.x - exitCenterX, a1.y - lotBottom);
      var db = Math.hypot(b1.x - exitCenterX, b1.y - lotBottom);
      return db - da;
    });
    for (var hci = 0; hci < boxCandidates.length && handicapBoxes.length < floorCfg.handicapBoxesCount; hci++) {
      var hCand = boxCandidates[hci];
      if (isRoadSpotClear(hCand, tokens.concat(handicapBoxes), 100)) {
        handicapBoxes.push({
          id: 'hbox_' + floorIndex + '_' + (handicapBoxes.length + 1),
          x: hCand.x,
          y: hCand.y,
          radius: 18,
          collected: false,
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    var playerSpawn = {
      x: entryCenterX + 6,
      y: lotBottom + 195,
      angle: -Math.PI * 0.5
    };

    return {
      floorIndex: floorIndex,
      floorLabel: floorLabel,
      theme: theme,
      width: worldW,
      height: worldH,
      building: building,
      sidewalk: sidewalk,
      lotBounds: lotBounds,
      entryApron: entryApron,
      exitApron: exitApron,
      grassIslands: grassIslands,
      curbs: curbs,
      crosswalks: crosswalks,
      bollards: bollards,
      medians: medians,
      cutoutZones: cutoutZones,
      mazeBarriers: mazeBarriers,
      ramps: ramps,
      payStations: payStations,
      entryGate: entryGate,
      exitGate: exitGate,
      walls: walls,
      bays: bays,
      parkedCars: parkedCars,
      tokens: tokens,
      handicapBoxes: handicapBoxes,
      freeSpotsCount: freeCount,
      handicapFreeCount: handicapFreeCount,
      aisleYs: aisleYs,
      roadXs: roadXs,
      roadNodes: roadNodes,
      pedestrianPaths: pedestrianPaths,
      playerSpawn: playerSpawn,
      aiCount: floorCfg.aiCount,
      aiSpeed: spec.aiSpeed,
      pedCount: floorCfg.pedCount
    };
  }

  function distributeTokens(totalTokens, floorCount) {
    var counts = [];
    for (var i = 0; i < floorCount; i++) counts.push(0);
    for (var t = 0; t < totalTokens; t++) {
      counts[t % floorCount] += 1;
    }
    return counts;
  }

  function generateLevel(levelNum) {
    var spec = getSpec(levelNum);
    var nextSpec = getSpec(levelNum + 1);
    var floorCount = spec.floorCount;
    var exitFloorIdx = spec.exitFloorIdx;
    var payPresets = buildPayStationPresets(spec);
    var tokenDist = distributeTokens(spec.tokenCount, floorCount);

    var floors = [];
    var totalFreeSpots = 0;

    for (var fi = 0; fi < floorCount; fi++) {
      var isDeepest = fi === floorCount - 1;
      var boxCount = 0;
      if (spec.handicapBoxesTotal === 1) {
        boxCount = fi === 0 ? 1 : 0;
      } else if (spec.handicapBoxesTotal >= 2) {
        if (fi === 0 || fi === floorCount - 1) boxCount = 1;
      }

      var normalFreeSpots = 0;
      if (floorCount === 1) {
        normalFreeSpots = spec.freeSpots;
      } else if (isDeepest) {
        normalFreeSpots = spec.freeSpots;
      }

      var floorAi = floorCount === 1
        ? spec.aiCount
        : Math.max(3, Math.round(spec.aiCount * (fi === 0 ? 0.55 : 0.75)));
      var floorPed = floorCount === 1
        ? spec.pedCount
        : Math.max(6, Math.round(spec.pedCount * (fi === 0 ? 0.55 : 0.5)));

      var floor = generateFloor(spec, {
        floorIndex: fi,
        hasEntry: fi === 0,
        hasExit: fi === exitFloorIdx,
        hasDownRamp: fi < floorCount - 1,
        hasUpRamp: fi > 0,
        hasHandicapBay: fi === exitFloorIdx,
        normalFreeSpots: normalFreeSpots,
        handicapBoxesCount: boxCount,
        tokenCount: tokenDist[fi],
        payStationItems: payPresets[fi] || ['pay_stay', 'ac_policy', 'ped_guard'],
        aiCount: floorAi,
        pedCount: floorPed
      });

      totalFreeSpots += floor.freeSpotsCount;
      floors.push(floor);
    }

    var nextBayPerFloor = nextSpec.blocks * 2 * nextSpec.wings * nextSpec.baysPerWing;
    var nextInfo;
    if (nextSpec.floorCount > 1) {
      var exitDesc = nextSpec.exitFloorIdx === 0
        ? 'wyjazd na Parterze'
        : 'wyjazd na ' + getFloorLabel(nextSpec.exitFloorIdx);
      nextInfo =
        'Następny poziom: ' +
        nextSpec.name +
        ' (' +
        nextSpec.floorCount +
        ' poziomy, rampa, ' +
        exitDesc +
        ')';
    } else {
      nextInfo =
        'Następny poziom: ' + nextSpec.name + ' (' + nextBayPerFloor + ' miejsc)';
    }

    return {
      levelNum: spec.level,
      name: spec.name,
      nextPreview: nextInfo,
      isMultiFloor: floorCount > 1,
      floorCount: floorCount,
      entryFloorIdx: 0,
      exitFloorIdx: exitFloorIdx,
      floors: floors,
      totalFreeSpots: totalFreeSpots
    };
  }

  PG.Levels = {
    generateLevel: generateLevel
  };
})(window);
