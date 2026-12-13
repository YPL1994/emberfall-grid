// Mouse and keyboard input. Translates events into game.js actions only;
// all rules live in game.js/rules.js.

import { VIEW_W, VIEW_H, TILE, BOARD_X, BOARD_Y, COLS, ROWS } from './config.js';
import { clickTile, selectUnit, startAbility, waitUnit, undoMove, endTurn, chooseRelic, heroes } from './game.js';
import { BUTTONS, RELIC_CARDS, RESTART_BUTTON } from './render.js';
import { toggleMute } from './audio.js';

const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

export function bindInput(canvas, state, restart) {
  const toView = (event) => {
    const rect = canvas.getBoundingClientRect();
    return [
      (event.clientX - rect.left) * (VIEW_W / rect.width),
      (event.clientY - rect.top) * (VIEW_H / rect.height),
    ];
  };
  const toTile = (x, y) => {
    const tx = Math.floor((x - BOARD_X) / TILE);
    const ty = Math.floor((y - BOARD_Y) / TILE);
    return tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS ? { x: tx, y: ty } : null;
  };

  canvas.addEventListener('mousemove', (event) => {
    const [x, y] = toView(event);
    state.hover = toTile(x, y);
  });
  canvas.addEventListener('click', (event) => {
    const [x, y] = toView(event);
    if (state.phase === 'relic') {
      const i = RELIC_CARDS.findIndex((card) => inRect(x, y, card));
      if (i >= 0) chooseRelic(state, i);
      return;
    }
    if ((state.phase === 'victory' || state.phase === 'defeat') && inRect(x, y, RESTART_BUTTON)) { restart(); return; }
    if (inRect(x, y, BUTTONS.endTurn)) { endTurn(state); return; }
    if (inRect(x, y, BUTTONS.ability)) { startAbility(state); return; }
    if (inRect(x, y, BUTTONS.wait)) { waitUnit(state); return; }
    if (inRect(x, y, BUTTONS.undo)) { undoMove(state); return; }
    const tile = toTile(x, y);
    if (tile) clickTile(state, tile.x, tile.y);
  });

  window.addEventListener('keydown', (event) => {
    const keyName = event.key.toLowerCase();
    if (keyName === 'h') { state.showHelp = !state.showHelp; return; }
    if (keyName === 'm') { toggleMute(); return; }
    if (keyName === 'r' && (state.phase === 'victory' || state.phase === 'defeat')) { restart(); return; }
    if (state.phase === 'relic' && ['1', '2', '3'].includes(keyName)) { chooseRelic(state, Number(keyName) - 1); return; }
    if (state.phase !== 'player') return;
    if (keyName === 'tab') {
      event.preventDefault();
      const list = heroes(state);
      const i = list.findIndex((h) => h.id === state.selectedId);
      selectUnit(state, list[(i + 1) % list.length]);
    } else if (keyName === 'q') startAbility(state);
    else if (keyName === 'w') waitUnit(state);
    else if (keyName === 'u') undoMove(state);
    else if (keyName === ' ' || keyName === 'enter' && event.shiftKey) { event.preventDefault(); endTurn(state); }
    else if (keyName.startsWith('arrow')) {
      event.preventDefault();
      const cur = state.hover || { x: 0, y: 0 };
      const next = { ...cur };
      if (keyName === 'arrowleft') next.x = Math.max(0, cur.x - 1);
      if (keyName === 'arrowright') next.x = Math.min(COLS - 1, cur.x + 1);
      if (keyName === 'arrowup') next.y = Math.max(0, cur.y - 1);
      if (keyName === 'arrowdown') next.y = Math.min(ROWS - 1, cur.y + 1);
      state.hover = next;
    } else if (keyName === 'enter' && state.hover) {
      clickTile(state, state.hover.x, state.hover.y);
    }
  });
}
