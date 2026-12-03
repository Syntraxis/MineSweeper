import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, revealCell, toggleFlag, remainingMines, adjacentMineCount,
  validateSavedGame, emptyStatistics, recordResult, isValidBoard,
} from '../src/game.js';

test('mine generation creates the requested count and protects the first square', () => {
  const game = createGame('beginner');
  revealCell(game, 40, () => 0.42);
  assert.equal(game.mines.filter(Boolean).length, 10);
  assert.equal(game.mines[40], false);
  assert.equal(game.status, 'playing');
});

test('flags update the remaining mine count and revealed cells cannot be flagged', () => {
  const game = createGame('beginner');
  assert.equal(remainingMines(game), 10);
  assert.equal(toggleFlag(game, 0), true);
  assert.equal(remainingMines(game), 9);
  revealCell(game, 40, () => 0.42);
  const revealed = game.revealed.findIndex(Boolean);
  assert.equal(toggleFlag(game, revealed), false);
});

test('clearing all safe cells wins and hitting a mine loses', () => {
  const winning = createGame('custom', { rows: 5, cols: 5, mines: 1 });
  revealCell(winning, 0, () => 0);
  const mine = winning.mines.findIndex(Boolean);
  for (let index = 0; index < 25 && winning.status !== 'won'; index += 1) {
    if (index !== mine) revealCell(winning, index);
  }
  assert.equal(winning.status, 'won');

  const losing = createGame('custom', { rows: 5, cols: 5, mines: 1 });
  revealCell(losing, 0, () => 0.99);
  const losingMine = losing.mines.findIndex(Boolean);
  revealCell(losing, losingMine);
  assert.equal(losing.status, 'lost');
  assert.equal(losing.revealed[losingMine], true);
});

test('zero cells cascade and a serialized game remains restorable', () => {
  const game = createGame('custom', { rows: 5, cols: 5, mines: 1 });
  revealCell(game, 12, () => 0.99);
  assert.ok(game.revealed.filter(Boolean).length > 1);
  const restored = JSON.parse(JSON.stringify(game));
  assert.equal(validateSavedGame(restored), true);
  assert.deepEqual(restored.revealed, game.revealed);
  assert.deepEqual(restored.mines, game.mines);
  assert.equal(adjacentMineCount(game, 12) >= 0, true);
});

test('statistics only reward wins and track the best time', () => {
  const stats = emptyStatistics();
  const firstWin = createGame('beginner'); firstWin.status = 'won'; firstWin.elapsedSeconds = 58;
  const next = recordResult(stats, firstWin);
  const fasterWin = createGame('beginner'); fasterWin.status = 'won'; fasterWin.elapsedSeconds = 41;
  const afterFaster = recordResult(next, fasterWin);
  assert.equal(afterFaster.beginner.wins, 2);
  assert.equal(afterFaster.beginner.bestTime, 41);
  assert.equal(stats.beginner.wins, 0);
});

test('custom boards reject invalid dimensions and mine counts', () => {
  assert.equal(isValidBoard(5, 5, 24), true);
  assert.equal(isValidBoard(4, 5, 1), false);
  assert.equal(isValidBoard(5, 5, 25), false);
  assert.throws(() => createGame('custom', { rows: 5, cols: 5, mines: 25 }), RangeError);
});
