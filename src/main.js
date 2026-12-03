import {
  PRESETS, createGame, adjacentMineCount, flagCount, remainingMines,
  revealCell, toggleFlag, elapsedTime, formatTime, emptyStatistics, recordResult,
  validateSavedGame, isValidBoard,
} from './game.js';
import './style.css';

const STORAGE = { game: 'minefield.game.v1', settings: 'minefield.settings.v1', stats: 'minefield.stats.v1' };
const themes = ['dark', 'light', 'classic', 'retro'];
const tips = [
  'A number tells you exactly how many mines touch that square.',
  'A corner square can touch at most three other squares.',
  'If a number has all its mines flagged, the other touching squares are safe.',
  'Start with a corner if you like a tidy, easy-to-scan opening.',
  'You can change the theme at any time without losing your board.',
];
const descriptions = {
  beginner: 'A gentle place to start. Find your rhythm and trust the numbers.',
  intermediate: 'A little more to think about. Slow down and follow the clues.',
  expert: 'A big field for practiced players. Every square matters.',
  custom: 'Your field, your rules. Choose a size that feels right.',
};

const $ = (selector) => document.querySelector(selector);
const board = $('#board');
let settings = readStorage(STORAGE.settings, { theme: 'dark', cellSize: 38, sound: false, flagMode: false });
let stats = { ...emptyStatistics(), ...readStorage(STORAGE.stats, {}) };
let game = readStorage(STORAGE.game, null);
if (!validateSavedGame(game)) game = createGame('beginner');
let selectedStatsLevel = ['beginner', 'intermediate', 'expert'].includes(game.difficulty) ? game.difficulty : 'beginner';
let focusedIndex = 0;
let installPrompt = null;
let toastTimeout;
let activeTip = 0;
let audioContext;

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch { return fallback; }
}

function saveGame() {
  game.elapsedSeconds = elapsedTime(game);
  try { localStorage.setItem(STORAGE.game, JSON.stringify(game)); } catch { showToast('Could not save this game on your device.'); }
}
function saveSettings() { try { localStorage.setItem(STORAGE.settings, JSON.stringify(settings)); } catch { showToast('Could not save your settings.'); } }
function saveStats() { try { localStorage.setItem(STORAGE.stats, JSON.stringify(stats)); } catch { showToast('Could not save statistics on this device.'); } }

function applyTheme(theme, persist = true) {
  if (!themes.includes(theme)) theme = 'dark';
  settings.theme = theme;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#f5f6f1' : theme === 'classic' ? '#c0c0c0' : theme === 'retro' ? '#07130c' : '#11140f';
  document.querySelectorAll('[data-theme-choice]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
  });
  if (persist) saveSettings();
}

function applyCellSize(size, persist = true) {
  const value = Math.min(46, Math.max(28, Number(size) || 38));
  settings.cellSize = value;
  document.documentElement.style.setProperty('--cell-size', `${value}px`);
  $('#cell-size').value = String(value);
  $('#cell-size-output').value = `${value} px`;
  $('#cell-size-output').textContent = `${value} px`;
  if (persist) saveSettings();
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function playSound(kind) {
  if (!settings.sound) return;
  try {
    audioContext ??= new AudioContext();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.connect(gain); gain.connect(audioContext.destination);
    const now = audioContext.currentTime;
    oscillator.frequency.value = kind === 'flag' ? 520 : kind === 'win' ? 740 : kind === 'loss' ? 180 : 410;
    oscillator.type = 'sine';
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (kind === 'win' ? 0.28 : 0.12));
    oscillator.start(now); oscillator.stop(now + (kind === 'win' ? 0.3 : 0.14));
  } catch { /* Audio is optional; gameplay never depends on it. */ }
}

function cellsToShow() {
  return board.querySelectorAll('.cell').length === game.rows * game.cols;
}

