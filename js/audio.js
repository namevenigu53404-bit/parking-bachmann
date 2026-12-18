(function (global) {
  'use strict';

  var PG = (global.ParkingGame = global.ParkingGame || {});

  var ctx = null;
  var masterGain = null;
  var muted = false;

  var engineOsc = null;
  var engineFilter = null;
  var engineGain = null;

  var sirenTimer = null;
  var sirenHigh = false;
  var sirenOsc = null;
  var sirenGain = null;

  function ensureContext() {
    if (!ctx) {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.45;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function setupEngineNodes() {
    if (!ctx || engineOsc) return;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 52;

    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 180;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0;

    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(masterGain);
    engineOsc.start();
  }

  function playTone(freqStart, freqEnd, duration, type, volume, delay) {
    var c = ensureContext();
    if (!c || muted) return;
    var t0 = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume || 0.2, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function playNoise(duration, filterFreq, volume) {
    var c = ensureContext();
    if (!c || muted) return;
    var sampleRate = c.sampleRate;
    var length = Math.max(1, Math.floor(sampleRate * duration));
    var buffer = c.createBuffer(1, length, sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    var src = c.createBufferSource();
    src.buffer = buffer;
    var filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq || 500;
    var gain = c.createGain();
    gain.gain.setValueAtTime(volume || 0.35, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start();
  }

  PG.Audio = {
    init: function () {
      var c = ensureContext();
      if (c) setupEngineNodes();
    },

    toggleMute: function () {
      muted = !muted;
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, ctx.currentTime, 0.03);
      }
      return muted;
    },

    isMuted: function () {
      return muted;
    },

    updateEngine: function (speedRatio, active) {
      if (!ctx || !engineGain || !engineOsc || !engineFilter) return;
      var t = ctx.currentTime;
      if (!active || muted) {
        engineGain.gain.setTargetAtTime(0, t, 0.08);
        return;
      }
      var r = Math.max(0, Math.min(1.2, speedRatio));
      engineOsc.frequency.setTargetAtTime(48 + r * 72, t, 0.06);
      engineFilter.frequency.setTargetAtTime(140 + r * 260, t, 0.06);
      engineGain.gain.setTargetAtTime(0.055 + r * 0.05, t, 0.08);
    },

    playTicket: function () {
      playTone(880, 1175, 0.09, 'sine', 0.22, 0);
      playTone(1175, 1397, 0.11, 'sine', 0.22, 0.09);
      playNoise(0.14, 2200, 0.12);
    },

    playBarrier: function () {
      playTone(220, 440, 0.28, 'triangle', 0.16, 0);
    },

    playParked: function () {
      playTone(523.25, 523.25, 0.12, 'triangle', 0.24, 0);
      playTone(659.25, 659.25, 0.12, 'triangle', 0.24, 0.1);
      playTone(783.99, 783.99, 0.14, 'triangle', 0.26, 0.2);
      playTone(1046.5, 1046.5, 0.28, 'sine', 0.28, 0.3);
    },

    playCoin: function () {
      playTone(880, 987.77, 0.08, 'sine', 0.22, 0);
      playTone(1318.51, 1318.51, 0.18, 'triangle', 0.24, 0.07);
    },

    playCarCrash: function () {
      playNoise(0.28, 360, 0.55);
      playTone(145, 55, 0.24, 'sawtooth', 0.32, 0);
    },

    playPedestrianHit: function () {
      playNoise(0.18, 280, 0.45);
      playTone(340, 120, 0.22, 'square', 0.25, 0);
      playTone(210, 95, 0.28, 'sawtooth', 0.22, 0.06);
    },

    playHorn: function () {
      playTone(392, 392, 0.22, 'sawtooth', 0.18, 0);
      playTone(493.88, 493.88, 0.22, 'sawtooth', 0.16, 0);
    },

    playWarning: function () {
      playTone(620, 440, 0.14, 'square', 0.16, 0);
    },

    playPurchase: function () {
      playTone(660, 880, 0.08, 'triangle', 0.22, 0);
      playTone(1046.5, 1318.5, 0.16, 'sine', 0.24, 0.08);
    },

    playRamp: function () {
      playTone(180, 320, 0.22, 'sine', 0.16, 0);
      playTone(320, 220, 0.2, 'triangle', 0.12, 0.14);
    },

    playSoftBump: function () {
      playNoise(0.12, 260, 0.22);
      playTone(110, 65, 0.14, 'triangle', 0.18, 0);
    },

    playRepairTick: function () {
      playTone(920, 640, 0.055, 'triangle', 0.16, 0);
      playNoise(0.05, 2400, 0.12);
    },

    playRepairDone: function () {
      playTone(587.33, 587.33, 0.09, 'sine', 0.2, 0);
      playTone(880, 1046.5, 0.16, 'triangle', 0.22, 0.09);
    },

    startPoliceSiren: function () {
      var c = ensureContext();
      if (!c) return;
      this.stopPoliceSiren();

      sirenOsc = c.createOscillator();
      sirenOsc.type = 'sawtooth';
      sirenGain = c.createGain();
      sirenGain.gain.value = muted ? 0 : 0.16;

      var filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      filter.Q.value = 1.6;

      sirenOsc.connect(filter);
      filter.connect(sirenGain);
      sirenGain.connect(masterGain);

      sirenHigh = false;
      sirenOsc.frequency.setValueAtTime(660, c.currentTime);
      sirenOsc.start();

      sirenTimer = global.setInterval(function () {
        if (!ctx || !sirenOsc) return;
        sirenHigh = !sirenHigh;
        var targetFreq = sirenHigh ? 880 : 620;
        sirenOsc.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.04);
      }, 380);
    },

    stopPoliceSiren: function () {
      if (sirenTimer) {
        global.clearInterval(sirenTimer);
        sirenTimer = null;
      }
      if (sirenOsc) {
        try {
          sirenOsc.stop();
          sirenOsc.disconnect();
        } catch (e) {}
        sirenOsc = null;
      }
      if (sirenGain) {
        try {
          sirenGain.disconnect();
        } catch (e) {}
        sirenGain = null;
      }
    }
  };
})(window);
