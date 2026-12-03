export const PRESETS = {
  beginner: { rows: 9, cols: 9, mines: 10, label: 'Beginner' },
  intermediate: { rows: 16, cols: 16, mines: 40, label: 'Intermediate' },
  expert: { rows: 16, cols: 30, mines: 99, label: 'Expert' },
};

export function createGame(difficulty = 'beginner', custom = {}) {
  const preset = difficulty === 'custom'
    ? { rows: Number(custom.rows), cols: Number(custom.cols), mines: Number(custom.mines) }
    : PRESETS[difficulty];
  if (!preset || !isValidBoard(preset.rows, preset.cols, preset.mines)) {
    throw new RangeError('Choose 5–30 rows, 5–40 columns, and fewer mines than squares.');
  }
  const { rows, cols, mines: mineCount } = preset;
  return {
    difficulty, rows, cols, mineCount, mines: null,
    revealed: Array(rows * cols).fill(false), flags: Array(rows * cols).fill(false),
    status: 'ready', elapsedSeconds: 0, startedAt: null, resultRecorded: false,
  };
}

export function isValidBoard(rows, cols, mines) {
  return Number.isInteger(rows) && Number.isInteger(cols) && Number.isInteger(mines)
    && rows >= 5 && rows <= 30 && cols >= 5 && cols <= 40
    && mines >= 1 && mines < rows * cols;
}

export function neighbors(index, rows, cols) {
  const row = Math.floor(index / cols);
  const col = index % cols;
  const result = [];
  for (let y = Math.max(0, row - 1); y <= Math.min(rows - 1, row + 1); y += 1) {
    for (let x = Math.max(0, col - 1); x <= Math.min(cols - 1, col + 1); x += 1) {
      const next = y * cols + x;
      if (next !== index) result.push(next);
    }
  }
  return result;
}

function placeMines(game, safeIndex, random = Math.random) {
  const candidates = [];
  for (let i = 0; i < game.rows * game.cols; i += 1) {
    if (i !== safeIndex) candidates.push(i);
  }
  // Fisher–Yates picks unique positions and guarantees the requested mine count.
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const mines = Array(game.rows * game.cols).fill(false);
  for (const index of candidates.slice(0, game.mineCount)) mines[index] = true;
  if (mines[safeIndex]) throw new Error('Mine generation failed.');
  return mines;
}

export function adjacentMineCount(game, index) {
  if (!game.mines) return 0;
  return neighbors(index, game.rows, game.cols).reduce((count, next) => count + Number(game.mines[next]), 0);
}

export function flagCount(game) {
  return game.flags.reduce((count, flagged) => count + Number(flagged), 0);
}

export function remainingMines(game) {
  return game.mineCount - flagCount(game);
}

export function revealCell(game, index, random = Math.random) {
  if (!Number.isInteger(index) || index < 0 || index >= game.rows * game.cols
    || game.status === 'won' || game.status === 'lost' || game.flags[index] || game.revealed[index]) return { game, changed: false, exploded: false };

  if (!game.mines) {
    game.mines = placeMines(game, index, random);
  }
  if (game.status === 'ready') {
    game.status = 'playing';
    game.startedAt = Date.now() - game.elapsedSeconds * 1000;
  }
  if (game.mines[index]) {
    game.revealed[index] = true;
    game.status = 'lost';
    game.elapsedSeconds = elapsedTime(game);
    game.startedAt = null;
    return { game, changed: true, exploded: true };
  }

  const queue = [index];
  const visited = new Set();
  while (queue.length) {
    const current = queue.pop();
    if (visited.has(current) || game.flags[current] || game.revealed[current] || game.mines[current]) continue;
    visited.add(current);
    game.revealed[current] = true;
    if (adjacentMineCount(game, current) === 0) {
      for (const next of neighbors(current, game.rows, game.cols)) {
        if (!game.revealed[next] && !game.flags[next] && !game.mines[next]) queue.push(next);
      }
    }
  }

  const safeCells = game.rows * game.cols - game.mineCount;
  if (game.revealed.reduce((count, revealed) => count + Number(revealed), 0) === safeCells) {
    game.status = 'won';
    game.elapsedSeconds = elapsedTime(game);
    game.startedAt = null;
  }
  return { game, changed: true, exploded: false };
}

export function toggleFlag(game, index) {
  if (!Number.isInteger(index) || index < 0 || index >= game.rows * game.cols
    || game.status === 'won' || game.status === 'lost' || game.revealed[index]) return false;
  game.flags[index] = !game.flags[index];
  return true;
}

export function elapsedTime(game, now = Date.now()) {
  if (!game.startedAt) return game.elapsedSeconds;
  return Math.max(game.elapsedSeconds, Math.floor((now - game.startedAt) / 1000));
}

export function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
}

export function emptyStatistics() {
  return Object.fromEntries(['beginner', 'intermediate', 'expert', 'custom'].map((level) => [level, { wins: 0, losses: 0, bestTime: null }]));
}

export function recordResult(stats, game) {
  const next = structuredClone(stats);
  const entry = next[game.difficulty] ?? { wins: 0, losses: 0, bestTime: null };
  if (game.status === 'won') {
    entry.wins += 1;
    entry.bestTime = entry.bestTime === null ? game.elapsedSeconds : Math.min(entry.bestTime, game.elapsedSeconds);
  } else if (game.status === 'lost') entry.losses += 1;
  next[game.difficulty] = entry;
  return next;
}

export function validateSavedGame(game) {
  if (!game || !['beginner', 'intermediate', 'expert', 'custom'].includes(game.difficulty)
    || !isValidBoard(game.rows, game.cols, game.mineCount)
    || !['ready', 'playing', 'won', 'lost'].includes(game.status)) return false;
  const length = game.rows * game.cols;
  return Array.isArray(game.revealed) && game.revealed.length === length
    && Array.isArray(game.flags) && game.flags.length === length
    && (game.mines === null || (Array.isArray(game.mines) && game.mines.length === length
      && game.mines.filter(Boolean).length === game.mineCount));
}