function renderBoard() {
  board.setAttribute('aria-rowcount', String(game.rows));
  board.setAttribute('aria-colcount', String(game.cols));
  board.style.setProperty('--columns', game.cols);
  board.classList.toggle('is-finished', game.status === 'won' || game.status === 'lost');
  const needsBuild = !cellsToShow();
  if (needsBuild) {
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < game.rows * game.cols; index += 1) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      cell.dataset.index = String(index);
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `Row ${Math.floor(index / game.cols) + 1}, column ${index % game.cols + 1}, covered`);
      fragment.append(cell);
    }
    board.replaceChildren(fragment);
  }
  for (let index = 0; index < game.rows * game.cols; index += 1) {
    const cell = board.children[index];
    const mine = Boolean(game.mines?.[index]);
    const revealed = game.revealed[index];
    const flagged = game.flags[index];
    const exploded = game.status === 'lost' && game.revealed[index] && mine;
    const wrongFlag = game.status === 'lost' && flagged && !mine;
    cell.className = 'cell';
    cell.replaceChildren();
    cell.disabled = game.status === 'won' || game.status === 'lost';
    cell.tabIndex = index === focusedIndex ? 0 : -1;
    if (revealed) {
      cell.classList.add('is-revealed');
      if (mine) {
        cell.classList.add(exploded ? 'is-exploded' : 'is-mine');
        cell.textContent = '✹';
      } else {
        const count = adjacentMineCount(game, index);
        if (count) { cell.classList.add(`number-${count}`); cell.textContent = String(count); }
      }
    } else if (wrongFlag) {
      cell.classList.add('is-wrong-flag'); cell.textContent = '×';
    } else if (flagged) {
      cell.classList.add('is-flagged');
      cell.textContent = '⚑';
    } else if (game.status === 'lost' && mine) {
      cell.classList.add('is-mine'); cell.textContent = '✹';
    }
    const row = Math.floor(index / game.cols) + 1;
    const col = index % game.cols + 1;
    let label = `Row ${row}, column ${col}, `;
    if (wrongFlag) label += 'incorrect flag';
    else if (revealed && mine) label += 'mine';
    else if (revealed) label += adjacentMineCount(game, index) ? `${adjacentMineCount(game, index)} neighboring mines` : 'empty, safe square';
    else if (flagged) label += 'flagged';
    else label += 'covered';
    cell.setAttribute('aria-label', label);
    cell.setAttribute('aria-selected', String(index === focusedIndex));
  }
}

function updateStatus() {
  const statusText = $('#status-text');
  const pill = $('#status-pill');
  pill.classList.remove('status-playing', 'status-won', 'status-lost');
  if (game.status === 'won') {
    statusText.textContent = 'Field cleared — lovely work'; pill.classList.add('status-won'); $('#face-icon').textContent = '😎';
  } else if (game.status === 'lost') {
    statusText.textContent = 'A mine was found — try again'; pill.classList.add('status-lost'); $('#face-icon').textContent = '☹';
  } else if (game.status === 'playing') {
    statusText.textContent = 'You’re in the field'; pill.classList.add('status-playing'); $('#face-icon').textContent = '☺';
  } else {
    statusText.textContent = 'Ready when you are'; $('#face-icon').textContent = '☺';
  }
  $('#mine-counter').textContent = formatCounter(remainingMines(game));
  $('#timer-counter').textContent = String(Math.min(999, elapsedTime(game))).padStart(3, '0');
  $('#mine-counter').setAttribute('aria-label', `${remainingMines(game)} mines remaining`);
  $('#timer-counter').setAttribute('aria-label', `${elapsedTime(game)} seconds elapsed`);
  $('#board-caption').innerHTML = `${game.rows} × ${game.cols} field <span>·</span> ${game.mineCount} mines`;
}

function formatCounter(value) {
  if (value < 0) return `-${String(Math.abs(value)).padStart(2, '0')}`;
  return String(Math.min(999, value)).padStart(3, '0');
}

