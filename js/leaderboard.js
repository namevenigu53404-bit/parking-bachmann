/* Labirynt Sokobana — Moduł tabeli wyników online (Supabase REST API + fallback lokalny) */
(function () {
  "use strict";

  var LOCAL_SCORES_KEY = "sokoban_local_leaderboard";
  var PROGRESS_KEY = "sokoban_maze_progress";
  var SCORES_VERSION_KEY = "sokoban_scores_version";
  var SCORES_VERSION = "v2_wide30";
  var PLAYER_NAME_KEY = "sokoban_player_name";
  var MAX_ENTRIES = 10;

  // One-time reset of stale local leaderboards & level records after rebuilding all 30 boards
  try {
    if (window.localStorage.getItem(SCORES_VERSION_KEY) !== SCORES_VERSION) {
      window.localStorage.removeItem(LOCAL_SCORES_KEY);
      window.localStorage.removeItem(PROGRESS_KEY);
      window.localStorage.setItem(SCORES_VERSION_KEY, SCORES_VERSION);
    }
  } catch (e) {
    // Ignore storage errors
  }

  function normalizeUrl(url) {
    return String(url || "")
      .trim()
      .replace(/\/+$/, "")
      .replace(/\/rest\/v1(?:\/.*)?$/i, "")
      .replace(/\/+$/, "");
  }

  function isJwtKey(key) {
    return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(String(key || "").trim());
  }

  function sanitizeName(name) {
    var cleaned = String(name || "").trim().replace(/\s+/g, " ");
    if (!cleaned) return "Gracz";
    if (cleaned.length > 24) return cleaned.slice(0, 24).trim();
    return cleaned;
  }

  function getBaseConfig() {
    var cfg = window.SOKOBAN_SUPABASE_CONFIG || {};
    return {
      url: normalizeUrl(cfg.url),
      anonKey: String(cfg.anonKey || "").trim(),
      table: String(cfg.table || "sokoban_scores").trim() || "sokoban_scores"
    };
  }

  function getConfig() {
    return getBaseConfig();
  }

  function isOnlineConfigured() {
    var cfg = getConfig();
    return Boolean(cfg.url && cfg.anonKey && /^https?:\/\//i.test(cfg.url));
  }

  function getSavedPlayerName() {
    try {
      return window.localStorage.getItem(PLAYER_NAME_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  function savePlayerName(name) {
    var clean = sanitizeName(name);
    try {
      window.localStorage.setItem(PLAYER_NAME_KEY, clean);
    } catch (e) {
      // Ignore storage errors
    }
    return clean;
  }

  function formatTime(ms, includeHundredths) {
    var safeMs = Math.max(0, Math.round(Number(ms) || 0));
    var totalSec = Math.floor(safeMs / 1000);
    var mins = Math.floor(totalSec / 60);
    var secs = totalSec % 60;
    var remMs = safeMs % 1000;
    var mStr = mins < 10 ? "0" + mins : String(mins);
    var sStr = secs < 10 ? "0" + secs : String(secs);
    if (includeHundredths === false) {
      var tenths = Math.floor(remMs / 100);
      return mStr + ":" + sStr + "." + tenths;
    }
    var hundredths = Math.floor(remMs / 10);
    var hStr = hundredths < 10 ? "0" + hundredths : String(hundredths);
    return mStr + ":" + sStr + "." + hStr;
  }

  function buildHeaders(anonKey, extra) {
    var cleanKey = String(anonKey || "").trim();
    var headers = {
      apikey: cleanKey,
      Accept: "application/json"
    };
    if (isJwtKey(cleanKey)) {
      headers.Authorization = "Bearer " + cleanKey;
    }
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) {
          headers[k] = extra[k];
        }
      }
    }
    return headers;
  }

  function loadLocalMap() {
    try {
      var raw = window.localStorage.getItem(LOCAL_SCORES_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (e) {
      // Ignore storage errors
    }
    return {};
  }

  function saveLocalMap(map) {
    try {
      window.localStorage.setItem(LOCAL_SCORES_KEY, JSON.stringify(map));
    } catch (e) {
      // Ignore storage errors
    }
  }

  function sortScores(list) {
    return list.slice().sort(function (a, b) {
      if (a.time_ms !== b.time_ms) return a.time_ms - b.time_ms;
      if (a.moves !== b.moves) return a.moves - b.moves;
      return String(a.created_at || "").localeCompare(String(b.created_at || ""));
    });
  }

  function getLocalScores(levelId) {
    var map = loadLocalMap();
    var arr = map[String(levelId)];
    if (!Array.isArray(arr)) return [];
    return sortScores(arr).slice(0, MAX_ENTRIES);
  }

  function saveLocalScore(entry) {
    var map = loadLocalMap();
    var key = String(entry.level_id);
    var arr = Array.isArray(map[key]) ? map[key] : [];
    arr.push(entry);
    map[key] = sortScores(arr).slice(0, MAX_ENTRIES);
    saveLocalMap(map);
    return map[key];
  }

  function parseErrorMessage(response, bodyText) {
    if (bodyText) {
      try {
        var json = JSON.parse(bodyText);
        if (json && json.message) return json.message;
        if (json && json.error) return String(json.error);
      } catch (e) {
        // Non-JSON response
      }
    }
    return "HTTP " + response.status + (response.statusText ? " " + response.statusText : "");
  }

  function getTopScores(levelId) {
    var lvl = Number(levelId);
    if (!isOnlineConfigured()) {
      return Promise.resolve({
        mode: "local",
        scores: getLocalScores(lvl),
        error: null
      });
    }

    var cfg = getConfig();
    var endpoint =
      cfg.url +
      "/rest/v1/" +
      encodeURIComponent(cfg.table) +
      "?select=id,level_id,player_name,time_ms,moves,pushes,created_at" +
      "&level_id=eq." + encodeURIComponent(String(lvl)) +
      "&order=time_ms.asc,moves.asc,created_at.asc" +
      "&limit=" + MAX_ENTRIES;

    return fetch(endpoint, {
      method: "GET",
      headers: buildHeaders(cfg.anonKey)
    })
      .then(function (res) {
        if (!res.ok) {
          return res.text().then(function (txt) {
            return {
              mode: "local",
              scores: getLocalScores(lvl),
              error: parseErrorMessage(res, txt)
            };
          });
        }
        return res.json().then(function (rows) {
          return {
            mode: "online",
            scores: Array.isArray(rows) ? rows : [],
            error: null
          };
        });
      })
      .catch(function (err) {
        return {
          mode: "local",
          scores: getLocalScores(lvl),
          error: (err && err.message) ? err.message : "Błąd połączenia z Supabase."
        };
      });
  }

  function submitScore(payload) {
    var levelId = Number(payload.levelId);
    var playerName = sanitizeName(payload.playerName);
    var timeMs = Math.max(1, Math.round(Number(payload.timeMs) || 1));
    var moves = Math.max(1, Math.round(Number(payload.moves) || 1));
    var pushes = Math.max(0, Math.round(Number(payload.pushes) || 0));

    savePlayerName(playerName);

    var localEntry = {
      id: "local-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
      level_id: levelId,
      player_name: playerName,
      time_ms: timeMs,
      moves: moves,
      pushes: pushes,
      created_at: new Date().toISOString()
    };

    // Always keep a local copy as fallback
    saveLocalScore(localEntry);

    if (!isOnlineConfigured()) {
      return Promise.resolve({
        ok: true,
        mode: "local",
        entry: localEntry,
        error: null
      });
    }

    var cfg = getConfig();
    var endpoint = cfg.url + "/rest/v1/" + encodeURIComponent(cfg.table);
    var body = {
      level_id: levelId,
      player_name: playerName,
      time_ms: timeMs,
      moves: moves,
      pushes: pushes
    };

    return fetch(endpoint, {
      method: "POST",
      headers: buildHeaders(cfg.anonKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation"
      }),
      body: JSON.stringify(body)
    })
      .then(function (res) {
        if (!res.ok) {
          return res.text().then(function (txt) {
            return {
              ok: false,
              mode: "local",
              entry: localEntry,
              error: parseErrorMessage(res, txt)
            };
          });
        }
        return res.json().then(function (rows) {
          var saved = Array.isArray(rows) && rows.length > 0 ? rows[0] : localEntry;
          return {
            ok: true,
            mode: "online",
            entry: saved,
            error: null
          };
        });
      })
      .catch(function (err) {
        return {
          ok: false,
          mode: "local",
          entry: localEntry,
          error: (err && err.message) ? err.message : "Błąd sieci podczas wysyłania wyniku."
        };
      });
  }

  window.SokobanLeaderboard = {
    getConfig: getConfig,
    isOnlineConfigured: isOnlineConfigured,
    getSavedPlayerName: getSavedPlayerName,
    savePlayerName: savePlayerName,
    formatTime: formatTime,
    getTopScores: getTopScores,
    submitScore: submitScore
  };
})();
