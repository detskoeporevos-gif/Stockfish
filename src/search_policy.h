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
inline bool material_pruning_enabled(const Position& pos) {
  return pos.game_ply() >= TACTICAL_OPENING_PLIES;
}

// SEE tests the exchange on the destination square, not every kind of sacrifice.
// It treats special moves as neutral, so protect them conservatively as well.
inline bool preserve_tactical_move(const Position& pos, Move move) {
  return !material_pruning_enabled(pos)
      && (type_of(move) != NORMAL || !pos.see_ge(move, VALUE_ZERO));
}

} // namespace Search

#endif // #ifndef SEARCH_POLICY_H_INCLUDED
