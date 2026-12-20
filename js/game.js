/* Labirynt Sokobana — Główna logika gry, timer, brama z postaciami, deadlock i ranking online Top 10 */
(function () {
  "use strict";

  var PROGRESS_KEY = "sokoban_maze_progress";
  var MOVE_DURATION_MS = 105;
  var BUMP_DURATION_MS = 140;
  var STRAIN_DURATION_MS = 460;
  var LIBERATION_DURATION_MS = 1650;
  var RESCUE_ANIM_DURATION_MS = 2800;
  var DEADLOCK_BFS_MAX_STATES = 35000;
  var DEADLOCK_BFS_MAX_MS = 35;

  var levels = window.SOKOBAN_LEVELS || [];
  var gatePhotos = window.SOKOBAN_GATE_PHOTOS || [];
  var audio = window.SokobanAudio;
  var lb = window.SokobanLeaderboard;

  var progress = loadProgress();
  var currentIndex = 0;
  var lastPhotoId = null;
  var state = null;
  var anim = null;
  var renderer = null;
  var lastTime = performance.now();
  var winTimerId = null;
  var deadlockTimerId = null;
  var pendingWinPayload = null;
  var currentWinSubmitted = false;
  var lbRequestSeq = 0;

  // Touch / mobile control state
  var touchStart = null;
  var touchAnchor = null;
  var touchDidDrag = false;
  var dpadHoldTimer = null;
  var dpadRepeatTimer = null;
  var dpadActiveBtn = null;
  var autoWalkTimer = null;
  var autoWalkQueue = [];
  var orientationTimer = null;

  // Cached DOM references
  var el = {};

  function cacheDom() {
    el.canvas = document.getElementById("game-canvas");
    el.statusPill = document.getElementById("status-pill");
    el.gateOpenBanner = document.getElementById("gate-open-banner");
    el.gateWindow = document.getElementById("gate-window");
    el.gatePhotoImg = document.getElementById("gate-photo-img");
    el.gateCaption = document.getElementById("gate-caption");
    el.levelBadge = document.getElementById("level-badge");
    el.levelName = document.getElementById("level-name");
    el.difficultyBadge = document.getElementById("difficulty-badge");
    el.levelClue = document.getElementById("level-clue");
    el.statTime = document.getElementById("stat-time");
    el.statMoves = document.getElementById("stat-moves");
    el.statPushes = document.getElementById("stat-pushes");
    el.statPar = document.getElementById("stat-par");
    el.statBestTime = document.getElementById("stat-best-time");
    el.statBest = document.getElementById("stat-best");
    el.btnRestart = document.getElementById("btn-restart");
    el.btnLevelLeaderboard = document.getElementById("btn-level-leaderboard");
    el.btnMobileRestart = document.getElementById("btn-mobile-restart");
    el.btnPrev = document.getElementById("btn-prev");
    el.btnNext = document.getElementById("btn-next");
    el.btnLevels = document.getElementById("btn-levels");
    el.btnLeaderboard = document.getElementById("btn-leaderboard");
    el.btnMute = document.getElementById("btn-mute");

    el.levelsModal = document.getElementById("levels-modal");
    el.levelsGrid = document.getElementById("levels-grid");
    el.btnCloseLevels = document.getElementById("btn-close-levels");

    el.deadlockModal = document.getElementById("deadlock-modal");
    el.btnDeadlockRetry = document.getElementById("btn-deadlock-retry");
    el.btnDeadlockLevels = document.getElementById("btn-deadlock-levels");

    el.winModal = document.getElementById("win-modal");
    el.winPhotoImg = document.getElementById("win-photo-img");
    el.winTitle = document.getElementById("win-title");
    el.winSubtitle = document.getElementById("win-subtitle");
    el.winStars = document.getElementById("win-stars");
    el.winTime = document.getElementById("win-time");
    el.winMoves = document.getElementById("win-moves");
    el.winPushes = document.getElementById("win-pushes");
    el.winPar = document.getElementById("win-par");
    el.winBest = document.getElementById("win-best");
    el.winScoreForm = document.getElementById("win-score-form");
    el.winPlayerName = document.getElementById("win-player-name");
    el.btnWinSubmit = document.getElementById("btn-win-submit");
    el.winSubmitStatus = document.getElementById("win-submit-status");
    el.btnWinRetry = document.getElementById("btn-win-retry");
    el.btnWinLevels = document.getElementById("btn-win-levels");
    el.btnWinLeaderboard = document.getElementById("btn-win-leaderboard");
    el.btnWinNext = document.getElementById("btn-win-next");

    el.lbModal = document.getElementById("leaderboard-modal");
    el.lbLevelSelect = document.getElementById("lb-level-select");
    el.btnLbPrev = document.getElementById("btn-lb-prev");
    el.btnLbNext = document.getElementById("btn-lb-next");
    el.btnCloseLb = document.getElementById("btn-close-leaderboard");
    el.lbModeBadge = document.getElementById("lb-mode-badge");
    el.btnLbRefresh = document.getElementById("btn-lb-refresh");
    el.lbTbody = document.getElementById("lb-tbody");
    el.lbEmpty = document.getElementById("lb-empty");

    el.dpadButtons = document.querySelectorAll("[data-dir]");
  }

  function loadProgress() {
    try {
      var raw = window.localStorage.getItem(PROGRESS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (e) {
      // Ignore storage errors
    }
    return {};
  }

  function saveProgress() {
    try {
      window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch (e) {
      // Ignore storage errors
    }
  }

  function pickRandomPhoto() {
    if (!gatePhotos.length) return null;
    if (gatePhotos.length === 1) {
      lastPhotoId = gatePhotos[0].id;
      return gatePhotos[0];
    }
    var candidates = [];
    for (var i = 0; i < gatePhotos.length; i++) {
      if (gatePhotos[i].id !== lastPhotoId) {
        candidates.push(gatePhotos[i]);
      }
    }
    var pool = candidates.length ? candidates : gatePhotos;
    var chosen = pool[Math.floor(Math.random() * pool.length)];
    lastPhotoId = chosen.id;
    return chosen;
  }

  /* Reverse-pull BFS from all pressure plates to find squares a box can never leave */
  function computeDeadSquares(walls, rows, cols, plates, exit) {
    var dead = new Set();
    if (plates.size === 0) return dead;

    var reachable = new Set();
    var queue = [];
    var dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1]
    ];

    function isOpen(r, c) {
      if (r < 0 || r >= rows || c < 0 || c >= cols) return false;
      if (walls[r][c]) return false;
      if (r === exit.r && c === exit.c) return false;
      return true;
    }

    plates.forEach(function (key) {
      if (!reachable.has(key)) {
        reachable.add(key);
        var parts = key.split(",");
        queue.push([parseInt(parts[0], 10), parseInt(parts[1], 10)]);
      }
    });

    var head = 0;
    while (head < queue.length) {
      var cur = queue[head++];
      var cr = cur[0];
      var cc = cur[1];
      for (var i = 0; i < 4; i++) {
        var dr = dirs[i][0];
        var dc = dirs[i][1];
        // Reverse pull: box moves from (cr - dr, cc - dc) to (cr, cc); player stood at (cr - 2*dr, cc - 2*dc)
        var br = cr - dr;
        var bc = cc - dc;
        var pr = cr - 2 * dr;
        var pc = cc - 2 * dc;
        if (isOpen(br, bc) && isOpen(pr, pc)) {
          var bKey = br + "," + bc;
          if (!reachable.has(bKey)) {
            reachable.add(bKey);
            queue.push([br, bc]);
          }
        }
      }
    }

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        if (!isOpen(r, c)) continue;
        var k = r + "," + c;
        if (!reachable.has(k)) {
          dead.add(k);
        }
      }
    }
    return dead;
  }

  function parseLevel(levelDef) {
    var grid = levelDef.grid;
    var rows = grid.length;
    var cols = grid[0].length;
    var walls = [];
    var plates = new Set();
    var boxes = [];
    var player = { r: 0, c: 0, dir: "right" };
    var exit = { r: 0, c: 0 };
    var boxId = 1;

    for (var r = 0; r < rows; r++) {
      var wallRow = [];
      for (var c = 0; c < cols; c++) {
        var ch = grid[r][c];
        wallRow.push(ch === "#");
        if (ch === "@" || ch === "+") {
          player = { r: r, c: c, dir: "right" };
          if (ch === "+") plates.add(r + "," + c);
        } else if (ch === "B" || ch === "*") {
          boxes.push({ id: boxId++, r: r, c: c });
          if (ch === "*") plates.add(r + "," + c);
        } else if (ch === "O") {
          plates.add(r + "," + c);
        } else if (ch === "E") {
          exit = { r: r, c: c };
        }
      }
      walls.push(wallRow);
    }

    var deadSquares = computeDeadSquares(walls, rows, cols, plates, exit);

    var levelState = {
      def: levelDef,
      rows: rows,
      cols: cols,
      walls: walls,
      plates: plates,
      deadSquares: deadSquares,
      boxes: boxes,
      player: player,
      exit: exit,
      moves: 0,
      pushes: 0,
      elapsedMs: 0,
      timerStarted: false,
      won: false,
      deadlocked: false,
      wasUnlocked: false,
      gatePhoto: pickRandomPhoto(),
      liberated: false,
      liberation: null,
      countActivePlates: function () {
        var count = 0;
        for (var i = 0; i < this.boxes.length; i++) {
          if (this.plates.has(this.boxes[i].r + "," + this.boxes[i].c)) {
            count++;
          }
        }
        return count;
      },
      isUnlocked: function () {
        if (this.plates.size === 0) return true;
        return this.countActivePlates() === this.plates.size;
      }
    };

    levelState.wasUnlocked = levelState.isUnlocked();
    return levelState;
  }

  /* Two-layer deadlock detector:
   * 1) Instant structural checks (dead squares + 2x2 frozen blocks) when plates > 0
   * 2) Bounded exact forward BFS proving unsolvability with zero false positives */
  function isStateDeadlocked(st) {
    if (!st || st.won) return false;
    var rows = st.rows;
    var cols = st.cols;
    var totalCells = rows * cols;
    var totalBoxes = st.boxes.length;
    var totalPlates = st.plates.size;

    // Layer 1: instant checks for levels with pressure plates
    if (totalPlates > 0) {
      var spare = totalBoxes - totalPlates;
      var boxMap = new Uint8Array(totalCells);
      var wallOrExit = new Uint8Array(totalCells);

      for (var r0 = 0; r0 < rows; r0++) {
        for (var c0 = 0; c0 < cols; c0++) {
          if (st.walls[r0][c0] || (r0 === st.exit.r && c0 === st.exit.c)) {
            wallOrExit[r0 * cols + c0] = 1;
          }
        }
      }
      for (var bi = 0; bi < totalBoxes; bi++) {
        boxMap[st.boxes[bi].r * cols + st.boxes[bi].c] = 1;
      }

      var permanentDeadSet = new Set();
      for (var b = 0; b < totalBoxes; b++) {
        var box = st.boxes[b];
        var key = box.r + "," + box.c;
        if (st.deadSquares.has(key)) {
          permanentDeadSet.add(box.r * cols + box.c);
        }
      }

      // Detect 2x2 frozen blocks (all 4 tiles are wall/exit/box)
      for (var rr = 0; rr < rows - 1; rr++) {
        for (var cc = 0; cc < cols - 1; cc++) {
          var i00 = rr * cols + cc;
          var i01 = i00 + 1;
          var i10 = i00 + cols;
          var i11 = i10 + 1;
          var solid =
            (wallOrExit[i00] || boxMap[i00]) &&
            (wallOrExit[i01] || boxMap[i01]) &&
            (wallOrExit[i10] || boxMap[i10]) &&
            (wallOrExit[i11] || boxMap[i11]);
          if (solid) {
            var quad = [i00, i01, i10, i11];
            for (var qi = 0; qi < 4; qi++) {
              var qIdx = quad[qi];
              if (boxMap[qIdx]) {
                var qr = Math.floor(qIdx / cols);
                var qc = qIdx % cols;
                if (!st.plates.has(qr + "," + qc)) {
                  permanentDeadSet.add(qIdx);
                }
              }
            }
          }
        }
      }

      if (permanentDeadSet.size > spare) {
        return true;
      }
    }

    // Layer 2: bounded exact forward BFS
    var isWall = new Uint8Array(totalCells);
    var isPlate = new Uint8Array(totalCells);
    var isDead = new Uint8Array(totalCells);
    var exitIdx = st.exit.r * cols + st.exit.c;

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var idx = r * cols + c;
        if (st.walls[r][c]) isWall[idx] = 1;
      }
    }

    var plateIndices = [];
    st.plates.forEach(function (pk) {
      var pts = pk.split(",");
      var pIdx = parseInt(pts[0], 10) * cols + parseInt(pts[1], 10);
      isPlate[pIdx] = 1;
      plateIndices.push(pIdx);
    });

    st.deadSquares.forEach(function (dk) {
      var pts = dk.split(",");
      isDead[parseInt(pts[0], 10) * cols + parseInt(pts[1], 10)] = 1;
    });

    var startBoxes = [];
    for (var i = 0; i < totalBoxes; i++) {
      startBoxes.push(st.boxes[i].r * cols + st.boxes[i].c);
    }
    startBoxes.sort(function (a, b) { return a - b; });

    var startPlayer = st.player.r * cols + st.player.c;
    var useDeadPruning = totalPlates > 0 && totalBoxes === totalPlates;
    var dIdx = [-cols, cols, -1, 1];
    var drArr = [-1, 1, 0, 0];
    var dcArr = [0, 0, -1, 1];

    function boxesContain(arr, val) {
      for (var j = 0; j < arr.length; j++) {
        if (arr[j] === val) return j;
      }
      return -1;
    }

    function allPlatesCovered(arr) {
      for (var j = 0; j < plateIndices.length; j++) {
        if (boxesContain(arr, plateIndices[j]) === -1) return false;
      }
      return true;
    }

    var startKey = startPlayer + "|" + startBoxes.join(",");
    var visited = new Set();
    visited.add(startKey);
    var queue = [[startPlayer, startBoxes]];
    var head = 0;
    var startTime = performance.now();

    while (head < queue.length) {
      if (visited.size > DEADLOCK_BFS_MAX_STATES || (head & 255) === 0 && performance.now() - startTime > DEADLOCK_BFS_MAX_MS) {
        return false; // Indeterminate within budget -> do not trigger false positive
      }

      var cur = queue[head++];
      var pIdx = cur[0];
      var bs = cur[1];
      var unlocked = totalPlates === 0 || allPlatesCovered(bs);

      if (pIdx === exitIdx && unlocked) {
        return false; // Solvable!
      }

      var pr = Math.floor(pIdx / cols);
      var pc = pIdx % cols;

      for (var d = 0; d < 4; d++) {
        var nr = pr + drArr[d];
        var nc = pc + dcArr[d];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        var nIdx = pIdx + dIdx[d];
        if (isWall[nIdx]) continue;
        if (nIdx === exitIdx && !unlocked) continue;

        var bPos = boxesContain(bs, nIdx);
        if (bPos !== -1) {
          var bnr = nr + drArr[d];
          var bnc = nc + dcArr[d];
          if (bnr < 0 || bnr >= rows || bnc < 0 || bnc >= cols) continue;
          var bnIdx = nIdx + dIdx[d];
          if (isWall[bnIdx] || bnIdx === exitIdx || boxesContain(bs, bnIdx) !== -1) continue;
          if (useDeadPruning && isDead[bnIdx]) continue;

          var nbs = bs.slice();
          nbs[bPos] = bnIdx;
          nbs.sort(function (a, b) { return a - b; });
          var stKey = nIdx + "|" + nbs.join(",");
          if (!visited.has(stKey)) {
            visited.add(stKey);
            queue.push([nIdx, nbs]);
          }
        } else {
          var stKey2 = nIdx + "|" + bs.join(",");
          if (!visited.has(stKey2)) {
            visited.add(stKey2);
            queue.push([nIdx, bs]);
          }
        }
      }
    }

    // Queue exhausted without reaching unlocked exit -> mathematically unsolvable!
    return true;
  }

  function findBoxIndexAt(r, c) {
    for (var i = 0; i < state.boxes.length; i++) {
      if (state.boxes[i].r === r && state.boxes[i].c === c) return i;
    }
    return -1;
  }

  function dirName(dr, dc) {
    if (dr === -1) return "up";
    if (dr === 1) return "down";
    if (dc === -1) return "left";
    return "right";
  }

  function computeStars(moves, optimalMoves) {
    if (moves <= Math.ceil(optimalMoves * 1.1)) return 3;
    if (moves <= Math.ceil(optimalMoves * 1.45)) return 2;
    return 1;
  }

  function difficultyClass(diff) {
    if (diff.indexOf("Ekstremalnie") === 0) return "diff-extreme";
    if (diff.indexOf("Bardzo trudny") === 0) return "diff-very-hard";
    if (diff.indexOf("Ekspert") === 0) return "diff-expert";
    if (diff.indexOf("Trudny") === 0) return "diff-hard";
    return "diff-medium";
  }

  function formatStars(count) {
    var out = "";
    for (var i = 0; i < 3; i++) {
      out += i < count ? "★" : "☆";
    }
    return out;
  }

  function formatDateShort(iso) {
    if (!iso) return "—";
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "—";
      var day = d.getDate() < 10 ? "0" + d.getDate() : String(d.getDate());
      var mon = d.getMonth() + 1 < 10 ? "0" + (d.getMonth() + 1) : String(d.getMonth() + 1);
      return day + "." + mon + "." + d.getFullYear();
    } catch (e) {
      return "—";
    }
  }

  function isModalOpen() {
    return (
      !el.levelsModal.classList.contains("hidden") ||
      !el.winModal.classList.contains("hidden") ||
      !el.lbModal.classList.contains("hidden") ||
      !el.deadlockModal.classList.contains("hidden")
    );
  }

  function openLevelsModal() {
    renderLevelsGrid();
    el.levelsModal.classList.remove("hidden");
  }

  function closeLevelsModal() {
    el.levelsModal.classList.add("hidden");
  }

  function closeWinModal() {
    el.winModal.classList.add("hidden");
  }

  function closeDeadlockModal() {
    el.deadlockModal.classList.add("hidden");
  }

  function openLeaderboardModal(levelId) {
    var targetId = levelId != null ? Number(levelId) : state ? state.def.id : 1;
    populateLeaderboardSelect(targetId);
    el.lbModal.classList.remove("hidden");
    fetchAndRenderLeaderboard(targetId);
  }

  function closeLeaderboardModal() {
    el.lbModal.classList.add("hidden");
    if (state && state.won) {
      var nextIdx = currentIndex === levels.length - 1 ? 0 : currentIndex + 1;
      loadLevel(nextIdx);
    }
  }

  function triggerLiberation(promptEnterGate) {
    state.liberated = true;
    if (state.gatePhoto) {
      state.liberation = {
        photo: state.gatePhoto,
        fromR: state.exit.r,
        fromC: state.exit.c,
        start: performance.now(),
        duration: LIBERATION_DURATION_MS,
        promptEnterGate: Boolean(promptEnterGate)
      };
    }
    renderer.spawnParticles(state.exit.r, state.exit.c, "#34d399", 24, 2.0);
    renderer.spawnParticles(state.exit.r, state.exit.c, "#fde68a", 18, 1.8);
    renderer.spawnParticles(state.exit.r, state.exit.c, "#fb7185", 10, 1.3);
  }

  function applyGatePhotoHud() {
    var photo = state.gatePhoto;
    if (!photo) {
      el.gatePhotoImg.removeAttribute("src");
      return;
    }
    var posX = Math.round((typeof photo.focalX === "number" ? photo.focalX : 0.5) * 100);
    var posY = Math.round((typeof photo.focalY === "number" ? photo.focalY : 0.4) * 100);
    if (el.gatePhotoImg.getAttribute("src") !== photo.src) {
      el.gatePhotoImg.setAttribute("src", photo.src);
    }
    el.gatePhotoImg.style.objectPosition = posX + "% " + posY + "%";
    el.gatePhotoImg.alt = photo.name || "Księżniczka w okienku bramy";

    var label = photo.name || "";
    var unlocked = state.isUnlocked();
    if (state.plates.size === 0) {
      if (state.liberated || state.won) {
        el.gateWindow.classList.add("is-released");
        el.gateCaption.textContent = label ? "Uwolniono: " + label + "!" : "Uwolniono!";
        el.gateCaption.className = "gate-caption is-free";
      } else {
        el.gateWindow.classList.remove("is-released");
        el.gateCaption.textContent = label ? "Czeka: " + label : "Czeka przy wyjściu";
        el.gateCaption.className = "gate-caption is-waiting";
      }
    } else if (unlocked) {
      el.gateWindow.classList.add("is-released");
      el.gateCaption.textContent = label ? "Uwolniono: " + label + "!" : "Uwolniono! Wejdź do bramy";
      el.gateCaption.className = "gate-caption is-free";
    } else {
      el.gateWindow.classList.remove("is-released");
      el.gateCaption.textContent = label ? "Za kratami: " + label : "Za kratami bramy";
      el.gateCaption.className = "gate-caption is-locked";
    }
  }

  function vibrate(pattern) {
    try {
      if (navigator && typeof navigator.vibrate === "function") {
        navigator.vibrate(pattern);
      }
    } catch (e) {
      // Ignore if vibration is unsupported or blocked
    }
  }

  function stopAutoWalk() {
    if (autoWalkTimer !== null) {
      clearTimeout(autoWalkTimer);
      autoWalkTimer = null;
    }
    autoWalkQueue = [];
  }

  function stopDpadRepeat() {
    if (dpadHoldTimer !== null) {
      clearTimeout(dpadHoldTimer);
      dpadHoldTimer = null;
    }
    if (dpadRepeatTimer !== null) {
      clearInterval(dpadRepeatTimer);
      dpadRepeatTimer = null;
    }
    if (dpadActiveBtn) {
      dpadActiveBtn.classList.remove("is-pressed");
      dpadActiveBtn = null;
    }
  }

  function moveByDirName(dir) {
    if (dir === "up") tryMove(-1, 0);
    else if (dir === "down") tryMove(1, 0);
    else if (dir === "left") tryMove(0, -1);
    else if (dir === "right") tryMove(0, 1);
  }

  function findWalkPath(startR, startC, goalR, goalC) {
    if (!state) return null;
    if (startR === goalR && startC === goalC) return [];
    var rows = state.rows;
    var cols = state.cols;
    var unlocked = state.isUnlocked();
    var boxSet = {};
    for (var bi = 0; bi < state.boxes.length; bi++) {
      boxSet[state.boxes[bi].r + "," + state.boxes[bi].c] = true;
    }
    if (state.walls[goalR][goalC] || boxSet[goalR + "," + goalC]) return null;
    if (goalR === state.exit.r && goalC === state.exit.c && !unlocked) return null;

    var dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1]
    ];
    var startKey = startR + "," + startC;
    var goalKey = goalR + "," + goalC;
    var visited = {};
    visited[startKey] = true;
    var parent = {};
    var queue = [[startR, startC]];
    var head = 0;

    while (head < queue.length) {
      var cur = queue[head++];
      var cr = cur[0];
      var cc = cur[1];
      for (var d = 0; d < 4; d++) {
        var nr = cr + dirs[d][0];
        var nc = cc + dirs[d][1];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (state.walls[nr][nc]) continue;
        if (nr === state.exit.r && nc === state.exit.c && !unlocked) continue;
        var nKey = nr + "," + nc;
        if (boxSet[nKey] || visited[nKey]) continue;
        visited[nKey] = true;
        parent[nKey] = [cr, cc, dirs[d][0], dirs[d][1]];
        if (nKey === goalKey) {
          var steps = [];
          var k = goalKey;
          while (k !== startKey) {
            var info = parent[k];
            steps.push([info[2], info[3]]);
            k = info[0] + "," + info[1];
          }
          steps.reverse();
          return steps;
        }
        queue.push([nr, nc]);
      }
    }
    return null;
  }

  function stepAutoWalk() {
    autoWalkTimer = null;
    if (!state || state.won || state.deadlocked || isModalOpen() || autoWalkQueue.length === 0) {
      autoWalkQueue = [];
      return;
    }
    var step = autoWalkQueue.shift();
    var prevR = state.player.r;
    var prevC = state.player.c;
    tryMove(step[0], step[1]);
    if (
      state &&
      !state.won &&
      !state.deadlocked &&
      !isModalOpen() &&
      autoWalkQueue.length > 0 &&
      (state.player.r !== prevR || state.player.c !== prevC)
    ) {
      autoWalkTimer = window.setTimeout(stepAutoWalk, 95);
    } else {
      autoWalkQueue = [];
    }
  }

  function startAutoWalk(path) {
    stopAutoWalk();
    if (!path || path.length === 0) return;
    autoWalkQueue = path;
    stepAutoWalk();
  }

  function loadLevel(index) {
    if (index < 0 || index >= levels.length) return;
    stopAutoWalk();
    stopDpadRepeat();
    if (winTimerId !== null) {
      clearTimeout(winTimerId);
      winTimerId = null;
    }
    pendingWinPayload = null;
    if (deadlockTimerId !== null) {
      clearTimeout(deadlockTimerId);
      deadlockTimerId = null;
    }
    currentIndex = index;
    state = parseLevel(levels[currentIndex]);
    anim = null;
    currentWinSubmitted = false;
    closeWinModal();
    closeDeadlockModal();
    if (renderer) {
      renderer.clearParticles();
      renderer.resize(state.rows, state.cols);
    }
    updateHud();
  }

  function restartLevel() {
    loadLevel(currentIndex);
  }

  function tryMove(dr, dc) {
    if (!state || state.won || state.deadlocked || isModalOpen()) return;
    audio.init();

    var dir = dirName(dr, dc);
    var nr = state.player.r + dr;
    var nc = state.player.c + dc;

    if (nr < 0 || nr >= state.rows || nc < 0 || nc >= state.cols || state.walls[nr][nc]) {
      state.player.dir = dir;
      triggerBump(dr, dc);
      return;
    }

    var unlocked = state.isUnlocked();
    if (nr === state.exit.r && nc === state.exit.c && !unlocked) {
      state.player.dir = dir;
      triggerBump(dr, dc);
      return;
    }

    var boxIdx = findBoxIndexAt(nr, nc);
    if (boxIdx !== -1) {
      var bnr = nr + dr;
      var bnc = nc + dc;
      if (
        bnr < 0 ||
        bnr >= state.rows ||
        bnc < 0 ||
        bnc >= state.cols ||
        state.walls[bnr][bnc] ||
        findBoxIndexAt(bnr, bnc) !== -1 ||
        (bnr === state.exit.r && bnc === state.exit.c)
      ) {
        state.player.dir = dir;
        triggerStrain(dr, dc, state.boxes[boxIdx]);
        return;
      }

      if (!state.timerStarted) {
        state.timerStarted = true;
      }

      var box = state.boxes[boxIdx];
      var fromR = state.player.r;
      var fromC = state.player.c;
      var boxFromR = box.r;
      var boxFromC = box.c;
      var wasBoxOnPlate = state.plates.has(box.r + "," + box.c);

      box.r = bnr;
      box.c = bnc;
      state.player.r = nr;
      state.player.c = nc;
      state.player.dir = dir;
      state.moves += 1;
      state.pushes += 1;

      var isBoxOnPlate = state.plates.has(bnr + "," + bnc);
      var nowUnlocked = state.isUnlocked();

      anim = {
        type: "move",
        start: performance.now(),
        duration: MOVE_DURATION_MS,
        fromR: fromR,
        fromC: fromC,
        pushedBoxId: box.id,
        boxFromR: boxFromR,
        boxFromC: boxFromC,
        isPushing: true,
        stepParity: state.moves % 2
      };

      if (isBoxOnPlate && !wasBoxOnPlate) {
        renderer.spawnParticles(bnr, bnc, "#6ee7b7", 14, 1.4);
        audio.playPlateOn();
        vibrate(14);
      } else {
        renderer.spawnParticles(bnr, bnc, "#d6b07c", 7, 0.9);
        audio.playPush();
        vibrate(10);
      }

      if (nowUnlocked && !state.wasUnlocked) {
        triggerLiberation(true);
        audio.playGateUnlock();
        vibrate([20, 30, 40]);
      } else if (!nowUnlocked && state.wasUnlocked) {
        state.liberated = false;
        state.liberation = null;
        renderer.spawnParticles(state.exit.r, state.exit.c, "#fb7185", 10, 1.1);
        audio.playGateLock();
      }
      state.wasUnlocked = nowUnlocked;

      if (!state.won && isStateDeadlocked(state)) {
        handleDeadlock();
        return;
      }

      updateHud();
      return;
    }

    if (!state.timerStarted) {
      state.timerStarted = true;
    }

    var pFromR = state.player.r;
    var pFromC = state.player.c;
    state.player.r = nr;
    state.player.c = nc;
    state.player.dir = dir;
    state.moves += 1;

    anim = {
      type: "move",
      start: performance.now(),
      duration: MOVE_DURATION_MS,
      fromR: pFromR,
      fromC: pFromC,
      pushedBoxId: null,
      boxFromR: 0,
      boxFromC: 0,
      isPushing: false,
      stepParity: state.moves % 2
    };

    renderer.spawnParticles(pFromR, pFromC, "rgba(148, 163, 184, 0.35)", 2, 0.45);
    audio.playStep();
    updateHud();

    if (nr === state.exit.r && nc === state.exit.c && state.isUnlocked()) {
      handleWin();
    }
  }

  function triggerBump(dr, dc) {
    anim = {
      type: "bump",
      start: performance.now(),
      duration: BUMP_DURATION_MS,
      dr: dr,
      dc: dc
    };
    audio.playBump();
  }

  function triggerStrain(dr, dc, box) {
    anim = {
      type: "strain",
      start: performance.now(),
      duration: STRAIN_DURATION_MS,
      dr: dr,
      dc: dc,
      boxId: box.id,
      boxR: box.r,
      boxC: box.c
    };
    renderer.spawnParticles(box.r + dr * 0.45, box.c + dc * 0.45, "#cbd5e1", 5, 0.7);
    audio.playStrain();
    vibrate([16, 24, 16]);
  }

  function handleDeadlock() {
    stopAutoWalk();
    stopDpadRepeat();
    state.deadlocked = true;
    state.liberation = null;
    audio.playDeadlock();
    vibrate([35, 30, 50]);
    updateHud();

    deadlockTimerId = window.setTimeout(function () {
      deadlockTimerId = null;
      if (state && state.deadlocked) {
        el.deadlockModal.classList.remove("hidden");
      }
    }, 220);
  }

  function finishRescueNow() {
    if (!pendingWinPayload) return;
    if (winTimerId !== null) {
      clearTimeout(winTimerId);
      winTimerId = null;
    }
    var payload = pendingWinPayload;
    pendingWinPayload = null;
    if (state) state.rescueAnim = null;
    showWinModal(payload.stars, payload.bestMoves, payload.finalTimeMs);
  }

  function pickRescueVariant(moves, optimalMoves) {
    var opt = Math.max(1, optimalMoves || 1);
    var ratio = moves / opt;
    var pool;
    if (ratio > 1.65 || moves >= opt + 35) {
      pool = ["despair", "watch", "despair", "watch", "pout"];
    } else if (ratio > 1.15) {
      pool = ["kiss", "cheer", "weird", "watch", "pout"];
    } else {
      pool = ["kiss", "cheer", "kiss", "cheer", "weird"];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function handleWin() {
    state.won = true;
    state.liberation = null;
    var finalTimeMs = Math.max(100, Math.round(state.elapsedMs));
    state.elapsedMs = finalTimeMs;

    var def = state.def;
    var stars = computeStars(state.moves, def.optimalMoves);

    var key = String(def.id);
    var prev = progress[key];
    var bestMoves = prev && typeof prev.bestMoves === "number"
      ? Math.min(prev.bestMoves, state.moves)
      : state.moves;
    var bestStars = prev && typeof prev.bestStars === "number"
      ? Math.max(prev.bestStars, stars)
      : stars;
    var bestTimeMs = prev && typeof prev.bestTimeMs === "number"
      ? Math.min(prev.bestTimeMs, finalTimeMs)
      : finalTimeMs;

    progress[key] = {
      bestMoves: bestMoves,
      bestStars: bestStars,
      bestTimeMs: bestTimeMs,
      solved: true
    };
    saveProgress();

    // Launch Rescue Celebration animation matching player performance (6 funny Princess reactions)
    var variant = pickRescueVariant(state.moves, def.optimalMoves);
    state.liberated = true;
    state.rescueAnim = {
      start: performance.now(),
      duration: RESCUE_ANIM_DURATION_MS,
      variant: variant,
      photo: state.gatePhoto,
      knightDir: state.player.dir,
      moves: state.moves,
      optimalMoves: def.optimalMoves,
      timeMs: finalTimeMs
    };

    renderer.spawnParticles(state.exit.r, state.exit.c, "#f472b6", 20, 2.1);
    renderer.spawnParticles(state.exit.r, state.exit.c, "#fde68a", 24, 2.3);
    renderer.spawnParticles(state.exit.r, state.exit.c, "#6ee7b7", 18, 2.0);

    audio.playWin();
    updateHud();

    pendingWinPayload = { stars: stars, bestMoves: bestMoves, finalTimeMs: finalTimeMs };
    winTimerId = window.setTimeout(finishRescueNow, RESCUE_ANIM_DURATION_MS);
  }

  function showWinModal(stars, bestMoves, finalTimeMs) {
    var def = state.def;
    var isLast = currentIndex === levels.length - 1;

    if (state.gatePhoto) {
      el.winPhotoImg.setAttribute("src", state.gatePhoto.src);
      var px = Math.round((typeof state.gatePhoto.focalX === "number" ? state.gatePhoto.focalX : 0.5) * 100);
      var py = Math.round((typeof state.gatePhoto.focalY === "number" ? state.gatePhoto.focalY : 0.4) * 100);
      el.winPhotoImg.style.objectPosition = px + "% " + py + "%";
      el.winPhotoImg.parentElement.classList.remove("hidden");
    } else {
      el.winPhotoImg.parentElement.classList.add("hidden");
    }

    el.winTitle.textContent = isLast
      ? "Gratulacje! Wszystkie " + levels.length + " poziomów ukończone!"
      : (state.gatePhoto && state.gatePhoto.name
        ? "Uwolniono: " + state.gatePhoto.name + "!"
        : "Brama otwarta — uwolniono!");
    el.winSubtitle.textContent = isLast
      ? "Uciekłeś ze wszystkich komnat Labiryntu Sokobana."
      : "Poziom " + def.id + " „" + def.name + "” rozwiązany.";
    el.winStars.textContent = formatStars(stars);
    el.winStars.setAttribute("aria-label", "Ocena: " + stars + " na 3 gwiazdki");
    el.winTime.textContent = lb.formatTime(finalTimeMs, true);
    el.winMoves.textContent = String(state.moves);
    el.winPushes.textContent = String(state.pushes);
    el.winPar.textContent = String(def.optimalMoves);
    el.winBest.textContent = String(bestMoves);

    el.winPlayerName.value = lb.getSavedPlayerName();
    el.btnWinSubmit.disabled = false;
    el.btnWinSubmit.textContent = lb.isOnlineConfigured()
      ? "Wyślij do Top 10"
      : "Zapisz w Top 10";
    el.winSubmitStatus.textContent = lb.isOnlineConfigured()
      ? "Połączono z rankingiem online."
      : "Tryb lokalny — wynik zostanie zapisany w przeglądarce.";
    el.winSubmitStatus.className = "form-status";

    el.btnWinNext.textContent = isLast ? "Zagraj od nowa" : "Następny poziom";
    el.winModal.classList.remove("hidden");
  }

  function updateTimerDisplay() {
    if (!state) return;
    el.statTime.textContent = lb.formatTime(state.elapsedMs, false);
  }

  function updateHud() {
    var def = state.def;
    var totalPlates = state.plates.size;
    var activePlates = state.countActivePlates();
    var unlocked = state.isUnlocked();

    el.levelBadge.textContent = "Poziom " + def.id + " / " + levels.length;
    el.levelName.textContent = def.name;
    el.difficultyBadge.textContent = def.difficulty;
    el.difficultyBadge.className = "difficulty-badge " + difficultyClass(def.difficulty);
    el.levelClue.textContent = def.clue;

    updateTimerDisplay();
    el.statMoves.textContent = String(state.moves);
    el.statPushes.textContent = String(state.pushes);
    el.statPar.textContent = String(def.optimalMoves);

    var rec = progress[String(def.id)];
    el.statBestTime.textContent = rec && typeof rec.bestTimeMs === "number"
      ? lb.formatTime(rec.bestTimeMs, true)
      : "—";
    el.statBest.textContent = rec && typeof rec.bestMoves === "number"
      ? String(rec.bestMoves)
      : "—";

    el.btnPrev.disabled = currentIndex === 0;
    el.btnNext.disabled = currentIndex === levels.length - 1;

    var showGateBanner = totalPlates > 0 && unlocked && !state.won && !state.deadlocked;
    if (showGateBanner) {
      el.gateOpenBanner.classList.remove("hidden");
    } else {
      el.gateOpenBanner.classList.add("hidden");
    }

    if (state.deadlocked) {
      el.statusPill.textContent = "⛔ Brak możliwości rozwiązania — naciśnij R, aby zacząć od nowa";
      el.statusPill.className = "status-pill status-locked";
    } else if (totalPlates === 0) {
      el.statusPill.textContent = "Brama otwarta — utoruj drogę i wejdź do wyjścia!";
      el.statusPill.className = "status-pill status-unlocked";
    } else if (unlocked) {
      el.statusPill.textContent = "Brama otwarta! (" + activePlates + "/" + totalPlates + ") — wejdź do bramy!";
      el.statusPill.className = "status-pill status-unlocked";
    } else {
      el.statusPill.textContent = "Brama zamknięta — przełączniki: " + activePlates + " / " + totalPlates;
      el.statusPill.className = "status-pill status-locked";
    }

    applyGatePhotoHud();
    updateMuteButton();
  }

  function updateMuteButton() {
    var muted = audio.isMuted();
    el.btnMute.textContent = muted ? "🔇 Dźwięk: wył." : "🔊 Dźwięk: wł.";
    el.btnMute.setAttribute("aria-pressed", muted ? "true" : "false");
  }

  function renderLevelsGrid() {
    el.levelsGrid.innerHTML = "";
    for (var i = 0; i < levels.length; i++) {
      var lvl = levels[i];
      var rec = progress[String(lvl.id)];
      var card = document.createElement("div");
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");
      card.className = "level-card" + (i === currentIndex ? " is-current" : "") + (rec && rec.solved ? " is-solved" : "");

      var top = document.createElement("div");
      top.className = "level-card-top";

      var num = document.createElement("span");
      num.className = "level-card-num";
      num.textContent = "#" + lvl.id;

      var badge = document.createElement("span");
      badge.className = "difficulty-badge " + difficultyClass(lvl.difficulty);
      badge.textContent = lvl.difficulty;

      top.appendChild(num);
      top.appendChild(badge);

      var title = document.createElement("div");
      title.className = "level-card-name";
      title.textContent = lvl.name;

      var meta = document.createElement("div");
      meta.className = "level-card-meta";

      var stars = document.createElement("span");
      stars.className = "level-card-stars";
      stars.textContent = rec && rec.bestStars ? formatStars(rec.bestStars) : "☆☆☆";

      var bestTimeLine = document.createElement("span");
      bestTimeLine.textContent = rec && typeof rec.bestTimeMs === "number"
        ? "Najl. czas: " + lb.formatTime(rec.bestTimeMs, true)
        : "Brak czasu";

      var best = document.createElement("span");
      best.textContent = rec && typeof rec.bestMoves === "number"
        ? "Rekord: " + rec.bestMoves + " ruchów (Cel " + lvl.optimalMoves + ")"
        : "Cel: " + lvl.optimalMoves + " ruchów";

      meta.appendChild(stars);
      meta.appendChild(bestTimeLine);
      meta.appendChild(best);

      var lbBtn = document.createElement("button");
      lbBtn.type = "button";
      lbBtn.className = "level-card-lb-btn";
      lbBtn.textContent = "🏆 Top 10";
      lbBtn.setAttribute("aria-label", "Wyniki dla poziomu " + lvl.id);

      card.appendChild(top);
      card.appendChild(title);
      card.appendChild(meta);
      card.appendChild(lbBtn);

      (function (idx, levelId) {
        card.addEventListener("click", function () {
          closeLevelsModal();
          loadLevel(idx);
        });
        card.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            closeLevelsModal();
            loadLevel(idx);
          }
        });
        lbBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          closeLevelsModal();
          openLeaderboardModal(levelId);
        });
      })(i, lvl.id);

      el.levelsGrid.appendChild(card);
    }
  }

  function populateLeaderboardSelect(selectedId) {
    if (el.lbLevelSelect.options.length !== levels.length) {
      el.lbLevelSelect.innerHTML = "";
      for (var i = 0; i < levels.length; i++) {
        var opt = document.createElement("option");
        opt.value = String(levels[i].id);
        opt.textContent = "#" + levels[i].id + " — " + levels[i].name + " (" + levels[i].difficulty + ")";
        el.lbLevelSelect.appendChild(opt);
      }
    }
    el.lbLevelSelect.value = String(selectedId);
  }

  function updateLbNavButtons(levelId) {
    var id = Number(levelId);
    el.btnLbPrev.disabled = id <= 1;
    el.btnLbNext.disabled = id >= levels.length;
  }

  function fetchAndRenderLeaderboard(levelId) {
    var reqId = ++lbRequestSeq;
    updateLbNavButtons(levelId);
    el.lbTbody.innerHTML = "";
    el.lbEmpty.textContent = "Ładowanie wyników...";
    el.lbEmpty.classList.remove("hidden");
    el.lbModeBadge.textContent = lb.isOnlineConfigured() ? "Łączenie z rankingiem..." : "Tryb lokalny";
    el.lbModeBadge.className = "mode-badge " + (lb.isOnlineConfigured() ? "mode-online" : "mode-local");

    lb.getTopScores(levelId).then(function (result) {
      if (reqId !== lbRequestSeq) return;

      if (result.mode === "online") {
        el.lbModeBadge.textContent = "Online (Supabase)";
        el.lbModeBadge.className = "mode-badge mode-online";
      } else if (result.error) {
        el.lbModeBadge.textContent = "Offline / Błąd połączenia";
        el.lbModeBadge.className = "mode-badge mode-error";
      } else {
        el.lbModeBadge.textContent = "Tryb lokalny";
        el.lbModeBadge.className = "mode-badge mode-local";
      }

      var scores = result.scores || [];
      el.lbTbody.innerHTML = "";
      if (scores.length === 0) {
        el.lbEmpty.textContent = result.error
          ? "Błąd pobierania: " + result.error + ". Brak wyników lokalnych dla tego poziomu."
          : "Brak jeszcze zapisanych wyników dla tego poziomu. Bądź pierwszy!";
        el.lbEmpty.classList.remove("hidden");
        return;
      }

      el.lbEmpty.classList.add("hidden");
      for (var i = 0; i < scores.length; i++) {
        var row = scores[i];
        var tr = document.createElement("tr");
        if (i === 0) tr.className = "rank-1";
        else if (i === 1) tr.className = "rank-2";
        else if (i === 2) tr.className = "rank-3";

        var tdRank = document.createElement("td");
        tdRank.textContent = i === 0 ? "🥇 1" : i === 1 ? "🥈 2" : i === 2 ? "🥉 3" : String(i + 1);

        var tdName = document.createElement("td");
        tdName.textContent = row.player_name || "Gracz";

        var tdTime = document.createElement("td");
        tdTime.className = "lb-time-cell";
        tdTime.textContent = lb.formatTime(row.time_ms, true);

        var tdMoves = document.createElement("td");
        tdMoves.textContent = String(row.moves || "—");

        var tdDate = document.createElement("td");
        tdDate.textContent = formatDateShort(row.created_at);

        tr.appendChild(tdRank);
        tr.appendChild(tdName);
        tr.appendChild(tdTime);
        tr.appendChild(tdMoves);
        tr.appendChild(tdDate);
        el.lbTbody.appendChild(tr);
      }
    });
  }

  function handleWinScoreSubmit(e) {
    e.preventDefault();
    if (!state || !state.won || currentWinSubmitted) return;

    var rawName = el.winPlayerName.value;
    el.btnWinSubmit.disabled = true;
    el.winSubmitStatus.textContent = "Zapisywanie wyniku...";
    el.winSubmitStatus.className = "form-status";

    lb.submitScore({
      levelId: state.def.id,
      playerName: rawName,
      timeMs: Math.round(state.elapsedMs),
      moves: state.moves,
      pushes: state.pushes
    }).then(function (res) {
      if (res.ok) {
        currentWinSubmitted = true;
        el.btnWinSubmit.textContent = "Zapisano ✓";
        el.winSubmitStatus.textContent = res.mode === "online"
          ? "Wynik opublikowany w rankingu online!"
          : "Wynik zapisany lokalnie w przeglądarce.";
        el.winSubmitStatus.className = "form-status is-ok";
      } else {
        el.btnWinSubmit.disabled = false;
        el.winSubmitStatus.textContent =
          "Nie udało się wysłać online (" + (res.error || "błąd") + "). Kopia zapisana lokalnie.";
        el.winSubmitStatus.className = "form-status is-err";
      }
    });
  }

  function isFormElementFocused() {
    var active = document.activeElement;
    if (!active) return false;
    var tag = active.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  function handleKeyDown(e) {
    var key = e.key;

    if (!el.lbModal.classList.contains("hidden")) {
      if (key === "Escape") {
        e.preventDefault();
        closeLeaderboardModal();
      }
      return;
    }

    if (!el.levelsModal.classList.contains("hidden")) {
      if (key === "Escape") {
        e.preventDefault();
        closeLevelsModal();
      }
      return;
    }

    if (!el.deadlockModal.classList.contains("hidden")) {
      if (key === "r" || key === "R" || key === "Enter") {
        e.preventDefault();
        restartLevel();
      } else if (key === "Escape") {
        e.preventDefault();
        closeDeadlockModal();
      }
      return;
    }

    if (!el.winModal.classList.contains("hidden")) {
      if (isFormElementFocused()) {
        if (key === "Escape") {
          document.activeElement.blur();
        }
        return;
      }
      if (key === "Enter" || key === " ") {
        e.preventDefault();
        var nextIdx = currentIndex === levels.length - 1 ? 0 : currentIndex + 1;
        loadLevel(nextIdx);
      } else if (key === "Escape") {
        e.preventDefault();
        closeWinModal();
      } else if (key === "r" || key === "R") {
        e.preventDefault();
        restartLevel();
      }
      return;
    }

    if (isFormElementFocused()) return;

    if (pendingWinPayload && (key === "Enter" || key === " " || key === "Escape")) {
      e.preventDefault();
      finishRescueNow();
      return;
    }

    if (key === "ArrowUp" || key === "w" || key === "W") {
      e.preventDefault();
      tryMove(-1, 0);
    } else if (key === "ArrowDown" || key === "s" || key === "S") {
      e.preventDefault();
      tryMove(1, 0);
    } else if (key === "ArrowLeft" || key === "a" || key === "A") {
      e.preventDefault();
      tryMove(0, -1);
    } else if (key === "ArrowRight" || key === "d" || key === "D") {
      e.preventDefault();
      tryMove(0, 1);
    } else if (key === "r" || key === "R") {
      e.preventDefault();
      restartLevel();
    } else if (key === "[") {
      e.preventDefault();
      if (currentIndex > 0) loadLevel(currentIndex - 1);
    } else if (key === "]") {
      e.preventDefault();
      if (currentIndex < levels.length - 1) loadLevel(currentIndex + 1);
    }
  }

  function handleTouchStart(e) {
    if (!state || state.won || state.deadlocked || isModalOpen()) return;
    if (!e.touches || e.touches.length !== 1) return;
    e.preventDefault();
    stopAutoWalk();
    var t = e.touches[0];
    touchStart = { x: t.clientX, y: t.clientY };
    touchAnchor = { x: t.clientX, y: t.clientY };
    touchDidDrag = false;
  }

  function handleTouchMove(e) {
    if (!touchAnchor || !e.touches || e.touches.length !== 1) return;
    if (!state || state.won || state.deadlocked || isModalOpen()) {
      touchStart = null;
      touchAnchor = null;
      return;
    }
    e.preventDefault();
    var t = e.touches[0];
    var dx = t.clientX - touchAnchor.x;
    var dy = t.clientY - touchAnchor.y;
    var layout = renderer.getLayout();
    var stepPx = Math.max(24, Math.min(46, layout.tileSize * 0.78));
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= stepPx) {
      if (Math.abs(dx) > Math.abs(dy)) {
        tryMove(0, dx > 0 ? 1 : -1);
      } else {
        tryMove(dy > 0 ? 1 : -1, 0);
      }
      touchAnchor = { x: t.clientX, y: t.clientY };
      touchDidDrag = true;
    }
  }

  function handleTouchEnd(e) {
    if (!touchStart || !e.changedTouches || e.changedTouches.length !== 1) {
      touchStart = null;
      touchAnchor = null;
      return;
    }
    e.preventDefault();
    var t = e.changedTouches[0];
    var dx = t.clientX - touchStart.x;
    var dy = t.clientY - touchStart.y;
    var didDrag = touchDidDrag;
    touchStart = null;
    touchAnchor = null;
    touchDidDrag = false;

    if (didDrag) return;
    if (!state || state.won || state.deadlocked || isModalOpen()) return;

    var absX = Math.abs(dx);
    var absY = Math.abs(dy);
    if (Math.max(absX, absY) >= 20) {
      if (absX > absY) {
        tryMove(0, dx > 0 ? 1 : -1);
      } else {
        tryMove(dy > 0 ? 1 : -1, 0);
      }
      return;
    }

    // Short tap: step/push adjacent tile, or auto-walk along open path
    var tile = renderer.getTileAtClientPoint(t.clientX, t.clientY);
    if (!tile) return;
    var dr = tile.r - state.player.r;
    var dc = tile.c - state.player.c;
    if (Math.abs(dr) + Math.abs(dc) === 1) {
      tryMove(dr, dc);
    } else if (Math.abs(dr) + Math.abs(dc) > 1) {
      var path = findWalkPath(state.player.r, state.player.c, tile.r, tile.c);
      if (path && path.length > 0) {
        startAutoWalk(path);
      }
    }
  }

  function handleTouchCancel() {
    touchStart = null;
    touchAnchor = null;
    touchDidDrag = false;
  }

  function bindEvents() {
    window.addEventListener("keydown", function (e) {
      stopAutoWalk();
      handleKeyDown(e);
    });
    window.addEventListener("resize", function () {
      if (state && renderer) {
        renderer.resize(state.rows, state.cols);
      }
    });
    window.addEventListener("orientationchange", function () {
      if (orientationTimer !== null) clearTimeout(orientationTimer);
      orientationTimer = window.setTimeout(function () {
        orientationTimer = null;
        if (state && renderer) {
          renderer.resize(state.rows, state.cols);
        }
      }, 120);
    });
    window.addEventListener("blur", stopDpadRepeat);
    window.addEventListener("pointerup", stopDpadRepeat);
    window.addEventListener("pointercancel", stopDpadRepeat);

    el.canvas.addEventListener("click", function () {
      if (pendingWinPayload) finishRescueNow();
    });
    el.canvas.addEventListener("touchstart", function (e) {
      if (pendingWinPayload) {
        e.preventDefault();
        finishRescueNow();
        return;
      }
      handleTouchStart(e);
    }, { passive: false });
    el.canvas.addEventListener("touchmove", handleTouchMove, { passive: false });
    el.canvas.addEventListener("touchend", handleTouchEnd, { passive: false });
    el.canvas.addEventListener("touchcancel", handleTouchCancel, { passive: true });

    el.btnRestart.addEventListener("click", restartLevel);
    if (el.btnMobileRestart) {
      el.btnMobileRestart.addEventListener("click", restartLevel);
    }
    el.btnPrev.addEventListener("click", function () {
      if (currentIndex > 0) loadLevel(currentIndex - 1);
    });
    el.btnNext.addEventListener("click", function () {
      if (currentIndex < levels.length - 1) loadLevel(currentIndex + 1);
    });
    el.btnLevels.addEventListener("click", openLevelsModal);
    el.btnCloseLevels.addEventListener("click", closeLevelsModal);
    el.levelsModal.addEventListener("click", function (e) {
      if (e.target === el.levelsModal) closeLevelsModal();
    });

    el.btnDeadlockRetry.addEventListener("click", restartLevel);
    el.btnDeadlockLevels.addEventListener("click", function () {
      closeDeadlockModal();
      openLevelsModal();
    });
    el.deadlockModal.addEventListener("click", function (e) {
      if (e.target === el.deadlockModal) closeDeadlockModal();
    });

    el.btnLeaderboard.addEventListener("click", function () {
      openLeaderboardModal(state ? state.def.id : 1);
    });
    el.btnLevelLeaderboard.addEventListener("click", function () {
      openLeaderboardModal(state ? state.def.id : 1);
    });
    el.btnCloseLb.addEventListener("click", closeLeaderboardModal);
    el.lbModal.addEventListener("click", function (e) {
      if (e.target === el.lbModal) closeLeaderboardModal();
    });
    el.lbLevelSelect.addEventListener("change", function () {
      fetchAndRenderLeaderboard(Number(el.lbLevelSelect.value));
    });
    el.btnLbPrev.addEventListener("click", function () {
      var cur = Number(el.lbLevelSelect.value);
      if (cur > 1) {
        el.lbLevelSelect.value = String(cur - 1);
        fetchAndRenderLeaderboard(cur - 1);
      }
    });
    el.btnLbNext.addEventListener("click", function () {
      var cur = Number(el.lbLevelSelect.value);
      if (cur < levels.length) {
        el.lbLevelSelect.value = String(cur + 1);
        fetchAndRenderLeaderboard(cur + 1);
      }
    });
    el.btnLbRefresh.addEventListener("click", function () {
      fetchAndRenderLeaderboard(Number(el.lbLevelSelect.value));
    });

    el.btnMute.addEventListener("click", function () {
      audio.toggleMute();
      updateMuteButton();
    });

    el.winScoreForm.addEventListener("submit", handleWinScoreSubmit);
    el.btnWinRetry.addEventListener("click", restartLevel);
    el.btnWinNext.addEventListener("click", function () {
      var nextIdx = currentIndex === levels.length - 1 ? 0 : currentIndex + 1;
      loadLevel(nextIdx);
    });
    el.btnWinLevels.addEventListener("click", function () {
      closeWinModal();
      openLevelsModal();
    });
    el.btnWinLeaderboard.addEventListener("click", function () {
      var lvlId = state ? state.def.id : 1;
      closeWinModal();
      openLeaderboardModal(lvlId);
    });
    el.winModal.addEventListener("click", function (e) {
      if (e.target === el.winModal) closeWinModal();
    });

    for (var i = 0; i < el.dpadButtons.length; i++) {
      (function (btn) {
        var dir = btn.getAttribute("data-dir");
        btn.addEventListener("pointerdown", function (e) {
          e.preventDefault();
          stopAutoWalk();
          stopDpadRepeat();
          dpadActiveBtn = btn;
          btn.classList.add("is-pressed");
          moveByDirName(dir);
          dpadHoldTimer = window.setTimeout(function () {
            dpadHoldTimer = null;
            if (!state || state.won || state.deadlocked || isModalOpen()) {
              stopDpadRepeat();
              return;
            }
            dpadRepeatTimer = window.setInterval(function () {
              if (!state || state.won || state.deadlocked || isModalOpen()) {
                stopDpadRepeat();
                return;
              }
              moveByDirName(dir);
            }, 135);
          }, 230);
        });
        btn.addEventListener("pointerleave", function () {
          if (dpadActiveBtn === btn) stopDpadRepeat();
        });
        btn.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            stopAutoWalk();
            moveByDirName(dir);
          }
        });
      })(el.dpadButtons[i]);
    }
  }

  function loop(now) {
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (state && state.timerStarted && !state.won && !state.deadlocked && !isModalOpen()) {
      state.elapsedMs += dt * 1000;
      updateTimerDisplay();
    }

    if (anim && now - anim.start >= anim.duration) {
      anim = null;
    }
    if (renderer && state) {
      renderer.render(state, anim, now / 1000, dt);
    }
    window.requestAnimationFrame(loop);
  }

  function init() {
    cacheDom();
    if (!el.canvas || !window.SokobanRenderer || levels.length === 0) return;
    renderer = window.SokobanRenderer.create(el.canvas);
    bindEvents();
    loadLevel(0);
    lastTime = performance.now();
    window.requestAnimationFrame(loop);
  }

  window.SokobanGame = {
    init: init,
    loadLevel: loadLevel,
    restartLevel: restartLevel
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
