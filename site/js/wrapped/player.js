// Wrapped tab, the story player: shows slides one at a time in a <dialog>, like the stories of social apps.
// One progress bar per slide on top; a slide moves on by itself after SLIDE_MS (its bar fills through a CSS
// animation, paused while the pointer is held down). Click or tap the left third (or ←) to go back, the rest
// (or → / Space) to go on; Escape or × closes it. Numbers marked data-count count up when their slide shows.

import { fmtNum } from '../core/utils.js';

const SLIDE_MS = 7000;
const COUNT_MS = 900;
const HOLD_MS = 250; // a press longer than this only pauses: releasing it does not change the slide
const TONES = 6; // background tones of the slides (.wr-tone-0 … 5 in style.css), taken in turn

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts the [data-count] numbers inside `box` up from 0 to their value (at once with reduced motion). */
function countUp(box) {
  const numbers = [...box.querySelectorAll('[data-count]')];
  if (reducedMotion() || !numbers.length) return;
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / COUNT_MS);
    const eased = 1 - (1 - k) ** 3;
    for (const el of numbers) el.textContent = fmtNum(Math.round(Number(el.dataset.count) * eased));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * Drives the story <dialog>, which holds .story-bars, .story-slide and a .story-close button. Returns
 * { open(slides, color), close() }; `onClose` is called whenever the dialog closes, whatever closed it.
 */
export function storyPlayer(dialog, onClose) {
  const bars = dialog.querySelector('.story-bars');
  const slide = dialog.querySelector('.story-slide');
  const state = { slides: [], i: 0, pressedAt: 0 };

  const show = (i) => {
    state.i = Math.max(0, Math.min(state.slides.length - 1, i));
    bars.innerHTML = state.slides.map((_, k) => `<i class="${k < state.i ? 'done' : k === state.i ? 'on' : ''}"><b></b></i>`).join('');
    bars.style.setProperty('--slide-ms', `${SLIDE_MS}ms`);
    slide.className = `story-slide wr-tone-${state.i % TONES}`;
    slide.innerHTML = state.slides[state.i];
    countUp(slide);
  };

  bars.addEventListener('animationend', () => {
    if (state.i < state.slides.length - 1) show(state.i + 1);
  });
  dialog.addEventListener('pointerdown', () => {
    state.pressedAt = performance.now();
    dialog.classList.add('paused');
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) dialog.addEventListener(type, () => dialog.classList.remove('paused'));
  dialog.addEventListener('click', (e) => {
    if (e.target.closest('.story-close')) return dialog.close();
    if (e.target.closest('a') || performance.now() - state.pressedAt > HOLD_MS) return;
    const box = dialog.getBoundingClientRect();
    show(state.i + (e.clientX - box.left < box.width / 3 ? -1 : 1));
  });
  dialog.addEventListener('keydown', (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1, ' ': 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    show(state.i + move);
  });
  dialog.addEventListener('close', onClose);

  return {
    open(slides, color) {
      state.slides = slides;
      dialog.style.setProperty('--c', color);
      show(0);
      if (!dialog.open) dialog.showModal();
    },
    close() {
      if (dialog.open) dialog.close();
    },
  };
}
