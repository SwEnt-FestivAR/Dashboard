// End-of-project party: once the project is over (PROJECT_END), every visit opens with confetti in the colors of the
// team and a short message with the final numbers. It never blocks the page: clicks go through it, the first one
// closes it, and it leaves by itself. The 🎉 button of the top bar (hidden before the end) plays it again.

import { $, esc, fmtDate, fmtNum } from './core/utils.js';
import { D, P, PROJECT_END, isCompleted } from './core/store.js';
import { sound } from './core/sound.js';

const DURATION = 7000; // ms the party stays on screen, fade-out included (see .party in style.css)
const PIECES = 90; // confetti per cannon
const GRAVITY = 900; // px/s²
const DRAG = 0.9; // share of the speed lost per second, roughly

let stopParty = null; // closes the party on screen, if any

/** Confetti of one cannon at (x, y), shooting up and towards `side` (1 = right, -1 = left); speeds fit the screen height. */
function cannon(x, y, side, colors) {
  return Array.from({ length: PIECES }, () => {
    const angle = (50 + Math.random() * 35) * (Math.PI / 180);
    const speed = Math.sqrt(2 * GRAVITY * innerHeight) * (0.6 + Math.random() * 0.7);
    return {
      x, y, vx: side * Math.cos(angle) * speed, vy: -Math.sin(angle) * speed,
      size: 6 + Math.random() * 7, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 12,
      color: colors[Math.floor(Math.random() * colors.length)],
    };
  });
}

/** Moves a piece by dt seconds and draws it, flipping on itself like paper. */
function drawPiece(ctx, p, dt) {
  const slow = Math.exp(-DRAG * dt);
  p.vx *= slow;
  p.vy = p.vy * slow + GRAVITY * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.turn += p.spin * dt;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.turn);
  ctx.scale(1, Math.cos(p.turn * 2));
  ctx.fillStyle = p.color;
  ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size / 1.5);
  ctx.restore();
}

/** Shoots confetti from both bottom corners of the canvas, until it is removed from the page. */
function shootConfetti(canvas) {
  const ratio = devicePixelRatio || 1;
  canvas.width = innerWidth * ratio;
  canvas.height = innerHeight * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const colors = Object.values(D.people).filter((p) => !p.bot).map((p) => p.color);
  const pieces = [...cannon(0, innerHeight, 1, colors), ...cannon(innerWidth, innerHeight, -1, colors)];
  let last = performance.now();
  const frame = (now) => {
    if (!canvas.isConnected) return;
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000); // a slow frame must not make the pieces jump
    last = now;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of pieces) drawPiece(ctx, p, dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** HTML of the message: the end date and the final numbers of the project. */
function messageHtml() {
  const numbers = [
    [[...D.commits, ...D.merges].filter((c) => !P(c.a).bot).length, 'commits'],
    [D.prs.filter((p) => p.m).length, 'PRs merged'],
    [D.issues.filter(isCompleted).length, 'issues solved'],
    [D.units.length, 'screens'],
  ];
  return `<div class="party-card" role="status">
    <div class="party-icon">🎉</div>
    <h2>${esc(D.repo.split('/').pop())} is finished!</h2>
    <p class="muted">Project completed on ${fmtDate(PROJECT_END)}. Well done, team!</p>
    <div class="party-numbers">${numbers.map(([n, label]) => `<span><b>${fmtNum(n)}</b> ${label}</span>`).join('')}</div>
  </div>`;
}

/** Plays the party from the start. Visitors who prefer reduced motion only get the message. */
function playParty() {
  stopParty?.();
  const party = document.createElement('div');
  party.className = 'party';
  party.innerHTML = `<canvas></canvas>${messageHtml()}`;
  document.body.append(party);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) shootConfetti($('canvas', party));
  sound('reveal');

  const timer = setTimeout(() => stopParty(), DURATION);
  stopParty = () => {
    clearTimeout(timer);
    document.removeEventListener('pointerdown', stopParty);
    party.remove();
    stopParty = null;
  };
  document.addEventListener('pointerdown', stopParty);
}

/** Wires the replay `button` and plays the party, unless the project is still running or the link opened a Wrapped story. */
export function initParty(button) {
  if (!PROJECT_END) return;
  button.hidden = false;
  button.addEventListener('click', playParty);
  if (!$('dialog[open]')) playParty();
}
