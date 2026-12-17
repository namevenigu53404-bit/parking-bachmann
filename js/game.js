(function (global) {
  'use strict';

  var PG = (global.ParkingGame = global.ParkingGame || {});
  var STORAGE_KEY = 'parking_bachmann_best_v1';
  var LEADERBOARD_KEY = 'parking_bachmann_leaderboard_v1';
  var LAST_NAME_KEY = 'parking_bachmann_last_name';

  var canvas = document.getElementById('gameCanvas');
  var policeVignette = document.getElementById('policeVignette');
  var hud = document.getElementById('hud');
  var hudLevel = document.getElementById('hudLevel');
  var hudLevelName = document.getElementById('hudLevelName');
  var hudStats = document.getElementById('hudStats');
  var hudTicket = document.getElementById('hudTicket');
  var hudObjective = document.getElementById('hudObjective');
  var hudBachmannBox = document.getElementById('hudBachmannBox');
  var hudBachmanns = document.getElementById('hudBachmanns');
  var btnMute = document.getElementById('btnMute');
  var btnHelp = document.getElementById('btnHelp');
  var actionPrompt = document.getElementById('actionPrompt');
  var btnTakeTicket = document.getElementById('btnTakeTicket');
  var ticketScreenText = document.getElementById('ticketScreenText');
  var ticketActionLabel = document.getElementById('ticketActionLabel');
  var speedPanel = document.getElementById('speedPanel');
  var hudGear = document.getElementById('hudGear');
  var hudSpeed = document.getElementById('hudSpeed');
  var controlsHint = document.getElementById('controlsHint');

  var helpOverlay = document.getElementById('helpOverlay');
  var btnCloseHelp = document.getElementById('btnCloseHelp');

  var startModal = document.getElementById('startModal');
  var bestRecordEl = document.getElementById('bestRecord');
  var btnStart = document.getElementById('btnStart');

  var levelModal = document.getElementById('levelModal');
  var lvlSummaryLevel = document.getElementById('lvlSummaryLevel');
  var lvlSummaryBachmanns = document.getElementById('lvlSummaryBachmanns');
  var lvlSummaryTime = document.getElementById('lvlSummaryTime');
  var lvlSummaryCrashes = document.getElementById('lvlSummaryCrashes');
  var lvlSummaryPeds = document.getElementById('lvlSummaryPeds');
  var lvlNextPreview = document.getElementById('lvlNextPreview');
  var btnNextLevel = document.getElementById('btnNextLevel');

  var arrestModal = document.getElementById('arrestModal');
  var overLevel = document.getElementById('overLevel');
  var overParked = document.getElementById('overParked');
  var overMaxBachmanns = document.getElementById('overMaxBachmanns');
  var overCrashes = document.getElementById('overCrashes');
  var overPeds = document.getElementById('overPeds');
  var scoreSaveForm = document.getElementById('scoreSaveForm');
  var playerNameInput = document.getElementById('playerNameInput');
  var btnSaveScore = document.getElementById('btnSaveScore');
  var scoreSaveStatus = document.getElementById('scoreSaveStatus');
  var leaderboardBody = document.getElementById('leaderboardBody');
  var btnRestart = document.getElementById('btnRestart');
  var btnExitFromLevel = document.getElementById('btnExitFromLevel');
  var btnExitFromArrest = document.getElementById('btnExitFromArrest');
  var exitModal = document.getElementById('exitModal');
  var btnBackToMenu = document.getElementById('btnBackToMenu');

  var renderer = new PG.Renderer(canvas);

  var keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    handbrake: false
  };

  var state = {
    mode: 'MENU', // MENU | ENTERING | SEARCHING | PARKED_EXITING | LEVEL_COMPLETE | ARRESTING | GAME_OVER
    paused: false,
    time: 0,
    levelNum: 1,
    bachmanns: 10,
    maxBachmanns: 10,
    level: null,
    player: null,
    aiCars: [],
    pedestrians: [],
    policeSeq: null,
    hasTicket: false,
    exitTicketInserted: false,
    hasParked: false,
    parkingBay: null,
    parkingProgress: 0,
    hornPulseTimer: 0,
    levelTime: 0,
    levelCrashes: 0,
    levelPedHits: 0,
    totalParked: 0,
    totalCollected: 0,
    totalCrashes: 0,
    totalPedHits: 0,
    scoreSaved: false,
    particles: [],
    popups: []
  };

  function loadBestRecord() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveBestRecord() {
    try {
      var prev = loadBestRecord() || { maxLevel: 0, maxBachmanns: 0 };
      var updated = {
        maxLevel: Math.max(prev.maxLevel || 0, state.levelNum),
        maxBachmanns: Math.max(prev.maxBachmanns || 0, state.maxBachmanns)
      };
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      renderBestRecord();
    } catch (e) {}
  }

  function renderBestRecord() {
    var rec = loadBestRecord();
    if (!rec || !rec.maxLevel) {
      bestRecordEl.textContent = 'Najlepszy wynik: brak ukończonych gier';
    } else {
      bestRecordEl.textContent =
        'Najlepszy wynik: Poziom ' + rec.maxLevel + ' • Rekord Bachmannów: ' + rec.maxBachmanns;
    }
  }

  function loadLeaderboard() {
    try {
      var raw = global.localStorage.getItem(LEADERBOARD_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveLeaderboard(list) {
    try {
      global.localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(list));
    } catch (e) {}
  }

  function renderLeaderboard(highlightId) {
    var list = loadLeaderboard();
    leaderboardBody.innerHTML = '';

    if (list.length === 0) {
      var emptyTr = document.createElement('tr');
      var emptyTd = document.createElement('td');
      emptyTd.colSpan = 5;
      emptyTd.className = 'leaderboard-empty';
      emptyTd.textContent = 'Brak zapisanych wyników. Bądź pierwszy!';
      emptyTr.appendChild(emptyTd);
      leaderboardBody.appendChild(emptyTr);
      return;
    }

    for (var i = 0; i < list.length; i++) {
      var entry = list[i];
      var tr = document.createElement('tr');
      if (i < 3) tr.classList.add('rank-' + (i + 1));
      if (highlightId && entry.id === highlightId) tr.classList.add('highlight-row');

      var cells = [
        String(i + 1) + '.',
        entry.name || 'Anonim',
        String(entry.level || 1),
        String(entry.parked || 0),
        String(entry.maxBachmanns || 0)
      ];

      for (var c = 0; c < cells.length; c++) {
        var td = document.createElement('td');
        td.textContent = cells[c];
        tr.appendChild(td);
      }
      leaderboardBody.appendChild(tr);
    }
  }

  function handleSaveScore(e) {
    e.preventDefault();
    if (state.scoreSaved) return;

    var name = (playerNameInput.value || '').trim();
    if (!name) name = 'Anonim';
    name = name.slice(0, 20);

    try {
      global.localStorage.setItem(LAST_NAME_KEY, name);
    } catch (err) {}

    var entryId = Date.now() + '_' + Math.floor(Math.random() * 10000);
    var newEntry = {
      id: entryId,
      name: name,
      level: state.levelNum,
      parked: state.totalParked,
      maxBachmanns: state.maxBachmanns,
      collected: state.totalCollected
    };

    var list = loadLeaderboard();
    list.push(newEntry);
    list.sort(function (a, b) {
      if ((b.level || 0) !== (a.level || 0)) return (b.level || 0) - (a.level || 0);
      if ((b.parked || 0) !== (a.parked || 0)) return (b.parked || 0) - (a.parked || 0);
      if ((b.maxBachmanns || 0) !== (a.maxBachmanns || 0)) return (b.maxBachmanns || 0) - (a.maxBachmanns || 0);
      return (b.collected || 0) - (a.collected || 0);
    });

    var top10 = list.slice(0, 10);
    saveLeaderboard(top10);

    var inTop10 = false;
    for (var i = 0; i < top10.length; i++) {
      if (top10[i].id === entryId) {
        inTop10 = true;
        break;
      }
    }

    state.scoreSaved = true;
    playerNameInput.disabled = true;
    btnSaveScore.disabled = true;

    if (inTop10) {
      scoreSaveStatus.className = 'save-status';
      scoreSaveStatus.textContent = 'Wynik zapisany w rankingu Top 10!';
    } else {
      scoreSaveStatus.className = 'save-status muted';
      scoreSaveStatus.textContent = 'Twój wynik nie zmieścił się w Top 10.';
    }

    renderLeaderboard(inTop10 ? entryId : null);
  }

  function formatTime(sec) {
    var total = Math.max(0, Math.floor(sec));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ':' + (s < 10 ? '0' + s : s);
  }

  function addPopup(x, y, text, color) {
    state.popups.push({
      x: x,
      y: y,
      text: text,
      color: color || '#ffffff',
      life: 1.5
    });
  }

  function spawnParticles(x, y, color, count) {
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 45 + Math.random() * 130;
      state.particles.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2 + Math.random() * 3,
        color: color,
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75
      });
    }
  }

  function updateBachmannHUD(delta) {
    hudBachmanns.textContent = String(state.bachmanns);
    hudBachmannBox.classList.toggle('low-warning', state.bachmanns <= 2);
    if (delta !== 0) {
      hudBachmannBox.classList.remove('pop', 'hit');
      void hudBachmannBox.offsetWidth;
      hudBachmannBox.classList.add(delta > 0 ? 'pop' : 'hit');
    }
  }

  function updateObjectiveHUD() {
    if (!state.level) return;
    hudLevel.textContent = String(state.levelNum);
    hudLevelName.textContent = state.level.name;
    hudStats.textContent = 'Wolne miejsca: ' + state.level.freeSpotsCount + ' / ' + state.level.bays.length;

    if (state.mode === 'ENTERING') {
      if (!state.hasTicket) {
        hudTicket.textContent = 'Brak';
        hudTicket.className = 'badge badge-pending';
        hudObjective.textContent = 'Podjedź pod automat i pobierz bilet';
      } else {
        hudTicket.textContent = 'Aktywny';
        hudTicket.className = 'badge badge-ok';
        hudObjective.textContent = 'Wjedź przez otwarty szlaban na parking';
      }
    } else if (state.mode === 'SEARCHING') {
      hudTicket.textContent = 'Aktywny';
      hudTicket.className = 'badge badge-ok';
      hudObjective.textContent = 'Znajdź wolne miejsce i zaparkuj w liniach';
    } else if (state.mode === 'PARKED_EXITING') {
      if (!state.exitTicketInserted) {
        hudTicket.textContent = 'Do wyjazdu';
        hudTicket.className = 'badge badge-parked';
        hudObjective.textContent = 'Podjedź do automatu WYJAZD i włóż bilet [E]';
      } else {
        hudTicket.textContent = 'Skasowany';
        hudTicket.className = 'badge badge-ok';
        hudObjective.textContent = 'Wyjedź przez otwarty szlaban WYJAZD';
      }
    } else if (state.mode === 'ARRESTING') {
      hudTicket.textContent = 'ZATRZYMANIE';
      hudTicket.className = 'badge badge-pending';
      hudObjective.textContent = 'Zero Bachmannów! Jedzie po Ciebie Policja!';
    }
  }

  function addBachmanns(delta, x, y, text) {
    state.bachmanns = Math.max(0, state.bachmanns + delta);
    if (state.bachmanns > state.maxBachmanns) {
      state.maxBachmanns = state.bachmanns;
    }
    updateBachmannHUD(delta);
    if (text) {
      addPopup(x, y - 28, text, delta > 0 ? '#4ade80' : '#f87171');
    }
    if (state.bachmanns <= 2 && state.bachmanns > 0 && delta < 0) {
      PG.Audio.playWarning();
    }
    if (state.bachmanns <= 0 && state.mode !== 'ARRESTING' && state.mode !== 'GAME_OVER') {
      triggerPoliceArrest();
    }
  }

  function loadLevel(levelNum) {
    state.levelNum = levelNum;
    state.level = PG.Levels.generateLevel(levelNum);
    state.player = new PG.Entities.PlayerCar(state.level.playerSpawn);
    state.aiCars = PG.Entities.spawnTraffic(state.level);
    state.pedestrians = PG.Entities.spawnPedestrians(state.level);
    state.policeSeq = null;
    state.hasTicket = false;
    state.exitTicketInserted = false;
    state.hasParked = false;
    state.parkingBay = null;
    state.parkingProgress = 0;
    state.hornPulseTimer = 0;
    state.levelTime = 0;
    state.levelCrashes = 0;
    state.levelPedHits = 0;
    state.particles = [];
    state.popups = [];
    state.mode = 'ENTERING';
    state.paused = false;

    policeVignette.classList.remove('active');
    PG.Audio.stopPoliceSiren();

    renderer.resetCamera(state.player.x, state.player.y - 40);
    updateBachmannHUD(0);
    updateObjectiveHUD();
  }

  function showGameplayChrome(visible) {
    hud.classList.toggle('hidden', !visible);
    speedPanel.classList.toggle('hidden', !visible);
    controlsHint.classList.toggle('hidden', !visible);
    if (!visible) {
      actionPrompt.classList.add('hidden');
    }
  }

  function startNewGame() {
    PG.Audio.init();
    state.bachmanns = 10;
    state.maxBachmanns = 10;
    state.totalParked = 0;
    state.totalCollected = 0;
    state.totalCrashes = 0;
    state.totalPedHits = 0;
    state.scoreSaved = false;

    startModal.classList.add('hidden');
    levelModal.classList.add('hidden');
    arrestModal.classList.add('hidden');
    helpOverlay.classList.add('hidden');
    exitModal.classList.add('hidden');
    showGameplayChrome(true);
    loadLevel(1);
  }

  function exitGame() {
    state.mode = 'EXITED';
    state.paused = true;
    PG.Audio.stopPoliceSiren();
    PG.Audio.updateEngine(0, false);
    policeVignette.classList.remove('active');
    showGameplayChrome(false);
    levelModal.classList.add('hidden');
    arrestModal.classList.add('hidden');
    helpOverlay.classList.add('hidden');
    startModal.classList.add('hidden');
    exitModal.classList.remove('hidden');

    try {
      global.close();
    } catch (e) {}
  }

  function returnToMenu() {
    exitModal.classList.add('hidden');
    state.paused = false;
    renderBestRecord();
    loadLevel(1);
    state.mode = 'MENU';
    showGameplayChrome(false);
    startModal.classList.remove('hidden');
  }

  function nextLevel() {
    PG.Audio.init();
    levelModal.classList.add('hidden');
    showGameplayChrome(true);
    loadLevel(state.levelNum + 1);
  }

  function takeTicket() {
    if (state.mode !== 'ENTERING' || state.hasTicket || !state.level) return;
    if (!PG.Physics.pointInRect(state.player.x, state.player.y, state.level.entryGate.ticketZone)) {
      return;
    }
    state.hasTicket = true;
    state.level.entryGate.state = 'opening';
    PG.Audio.playTicket();
    PG.Audio.playBarrier();
    addPopup(state.player.x, state.player.y - 34, 'Bilet pobrany!', '#7dd3fc');
    actionPrompt.classList.add('hidden');
    updateObjectiveHUD();
  }

  function insertExitTicket() {
    if (state.mode !== 'PARKED_EXITING' || state.exitTicketInserted || !state.level) return;
    if (!PG.Physics.pointInRect(state.player.x, state.player.y, state.level.exitGate.ticketZone)) {
      return;
    }
    state.exitTicketInserted = true;
    state.level.exitGate.state = 'opening';
    PG.Audio.playTicket();
    PG.Audio.playBarrier();
    addPopup(state.player.x, state.player.y - 34, 'Bilet włożony! Wyjazd otwarty!', '#4ade80');
    actionPrompt.classList.add('hidden');
    updateObjectiveHUD();
  }

  function handleGateAction() {
    if (state.mode === 'ENTERING' && !state.hasTicket) {
      takeTicket();
    } else if (state.mode === 'PARKED_EXITING' && !state.exitTicketInserted) {
      insertExitTicket();
    }
  }

  function triggerHorn() {
    if (!state.player || state.paused) return;
    if (state.mode !== 'ENTERING' && state.mode !== 'SEARCHING' && state.mode !== 'PARKED_EXITING') return;
    PG.Audio.init();
    PG.Audio.playHorn();
    state.hornPulseTimer = 0.25;
    for (var i = 0; i < state.pedestrians.length; i++) {
      state.pedestrians[i].reactToHorn(state.player.x, state.player.y);
    }
    for (var j = 0; j < state.aiCars.length; j++) {
      state.aiCars[j].reactToHorn(state.player.x, state.player.y);
    }
  }

  function completeLevel() {
    state.mode = 'LEVEL_COMPLETE';
    PG.Audio.updateEngine(0, false);

    // Premia +5 Bachmannów za ukończenie poziomu
    state.bachmanns += 5;
    if (state.bachmanns > state.maxBachmanns) {
      state.maxBachmanns = state.bachmanns;
    }
    updateBachmannHUD(5);
    PG.Audio.playParked();
    saveBestRecord();
    actionPrompt.classList.add('hidden');

    lvlSummaryLevel.textContent = String(state.levelNum);
    lvlSummaryBachmanns.textContent = String(state.bachmanns);
    lvlSummaryTime.textContent = formatTime(state.levelTime);
    lvlSummaryCrashes.textContent = String(state.levelCrashes);
    lvlSummaryPeds.textContent = String(state.levelPedHits);
    lvlNextPreview.textContent = state.level.nextPreview;

    levelModal.classList.remove('hidden');
  }

  function triggerPoliceArrest() {
    state.mode = 'ARRESTING';
    state.player.speed = 0;
    actionPrompt.classList.add('hidden');
    policeVignette.classList.add('active');
    PG.Audio.updateEngine(0, false);
    PG.Audio.startPoliceSiren();
    updateObjectiveHUD();

    state.policeSeq = new PG.Entities.PoliceArrestSequence(state.level, state.player, function () {
      state.mode = 'GAME_OVER';
      PG.Audio.stopPoliceSiren();
      saveBestRecord();

      overLevel.textContent = String(state.levelNum);
      overParked.textContent = String(state.totalParked);
      overMaxBachmanns.textContent = String(state.maxBachmanns);
      overCrashes.textContent = String(state.totalCrashes);
      overPeds.textContent = String(state.totalPedHits);

      state.scoreSaved = false;
      playerNameInput.disabled = false;
      btnSaveScore.disabled = false;
      scoreSaveStatus.className = 'save-status';
      scoreSaveStatus.textContent = '';
      try {
        playerNameInput.value = global.localStorage.getItem(LAST_NAME_KEY) || '';
      } catch (e) {
        playerNameInput.value = '';
      }

      renderLeaderboard(null);
      arrestModal.classList.remove('hidden');
      playerNameInput.focus();
    });
  }

  function updateGate(gate, dt) {
    if (gate.state === 'opening') {
      gate.openAmount = Math.min(1, gate.openAmount + dt * 1.9);
      if (gate.openAmount >= 1) {
        gate.state = 'open';
      }
    } else if (gate.state === 'closing') {
      gate.openAmount = Math.max(0, gate.openAmount - dt * 1.5);
      if (gate.openAmount <= 0) {
        gate.state = 'closed';
      }
    }
  }

  function updateGameplay(dt) {
    var level = state.level;
    var player = state.player;
    var P = PG.Physics;

    state.levelTime += dt;
    if (state.hornPulseTimer > 0) {
      state.hornPulseTimer = Math.max(0, state.hornPulseTimer - dt);
    }

    updateGate(level.entryGate, dt);
    updateGate(level.exitGate, dt);

    // Ruch aut AI i pieszych
    for (var a = 0; a < state.aiCars.length; a++) {
      state.aiCars[a].update(dt, player, state.aiCars, state.pedestrians, level);
    }
    for (var p = 0; p < state.pedestrians.length; p++) {
      state.pedestrians[p].update(dt, player);
    }

    // Aktualizacja auta gracza
    player.update(dt, keys, level, state.aiCars, state.pedestrians, {
      onCarCrash: function (cx, cy) {
        state.levelCrashes += 1;
        state.totalCrashes += 1;
        PG.Audio.playCarCrash();
        renderer.addShake(11);
        spawnParticles(cx, cy, '#fb923c', 14);
        addBachmanns(-1, cx, cy, '-1 Bachmann!');
      },
      onBarrierCrash: function (cx, cy) {
        state.levelCrashes += 1;
        state.totalCrashes += 1;
        PG.Audio.playCarCrash();
        renderer.addShake(11);
        spawnParticles(cx, cy, '#f87171', 14);
        addBachmanns(-1, cx, cy, '-1 Bachmann (Szlaban)!');
      },
      onPedestrianHit: function (ped) {
        state.levelPedHits += 1;
        state.totalPedHits += 1;
        PG.Audio.playPedestrianHit();
        renderer.addShake(16);
        spawnParticles(ped.x, ped.y, '#ef4444', 18);
        addBachmanns(-2, ped.x, ped.y, '-2 Bachmanny!');
      },
      onTokenCollect: function (token) {
        state.totalCollected += 1;
        PG.Audio.playCoin();
        spawnParticles(token.x, token.y, '#facc15', 14);
        addBachmanns(2, token.x, token.y, '+2 Bachmanny!');
        saveBestRecord();
      }
    });

    if (state.mode === 'ARRESTING' || state.mode === 'GAME_OVER') {
      return;
    }

    // Dźwięk silnika oraz odczyt prędkościomierza
    var speedKmh = Math.round(Math.abs(player.speed) * 0.14);
    hudSpeed.textContent = String(speedKmh);
    if (player.speed < -6) {
      hudGear.textContent = 'R';
      hudGear.classList.add('reverse');
    } else if (player.speed > 6) {
      hudGear.textContent = 'D';
      hudGear.classList.remove('reverse');
    } else {
      hudGear.textContent = 'N';
      hudGear.classList.remove('reverse');
    }
    PG.Audio.updateEngine(Math.abs(player.speed) / player.maxForward, true);

    // Logika etapów poziomu
    if (state.mode === 'ENTERING') {
      var inTicketZone = P.pointInRect(player.x, player.y, level.entryGate.ticketZone);
      ticketScreenText.textContent = 'AVISTA PARKING';
      ticketActionLabel.textContent = 'POBIERZ BILET';
      actionPrompt.classList.toggle('hidden', state.hasTicket || !inTicketZone);

      if (state.hasTicket && player.y < level.entryGate.passLineY) {
        state.mode = 'SEARCHING';
        updateObjectiveHUD();
      }
    } else if (state.mode === 'SEARCHING') {
      actionPrompt.classList.add('hidden');
      if (level.entryGate.state === 'open' && player.y < level.entryGate.passLineY - 52) {
        level.entryGate.state = 'closing';
      }

      // Sprawdzanie zaparkowania na dowolnym wolnym miejscu
      var matchedBay = null;
      for (var b = 0; b < level.bays.length; b++) {
        var bay = level.bays[b];
        if (bay.occupied) continue;
        var align = P.checkParkingAlignment(player, bay);
        if (align.ready) {
          matchedBay = bay;
          break;
        }
      }

      if (matchedBay) {
        if (state.parkingBay && state.parkingBay.id === matchedBay.id) {
          state.parkingProgress += dt / 0.75;
        } else {
          state.parkingBay = matchedBay;
          state.parkingProgress = dt / 0.75;
        }

        if (state.parkingProgress >= 1) {
          state.parkingProgress = 0;
          state.parkingBay = null;
          matchedBay.occupied = true;
          matchedBay.parkedByPlayer = true;
          state.hasParked = true;
          state.totalParked += 1;
          state.mode = 'PARKED_EXITING';
          PG.Audio.playParked();
          spawnParticles(matchedBay.x, matchedBay.y, '#4ade80', 18);
          addBachmanns(5, player.x, player.y, '+5 Bachmannów!');
          saveBestRecord();
          updateObjectiveHUD();
        }
      } else {
        state.parkingProgress = Math.max(0, state.parkingProgress - dt * 2.5);
        if (state.parkingProgress === 0) {
          state.parkingBay = null;
        }
      }
    } else if (state.mode === 'PARKED_EXITING') {
      var inExitZone = P.pointInRect(player.x, player.y, level.exitGate.ticketZone);
      ticketScreenText.textContent = 'WYJAZD — KASA';
      ticketActionLabel.textContent = 'WŁÓŻ BILET';
      actionPrompt.classList.toggle('hidden', state.exitTicketInserted || !inExitZone);

      if (state.exitTicketInserted && player.y > level.exitGate.passLineY && level.exitGate.openAmount > 0.65) {
        completeLevel();
      }
    }
  }

  function updateEffects(dt) {
    for (var i = state.particles.length - 1; i >= 0; i--) {
      var pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.15, dt);
      pt.vy *= Math.pow(0.15, dt);
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    for (var j = state.popups.length - 1; j >= 0; j--) {
      var pop = state.popups[j];
      pop.y -= 28 * dt;
      pop.life -= dt;
      if (pop.life <= 0) state.popups.splice(j, 1);
    }
  }

  var lastTime = 0;
  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    var dt = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;
    state.time += dt;

    if (!state.paused && state.level) {
      if (state.mode === 'ENTERING' || state.mode === 'SEARCHING' || state.mode === 'PARKED_EXITING') {
        updateGameplay(dt);
      } else if (state.mode === 'ARRESTING' && state.policeSeq) {
        state.policeSeq.update(dt);
      } else if (state.mode === 'MENU') {
        // Delikatny ruch w tle na ekranie startowym
        for (var a = 0; a < state.aiCars.length; a++) {
          state.aiCars[a].update(dt, state.player, state.aiCars, state.pedestrians, state.level);
        }
        for (var p = 0; p < state.pedestrians.length; p++) {
          state.pedestrians[p].update(dt, state.player);
        }
      }

      updateEffects(dt);
      renderer.updateCamera(dt, state.player);
      renderer.render(state);
    }

    global.requestAnimationFrame(loop);
  }

  // Zdarzenia klawiatury i przycisków
  global.addEventListener('keydown', function (e) {
    var activeTag = document.activeElement ? document.activeElement.tagName : '';
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
      return;
    }

    var code = e.code;
    if (code === 'ArrowUp' || code === 'KeyW') {
      keys.up = true;
      e.preventDefault();
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      keys.down = true;
      e.preventDefault();
    } else if (code === 'ArrowLeft' || code === 'KeyA') {
      keys.left = true;
      e.preventDefault();
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      keys.right = true;
      e.preventDefault();
    } else if (code === 'Space') {
      keys.handbrake = true;
      e.preventDefault();
      handleGateAction();
    } else if (code === 'KeyE') {
      handleGateAction();
    } else if (code === 'KeyH') {
      triggerHorn();
    } else if (code === 'KeyM') {
      var m = PG.Audio.toggleMute();
      btnMute.textContent = m ? '🔇' : '🔊';
    } else if (code === 'Enter') {
      if (state.mode === 'MENU') {
        startNewGame();
      } else if (state.mode === 'LEVEL_COMPLETE') {
        nextLevel();
      } else if (state.mode === 'GAME_OVER') {
        startNewGame();
      }
    }
  });

  global.addEventListener('keyup', function (e) {
    var code = e.code;
    if (code === 'ArrowUp' || code === 'KeyW') keys.up = false;
    else if (code === 'ArrowDown' || code === 'KeyS') keys.down = false;
    else if (code === 'ArrowLeft' || code === 'KeyA') keys.left = false;
    else if (code === 'ArrowRight' || code === 'KeyD') keys.right = false;
    else if (code === 'Space') keys.handbrake = false;
  });

  global.addEventListener('blur', function () {
    keys.up = keys.down = keys.left = keys.right = keys.handbrake = false;
  });

  global.addEventListener('resize', function () {
    renderer.resize();
  });

  btnStart.addEventListener('click', startNewGame);
  btnNextLevel.addEventListener('click', nextLevel);
  btnRestart.addEventListener('click', startNewGame);
  btnExitFromLevel.addEventListener('click', exitGame);
  btnExitFromArrest.addEventListener('click', exitGame);
  btnBackToMenu.addEventListener('click', returnToMenu);
  btnTakeTicket.addEventListener('click', handleGateAction);
  scoreSaveForm.addEventListener('submit', handleSaveScore);

  btnMute.addEventListener('click', function () {
    PG.Audio.init();
    var m = PG.Audio.toggleMute();
    btnMute.textContent = m ? '🔇' : '🔊';
  });

  btnHelp.addEventListener('click', function () {
    state.paused = true;
    PG.Audio.updateEngine(0, false);
    helpOverlay.classList.remove('hidden');
  });

  btnCloseHelp.addEventListener('click', function () {
    helpOverlay.classList.add('hidden');
    state.paused = false;
  });

  // Inicjalizacja podglądu parkingu w tle menu startowego
  renderBestRecord();
  loadLevel(1);
  state.mode = 'MENU';
  showGameplayChrome(false);
  global.requestAnimationFrame(loop);
})(window);
