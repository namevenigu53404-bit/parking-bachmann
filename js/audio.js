/* Labirynt Sokobana — Syntetyczny moduł dźwiękowy (Web Audio API) */
(function () {
  "use strict";

  var STORAGE_KEY = "sokoban_maze_muted";
  var ctx = null;
  var muted = false;

  try {
    muted = window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch (e) {
    muted = false;
  }

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch (e) {
        return null;
      }
    }
    if (ctx.state === "suspended") {
      try {
        ctx.resume().catch(function () {});
      } catch (e) {
        // Ignore resume failure
      }
    }
    return ctx;
  }

  function playTone(opts) {
    var ac = ensureContext();
    if (!ac) return;
    try {
      var now = ac.currentTime + (opts.delay || 0);
      var dur = opts.duration || 0.08;
      var osc = ac.createOscillator();
      var gain = ac.createGain();
      osc.type = opts.type || "sine";
      osc.frequency.setValueAtTime(opts.freq, now);
      if (typeof opts.freqEnd === "number") {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), now + dur);
      }
      var vol = opts.volume != null ? opts.volume : 0.08;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.012, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (e) {
      // Fail silently if audio is blocked
    }
  }

  function saveMuted() {
    try {
      window.localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
    } catch (e) {
      // Ignore storage errors
    }
  }

  window.SokobanAudio = {
    init: function () {
      ensureContext();
    },

    setMuted: function (value) {
      muted = Boolean(value);
      saveMuted();
    },

    isMuted: function () {
      return muted;
    },

    toggleMute: function () {
      muted = !muted;
      saveMuted();
      if (!muted) {
        playTone({ freq: 520, freqEnd: 620, duration: 0.07, type: "triangle", volume: 0.06 });
      }
      return muted;
    },

    playStep: function () {
      playTone({ freq: 150, freqEnd: 95, duration: 0.045, type: "triangle", volume: 0.045 });
    },

    playPush: function () {
      playTone({ freq: 135, freqEnd: 78, duration: 0.095, type: "triangle", volume: 0.09 });
      playTone({ freq: 210, freqEnd: 120, duration: 0.055, type: "sine", volume: 0.035, delay: 0.01 });
    },

    playPlateOn: function () {
      playTone({ freq: 494, freqEnd: 587, duration: 0.11, type: "sine", volume: 0.075 });
      playTone({ freq: 740, duration: 0.14, type: "triangle", volume: 0.045, delay: 0.05 });
    },

    playGateUnlock: function () {
      playTone({ freq: 392, duration: 0.12, type: "triangle", volume: 0.07, delay: 0.02 });
      playTone({ freq: 494, duration: 0.13, type: "triangle", volume: 0.07, delay: 0.09 });
      playTone({ freq: 659, duration: 0.22, type: "sine", volume: 0.085, delay: 0.16 });
    },

    playGateLock: function () {
      playTone({ freq: 311, freqEnd: 207, duration: 0.14, type: "triangle", volume: 0.06 });
    },

    playBump: function () {
      playTone({ freq: 105, freqEnd: 62, duration: 0.07, type: "sawtooth", volume: 0.035 });
    },

    playStrain: function () {
      playTone({ freq: 95, freqEnd: 72, duration: 0.14, type: "sawtooth", volume: 0.045 });
      playTone({ freq: 86, freqEnd: 64, duration: 0.16, type: "triangle", volume: 0.06, delay: 0.11 });
    },

    playDeadlock: function () {
      playTone({ freq: 311, duration: 0.18, type: "triangle", volume: 0.07, delay: 0.0 });
      playTone({ freq: 247, duration: 0.2, type: "triangle", volume: 0.07, delay: 0.14 });
      playTone({ freq: 185, freqEnd: 155, duration: 0.34, type: "sawtooth", volume: 0.045, delay: 0.29 });
    },

    playWin: function () {
      var notes = [392, 494, 587, 784, 988];
      for (var i = 0; i < notes.length; i++) {
        playTone({
          freq: notes[i],
          duration: i === notes.length - 1 ? 0.36 : 0.14,
          type: i >= 3 ? "sine" : "triangle",
          volume: 0.08,
          delay: i * 0.075
        });
      }
    }
  };
})();
