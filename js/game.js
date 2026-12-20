(function (global) {
  'use strict';

  var PG = (global.ParkingGame = global.ParkingGame || {});
  var STORAGE_KEY = 'parking_bachmann_best_v1';
  var LAST_NAME_KEY = 'parking_bachmann_last_name';

  var KASA_CATALOG = {
    pay_stay: {
      id: 'pay_stay',
      title: '🎫 Opłać postój',
      cost: 5,
      desc: 'Nie musisz parkować na miejscu, aby wyjechać z parkingu.'
    },
    ac_policy: {
      id: 'ac_policy',
      title: '🛡️ Polisa AC (1 min)',
      cost: 10,
      desc: 'Przez 1 minutę zderzenia z pojazdami nie odejmują Bachmannów.'
    },
    ped_guard: {
      id: 'ped_guard',
      title: '🚶 Ochrona pieszych (1 min)',
      cost: 10,
      desc: 'Przez 1 minutę piesi nie giną — auto zatrzymuje się, trąbi, a pieszy ucieka.'
    }
  };

  var canvas = document.getElementById('gameCanvas');
  var policeVignette = document.getElementById('policeVignette');
  var hud = document.getElementById('hud');
  var hudLevel = document.getElementById('hudLevel');
  var hudLevelName = document.getElementById('hudLevelName');
  var hudFloorBadge = document.getElementById('hudFloorBadge');
  var hudStats = document.getElementById('hudStats');
  var hudTicket = document.getElementById('hudTicket');
  var hudObjective = document.getElementById('hudObjective');
  var hudBachmannBox = document.getElementById('hudBachmannBox');
  var hudBachmanns = document.getElementById('hudBachmanns');
  var buffAc = document.getElementById('buffAc');
  var buffAcTime = document.getElementById('buffAcTime');
  var buffPedGuard = document.getElementById('buffPedGuard');
  var buffPedGuardTime = document.getElementById('buffPedGuardTime');
  var buffHandicap = document.getElementById('buffHandicap');
  var btnTouchToggle = document.getElementById('btnTouchToggle');
  var btnMute = document.getElementById('btnMute');
  var btnHelp = document.getElementById('btnHelp');
  var touchControls = document.getElementById('touchControls');
  var joyZone = document.getElementById('joyZone');
  var joyBase = document.getElementById('joyBase');
  var joyKnob = document.getElementById('joyKnob');
  var btnTouchBrake = document.getElementById('btnTouchBrake');
  var btnTouchHorn = document.getElementById('btnTouchHorn');
  var actionPrompt = document.getElementById('actionPrompt');
  var btnTakeTicket = document.getElementById('btnTakeTicket');
  var ticketScreenText = document.getElementById('ticketScreenText');
  var ticketActionLabel = document.getElementById('ticketActionLabel');
  var speedPanel = document.getElementById('speedPanel');
  var hudGear = document.getElementById('hudGear');
  var hudSpeed = document.getElementById('hudSpeed');
  var controlsHint = document.getElementById('controlsHint');

  var kasaModal = document.getElementById('kasaModal');
  var kasaSubtitle = document.getElementById('kasaSubtitle');
  var kasaBalance = document.getElementById('kasaBalance');
  var kasaItemsList = document.getElementById('kasaItemsList');
  var kasaFeedback = document.getElementById('kasaFeedback');
  var btnCloseKasa = document.getElementById('btnCloseKasa');

  var helpOverlay = document.getElementById('helpOverlay');
  var btnCloseHelp = document.getElementById('btnCloseHelp');

  var startModal = document.getElementById('startModal');
  var bestRecordEl = document.getElementById('bestRecord');
  var startLeaderboardBody = document.getElementById('startLeaderboardBody');
  var startLeaderboardSource = document.getElementById('startLeaderboardSource');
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
  var arrestLeaderboardSource = document.getElementById('arrestLeaderboardSource');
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
    handbrake: false,
    joyThrottle: 0,
    joySteer: 0
  };

  var joyPointerId = null;
  var brakePointerId = null;
  var joyMaxRadius = 46;
  var joyDeadzone = 0.14;

  var isTouchDevice =
    (global.matchMedia && global.matchMedia('(pointer: coarse)').matches) ||
    'ontouchstart' in global ||
    (global.navigator && global.navigator.maxTouchPoints > 0 && global.innerWidth <= 1024);

  var state = {
    mode: 'MENU', // MENU | ENTERING | SEARCHING | PARKED_EXITING | LEVEL_COMPLETE | ARRESTING | GAME_OVER | EXITED
    paused: false,
    touchEnabled: !!isTouchDevice,
    time: 0,
    levelNum: 1,
    bachmanns: 10,
    maxBachmanns: 10,
    level: null,
    activeFloorIdx: 0,
    floor: null,
    floorEntities: [],
    player: null,
    aiCars: [],
    pedestrians: [],
    policeSeq: null,
    barrierRepairSeq: null,
    prevModeBeforeRepair: null,
    hasTicket: false,
    exitTicketInserted: false,
    hasParked: false,
    stayPaid: false,
    acTimer: 0,
    pedGuardTimer: 0,
    pedGuardHornCooldown: 0,
    hasHandicapPermit: false,
    handicapWarnCooldown: 0,
    kasaOpen: false,
    activeKasa: null,
    kasaSuppressedId: null,
    rampCooldown: 0,
    floorTransition: null,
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
    scoreSaving: false,
    particles: [],
    popups: []
  };

  function resetJoystick() {
    joyPointerId = null;
    keys.joyThrottle = 0;
    keys.joySteer = 0;
    if (joyKnob) {
      joyKnob.style.transform = 'translate(0px, 0px)';
      joyKnob.classList.remove('active');
    }
  }

  function updateJoystickFromPoint(clientX, clientY) {
    if (!joyBase || !joyKnob) return;
    var rect = joyBase.getBoundingClientRect();
    var cx = rect.left + rect.width * 0.5;
    var cy = rect.top + rect.height * 0.5;
    var dx = clientX - cx;
    var dy = clientY - cy;
    var dist = Math.hypot(dx, dy);
    var radius = Math.min(joyMaxRadius, rect.width * 0.36);

    var clampedX = dx;
    var clampedY = dy;
    if (dist > radius && dist > 0) {
      clampedX = (dx / dist) * radius;
      clampedY = (dy / dist) * radius;
    }

    joyKnob.style.transform = 'translate(' + clampedX.toFixed(1) + 'px, ' + clampedY.toFixed(1) + 'px)';

    var normMag = Math.min(1, dist / (radius || 1));
    if (normMag < joyDeadzone) {
      keys.joySteer = 0;
      keys.joyThrottle = 0;
      return;
    }

    var scaledMag = (normMag - joyDeadzone) / (1 - joyDeadzone);
    var nx = dist > 0 ? dx / dist : 0;
    var ny = dist > 0 ? dy / dist : 0;
    keys.joySteer = nx * scaledMag;
    keys.joyThrottle = -ny * scaledMag;
  }

  function clearKeys() {
    keys.up = keys.down = keys.left = keys.right = keys.handbrake = false;
    resetJoystick();
    brakePointerId = null;
    if (btnTouchBrake) {
      btnTouchBrake.classList.remove('pressed');
    }
  }

  function setTouchEnabled(enabled) {
    state.touchEnabled = !!enabled;
    document.body.classList.toggle('touch-active', state.touchEnabled);
    if (btnTouchToggle) {
      btnTouchToggle.classList.toggle('active', state.touchEnabled);
    }
    var gameplayVisible = !hud.classList.contains('hidden');
    if (touchControls) {
      touchControls.classList.toggle('hidden', !gameplayVisible || !state.touchEnabled);
    }
    if (!state.touchEnabled) {
      clearKeys();
    }
  }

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

  var leaderboardRequestId = 0;

  function updateLeaderboardSourceBadges(source, loading, error) {
    var badges = [startLeaderboardSource, arrestLeaderboardSource];
    for (var i = 0; i < badges.length; i++) {
      var el = badges[i];
      if (!el) continue;
      if (loading) {
        el.className = 'leaderboard-source local';
        el.textContent = '• ⏳ Ładowanie...';
        el.title = 'Łączenie z rankingiem online...';
      } else if (source === 'remote') {
        el.className = 'leaderboard-source online';
        el.textContent = '• 🌍 Online';
        el.title = 'Wspólny ranking online (Supabase)';
      } else {
        el.className = 'leaderboard-source local';
        el.textContent = '• 💾 Lokalny';
        el.title = error ? 'Błąd rankingu online: ' + (error.message || error) : 'Tryb lokalny (localStorage)';
      }
    }
  }

  function populateLeaderboardTable(tbody, list, highlightId) {
    if (!tbody) return;
    tbody.innerHTML = '';

    if (list.length === 0) {
      var emptyTr = document.createElement('tr');
      var emptyTd = document.createElement('td');
      emptyTd.colSpan = 5;
      emptyTd.className = 'leaderboard-empty';
      emptyTd.textContent = 'Brak zapisanych wyników. Bądź pierwszy!';
      emptyTr.appendChild(emptyTd);
      tbody.appendChild(emptyTr);
      return;
    }

    for (var i = 0; i < list.length; i++) {
      var entry = list[i];
      var tr = document.createElement('tr');
      if (i < 3) tr.classList.add('rank-' + (i + 1));
      if (highlightId && String(entry.id) === String(highlightId)) {
        tr.classList.add('highlight-row');
      }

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
      tbody.appendChild(tr);
    }
  }

  function renderLeaderboardList(list, highlightId, source, error) {
    populateLeaderboardTable(leaderboardBody, list, highlightId);
    populateLeaderboardTable(startLeaderboardBody, list, highlightId);
    updateLeaderboardSourceBadges(source, false, error);
  }

  function refreshLeaderboard(highlightId) {
    var reqId = ++leaderboardRequestId;
    var cached = PG.Leaderboard ? PG.Leaderboard.loadLocal() : [];
    populateLeaderboardTable(leaderboardBody, cached, highlightId);
    populateLeaderboardTable(startLeaderboardBody, cached, highlightId);

    if (!PG.Leaderboard) {
      updateLeaderboardSourceBadges('local', false, null);
      return;
    }

    if (PG.Leaderboard.isRemoteEnabled()) {
      updateLeaderboardSourceBadges('local', true, null);
    } else {
      updateLeaderboardSourceBadges('local', false, null);
    }

    PG.Leaderboard.fetchTop10().then(function (res) {
      if (reqId !== leaderboardRequestId || state.scoreSaving) return;
      renderLeaderboardList(res.list, highlightId, res.source, res.error);
    });
  }

  function handleSaveScore(e) {
    e.preventDefault();
    if (state.scoreSaved || state.scoreSaving) return;

    var name = (playerNameInput.value || '').trim();
    if (!name) name = 'Anonim';
    name = name.slice(0, 20);

    try {
      global.localStorage.setItem(LAST_NAME_KEY, name);
    } catch (err) {}

    ++leaderboardRequestId;
    state.scoreSaving = true;
    playerNameInput.disabled = true;
    btnSaveScore.disabled = true;
    btnSaveScore.textContent = 'Zapisywanie...';
    scoreSaveStatus.className = 'save-status muted';
    scoreSaveStatus.textContent = 'Wysyłanie wyniku...';

    var payload = {
      name: name,
      level: state.levelNum,
      parked: state.totalParked,
      maxBachmanns: state.maxBachmanns,
      collected: state.totalCollected
    };

    var submitPromise = PG.Leaderboard
      ? PG.Leaderboard.submitScore(payload)
      : Promise.resolve({ list: [], savedId: null, inTop10: false, source: 'local', error: null });

    submitPromise.then(function (res) {
      state.scoreSaving = false;
      state.scoreSaved = true;
      btnSaveScore.textContent = 'Zapisz wynik';

      if (res.source === 'remote') {
        if (res.inTop10) {
          scoreSaveStatus.className = 'save-status';
          scoreSaveStatus.textContent = 'Wynik zapisany we wspólnym rankingu Top 10!';
        } else {
          scoreSaveStatus.className = 'save-status muted';
          scoreSaveStatus.textContent = 'Wynik wysłany — nie zmieścił się w globalnym Top 10.';
        }
      } else if (res.error) {
        scoreSaveStatus.className = 'save-status muted';
        scoreSaveStatus.textContent = 'Brak połączenia z serwerem — wynik zapisany lokalnie.';
      } else if (res.inTop10) {
        scoreSaveStatus.className = 'save-status';
        scoreSaveStatus.textContent = 'Wynik zapisany w lokalnym rankingu Top 10!';
      } else {
        scoreSaveStatus.className = 'save-status muted';
        scoreSaveStatus.textContent = 'Twój wynik nie zmieścił się w Top 10.';
      }

      renderLeaderboardList(res.list, res.inTop10 ? res.savedId : null, res.source, res.error);
    });
  }

  function formatTime(sec) {
    var total = Math.max(0, Math.ceil(sec));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ':' + (s < 10 ? '0' + s : s);
  }

  function formatDuration(sec) {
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

  function updateBuffsHUD() {
    if (state.acTimer > 0) {
      buffAc.classList.remove('hidden');
      buffAcTime.textContent = formatTime(state.acTimer);
    } else {
      buffAc.classList.add('hidden');
    }

    if (state.pedGuardTimer > 0) {
      buffPedGuard.classList.remove('hidden');
      buffPedGuardTime.textContent = formatTime(state.pedGuardTimer);
    } else {
      buffPedGuard.classList.add('hidden');
    }

    buffHandicap.classList.toggle('hidden', !state.hasHandicapPermit);
  }

  function updateObjectiveHUD() {
    if (!state.level || !state.floor) return;
    var floor = state.floor;
    hudLevel.textContent = String(state.levelNum);
    hudLevelName.textContent = state.level.name;

    if (state.level.isMultiFloor) {
      hudFloorBadge.textContent = floor.floorLabel;
      hudFloorBadge.classList.remove('hidden');
    } else {
      hudFloorBadge.classList.add('hidden');
    }

    var handicapNote = floor.handicapFreeCount > 0 ? ' • ♿: ' + floor.handicapFreeCount : '';
    if (state.level.isMultiFloor) {
      hudStats.textContent =
        'Wolne na piętrze: ' + floor.freeSpotsCount + ' (razem: ' + state.level.totalFreeSpots + ')' + handicapNote;
    } else {
      hudStats.textContent = 'Wolne miejsca: ' + floor.freeSpotsCount + ' / ' + floor.bays.length + handicapNote;
    }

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
      var hasUsableSpotHere =
        floor.freeSpotsCount > 0 || (state.hasHandicapPermit && floor.handicapFreeCount > 0);
      if (state.level.isMultiFloor && !hasUsableSpotHere) {
        hudObjective.textContent = 'Brak wolnych miejsc tu — zjedź rampą na niższy poziom';
      } else {
        hudObjective.textContent = 'Znajdź wolne miejsce i zaparkuj (lub opłać postój w Kasie)';
      }
    } else if (state.mode === 'PARKED_EXITING') {
      if (!state.exitTicketInserted) {
        hudTicket.textContent = state.stayPaid ? 'Opłacono postój' : 'Do wyjazdu';
        hudTicket.className = 'badge badge-parked';
        if (state.activeFloorIdx !== state.level.exitFloorIdx) {
          var targetLabel = state.level.floors[state.level.exitFloorIdx].floorLabel;
          hudObjective.textContent = 'Jedź rampą na ' + targetLabel + ', gdzie znajduje się WYJAZD';
        } else {
          hudObjective.textContent = 'Podjedź do automatu WYJAZD i włóż bilet [E]';
        }
      } else {
        hudTicket.textContent = 'Skasowany';
        hudTicket.className = 'badge badge-ok';
        hudObjective.textContent = 'Wyjedź przez otwarty szlaban WYJAZD';
      }
    } else if (state.mode === 'BARRIER_REPAIR') {
      hudTicket.textContent = 'SERWIS S&B';
      hudTicket.className = 'badge badge-pending';
      hudObjective.textContent = 'Szlaban uszkodzony! Czekaj na naprawę przez serwisanta S&B (-3 B)';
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

  function spendBachmanns(cost, popupText) {
    state.bachmanns = Math.max(0, state.bachmanns - cost);
    updateBachmannHUD(-cost);
    if (popupText && state.player) {
      addPopup(state.player.x, state.player.y - 32, popupText, '#fde047');
    }
    if (state.bachmanns === 0 && state.player) {
      addPopup(
        state.player.x,
        state.player.y - 54,
        '0 Bachmannów! Zbierz żeton — każda kara = Policja!',
        '#fca5a5'
      );
    }
  }

  function loadLevel(levelNum) {
    state.levelNum = levelNum;
    state.level = PG.Levels.generateLevel(levelNum);

    state.floorEntities = [];
    for (var fi = 0; fi < state.level.floors.length; fi++) {
      var fl = state.level.floors[fi];
      state.floorEntities.push({
        aiCars: PG.Entities.spawnTraffic(fl),
        pedestrians: PG.Entities.spawnPedestrians(fl)
      });
    }

    state.activeFloorIdx = state.level.entryFloorIdx;
    state.floor = state.level.floors[state.activeFloorIdx];
    state.aiCars = state.floorEntities[state.activeFloorIdx].aiCars;
    state.pedestrians = state.floorEntities[state.activeFloorIdx].pedestrians;

    state.player = new PG.Entities.PlayerCar(state.floor.playerSpawn);
    state.policeSeq = null;
    state.barrierRepairSeq = null;
    state.prevModeBeforeRepair = null;
    state.hasTicket = false;
    state.exitTicketInserted = false;
    state.hasParked = false;
    state.stayPaid = false;
    state.hasHandicapPermit = false;
    state.handicapWarnCooldown = 0;
    state.pedGuardHornCooldown = 0;
    state.kasaOpen = false;
    state.activeKasa = null;
    state.kasaSuppressedId = null;
    state.rampCooldown = 0;
    state.floorTransition = null;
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

    kasaModal.classList.add('hidden');
    policeVignette.classList.remove('active');
    PG.Audio.stopPoliceSiren();

    renderer.resetCamera(state.player.x, state.player.y - 40);
    updateBachmannHUD(0);
    updateBuffsHUD();
    updateObjectiveHUD();
  }

  function switchFloor(targetFloorIdx, arrivalSpawn) {
    if (!state.level || !state.level.floors[targetFloorIdx]) return;
    state.activeFloorIdx = targetFloorIdx;
    state.floor = state.level.floors[targetFloorIdx];
    state.aiCars = state.floorEntities[targetFloorIdx].aiCars;
    state.pedestrians = state.floorEntities[targetFloorIdx].pedestrians;

    state.player.x = arrivalSpawn.x;
    state.player.y = arrivalSpawn.y;
    state.player.angle = arrivalSpawn.angle;
    state.player.speed = Math.min(Math.abs(state.player.speed), 110);

    state.rampCooldown = 0.85;
    state.parkingBay = null;
    state.parkingProgress = 0;
    state.kasaSuppressedId = null;
    state.particles = [];
    state.popups = [];
    state.floorTransition = {
      timer: 0.45,
      duration: 0.45,
      label: state.floor.floorLabel
    };

    PG.Audio.playRamp();
    renderer.resetCamera(state.player.x, state.player.y);
    updateObjectiveHUD();
  }

  function renderKasaItems() {
    var kasa = state.activeKasa;
    if (!kasa) return;
    kasaBalance.textContent = String(state.bachmanns);
    kasaItemsList.innerHTML = '';

    var floorLabel = state.floor ? state.floor.floorLabel : 'Parking';
    if (kasa.items.length < 3) {
      kasaSubtitle.textContent =
        floorLabel + ' — w tej kasie dostępne są wybrane usługi (' + kasa.items.length + ' z 3).';
    } else {
      kasaSubtitle.textContent = floorLabel + ' — pełna obsługa parkingu.';
    }

    for (var i = 0; i < kasa.items.length; i++) {
      var itemId = kasa.items[i];
      var item = KASA_CATALOG[itemId];
      if (!item) continue;

      var alreadyStay = itemId === 'pay_stay' && (state.stayPaid || state.hasParked);
      var notEnough = state.bachmanns < item.cost;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sb-ps-item-btn';
      btn.disabled = alreadyStay || notEnough;

      var textBox = document.createElement('div');
      textBox.className = 'sb-ps-item-text';

      var title = document.createElement('div');
      title.className = 'sb-ps-item-title';
      title.textContent = item.title;

      var desc = document.createElement('div');
      desc.className = 'sb-ps-item-desc';
      desc.textContent = item.desc;

      textBox.appendChild(title);
      textBox.appendChild(desc);

      var priceBadge = document.createElement('span');
      priceBadge.className = 'sb-ps-item-price';
      if (alreadyStay) {
        priceBadge.textContent = state.hasParked ? 'Zaparkowano' : 'Opłacono';
      } else {
        priceBadge.textContent = item.cost + ' B';
      }

      (function (selectedId) {
        btn.addEventListener('click', function () {
          buyKasaItem(selectedId);
        });
      })(itemId);

      btn.appendChild(textBox);
      btn.appendChild(priceBadge);
      kasaItemsList.appendChild(btn);
    }

    if (kasa.items.length < 3) {
      var note = document.createElement('div');
      note.className = 'kasa-limited-note';
      note.textContent = 'Pozostałe usługi znajdziesz w kasach na innych poziomach.';
      kasaItemsList.appendChild(note);
    }
  }

  function buyKasaItem(itemId) {
    var item = KASA_CATALOG[itemId];
    if (!item || !state.kasaOpen) return;
    if (state.bachmanns < item.cost) {
      kasaFeedback.className = 'kasa-feedback warn';
      kasaFeedback.textContent = 'Za mało Bachmannów!';
      return;
    }

    if (itemId === 'pay_stay') {
      if (state.stayPaid || state.hasParked) return;
      spendBachmanns(item.cost, 'Postój opłacony!');
      state.stayPaid = true;
      if (state.mode === 'SEARCHING') {
        state.mode = 'PARKED_EXITING';
      }
      kasaFeedback.className = 'kasa-feedback';
      kasaFeedback.textContent = 'Postój opłacony! Możesz teraz kierować się do WYJAZDU.';
      updateObjectiveHUD();
    } else if (itemId === 'ac_policy') {
      spendBachmanns(item.cost, 'Polisa AC aktywna (1 min)!');
      state.acTimer += 60;
      kasaFeedback.className = 'kasa-feedback';
      kasaFeedback.textContent = 'Polisa AC aktywna na 1 minutę!';
      updateBuffsHUD();
    } else if (itemId === 'ped_guard') {
      spendBachmanns(item.cost, 'Ochrona pieszych (1 min)!');
      state.pedGuardTimer += 60;
      kasaFeedback.className = 'kasa-feedback';
      kasaFeedback.textContent = 'Ochrona pieszych aktywna na 1 minutę!';
      updateBuffsHUD();
    }

    if (state.bachmanns === 0) {
      kasaFeedback.className = 'kasa-feedback warn';
      kasaFeedback.textContent += ' Uwaga: masz 0 Bachmannów — zbierz żeton, bo kolejna kara wezwie Policję!';
    }

    PG.Audio.playPurchase();
    renderKasaItems();
  }

  function openKasaModal(kasa) {
    if (state.kasaOpen || !kasa) return;
    state.kasaOpen = true;
    state.activeKasa = kasa;
    state.paused = true;
    clearKeys();
    if (state.player) {
      state.player.speed = 0;
    }
    PG.Audio.updateEngine(0, false);
    actionPrompt.classList.add('hidden');
    kasaFeedback.className = 'kasa-feedback';
    kasaFeedback.textContent = '';
    renderKasaItems();
    kasaModal.classList.remove('hidden');
  }

  function closeKasaModal() {
    if (!state.kasaOpen) return;
    if (state.activeKasa) {
      state.kasaSuppressedId = state.activeKasa.id;
    }
    state.kasaOpen = false;
    state.activeKasa = null;
    state.paused = false;
    clearKeys();
    kasaModal.classList.add('hidden');
  }

  function showGameplayChrome(visible) {
    hud.classList.toggle('hidden', !visible);
    speedPanel.classList.toggle('hidden', !visible);
    controlsHint.classList.toggle('hidden', !visible);
    if (touchControls) {
      touchControls.classList.toggle('hidden', !visible || !state.touchEnabled);
    }
    if (!visible) {
      actionPrompt.classList.add('hidden');
      clearKeys();
    }
  }

  function startNewGame() {
    PG.Audio.init();
    state.bachmanns = 10;
    state.maxBachmanns = 10;
    state.acTimer = 0;
    state.pedGuardTimer = 0;
    state.totalParked = 0;
    state.totalCollected = 0;
    state.totalCrashes = 0;
    state.totalPedHits = 0;
    state.scoreSaved = false;
    state.scoreSaving = false;
    btnSaveScore.textContent = 'Zapisz wynik';

    startModal.classList.add('hidden');
    levelModal.classList.add('hidden');
    arrestModal.classList.add('hidden');
    helpOverlay.classList.add('hidden');
    exitModal.classList.add('hidden');
    kasaModal.classList.add('hidden');
    showGameplayChrome(true);
    loadLevel(1);
  }

  function exitGame() {
    state.mode = 'EXITED';
    state.paused = true;
    state.kasaOpen = false;
    state.barrierRepairSeq = null;
    state.prevModeBeforeRepair = null;
    PG.Audio.stopPoliceSiren();
    PG.Audio.updateEngine(0, false);
    policeVignette.classList.remove('active');
    showGameplayChrome(false);
    levelModal.classList.add('hidden');
    arrestModal.classList.add('hidden');
    helpOverlay.classList.add('hidden');
    startModal.classList.add('hidden');
    kasaModal.classList.add('hidden');
    exitModal.classList.remove('hidden');

    try {
      global.close();
    } catch (e) {}
  }

  function returnToMenu() {
    exitModal.classList.add('hidden');
    state.paused = false;
    renderBestRecord();
    refreshLeaderboard(null);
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
    if (state.mode !== 'ENTERING' || state.hasTicket || !state.floor || !state.floor.entryGate) return;
    if (!PG.Physics.pointInRect(state.player.x, state.player.y, state.floor.entryGate.ticketZone)) {
      return;
    }
    state.hasTicket = true;
    state.floor.entryGate.state = 'opening';
    PG.Audio.playTicket();
    PG.Audio.playBarrier();
    addPopup(state.player.x, state.player.y - 34, 'Bilet pobrany!', '#7dd3fc');
    actionPrompt.classList.add('hidden');
    updateObjectiveHUD();
  }

  function insertExitTicket() {
    if (state.mode !== 'PARKED_EXITING' || state.exitTicketInserted || !state.floor || !state.floor.exitGate) return;
    if (!PG.Physics.pointInRect(state.player.x, state.player.y, state.floor.exitGate.ticketZone)) {
      return;
    }
    state.exitTicketInserted = true;
    state.floor.exitGate.state = 'opening';
    PG.Audio.playTicket();
    PG.Audio.playBarrier();
    addPopup(state.player.x, state.player.y - 34, 'Bilet włożony! Wyjazd otwarty!', '#4ade80');
    actionPrompt.classList.add('hidden');
    updateObjectiveHUD();
  }

  function findKasaAtPlayer() {
    if (!state.floor || !state.floor.payStations || !state.player) return null;
    for (var i = 0; i < state.floor.payStations.length; i++) {
      var ks = state.floor.payStations[i];
      if (PG.Physics.pointInRect(state.player.x, state.player.y, ks.zone)) {
        return ks;
      }
    }
    return null;
  }

  function handleGateAction() {
    if (state.kasaOpen) return;
    if (state.mode === 'ENTERING' && !state.hasTicket) {
      takeTicket();
      return;
    }
    if (state.mode === 'PARKED_EXITING' && !state.exitTicketInserted && state.floor && state.floor.exitGate) {
      if (PG.Physics.pointInRect(state.player.x, state.player.y, state.floor.exitGate.ticketZone)) {
        insertExitTicket();
        return;
      }
    }
    if (state.mode === 'SEARCHING' || state.mode === 'PARKED_EXITING') {
      var kasa = findKasaAtPlayer();
      if (kasa) {
        openKasaModal(kasa);
      }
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

    // Premia +10 Bachmannów za ukończenie poziomu
    state.bachmanns += 10;
    if (state.bachmanns > state.maxBachmanns) {
      state.maxBachmanns = state.bachmanns;
    }
    updateBachmannHUD(10);
    PG.Audio.playParked();
    saveBestRecord();
    actionPrompt.classList.add('hidden');

    lvlSummaryLevel.textContent = String(state.levelNum);
    lvlSummaryBachmanns.textContent = String(state.bachmanns);
    lvlSummaryTime.textContent = formatDuration(state.levelTime);
    lvlSummaryCrashes.textContent = String(state.levelCrashes);
    lvlSummaryPeds.textContent = String(state.levelPedHits);
    lvlNextPreview.textContent = state.level.nextPreview;

    levelModal.classList.remove('hidden');
  }

  function triggerPoliceArrest() {
    state.mode = 'ARRESTING';
    state.player.speed = 0;
    state.kasaOpen = false;
    state.barrierRepairSeq = null;
    state.prevModeBeforeRepair = null;
    kasaModal.classList.add('hidden');
    actionPrompt.classList.add('hidden');
    policeVignette.classList.add('active');
    PG.Audio.updateEngine(0, false);
    PG.Audio.startPoliceSiren();
    updateObjectiveHUD();

    state.policeSeq = new PG.Entities.PoliceArrestSequence(state.floor, state.player, function () {
      state.mode = 'GAME_OVER';
      PG.Audio.stopPoliceSiren();
      saveBestRecord();

      overLevel.textContent = String(state.levelNum);
      overParked.textContent = String(state.totalParked);
      overMaxBachmanns.textContent = String(state.maxBachmanns);
      overCrashes.textContent = String(state.totalCrashes);
      overPeds.textContent = String(state.totalPedHits);

      state.scoreSaved = false;
      state.scoreSaving = false;
      playerNameInput.disabled = false;
      btnSaveScore.disabled = false;
      btnSaveScore.textContent = 'Zapisz wynik';
      scoreSaveStatus.className = 'save-status';
      scoreSaveStatus.textContent = '';
      try {
        playerNameInput.value = global.localStorage.getItem(LAST_NAME_KEY) || '';
      } catch (e) {
        playerNameInput.value = '';
      }

      refreshLeaderboard(null);
      arrestModal.classList.remove('hidden');
      playerNameInput.focus();
    });
  }

  function updateGate(gate, dt) {
    if (!gate) return;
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
    var floor = state.floor;
    var player = state.player;
    var P = PG.Physics;

    state.levelTime += dt;
    if (state.hornPulseTimer > 0) {
      state.hornPulseTimer = Math.max(0, state.hornPulseTimer - dt);
    }
    if (state.rampCooldown > 0) {
      state.rampCooldown = Math.max(0, state.rampCooldown - dt);
    }
    if (state.handicapWarnCooldown > 0) {
      state.handicapWarnCooldown = Math.max(0, state.handicapWarnCooldown - dt);
    }
    if (state.pedGuardHornCooldown > 0) {
      state.pedGuardHornCooldown = Math.max(0, state.pedGuardHornCooldown - dt);
    }
    if (state.acTimer > 0) {
      state.acTimer = Math.max(0, state.acTimer - dt);
    }
    if (state.pedGuardTimer > 0) {
      state.pedGuardTimer = Math.max(0, state.pedGuardTimer - dt);
    }
    if (state.floorTransition && state.floorTransition.timer > 0) {
      state.floorTransition.timer = Math.max(0, state.floorTransition.timer - dt);
    }

    updateBuffsHUD();

    updateGate(floor.entryGate, dt);
    updateGate(floor.exitGate, dt);

    // Ruch aut AI i pieszych na aktywnym poziomie
    for (var a = 0; a < state.aiCars.length; a++) {
      state.aiCars[a].update(dt, player, state.aiCars, state.pedestrians, floor);
    }
    for (var p = 0; p < state.pedestrians.length; p++) {
      state.pedestrians[p].update(dt, player);
    }

    // Aktualizacja auta gracza
    player.update(
      dt,
      keys,
      floor,
      state.aiCars,
      state.pedestrians,
      {
        onCarCrash: function (cx, cy) {
          state.levelCrashes += 1;
          state.totalCrashes += 1;
          PG.Audio.playCarCrash();
          renderer.addShake(11);
          spawnParticles(cx, cy, '#fb923c', 14);
          addBachmanns(-1, cx, cy, '-1 Bachmann!');
        },
        onOtherCarHit: function (cx, cy) {
          PG.Audio.playSoftBump();
          renderer.addShake(5);
          spawnParticles(cx, cy, '#93c5fd', 8);
          addPopup(cx, cy - 28, 'Inne auto — 0 B!', '#93c5fd');
        },
        onAcProtectedCrash: function (cx, cy) {
          PG.Audio.playSoftBump();
          renderer.addShake(5);
          spawnParticles(cx, cy, '#facc15', 10);
          addPopup(cx, cy - 28, 'Polisa AC — 0 B!', '#fde047');
        },
        onBarrierCrash: function (cx, cy, gate) {
          if (state.mode === 'BARRIER_REPAIR' || gate.broken) return;
          state.levelCrashes += 1;
          state.totalCrashes += 1;
          state.prevModeBeforeRepair = state.mode;
          state.mode = 'BARRIER_REPAIR';
          player.speed = 0;
          clearKeys();
          actionPrompt.classList.add('hidden');
          PG.Audio.updateEngine(0, false);
          PG.Audio.playCarCrash();
          renderer.addShake(15);
          spawnParticles(gate.armStart.x, gate.armStart.y, '#f87171', 20);
          spawnParticles(gate.armStart.x, gate.armStart.y, '#fbbf24', 12);
          addPopup(gate.armStart.x, gate.armStart.y - 34, 'Szlaban uszkodzony! Serwis S&B w drodze...', '#f87171');
          updateObjectiveHUD();

          state.barrierRepairSeq = new PG.Entities.BarrierRepairSequence(floor, gate, player, {
            onSpark: function (sx, sy) {
              spawnParticles(sx, sy, '#38bdf8', 7);
              spawnParticles(sx, sy, '#fde047', 5);
            },
            onTick: function () {
              PG.Audio.playRepairTick();
            },
            onComplete: function (repairedGate) {
              state.barrierRepairSeq = null;
              PG.Audio.playRepairDone();
              spawnParticles(repairedGate.armStart.x, repairedGate.armStart.y, '#4ade80', 16);
              addBachmanns(-3, repairedGate.housing.x, repairedGate.housing.y - 16, '-3 Bachmanny (Naprawa S&B)!');
              if (state.mode === 'BARRIER_REPAIR') {
                state.mode = state.prevModeBeforeRepair || 'ENTERING';
                state.prevModeBeforeRepair = null;
                addPopup(player.x, player.y - 38, 'Szlaban naprawiony! Jedź dalej.', '#4ade80');
                updateObjectiveHUD();
              }
            }
          });
        },
        onPedestrianHit: function (ped) {
          state.levelPedHits += 1;
          state.totalPedHits += 1;
          PG.Audio.playPedestrianHit();
          renderer.addShake(16);
          spawnParticles(ped.x, ped.y, '#ef4444', 18);
          addBachmanns(-2, ped.x, ped.y, '-2 Bachmanny!');
        },
        onPedGuardTrigger: function () {
          if (state.pedGuardHornCooldown <= 0) {
            state.pedGuardHornCooldown = 1.0;
            state.hornPulseTimer = 0.28;
            PG.Audio.playHorn();
            addPopup(player.x, player.y - 34, 'Ochrona pieszych!', '#4ade80');
          }
        },
        onTokenCollect: function (token) {
          state.totalCollected += 1;
          PG.Audio.playCoin();
          spawnParticles(token.x, token.y, '#facc15', 14);
          addBachmanns(2, token.x, token.y, '+2 Bachmanny!');
          saveBestRecord();
        },
        onHandicapBoxCollect: function (box) {
          state.hasHandicapPermit = true;
          PG.Audio.playParked();
          spawnParticles(box.x, box.y, '#60a5fa', 16);
          addPopup(box.x, box.y - 30, 'Karta Inwalidy ♿!', '#93c5fd');
          updateBuffsHUD();
          updateObjectiveHUD();
        }
      },
      {
        acActive: state.acTimer > 0,
        pedGuardActive: state.pedGuardTimer > 0
      }
    );

    if (state.mode === 'BARRIER_REPAIR' || state.mode === 'ARRESTING' || state.mode === 'GAME_OVER') {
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

    // Kasa Parkingowa (podczas SEARCHING lub PARKED_EXITING)
    var kasaNear = (state.mode === 'SEARCHING' || state.mode === 'PARKED_EXITING')
      ? findKasaAtPlayer()
      : null;

    if (!kasaNear && state.kasaSuppressedId) {
      state.kasaSuppressedId = null;
    }
    if (kasaNear && state.kasaSuppressedId !== kasaNear.id) {
      openKasaModal(kasaNear);
      return;
    }

    // Rampy międzypoziomowe
    if (state.rampCooldown <= 0 && (state.mode === 'SEARCHING' || state.mode === 'PARKED_EXITING')) {
      for (var ri = 0; ri < floor.ramps.length; ri++) {
        var rmp = floor.ramps[ri];
        if (P.pointInRect(player.x, player.y, rmp.triggerRect)) {
          var targetFloor = state.level.floors[rmp.targetFloor];
          var returnRamp = null;
          for (var rr = 0; rr < targetFloor.ramps.length; rr++) {
            if (targetFloor.ramps[rr].targetFloor === state.activeFloorIdx) {
              returnRamp = targetFloor.ramps[rr];
              break;
            }
          }
          if (returnRamp) {
            switchFloor(rmp.targetFloor, returnRamp.spawnPoint);
            return;
          }
        }
      }
    }

    // Logika etapów poziomu
    if (state.mode === 'ENTERING') {
      var inTicketZone = floor.entryGate && P.pointInRect(player.x, player.y, floor.entryGate.ticketZone);
      ticketScreenText.textContent = 'AVISTA PARKING';
      ticketActionLabel.textContent = 'POBIERZ BILET';
      actionPrompt.classList.toggle('hidden', state.hasTicket || !inTicketZone);

      if (state.hasTicket && floor.entryGate && player.y < floor.entryGate.passLineY) {
        state.mode = 'SEARCHING';
        updateObjectiveHUD();
      }
    } else if (state.mode === 'SEARCHING') {
      if (kasaNear) {
        ticketScreenText.textContent = 'KASA PARKINGOWA';
        ticketActionLabel.textContent = 'OTWÓRZ KASĘ';
        actionPrompt.classList.remove('hidden');
      } else {
        actionPrompt.classList.add('hidden');
      }

      if (floor.entryGate && floor.entryGate.state === 'open' && player.y < floor.entryGate.passLineY - 52) {
        floor.entryGate.state = 'closing';
      }

      // Sprawdzanie zaparkowania na dowolnym wolnym miejscu
      var matchedBay = null;
      for (var b = 0; b < floor.bays.length; b++) {
        var bay = floor.bays[b];
        if (bay.occupied) continue;
        var align = P.checkParkingAlignment(player, bay);
        if (align.ready) {
          if (bay.isHandicap && !state.hasHandicapPermit) {
            if (state.handicapWarnCooldown <= 0) {
              state.handicapWarnCooldown = 2.0;
              addPopup(bay.x, bay.y - 36, 'Wymagana Karta Inwalidy (♿)!', '#fca5a5');
            }
            continue;
          }
          matchedBay = bay;
          break;
        }
      }

      if (matchedBay) {
        var parkDur = matchedBay.isHandicap ? 0.55 : 0.75;
        if (state.parkingBay && state.parkingBay.id === matchedBay.id) {
          state.parkingProgress += dt / parkDur;
        } else {
          state.parkingBay = matchedBay;
          state.parkingProgress = dt / parkDur;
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
      var inExitZone = floor.exitGate && P.pointInRect(player.x, player.y, floor.exitGate.ticketZone);
      if (inExitZone && !state.exitTicketInserted) {
        ticketScreenText.textContent = 'WYJAZD — KASA';
        ticketActionLabel.textContent = 'WŁÓŻ BILET';
        actionPrompt.classList.remove('hidden');
      } else if (kasaNear) {
        ticketScreenText.textContent = 'KASA PARKINGOWA';
        ticketActionLabel.textContent = 'OTWÓRZ KASĘ';
        actionPrompt.classList.remove('hidden');
      } else {
        actionPrompt.classList.add('hidden');
      }

      if (
        floor.exitGate &&
        state.exitTicketInserted &&
        player.y > floor.exitGate.passLineY &&
        floor.exitGate.openAmount > 0.65
      ) {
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

    if (!state.paused && state.level && state.floor) {
      if (state.mode === 'ENTERING' || state.mode === 'SEARCHING' || state.mode === 'PARKED_EXITING') {
        updateGameplay(dt);
      } else if (state.mode === 'BARRIER_REPAIR' && state.barrierRepairSeq) {
        state.barrierRepairSeq.update(dt);
        hudSpeed.textContent = '0';
        hudGear.textContent = 'N';
        hudGear.classList.remove('reverse');
      } else if (state.mode === 'ARRESTING' && state.policeSeq) {
        state.policeSeq.update(dt);
      } else if (state.mode === 'MENU') {
        for (var a = 0; a < state.aiCars.length; a++) {
          state.aiCars[a].update(dt, state.player, state.aiCars, state.pedestrians, state.floor);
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
    if (code === 'Escape') {
      if (state.kasaOpen) {
        closeKasaModal();
        e.preventDefault();
      } else if (!helpOverlay.classList.contains('hidden')) {
        helpOverlay.classList.add('hidden');
        state.paused = false;
        e.preventDefault();
      }
      return;
    }

    if (state.kasaOpen) {
      return;
    }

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
    clearKeys();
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
  btnCloseKasa.addEventListener('click', closeKasaModal);
  scoreSaveForm.addEventListener('submit', handleSaveScore);

  btnMute.addEventListener('click', function () {
    PG.Audio.init();
    var m = PG.Audio.toggleMute();
    btnMute.textContent = m ? '🔇' : '🔊';
  });

  btnHelp.addEventListener('click', function () {
    if (state.kasaOpen) return;
    state.paused = true;
    PG.Audio.updateEngine(0, false);
    helpOverlay.classList.remove('hidden');
  });

  btnCloseHelp.addEventListener('click', function () {
    helpOverlay.classList.add('hidden');
    state.paused = false;
  });

  if (btnTouchToggle) {
    btnTouchToggle.addEventListener('click', function () {
      setTouchEnabled(!state.touchEnabled);
    });
  }

  if (joyZone) {
    joyZone.addEventListener('pointerdown', function (e) {
      if (state.paused || state.kasaOpen) return;
      if (joyPointerId !== null) return;
      e.preventDefault();
      PG.Audio.init();
      joyPointerId = e.pointerId;
      if (joyZone.setPointerCapture) {
        try {
          joyZone.setPointerCapture(e.pointerId);
        } catch (err) {}
      }
      if (joyKnob) joyKnob.classList.add('active');
      updateJoystickFromPoint(e.clientX, e.clientY);
    });

    joyZone.addEventListener('pointermove', function (e) {
      if (e.pointerId !== joyPointerId) return;
      e.preventDefault();
      updateJoystickFromPoint(e.clientX, e.clientY);
    });

    var endJoy = function (e) {
      if (e.pointerId !== joyPointerId) return;
      e.preventDefault();
      resetJoystick();
    };
    joyZone.addEventListener('pointerup', endJoy);
    joyZone.addEventListener('pointercancel', endJoy);
    joyZone.addEventListener('lostpointercapture', endJoy);
  }

  if (btnTouchBrake) {
    btnTouchBrake.addEventListener('pointerdown', function (e) {
      if (state.paused || state.kasaOpen) return;
      e.preventDefault();
      PG.Audio.init();
      brakePointerId = e.pointerId;
      if (btnTouchBrake.setPointerCapture) {
        try {
          btnTouchBrake.setPointerCapture(e.pointerId);
        } catch (err) {}
      }
      keys.handbrake = true;
      btnTouchBrake.classList.add('pressed');
    });

    var endBrake = function (e) {
      if (e.pointerId !== brakePointerId) return;
      e.preventDefault();
      brakePointerId = null;
      keys.handbrake = false;
      btnTouchBrake.classList.remove('pressed');
    };
    btnTouchBrake.addEventListener('pointerup', endBrake);
    btnTouchBrake.addEventListener('pointercancel', endBrake);
    btnTouchBrake.addEventListener('lostpointercapture', endBrake);
  }

  if (btnTouchHorn) {
    btnTouchHorn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      btnTouchHorn.classList.add('pressed');
      triggerHorn();
    });
    var releaseHorn = function () {
      btnTouchHorn.classList.remove('pressed');
    };
    btnTouchHorn.addEventListener('pointerup', releaseHorn);
    btnTouchHorn.addEventListener('pointercancel', releaseHorn);
    btnTouchHorn.addEventListener('pointerleave', releaseHorn);
  }

  // Inicjalizacja podglądu parkingu, rankingu oraz trybu dotykowego
  setTouchEnabled(state.touchEnabled);
  renderBestRecord();
  refreshLeaderboard(null);
  loadLevel(1);
  state.mode = 'MENU';
  showGameplayChrome(false);
  global.requestAnimationFrame(loop);
})(window);
