(function (global) {
  'use strict';

  var PG = (global.ParkingGame = global.ParkingGame || {});

  var LEVEL_SPECS = [
    { level: 1, name: 'Mały Parking', blocks: 2, wings: 1, baysPerWing: 6, freeSpots: 3, aiCount: 2, aiSpeed: 92, pedCount: 7, tokenCount: 3, mazeMode: 'open' },
    { level: 2, name: 'Zakręt Osiedlowy', blocks: 2, wings: 2, baysPerWing: 5, freeSpots: 3, aiCount: 4, aiSpeed: 106, pedCount: 12, tokenCount: 4, mazeMode: 'l-bend' },
    { level: 3, name: 'Szykana Handlowa', blocks: 3, wings: 2, baysPerWing: 6, freeSpots: 2, aiCount: 6, aiSpeed: 118, pedCount: 20, tokenCount: 5, mazeMode: 's-curve' },
    { level: 4, name: 'Galeria — Labirynt', blocks: 3, wings: 3, baysPerWing: 5, freeSpots: 2, aiCount: 10, aiSpeed: 132, pedCount: 28, tokenCount: 6, mazeMode: 'maze' },
    { level: 5, name: 'Mega Labirynt', blocks: 4, wings: 3, baysPerWing: 6, freeSpots: 1, aiCount: 14, aiSpeed: 145, pedCount: 38, tokenCount: 7, mazeMode: 'maze' }
  ];

  function getSpec(levelNum) {
    if (levelNum <= LEVEL_SPECS.length) {
      return LEVEL_SPECS[levelNum - 1];
    }
    var extra = levelNum - LEVEL_SPECS.length;
    return {
      level: levelNum,
      name: 'Labirynt Bachmanna #' + levelNum,
      blocks: 4 + Math.min(2, extra),
      wings: 3,
      baysPerWing: 6 + Math.min(2, extra),
      freeSpots: 1,
      aiCount: 14 + extra * 3,
      aiSpeed: Math.min(185, 145 + extra * 7),
      pedCount: 38 + extra * 6,
      tokenCount: Math.min(10, 7 + extra),
      mazeMode: 'maze'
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

  function generateLevel(levelNum) {
    var spec = getSpec(levelNum);
    var nextSpec = getSpec(levelNum + 1);

    var bayW = 50;
    var bayH = 88;
    var medianH = 12;
    var blockH = bayH * 2 + medianH;
    var aisleH = 128;
    var roadW = 136;

    var baysPerWing = spec.baysPerWing;
    var wingW = baysPerWing * bayW;
    var lotInnerW = spec.wings * wingW + (spec.wings + 1) * roadW;
    var lotLeft = 90;
    var lotRight = lotLeft + lotInnerW;
    var worldW = lotRight + 90;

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

    // Budynek handlowy i chodnik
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

    var entryApron = {
      x: entryCenterX - entryLaneW * 0.5,
      y: lotBottom,
      w: entryLaneW,
      h: apronLen
    };

    var exitApron = {
      x: exitCenterX - exitLaneW * 0.5,
      y: lotBottom,
      w: exitLaneW,
      h: apronLen
    };

    // Wyspy trawy i krawężniki przy wjeździe i wyjeździe
    var grassIslands = [
      { x: entryApron.x - 86, y: lotBottom + 6, w: 80, h: apronLen - 20 },
      { x: entryApron.x + entryApron.w + 6, y: lotBottom + 6, w: 72, h: apronLen - 20 },
      { x: exitApron.x - 78, y: lotBottom + 6, w: 72, h: apronLen - 20 },
      { x: exitApron.x + exitApron.w + 6, y: lotBottom + 6, w: 86, h: apronLen - 20 }
    ];

    var curbs = [
      { x: entryApron.x - 6, y: lotBottom, w: 6, h: apronLen },
      { x: entryApron.x + entryApron.w, y: lotBottom, w: 6, h: apronLen },
      { x: exitApron.x - 6, y: lotBottom, w: 6, h: apronLen },
      { x: exitApron.x + exitApron.w, y: lotBottom, w: 6, h: apronLen }
    ];

    // Słupki przed galerią z przerwami na przejścia dla pieszych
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
      if (!nearCross) {
        bollards.push({ x: bx, y: lotTop - 5, r: 5 });
      }
    }

    // Bramki wjazdowa i wyjazdowa Scheidt & Bachmann (przy wyjeździe automat stoi przed szlabanem)
    var entryBarrierY = lotBottom + 34;
    var exitBarrierY = lotBottom + 102;

    var entryGate = {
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
      ledColor: '#ef4444'
    };

    var exitGate = {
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
      ledColor: '#ef4444'
    };

    // Ściany zewnętrzne parkingu
    var walls = [
      { x: 0, y: 0, w: worldW, h: buildingH },
      { x: 0, y: buildingH, w: lotLeft, h: worldH - buildingH },
      { x: lotRight, y: buildingH, w: worldW - lotRight, h: worldH - buildingH },
      { x: lotLeft, y: lotBottom, w: Math.max(0, entryApron.x - lotLeft), h: worldH - lotBottom },
      {
        x: entryApron.x + entryApron.w,
        y: lotBottom,
        w: Math.max(0, exitApron.x - (entryApron.x + entryApron.w)),
        h: worldH - lotBottom
      },
      {
        x: exitApron.x + exitApron.w,
        y: lotBottom,
        w: Math.max(0, lotRight - (exitApron.x + exitApron.w)),
        h: worldH - lotBottom
      },
      { x: entryApron.x - 10, y: lotBottom + apronLen - 8, w: entryApron.w + 20, h: 50 }
    ];

    // Wycięcia kształtu parkingu (dziedzińce / aneksy nadające kształt L, S i labiryntu)
    var cutoutMap = {};
    if (spec.mazeMode === 'l-bend') {
      cutoutMap['0_1'] = true;
    } else if (spec.mazeMode === 's-curve') {
      cutoutMap['0_1'] = true;
      cutoutMap['2_0'] = true;
    } else if (spec.mazeMode === 'maze') {
      if (spec.blocks === 3) {
        cutoutMap['0_2'] = true;
        cutoutMap['2_1'] = true;
      } else {
        cutoutMap['0_2'] = true;
        cutoutMap['1_0'] = true;
        cutoutMap['3_1'] = true;
      }
    }

    var cutoutZones = [];
    var aisleYs = [];
    for (var a = 0; a <= spec.blocks; a++) {
      aisleYs.push(lotTop + a * (aisleH + blockH) + aisleH * 0.5);
    }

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
            kind: (b + wIdx) % 2 === 0 ? 'garden' : 'annex'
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
            rowIndex: b * 2,
            facingAisleIdx: b
          });
          bays.push({
            id: bayId++,
            x: bxCenter,
            y: medianY + medianH + bayH * 0.5,
            w: bayW,
            h: bayH,
            angle: -Math.PI * 0.5,
            occupied: true,
            parkedByPlayer: false,
            rowIndex: b * 2 + 1,
            facingAisleIdx: b + 1
          });
        }
      }
    }

    // Graf drogowy i przegrody labiryntu
    var numAisles = aisleYs.length;
    var numRoads = roadXs.length;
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

    function isGraphConnected(openSet) {
      var adj = {};
      for (var n = 0; n < roadNodes.length; n++) adj[n] = [];
      for (var ei = 0; ei < allEdges.length; ei++) {
        var ed = allEdges[ei];
        if (openSet[edgeKey(ed.u, ed.v)]) {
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
      // Budowa spójnego labiryntu (DFS drzewo rozpinające + ~22% pętli dla ruchu AI)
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
      // Ponowne otwarcie części krawędzi dla płynnego ruchu aut i zakrętów
      var closedEdges = [];
      for (var ce = 0; ce < allEdges.length; ce++) {
        var ek = edgeKey(allEdges[ce].u, allEdges[ce].v);
        if (!openSet[ek]) closedEdges.push(ek);
      }
      shuffle(closedEdges);
      var reopenCount = Math.max(2, Math.floor(closedEdges.length * 0.22));
      for (var rc = 0; rc < reopenCount && rc < closedEdges.length; rc++) {
        openSet[closedEdges[rc]] = true;
      }
    }

    // Zbuduj sąsiedztwa oraz betonowe bariery labiryntu dla zamkniętych przejazdów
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

    // Wybór wolnych miejsc — wyklucz miejsca tuż przy pionowych przegrodach labiryntu
    var candidateBays = [];
    for (var bi0 = 0; bi0 < bays.length; bi0++) {
      var testBay = bays[bi0];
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
    if (candidateBays.length < spec.freeSpots) {
      candidateBays = bays.slice();
    }

    if (levelNum >= 2) {
      candidateBays.sort(function (a1, b1) {
        var da = Math.hypot(a1.x - entryCenterX, a1.y - lotBottom);
        var db = Math.hypot(b1.x - entryCenterX, b1.y - lotBottom);
        return db - da;
      });
      var farPoolSize = Math.max(spec.freeSpots * 2, Math.floor(candidateBays.length * 0.55));
      candidateBays = candidateBays.slice(0, farPoolSize);
    }
    shuffle(candidateBays);

    var freeCount = Math.min(spec.freeSpots, candidateBays.length);
    for (var f = 0; f < freeCount; f++) {
      candidateBays[f].occupied = false;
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

    // Ścieżki pieszych (chodnik + tylko otwarte krawędzie labiryntu)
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

    // Żetony Bachmann leżące wyłącznie na otwartych odcinkach dróg
    var tokenCandidates = [];
    for (var tei = 0; tei < allEdges.length; tei++) {
      var tokEdge = allEdges[tei];
      if (!openSet[edgeKey(tokEdge.u, tokEdge.v)]) continue;
      var tn1 = roadNodes[tokEdge.u];
      var tn2 = roadNodes[tokEdge.v];
      var fracs = [0.32, 0.5, 0.68];
      for (var fi2 = 0; fi2 < fracs.length; fi2++) {
        var frac = fracs[fi2];
        tokenCandidates.push({
          x: tn1.x + (tn2.x - tn1.x) * frac + (tokEdge.dir === 'v' ? (fi2 % 2 === 0 ? 14 : -14) : 0),
          y: tn1.y + (tn2.y - tn1.y) * frac + (tokEdge.dir === 'h' ? (fi2 % 2 === 0 ? 14 : -14) : 0)
        });
      }
    }
    shuffle(tokenCandidates);

    var tokens = [];
    for (var tci = 0; tci < tokenCandidates.length && tokens.length < spec.tokenCount; tci++) {
      var cand = tokenCandidates[tci];
      var blockedCand = false;
      for (var mbc = 0; mbc < mazeBarriers.length; mbc++) {
        if (distPointToRect(cand.x, cand.y, mazeBarriers[mbc]) < 42) {
          blockedCand = true;
          break;
        }
      }
      if (blockedCand) continue;
      for (var czc = 0; czc < cutoutZones.length; czc++) {
        if (distPointToRect(cand.x, cand.y, cutoutZones[czc]) < 36) {
          blockedCand = true;
          break;
        }
      }
      if (blockedCand) continue;
      for (var ti = 0; ti < tokens.length; ti++) {
        if (Math.hypot(cand.x - tokens[ti].x, cand.y - tokens[ti].y) < 110) {
          blockedCand = true;
          break;
        }
      }
      if (!blockedCand) {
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

    var playerSpawn = {
      x: entryCenterX + 6,
      y: lotBottom + 195,
      angle: -Math.PI * 0.5
    };

    var nextBayEstimate = nextSpec.blocks * 2 * nextSpec.wings * nextSpec.baysPerWing;

    return {
      levelNum: spec.level,
      name: spec.name,
      nextPreview: 'Następny poziom: ' + nextSpec.name + ' (' + nextBayEstimate + ' miejsc, labirynt)',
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
      entryGate: entryGate,
      exitGate: exitGate,
      walls: walls,
      bays: bays,
      parkedCars: parkedCars,
      tokens: tokens,
      freeSpotsCount: freeCount,
      aisleYs: aisleYs,
      roadXs: roadXs,
      roadNodes: roadNodes,
      pedestrianPaths: pedestrianPaths,
      playerSpawn: playerSpawn,
      aiCount: spec.aiCount,
      aiSpeed: spec.aiSpeed,
      pedCount: spec.pedCount
    };
  }

  PG.Levels = {
    generateLevel: generateLevel
  };
})(window);
