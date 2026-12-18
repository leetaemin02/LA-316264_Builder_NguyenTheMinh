import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { LevelDefinition, LevelManifestEntry } from '../src/core/types.ts';
import { createInitialState, validateLevelDefinition } from '../src/core/engine.ts';
import { estimateRandomWinRate, solveLevel } from '../src/core/solver.ts';

const levelsDir = resolve(process.cwd(), 'public', 'levels');
const manifestPath = join(levelsDir, 'index.json');
const manifest: LevelManifestEntry[] = JSON.parse(readFileSync(manifestPath, 'utf-8'));

console.log('=== Car Match Level Verification Tool ===\n');

let allPassed = true;

for (const entry of manifest) {
  const filePath = join(levelsDir, entry.file);
  const level: LevelDefinition = JSON.parse(readFileSync(filePath, 'utf-8'));

  const validation = validateLevelDefinition(level);
  const state = validation.valid ? createInitialState(level) : null;
  const solve = state ? solveLevel(state, 80000) : null;
  const randomWinRate = state ? estimateRandomWinRate(state, 300) : 0;

  const statusTag = validation.valid && solve?.solvable ? 'PASS' : 'FAIL';
  if (statusTag === 'FAIL') allPassed = false;

  const colorsSummary = Object.entries(validation.colorCounts)
    .map(([c, n]) => `${c}:${n}`)
    .join(', ');

  console.log(`[${statusTag}] ${level.id} — ${level.name}`);
  console.log(
    `       Grid: ${level.rows}x${level.cols} | Total cars: ${validation.totalCars} | Colors (${Object.keys(validation.colorCounts).length}): ${colorsSummary}`,
  );
  console.log(
    `       Mechanics: walls=${level.walls.length}, tunnels=${level.tunnels?.length ?? 0}, crates=${level.crates?.length ?? 0}`,
  );

  if (!validation.valid) {
    for (const err of validation.errors) {
      console.log(`       ERROR: ${err}`);
    }
  } else if (!solve || !solve.solvable) {
    console.log(
      `       ERROR: Unsolvable! (explored ${solve?.statesExplored ?? 0} states in ${(solve?.durationMs ?? 0).toFixed(1)}ms, hitLimit=${solve?.hitLimit ?? false})`,
    );
  } else {
    console.log(
      `       Solver: SOLVABLE in ${solve.minMoves} moves (explored ${solve.statesExplored} states in ${solve.durationMs.toFixed(1)}ms)`,
    );
    console.log(
      `       Difficulty (Random Playout Win Rate, n=300): ${(randomWinRate * 100).toFixed(1)}%`,
    );
  }
  console.log('');
}

if (!allPassed) {
  console.error('One or more levels failed verification.');
  process.exit(1);
}

console.log('All levels passed structural validation and solvability checks!');
