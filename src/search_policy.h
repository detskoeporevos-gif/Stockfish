/*
  Stockfish, a UCI chess playing engine derived from Glaurung 2.1
  Copyright (C) 2004-2008 Tord Romstad (Glaurung author)
  Copyright (C) 2008-2015 Marco Costalba, Joona Kiiski, Tord Romstad
  Copyright (C) 2015-2020 Marco Costalba, Joona Kiiski, Gary Linscott, Tord Romstad

  Stockfish is free software: you can redistribute it and/or modify
  it under the terms of the GNU General Public License as published by
  the Free Software Foundation, either version 3 of the License, or
  (at your option) any later version.

  Stockfish is distributed in the hope that it will be useful,
  but WITHOUT ANY WARRANTY; without even the implied warranty of
  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
  GNU General Public License for more details.

  You should have received a copy of the GNU General Public License
  along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

#ifndef SEARCH_POLICY_H_INCLUDED
#define SEARCH_POLICY_H_INCLUDED

#include "position.h"

namespace Search {

// Use the position's absolute game ply, including moves made inside search.
inline bool material_pruning_enabled(const Position& pos, int openingPlies = TACTICAL_OPENING_PLIES) {
  return pos.game_ply() >= openingPlies;
}

// SEE tests the exchange on the destination square, not every kind of sacrifice.
// It treats special moves as neutral, so protect them conservatively as well.
inline bool preserve_tactical_move(const Position& pos, Move move,
                                   int openingPlies = TACTICAL_OPENING_PLIES) {
  return !material_pruning_enabled(pos, openingPlies)
      && (type_of(move) != NORMAL || !pos.see_ge(move, VALUE_ZERO));
}

// Candidate sacrifice, not a judgment of soundness: a normal move by an
// eligible piece loses more than minLoss in destination-square SEE and either
// gives check or lands close to the opposing king. Checks can be distant.
// En passant, promotions, castling and discovered sacrifices elsewhere on the
// board deliberately remain outside this detector.
inline bool sacrifice_candidate(const Position& pos, Move move, bool givesCheck,
                                int minLoss, int kingRadius, bool includePawns) {
  if (!is_ok(move) || type_of(move) != NORMAL)
      return false;
  PieceType pt = type_of(pos.moved_piece(move));
  if (pt == KING || pt == NO_PIECE_TYPE || (pt == PAWN && !includePawns))
      return false;
  if (!givesCheck && distance(to_sq(move), pos.square<KING>(~pos.side_to_move())) > kingRadius)
      return false;
  return !pos.see_ge(move, Value(-minLoss));
}

// At most the first three non-root plies can receive this extra check
// extension, which keeps chains of speculative checks bounded.
inline bool extend_sacrifice_check(bool enabled, bool candidate, bool givesCheck,
                                   bool inCheck, bool rootNode, int ply, Depth depth) {
  return enabled && candidate && givesCheck && !inCheck && !rootNode
      && ply > 0 && ply < 4 && depth <= 4;
}

// At 100% protection a candidate receives full-depth LMR; 0 keeps the normal
// reduction. A previously protected opening move cannot be reduced further.
inline int sacrifice_lmr_reduction(int reduction, int protection) {
  return reduction > 0 ? reduction * (100 - protection) / 100 : reduction;
}

// A quiet move can uncover an enemy slider's attack on a different piece;
// destination-square SEE does not detect that. This is a conservative signal,
// not proof that the move is a sound sacrifice or that the attacker is legal.
inline bool exposes_valuable_piece(const Position& pos, Move move,
                                   int openingPlies = TACTICAL_OPENING_PLIES) {
  if (material_pruning_enabled(pos, openingPlies) || type_of(move) != NORMAL || pos.capture(move))
      return false;

  Color us = pos.side_to_move();
  Square from = from_sq(move), to = to_sq(move);
  Bitboard valuable = pos.pieces(us, QUEEN, ROOK);
  Bitboard sliders = pos.pieces(~us, ROOK, BISHOP) | pos.pieces(~us, QUEEN);

  while (valuable)
  {
      Square target = pop_lsb(&valuable);
      if (target == from)
          continue;

      Bitboard pinners;
      if (!(pos.slider_blockers(sliders, target, pinners) & from))
          continue;

      while (pinners)
      {
          Square sniper = pop_lsb(&pinners);
          Bitboard between = between_bb(target, sniper);
          if ((between & from) && !(between & to))
              return true;
      }
  }
  return false;
}

// Protected opening moves keep 0 to 50 percent of a positive reduction; a
// negative reduction is already clamped to full depth by the search.
inline int tactical_lmr_reduction(int reduction, int percent) {
  return reduction > 0 ? reduction * percent / 100 : 0;
}

// A missing previous move uses a sentinel rather than learned history. It is
// always below the pruning threshold, even when that threshold is tuned; the
// sentinel's numerical value remains fixed for move ordering and LMR.
inline bool countermove_history_below(int history, int threshold, bool hasPreviousMove) {
  return !hasPreviousMove || history < threshold;
}

// An optional extra LMR ply for late, non-checking moves. This never replaces
// the opening's protected-move rule and ends at the configured boundary.
inline int super_depth_reduction(bool enabled, bool materialPruning, bool rootNode,
                                 bool inCheck, bool givesCheck, int moveCount,
                                 bool preserveTacticalMove, int minimumMove = 3, int extra = 1) {
  return enabled && !materialPruning && !rootNode && !inCheck && !givesCheck
      && moveCount >= minimumMove && !preserveTacticalMove ? extra : 0;
}

} // namespace Search

#endif // #ifndef SEARCH_POLICY_H_INCLUDED
