// audio.js — procedural WebAudio sound, no audio files at all. A soft
// thruster hum, a scan ping, a discovery chime, a landing thud and a warning
// buzz, all synthesized from oscillators. Starts on first user gesture.
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    thrustOsc: null,
    thrustGain: null,
  };

  function ensure() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return true;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.35;
      audio.master.connect(audio.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || audio.muted) return;
    const t = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    uiClick() {
      tone(660, 0.08, 'sine', 0.12);
    },
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.35;
      return audio.muted;
    },
    get muted() {
      return audio.muted;
    },
    thrust(on) {
      if (!ensure() || audio.muted) {
        this.thrustStop();
        return;
      }
      if (on && !audio.thrustOsc) {
        const osc = audio.ctx.createOscillator();
        const gain = audio.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 52;
        gain.gain.value = 0.05;
        const filter = audio.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 320;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audio.master);
        osc.start();
        audio.thrustOsc = osc;
        audio.thrustGain = gain;
      } else if (!on && audio.thrustOsc) {
        this.thrustStop();
      }
    },
    thrustStop() {
      if (audio.thrustOsc) {
        try { audio.thrustOsc.stop(); } catch { /* already stopped */ }
        audio.thrustOsc = null;
        audio.thrustGain = null;
      }
    },
    scan() {
      tone(880, 0.5, 'sine', 0.16, 1320);
      setTimeout(() => tone(1320, 0.35, 'sine', 0.1, 1760), 90);
    },
    discovery() {
      tone(523, 0.3, 'triangle', 0.2);
      setTimeout(() => tone(659, 0.3, 'triangle', 0.2), 110);
      setTimeout(() => tone(784, 0.5, 'triangle', 0.22), 220);
    },
    artifact() {
      tone(392, 0.4, 'triangle', 0.2, 784);
      setTimeout(() => tone(587, 0.4, 'triangle', 0.18, 1174), 140);
      setTimeout(() => tone(880, 0.7, 'sine', 0.2), 280);
    },
    land() {
      tone(120, 0.25, 'sine', 0.3, 60);
    },
    warn() {
      tone(220, 0.22, 'square', 0.1, 165);
    },
    dock() {
      tone(440, 0.25, 'sine', 0.16);
      setTimeout(() => tone(554, 0.3, 'sine', 0.16), 130);
      setTimeout(() => tone(659, 0.4, 'sine', 0.16), 260);
    },
    complete() {
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => tone(f, 0.55, 'triangle', 0.2), i * 150);
      });
    },
  };
}
