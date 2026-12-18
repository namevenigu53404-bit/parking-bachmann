(function (global) {
  'use strict';

  var PG = (global.ParkingGame = global.ParkingGame || {});
  var LEADERBOARD_KEY = 'parking_bachmann_leaderboard_v1';

  function getConfig() {
    return PG.Config || {};
  }

  function isRemoteEnabled() {
    var cfg = getConfig();
    var url = typeof cfg.supabaseUrl === 'string' ? cfg.supabaseUrl.trim() : '';
    var key = typeof cfg.supabaseAnonKey === 'string' ? cfg.supabaseAnonKey.trim() : '';
    if (!url || !key) return false;
    if (url.indexOf('http://') !== 0 && url.indexOf('https://') !== 0) return false;
    if (key.indexOf('YOUR_') === 0 || key.indexOf('WKLEJ_') === 0) return false;
    return true;
  }

  function getTableName() {
    var cfg = getConfig();
    var name = typeof cfg.leaderboardTable === 'string' ? cfg.leaderboardTable.trim() : '';
    return name || 'leaderboard';
  }

  function getBaseUrl() {
    return getConfig()
      .supabaseUrl.trim()
      .replace(/\/+$/, '')
      .replace(/\/rest\/v1$/i, '');
  }

  function buildHeaders(extra) {
    var key = getConfig().supabaseAnonKey.trim();
    var headers = {
      apikey: key,
      Accept: 'application/json'
    };
    if (key.indexOf('sb_publishable_') !== 0) {
      headers.Authorization = 'Bearer ' + key;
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

  function loadLocal() {
    try {
      var raw = global.localStorage.getItem(LEADERBOARD_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveLocal(list) {
    try {
      global.localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(list));
    } catch (e) {}
  }

  function sortTop10(list) {
    return list
      .slice()
      .sort(function (a, b) {
        if ((b.level || 0) !== (a.level || 0)) return (b.level || 0) - (a.level || 0);
        if ((b.parked || 0) !== (a.parked || 0)) return (b.parked || 0) - (a.parked || 0);
        if ((b.maxBachmanns || 0) !== (a.maxBachmanns || 0)) return (b.maxBachmanns || 0) - (a.maxBachmanns || 0);
        return (b.collected || 0) - (a.collected || 0);
      })
      .slice(0, 10);
  }

  function mapRow(row) {
    return {
      id: row.id != null ? String(row.id) : '',
      name: row.name || 'Anonim',
      level: Number(row.level) || 1,
      parked: Number(row.parked) || 0,
      maxBachmanns: Number(row.max_bachmanns != null ? row.max_bachmanns : row.maxBachmanns) || 0,
      collected: Number(row.collected) || 0
    };
  }

  function fetchTop10() {
    if (!isRemoteEnabled() || typeof global.fetch !== 'function') {
      return Promise.resolve({
        list: loadLocal(),
        source: 'local',
        error: null
      });
    }

    var url =
      getBaseUrl() +
      '/rest/v1/' +
      encodeURIComponent(getTableName()) +
      '?select=id,name,level,parked,max_bachmanns,collected' +
      '&order=level.desc,parked.desc,max_bachmanns.desc,collected.desc,created_at.asc' +
      '&limit=10';

    return global
      .fetch(url, {
        method: 'GET',
        headers: buildHeaders()
      })
      .then(function (resp) {
        if (!resp.ok) {
          return resp.text().catch(function () { return ''; }).then(function (body) {
            throw new Error('HTTP ' + resp.status + (body ? ': ' + body : ''));
          });
        }
        return resp.json();
      })
      .then(function (rows) {
        var mapped = Array.isArray(rows) ? rows.map(mapRow) : [];
        saveLocal(mapped);
        return {
          list: mapped,
          source: 'remote',
          error: null
        };
      })
      .catch(function (err) {
        if (global.console && global.console.warn) {
          global.console.warn('[Leaderboard]', err);
        }
        return {
          list: loadLocal(),
          source: 'local',
          error: err
        };
      });
  }

  function submitScore(entry) {
    var cleanName = String(entry && entry.name ? entry.name : '')
      .trim()
      .slice(0, 20);
    if (!cleanName) cleanName = 'Anonim';

    var payload = {
      name: cleanName,
      level: Math.max(1, Math.floor(Number(entry.level) || 1)),
      parked: Math.max(0, Math.floor(Number(entry.parked) || 0)),
      max_bachmanns: Math.max(0, Math.floor(Number(entry.maxBachmanns) || 0)),
      collected: Math.max(0, Math.floor(Number(entry.collected) || 0))
    };

    function saveLocally(err) {
      var entryId = Date.now() + '_' + Math.floor(Math.random() * 10000);
      var localEntry = {
        id: entryId,
        name: payload.name,
        level: payload.level,
        parked: payload.parked,
        maxBachmanns: payload.max_bachmanns,
        collected: payload.collected
      };
      var list = loadLocal();
      list.push(localEntry);
      var top10 = sortTop10(list);
      saveLocal(top10);
      var inTop10 = top10.some(function (item) {
        return String(item.id) === entryId;
      });
      return Promise.resolve({
        list: top10,
        savedId: inTop10 ? entryId : null,
        inTop10: inTop10,
        source: 'local',
        error: err || null
      });
    }

    if (!isRemoteEnabled() || typeof global.fetch !== 'function') {
      return saveLocally(null);
    }

    var url = getBaseUrl() + '/rest/v1/' + encodeURIComponent(getTableName());
    return global
      .fetch(url, {
        method: 'POST',
        headers: buildHeaders({
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        }),
        body: JSON.stringify(payload)
      })
      .then(function (resp) {
        if (!resp.ok) {
          return resp.text().catch(function () { return ''; }).then(function (body) {
            throw new Error('HTTP ' + resp.status + (body ? ': ' + body : ''));
          });
        }
        return resp.json().catch(function () {
          return [];
        });
      })
      .then(function (inserted) {
        var savedId = null;
        if (Array.isArray(inserted) && inserted[0] && inserted[0].id != null) {
          savedId = String(inserted[0].id);
        }
        return fetchTop10().then(function (res) {
          var inTop10 = false;
          if (savedId) {
            inTop10 = res.list.some(function (item) {
              return String(item.id) === savedId;
            });
          }
          return {
            list: res.list,
            savedId: inTop10 ? savedId : null,
            inTop10: inTop10,
            source: res.source,
            error: res.error
          };
        });
      })
      .catch(function (err) {
        if (global.console && global.console.warn) {
          global.console.warn('[Leaderboard]', err);
        }
        return saveLocally(err);
      });
  }

  PG.Leaderboard = {
    isRemoteEnabled: isRemoteEnabled,
    loadLocal: loadLocal,
    fetchTop10: fetchTop10,
    submitScore: submitScore
  };
})(window);