function updateLevelInfo() {
  const preset = PRESETS[game.difficulty];
  $('#level-title').textContent = preset?.label ?? 'Custom';
  $('#level-description').textContent = descriptions[game.difficulty];
  $('#level-size').textContent = `${game.rows} × ${game.cols} squares`;
  $('#level-mine-count').textContent = `${game.mineCount} mines`;
  $('#level-icon').textContent = game.difficulty === 'expert' ? '▤' : game.difficulty === 'intermediate' ? '▦' : '▧';
  document.querySelectorAll('.level-button').forEach((button) => {
    const active = button.dataset.level === game.difficulty;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  $('#custom-form').hidden = game.difficulty !== 'custom';
  if (game.difficulty === 'custom') {
    $('#custom-rows').value = game.rows; $('#custom-cols').value = game.cols; $('#custom-mines').value = game.mineCount;
  }
}

function updateStats() {
  const value = stats[selectedStatsLevel] ?? { wins: 0, losses: 0, bestTime: null };
  const total = value.wins + value.losses;
  const percent = total ? Math.round(value.wins / total * 100) : null;
  $('#wins-stat').textContent = value.wins;
  $('#win-rate-stat').textContent = percent === null ? '—' : `${percent}%`;
  $('#best-stat').textContent = value.bestTime === null ? '—' : formatTime(value.bestTime);
  $('#progress-text').textContent = `${value.wins} / ${total}`;
  $('#progress-bar').style.width = `${percent ?? 0}%`;
  document.querySelectorAll('.stats-tab').forEach((tab) => {
    const active = tab.dataset.stats === selectedStatsLevel;
    tab.classList.toggle('is-active', active); tab.setAttribute('aria-pressed', String(active));
  });
}

function updateAllStats() {
  const entries = [
    ['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['expert', 'Expert'], ['custom', 'Custom'],
  ];
  $('#all-stats-table').innerHTML = `<div class="all-stats-row all-stats-head"><span>LEVEL</span><span>WINS</span><span>LOSSES</span><span>BEST</span></div>${entries.map(([key, label]) => {
    const item = stats[key] ?? { wins: 0, losses: 0, bestTime: null };
    return `<div class="all-stats-row"><strong>${label}</strong><span>${item.wins}</span><span>${item.losses}</span><span>${item.bestTime === null ? '—' : formatTime(item.bestTime)}</span></div>`;
  }).join('')}`;
}

function render() {
  renderBoard(); updateStatus(); updateLevelInfo(); updateStats(); saveGame();
}

function finishResultIfNeeded(previousStatus) {
  if ((game.status === 'won' || game.status === 'lost') && previousStatus !== game.status && !game.resultRecorded) {
    stats = recordResult(stats, game); game.resultRecorded = true; saveStats();
    selectedStatsLevel = ['beginner', 'intermediate', 'expert'].includes(game.difficulty) ? game.difficulty : 'beginner';
    playSound(game.status === 'won' ? 'win' : 'loss');
    showToast(game.status === 'won' ? `Field cleared in ${formatTime(game.elapsedSeconds)}!` : 'That one got away. A fresh field is ready.');
  }
}

function newGame(difficulty = game.difficulty, custom = {}) {
  try {
    game = createGame(difficulty, custom);
    focusedIndex = 0;
    selectedStatsLevel = ['beginner', 'intermediate', 'expert'].includes(difficulty) ? difficulty : selectedStatsLevel;
    render(); updateStats();
    board.querySelector('.cell')?.focus({ preventScroll: true });
  } catch (error) {
    $('#custom-hint').textContent = error.message;
    $('#custom-hint').classList.add('is-error');
  }
}

function restartCurrentGame() {
  const mines = game.mines ? [...game.mines] : null;
  game = createGame(game.difficulty, { rows: game.rows, cols: game.cols, mines: game.mineCount });
  game.mines = mines;
  focusedIndex = 0;
  render();
  board.querySelector('.cell')?.focus({ preventScroll: true });
}

function changeFlag(index) {
  if (toggleFlag(game, index)) { playSound('flag'); focusedIndex = index; render(); }
}

function changeReveal(index) {
  const previousStatus = game.status;
  const result = revealCell(game, index);
  if (!result.changed) return;
  focusedIndex = index;
  if (game.status === 'playing') playSound('reveal');
  finishResultIfNeeded(previousStatus);
  render();
}

function activateCell(index) {
  if (settings.flagMode) changeFlag(index); else changeReveal(index);
}

document.querySelectorAll('.level-button').forEach((button) => button.addEventListener('click', () => {
  if (button.dataset.level === 'custom') {
    $('#custom-form').hidden = false;
    document.querySelectorAll('.level-button').forEach((item) => { item.classList.toggle('is-active', item === button); item.setAttribute('aria-pressed', String(item === button)); });
    $('#custom-rows').focus();
    return;
  }
  newGame(button.dataset.level);
}));
$('#custom-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const custom = { rows: Number($('#custom-rows').value), cols: Number($('#custom-cols').value), mines: Number($('#custom-mines').value) };
  if (!isValidBoard(custom.rows, custom.cols, custom.mines)) {
    $('#custom-hint').textContent = 'Use 5–30 rows, 5–40 columns, and fewer mines than squares.';
    $('#custom-hint').classList.add('is-error'); return;
  }
  $('#custom-hint').classList.remove('is-error');
  newGame('custom', custom);
});
$('#new-game-button').addEventListener('click', () => newGame(game.difficulty, { rows: game.rows, cols: game.cols, mines: game.mineCount }));
$('#restart-button').addEventListener('click', restartCurrentGame);

board.addEventListener('click', (event) => {
  const cell = event.target.closest('.cell');
  if (cell) activateCell(Number(cell.dataset.index));
});
board.addEventListener('contextmenu', (event) => {
  const cell = event.target.closest('.cell');
  if (cell) { event.preventDefault(); changeFlag(Number(cell.dataset.index)); }
});
board.addEventListener('touchstart', (event) => {
  if (event.touches.length === 2) {
    event.preventDefault();
    const cell = document.elementFromPoint(event.touches[0].clientX, event.touches[0].clientY)?.closest('.cell');
    if (cell) changeFlag(Number(cell.dataset.index));
  }
}, { passive: false });
board.addEventListener('keydown', (event) => {
  const row = Math.floor(focusedIndex / game.cols); const col = focusedIndex % game.cols;
  let next = focusedIndex;
  if (event.key === 'ArrowUp') next = Math.max(0, row - 1) * game.cols + col;
  else if (event.key === 'ArrowDown') next = Math.min(game.rows - 1, row + 1) * game.cols + col;
  else if (event.key === 'ArrowLeft') next = row * game.cols + Math.max(0, col - 1);
  else if (event.key === 'ArrowRight') next = row * game.cols + Math.min(game.cols - 1, col + 1);
  else if (event.key.toLowerCase() === 'f') { event.preventDefault(); changeFlag(focusedIndex); return; }
  else if (event.key.toLowerCase() === 'r') { event.preventDefault(); newGame(game.difficulty, { rows: game.rows, cols: game.cols, mines: game.mineCount }); return; }
  else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activateCell(focusedIndex); return; }
  else return;
  event.preventDefault(); focusedIndex = next; renderBoard(); board.children[next]?.focus({ preventScroll: true });
});

$('#settings-button').addEventListener('click', () => $('#settings-dialog').showModal());
$('#footer-settings-button').addEventListener('click', () => $('#settings-dialog').showModal());
$('#help-button').addEventListener('click', () => $('#help-dialog').showModal());
$('#got-it-button').addEventListener('click', () => $('#help-dialog').close());
$('#all-stats-button').addEventListener('click', () => { updateAllStats(); $('#stats-dialog').showModal(); });
$('#reset-stats-button').addEventListener('click', () => {
  stats = emptyStatistics(); saveStats(); updateAllStats(); updateStats(); showToast('Statistics cleared.');
});
document.querySelectorAll('[data-theme-choice]').forEach((button) => button.addEventListener('click', () => applyTheme(button.dataset.themeChoice)));
$('#cell-size').addEventListener('input', (event) => applyCellSize(event.target.value));
$('#sound-toggle').addEventListener('change', (event) => { settings.sound = event.target.checked; saveSettings(); if (settings.sound) playSound('reveal'); });
$('#flag-mode-toggle').addEventListener('click', () => {
  settings.flagMode = !settings.flagMode;
  $('#flag-mode-toggle').setAttribute('aria-pressed', String(settings.flagMode));
  $('#flag-mode-toggle').textContent = settings.flagMode ? 'Flag' : 'Reveal';
  $('#control-hint-text').innerHTML = settings.flagMode ? 'Flagging mode is on <span>·</span> tap a square to flag' : 'Click to reveal <span>·</span> right-click to flag <span>·</span> arrow keys to move';
  saveSettings();
});
document.querySelectorAll('.stats-tab').forEach((button) => button.addEventListener('click', () => { selectedStatsLevel = button.dataset.stats; updateStats(); }));
$('#tip-button').addEventListener('click', () => { activeTip = (activeTip + 1) % tips.length; $('#tip-text').textContent = tips[activeTip]; });
$('#difficulty-details-button').addEventListener('click', () => {
  const text = game.difficulty === 'custom' ? 'Custom fields can be 5–30 rows by 5–40 columns, with at least one safe square.' : `${PRESETS[game.difficulty].label}: ${game.rows} rows, ${game.cols} columns, and ${game.mineCount} mines.`;
  showToast(text);
});
$('#share-button').addEventListener('click', async () => {
  if (game.status !== 'won' && game.status !== 'lost') { showToast('Finish this field to share your result.'); return; }
  const result = game.status === 'won' ? `I cleared ${game.difficulty} Minefield in ${formatTime(game.elapsedSeconds)}!` : `I tried a ${game.difficulty} Minefield. Next one is mine!`;
  try {
    if (navigator.share) await navigator.share({ title: 'Minefield', text: result });
    else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(result); showToast('Result copied to clipboard.'); }
    else showToast(result);
  } catch (error) { if (error.name !== 'AbortError') showToast('Could not share right now.'); }
});

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault(); installPrompt = event; $('#install-button').hidden = false;
});
$('#install-button').addEventListener('click', async () => {
  if (!installPrompt) { showToast('Use your browser menu and choose “Add to Home Screen” or “Install app”.'); return; }
  installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('#install-button').hidden = true;
});

document.querySelectorAll('dialog').forEach((dialog) => dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
}));
window.addEventListener('beforeunload', saveGame);
setInterval(() => {
  if (game.status === 'playing') { $('#timer-counter').textContent = String(Math.min(999, elapsedTime(game))).padStart(3, '0'); saveGame(); }
}, 1000);

applyTheme(settings.theme, false);
applyCellSize(settings.cellSize, false);
$('#sound-toggle').checked = settings.sound;
$('#flag-mode-toggle').setAttribute('aria-pressed', String(settings.flagMode));
$('#flag-mode-toggle').textContent = settings.flagMode ? 'Flag' : 'Reveal';
if (settings.flagMode) $('#control-hint-text').innerHTML = 'Flagging mode is on <span>·</span> tap a square to flag';
render();
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/service-worker.js').catch(() => showToast('Offline setup could not start.'));
