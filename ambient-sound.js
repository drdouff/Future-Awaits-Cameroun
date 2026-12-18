/* =========================================================
   FUTURE AWAITS CAMEROON (FAC) — ambient-sound.js
   Ambiance sonore évoquant la mangrove (eau, vent, insectes),
   entièrement synthétisée via Web Audio — aucun fichier requis.
   ========================================================= */

(function () {
  var STORAGE_KEY = 'fac-ambient-sound';

  var toggleBtn = null;
  var audioCtx = null;
  var masterGain = null;
  var chirpTimer = null;
  var isPlaying = false;
  var userDisabled = false;

  function createNoiseBuffer(ctx, seconds) {
    var bufferSize = Math.floor(ctx.sampleRate * seconds);
    var buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var last = 0;
    for (var i = 0; i < bufferSize; i++) {
      var white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  function buildGraph(ctx) {
    masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    var noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 6);
    noise.loop = true;

    var bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 420;
    bandpass.Q.value = 0.7;

    var lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 900;

    var waterGain = ctx.createGain();
    waterGain.gain.value = 0.5;

    noise.connect(bandpass);
    bandpass.connect(lowpass);
    lowpass.connect(waterGain);
    waterGain.connect(masterGain);

    // LFO lent : fait "respirer" le filtre comme un clapotis d'eau entre les palétuviers
    var lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    var lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(bandpass.frequency);

    noise.start();
    lfo.start();

    scheduleChirp(ctx);
  }

  function playChirp(ctx) {
    if (!isPlaying) return;

    var now = ctx.currentTime;
    var isCricket = Math.random() < 0.45;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    var panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

    osc.type = isCricket ? 'square' : 'sine';
    gain.gain.value = 0;

    osc.connect(gain);
    if (panner) {
      panner.pan.value = Math.random() * 1.6 - 0.8;
      gain.connect(panner);
      panner.connect(masterGain);
    } else {
      gain.connect(masterGain);
    }

    if (isCricket) {
      var base = 2600 + Math.random() * 600;
      osc.frequency.setValueAtTime(base, now);
      gain.gain.setValueAtTime(0, now);
      for (var i = 0; i < 4; i++) {
        var t = now + i * 0.09;
        gain.gain.linearRampToValueAtTime(0.025, t + 0.02);
        gain.gain.linearRampToValueAtTime(0, t + 0.07);
      }
      osc.start(now);
      osc.stop(now + 0.4);
    } else {
      var start = 2000 + Math.random() * 500;
      osc.frequency.setValueAtTime(start, now);
      osc.frequency.exponentialRampToValueAtTime(start * 0.6, now + 0.28);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.035, now + 0.05);
      gain.gain.linearRampToValueAtTime(0, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.35);
    }

    osc.onended = function () {
      osc.disconnect();
      gain.disconnect();
      if (panner) panner.disconnect();
    };
  }

  function scheduleChirp(ctx) {
    var delay = 2800 + Math.random() * 6500;
    chirpTimer = setTimeout(function () {
      playChirp(ctx);
      scheduleChirp(ctx);
    }, delay);
  }

  function fadeTo(value, duration) {
    if (!audioCtx || !masterGain) return;
    var now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(value, now + duration);
  }

  function updateButton() {
    if (!toggleBtn) return;
    toggleBtn.classList.toggle('is-muted', !isPlaying);
    toggleBtn.setAttribute('aria-pressed', String(isPlaying));

    var key = isPlaying ? 'sound.on' : 'sound.off';
    toggleBtn.setAttribute('data-i18n-aria-label', key);

    var lang = document.documentElement.getAttribute('lang') || 'fr';
    var entry = window.FAC_I18N && window.FAC_I18N[key];
    var label = entry ? (entry[lang] || entry.fr) :
      (isPlaying ? "Couper le son d'ambiance" : "Activer le son d'ambiance");

    toggleBtn.setAttribute('aria-label', label);
    toggleBtn.setAttribute('title', label);
  }

  function markRunning() {
    if (isPlaying) return;
    isPlaying = true;
    fadeTo(0.14, 2.2);
    updateButton();
  }

  function startAmbience() {
    if (userDisabled || isPlaying) return;
    if (!audioCtx) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
      buildGraph(audioCtx);
    }

    if (audioCtx.state === 'running') {
      markRunning();
      return;
    }

    // resume() is safe to call again on every later gesture: if an earlier
    // call never settles (blocked autoplay, a gesture the browser didn't
    // grant activation for, …), nothing here should keep the next real
    // click/tap from trying again — markRunning() above makes the eventual
    // settling of any of these calls a no-op once we're already playing.
    audioCtx.resume().then(function () {
      if (audioCtx.state === 'running' && !userDisabled) markRunning();
    }).catch(function () { /* a later gesture will retry */ });
  }

  function stopAmbience() {
    isPlaying = false;
    fadeTo(0, 1.2);
    updateButton();
  }

  function handleFirstGesture(e) {
    if (toggleBtn && e.target && toggleBtn.contains(e.target)) return;
    if (userDisabled || isPlaying) return;
    startAmbience();
  }

  document.addEventListener('DOMContentLoaded', function () {
    toggleBtn = document.getElementById('sound-toggle');

    try {
      userDisabled = window.localStorage.getItem(STORAGE_KEY) === 'off';
    } catch (e) { /* stockage indisponible */ }

    if (toggleBtn) {
      updateButton();

      toggleBtn.addEventListener('click', function () {
        if (isPlaying) {
          userDisabled = true;
          try { window.localStorage.setItem(STORAGE_KEY, 'off'); } catch (e) { /* stockage indisponible */ }
          stopAmbience();
        } else {
          userDisabled = false;
          try { window.localStorage.setItem(STORAGE_KEY, 'on'); } catch (e) { /* stockage indisponible */ }
          startAmbience();
        }
      });
    }

    // click & touchend are true "activation triggering" events on every major
    // browser (unlike pointerdown/touchstart, which some skip on touch), and the
    // listeners stay attached — not {once:true} — so a blocked first attempt
    // (resume() still pending) gets retried on the visitor's next gesture.
    ['click', 'touchend', 'keydown'].forEach(function (evt) {
      document.addEventListener(evt, handleFirstGesture, { passive: true });
    });
  });
})();
