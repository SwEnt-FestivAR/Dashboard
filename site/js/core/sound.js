// Sound effects of the whole site, synthesized with the Web Audio API: no audio file to download, no library.
// Every click on a button, link or control plays a short sound (a different one for the nav tabs, toggles and badge
// cards); modules play the others by name with sound() (the search palette, the Wrapped stories). The 🔊 button of
// the top bar mutes everything, and the choice is saved per browser. An element with data-sound="<name>" plays that
// sound when clicked instead of the default one ("none" = silent, for controls whose action plays its own).

const MASTER_GAIN = 0.35;
// C major pentatonic, two octaves: the notes of the Wrapped slides, so a story plays a little melody.
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

const state = {
  ctx: null, // the AudioContext, created on the first sound (browsers only allow it after a user gesture)
  muted: false, // set by the 🔊 button, saved in localStorage
};

/**
 * One synthesized note: `freq` Hz (gliding to `to` if given), `dur` seconds, starting `at` seconds from now, with a
 * quick attack and an exponential fade so it never clicks.
 */
function tone({ freq, to = freq, dur = 0.08, at = 0, type = 'sine', gain = 0.5 }) {
  const ctx = state.ctx;
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + dur);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain * MASTER_GAIN, start + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

/** Several notes one after the other, `gap` seconds apart. */
const arpeggio = (freqs, gap, note) => freqs.forEach((freq, i) => tone({ ...note, freq, at: i * gap }));

// The sounds by name; `step` is the slide number for "slide".
const SOUNDS = {
  click: () => tone({ freq: 880, to: 660, dur: 0.05, gain: 0.35 }),
  tab: () => tone({ freq: 520, to: 780, dur: 0.09, type: 'triangle', gain: 0.45 }),
  toggle: () => tone({ freq: 1250, dur: 0.035, type: 'square', gain: 0.12 }),
  flip: () => tone({ freq: 300, to: 950, dur: 0.14, type: 'triangle', gain: 0.4 }),
  open: () => arpeggio([523.25, 659.25, 783.99], 0.06, { dur: 0.18, gain: 0.35 }),
  close: () => arpeggio([783.99, 523.25], 0.07, { dur: 0.16, gain: 0.3 }),
  slide: (step) => {
    const freq = SCALE[step % SCALE.length];
    tone({ freq, dur: 0.3, gain: 0.35 });
    tone({ freq: freq * 2, dur: 0.18, type: 'triangle', gain: 0.1 });
  },
  back: () => tone({ freq: 440, to: 330, dur: 0.14, type: 'triangle', gain: 0.35 }),
  count: () => tone({ freq: 220, to: 1100, dur: 0.9, type: 'triangle', gain: 0.12 }),
  reveal: () => arpeggio([523.25, 659.25, 783.99, 1046.5, 1318.51], 0.09, { dur: 0.4, type: 'triangle', gain: 0.35 }),
  finale: () => [523.25, 659.25, 783.99, 1046.5].forEach((freq) => tone({ freq, dur: 1.2, gain: 0.18 })),
};

/**
 * Plays a sound by name (see SOUNDS), unless muted, without Web Audio, or before the visitor's first click or key
 * (browsers refuse to start audio until then, e.g. when a story is opened straight from its link).
 */
export function sound(name, step = 0) {
  if (state.muted || !SOUNDS[name] || !window.AudioContext) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  state.ctx ??= new AudioContext();
  if (state.ctx.state === 'suspended') state.ctx.resume();
  SOUNDS[name](step);
}

/** Name of the sound of a click on `target`, or null when nothing clickable was hit. */
function clickSound(target) {
  const el = target.closest('[data-sound], #tabs a, .badge.flip, input[type=checkbox], input[type=radio], button, a, summary, select');
  if (!el) return null;
  if (el.dataset.sound) return el.dataset.sound;
  if (el.matches('#tabs a')) return 'tab';
  if (el.matches('.badge.flip')) return 'flip';
  if (el.matches('input')) return 'toggle';
  return 'click';
}

/** Shows the mute state on the button. */
function showMuted(button) {
  button.textContent = state.muted ? '🔇' : '🔊';
  button.title = state.muted ? 'Sounds off' : 'Sounds on';
}

/** Plays a sound on every click of the page, and wires the mute `button` (saved in localStorage). */
export function initSounds(button) {
  try {
    state.muted = localStorage.getItem('sound') === 'off';
  } catch { /* storage blocked: sounds stay on */ }
  showMuted(button);
  button.addEventListener('click', () => {
    state.muted = !state.muted;
    try { localStorage.setItem('sound', state.muted ? 'off' : 'on'); } catch { /* not persisted */ }
    showMuted(button);
  });
  document.addEventListener('click', (e) => {
    const name = clickSound(e.target);
    if (name && name !== 'none') sound(name);
  }, true);
}
