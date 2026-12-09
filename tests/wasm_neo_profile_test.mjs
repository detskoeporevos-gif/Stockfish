// The summary's radar and the phases of a game: the axes, the scores and
// the divisions a game goes through.
import assert from 'node:assert/strict';
import { parseGame, chessAt } from '../wasm/analysis.mjs';
import {
  PROFILE_AXES, RU_AXIS_LABELS, EN_AXIS_LABELS, dividePhases, phaseOf, phaseBreakdown, playerProfile,
} from '../wasm/neo-profile.mjs';

const OPERATOR = '1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7#';

const game = parseGame(OPERATOR);
const fens = [];
for (let i = 0; i <= game.moves.length; i++) fens.push(chessAt(game, i).fen());

// The divisions follow Lichess's own: the middlegame starts once the pieces
// are traded or developed, the endgame once six pieces or fewer are left.
const division = dividePhases(fens);
assert.ok(division.middle > 0, 'the middlegame does not start at the first move');
assert.ok(division.middle < fens.length / 2, 'the middlegame starts in the first half');
assert.equal(division.end, -1, 'this game ends in the middlegame, before an endgame');
assert.equal(phaseOf(division, 0), 'opening');
assert.equal(phaseOf(division, division.middle), 'strategy');
assert.equal(phaseOf(division, fens.length - 1), 'strategy');

// A game that is played out to few pieces has an endgame, and it comes
// after the middlegame.
const ENDGAME = '1. g4 d5 2. f3 Bxg4 3. fxg4 d4 4. Na3 Nd7 5. b3 Ne5 6. Nb5 Nxg4 7. e3 Nf2 8. Kxf2 b6 9. e4 Qc8 10. Nxc7+ Qxc7 11. b4 d3 12. Bxd3 O-O-O 13. Ba6+ Kd7 14. Qh5 Qxc2 15. Qxh7 Qxd2+ 16. Bxd2 Rxh7 17. Bc8+ Rxc8 18. Bg5 Rh5 19. Bxe7 Nxe7 20. a4 Rxh2+ 21. Rxh2 Rc2+ 22. Ke3 Rxh2 23. Rb1 Re2+ 24. Nxe2 b5 25. axb5 Kc7 26. Nf4 Nf5+ 27. exf5 Bxb4 28. Nd5+ Kd6 29. Nxb4 Ke7 30. f6+ Kxf6';
const endgameGame = parseGame(ENDGAME);
const endgameFens = [];
for (let i = 0; i <= endgameGame.moves.length; i++) endgameFens.push(chessAt(endgameGame, i).fen());
const endgameDivision = dividePhases(endgameFens);
assert.ok(endgameDivision.end > 0, 'the endgame is found');
assert.ok(endgameDivision.end > endgameDivision.middle, 'the endgame comes after the middlegame');
assert.equal(phaseOf(endgameDivision, endgameDivision.end), 'endgame');

// Every axis has a name in both languages, and the two agree on the axes.
assert.equal(PROFILE_AXES.length, 6);
for (const axis of PROFILE_AXES) {
  assert.ok(RU_AXIS_LABELS[axis], `the Russian name of ${axis}`);
  assert.ok(EN_AXIS_LABELS[axis], `the English name of ${axis}`);
}

// A player's profile reads only the judged moves, and each axis is either a
// number in 0..100 or nothing when no move stands on it.
const moves = [
  { ply: 1, color: 'w', moveClass: 'best', accuracy: 100, before: { whiteWinChance: 55 },
    previousPosition: { fen: fens[0] } },
  { ply: 2, color: 'b', moveClass: 'best', accuracy: 100, before: { whiteWinChance: 52 },
    previousPosition: { fen: fens[1] } },
  { ply: 3, color: 'w', moveClass: 'blunder', accuracy: 30, before: { whiteWinChance: 50 },
    previousPosition: { fen: fens[2] } },
  { ply: 4, color: 'b', moveClass: 'good', accuracy: 92, before: { whiteWinChance: 80 },
    previousPosition: { fen: fens[3] } },
];
for (const color of ['w', 'b']) {
  const profile = playerProfile(moves, color);
  assert.deepEqual(Object.keys(profile).sort(), [...PROFILE_AXES].sort());
  for (const axis of PROFILE_AXES) {
    const value = profile[axis];
    assert.ok(value === null || (value >= 0 && value <= 100), `${axis} is a score or nothing`);
  }
}
// A side with no tactical chances found has no score for them.
assert.equal(playerProfile(moves, 'w').tactics, null);
assert.equal(playerProfile(moves, 'b').tactics, null);

// The phases of a game group its moves, each with its own accuracy.
const phases = phaseBreakdown(moves);
assert.ok(phases.length >= 1);
for (const phase of phases) {
  assert.ok(phase.moves.length > 0, 'no phase is empty');
  assert.ok(['opening', 'tactics', 'strategy', 'endgame'].includes(phase.phase));
}
assert.equal(phases.reduce((sum, phase) => sum + phase.moves.length, 0), moves.length);

console.log('Neo profile: axes, divisions, phases and the radar scores passed');
