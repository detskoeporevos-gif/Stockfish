/*
  Regression tests for the tactical-search policy and material style bonus.
  Build and run with tests/tactical_style.sh.
*/

#include <cstdlib>
#include <iostream>
#include <set>
#include <string>

#include "bitboard.h"
#include "endgame.h"
#include "evaluate.h"
#include "material.h"
#include "movegen.h"
#include "position.h"
#include "search.h"
#include "search_policy.h"
#include "thread.h"
#include "uci.h"

namespace PSQT { void init(); }

namespace {

void check(bool condition, const char* message) {
  if (!condition)
  {
      std::cerr << "FAIL: " << message << '\n';
      std::exit(1);
  }
}

void set(Position& pos, StateInfo& state, const std::string& fen) {
  pos.set(fen, false, &state, Threads.main());
}

void test_opening_boundary() {
  Position pos;
  StateInfo state, next;
  const std::string board = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR ";

  set(pos, state, board + "b KQkq - 0 22");
  check(pos.game_ply() == 43, "black move 22 is game ply 43");
  check(!Search::material_pruning_enabled(pos), "opening pruning disabled at ply 43");
  check(Eval::tempo(pos.game_ply()) == Value(40), "opening tempo at ply 43");

  Move e7e5 = make_move(SQ_E7, SQ_E5);
  check(MoveList<LEGAL>(pos).contains(e7e5), "boundary test move is legal");
  pos.do_move(e7e5, next);
  check(pos.game_ply() == 44, "search moves advance the game ply");
  check(Search::material_pruning_enabled(pos), "pruning restored at ply 44");
  check(Eval::tempo(pos.game_ply()) == Value(28), "normal tempo at ply 44");
  pos.undo_move(e7e5);
  check(pos.game_ply() == 43 && !Search::material_pruning_enabled(pos),
        "undo restores the opening policy");

  pos.do_null_move(next);
  check(pos.game_ply() == 43 && Eval::tempo(pos.game_ply()) == Value(40),
        "null moves keep the same game ply and tempo");
  pos.undo_null_move();
}

void test_configurable_policy() {
  Position pos;
  StateInfo state;
  Thread* thread = Threads.main();
  EngineSettings settings;
  settings.openingPlies = 60;
  settings.openingTempo = 70;
  settings.normalTempo = 10;

  const std::string board = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR ";
  set(pos, state, board + "b KQkq - 0 30");
  check(pos.game_ply() == 59 && !Search::material_pruning_enabled(pos, settings.openingPlies),
        "configurable opening is active at ply 59");
  check(Eval::tempo(pos.game_ply(), settings) == Value(70), "custom opening tempo");
  set(pos, state, board + "w KQkq - 0 31");
  check(pos.game_ply() == 60 && Search::material_pruning_enabled(pos, settings.openingPlies),
        "configurable opening ends at ply 60");
  check(Eval::tempo(pos.game_ply(), settings) == Value(10), "custom normal tempo");
  check(Search::tactical_lmr_reduction(5, 0) == 0, "default tactical LMR is disabled");
  check(Search::tactical_lmr_reduction(5, 50) == 2, "tactical LMR can be halved");
  check(Search::tactical_lmr_reduction(-2, 50) == 0, "negative reductions remain full depth");

  // Longer openings need distinct TT contexts past the old 44-ply boundary.
  thread->settings.openingPlies = MAX_TACTICAL_OPENING_PLIES;
  thread->rootSide = WHITE;
  set(pos, state, board + "w KQkq - 0 100");
  Key penultimate = Search::tt_key(pos); // ply 198
  set(pos, state, board + "w KQkq - 0 101");
  Key late = Search::tt_key(pos); // ply 200
  check(penultimate != late, "extended opening has a distinct TT key");
  set(pos, state, board + "w KQkq - 0 102");
  check(Search::tt_key(pos) == late, "TT context stabilizes after the configured boundary");
  thread->settings = EngineSettings();
}

void test_see_and_lmr_policy() {
  Position pos;
  StateInfo state;
  const std::string board = "4k3/8/8/8/4p3/8/5N2/4K3 w - - 0 ";
  Move sacrifice = make_move(SQ_F2, SQ_D3);
  Move safe = make_move(SQ_F2, SQ_H3);

  set(pos, state, board + "22");
  check(MoveList<LEGAL>(pos).contains(sacrifice), "quiet sacrifice is legal");
  check(MoveList<LEGAL>(pos).contains(safe), "safe knight move is legal");
  check(!pos.see_ge(sacrifice, VALUE_ZERO), "SEE detects the knight offered to a pawn");
  check(pos.see_ge(safe, VALUE_ZERO), "SEE accepts the safe knight move");
  check(Search::preserve_tactical_move(pos, sacrifice), "opening sacrifice is protected from LMR");
  check(!Search::preserve_tactical_move(pos, safe), "safe normal move is not exempted from LMR");

  set(pos, state, board + "23");
  check(!Search::preserve_tactical_move(pos, sacrifice), "LMR exception ends at move 23");

  set(pos, state, "4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
  Move promotion = make<PROMOTION>(SQ_A7, SQ_A8, QUEEN);
  check(MoveList<LEGAL>(pos).contains(promotion), "promotion test move is legal");
  check(Search::preserve_tactical_move(pos, promotion), "opening promotions are protected");

  set(pos, state, "k7/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
  Move enPassant = make<ENPASSANT>(SQ_E5, SQ_D6);
  check(MoveList<LEGAL>(pos).contains(enPassant), "en-passant test move is legal");
  check(Search::preserve_tactical_move(pos, enPassant), "opening en-passant is protected");

  // Anderssen's 22.Qf6+ in the Immortal Game offers the queen to 22...Nxf6.
  set(pos, state, "r1bk2nr/p2p1pNp/n2B4/1p1NP2P/6P1/3P1Q2/P1P1K3/q5b1 w - - 1 22");
  Move queenSacrifice = make_move(SQ_F3, SQ_F6);
  check(MoveList<LEGAL>(pos).contains(queenSacrifice), "Immortal Game sacrifice is legal");
  check(!pos.see_ge(queenSacrifice), "SEE recognizes the offered queen");
  check(Search::preserve_tactical_move(pos, queenSacrifice), "queen sacrifice is protected");
}

void test_super_depth_policy() {
  Position pos;
  StateInfo state, next;
  const std::string exposedQueen = "3r2k1/8/8/8/8/8/3N4/K2Q4 w - - 0 ";
  Move knight = make_move(SQ_D2, SQ_F3);

  set(pos, state, exposedQueen + "1");
  check(MoveList<LEGAL>(pos).contains(knight), "exposed-queen example move is legal");
  check(pos.see_ge(knight), "moving knight is safe by destination-square SEE");
  check(!Search::preserve_tactical_move(pos, knight), "ordinary SEE misses the exposed queen");
  check(Search::exposes_valuable_piece(pos, knight), "SuperDepth protects the exposed queen");
  pos.do_move(knight, next);
  check(MoveList<LEGAL>(pos).contains(make_move(SQ_D8, SQ_D1)),
        "enemy rook can capture the exposed queen");
  pos.undo_move(knight);

  set(pos, state, exposedQueen + "23");
  check(!Search::exposes_valuable_piece(pos, knight), "extra protection ends at ply 44");

  set(pos, state, "3r2k1/8/8/8/8/8/3R4/K2Q4 w - - 0 1");
  Move alongRay = make_move(SQ_D2, SQ_D3);
  Move offRay = make_move(SQ_D2, SQ_E2);
  Move captureSniper = make_move(SQ_D2, SQ_D8);
  check(MoveList<LEGAL>(pos).contains(alongRay), "move along the line is legal");
  check(MoveList<LEGAL>(pos).contains(offRay), "move away from the line is legal");
  check(MoveList<LEGAL>(pos).contains(captureSniper), "capture of the slider is legal");
  check(!Search::exposes_valuable_piece(pos, alongRay), "a remaining blocker protects the queen");
  check(Search::exposes_valuable_piece(pos, offRay), "moving the blocker exposes the queen");
  check(!Search::exposes_valuable_piece(pos, captureSniper), "captures are not quiet discovered attacks");

  set(pos, state, "6k1/8/7b/8/8/4N3/8/2RK4 w - - 0 1");
  Move exposeRook = make_move(SQ_E3, SQ_F5);
  check(MoveList<LEGAL>(pos).contains(exposeRook), "exposed-rook example move is legal");
  check(Search::exposes_valuable_piece(pos, exposeRook), "diagonal attack on a rook is detected");

  check(Search::super_depth_reduction(true, false, false, false, false, 3, false) == 1,
        "SuperDepth adds one ply of reduction to an eligible late move");
  check(Search::super_depth_reduction(false, false, false, false, false, 3, false) == 0,
        "disabled SuperDepth keeps the old reductions");
  check(Search::super_depth_reduction(true, true, false, false, false, 3, false) == 0,
        "late game keeps the old reductions");
  check(Search::super_depth_reduction(true, false, true, false, false, 3, false) == 0,
        "root moves get no additional reduction");
  check(Search::super_depth_reduction(true, false, false, true, false, 3, false) == 0,
        "check evasions get no additional reduction");
  check(Search::super_depth_reduction(true, false, false, false, true, 3, false) == 0,
        "checking moves get no additional reduction");
  check(Search::super_depth_reduction(true, false, false, false, false, 2, false) == 0,
        "early moves get no additional reduction");
  check(Search::super_depth_reduction(true, false, false, false, false, 3, true) == 0,
        "protected moves get no additional reduction");
  check(Search::super_depth_reduction(true, false, false, false, false, 5, false, 6, 3) == 0,
        "custom SuperDepth move threshold delays the reduction");
  check(Search::super_depth_reduction(true, false, false, false, false, 6, false, 6, 3) == 3,
        "custom SuperDepth reduction applies after its threshold");
  check(Search::super_depth_reduction(true, false, false, false, false, 6, true, 6, 3) == 0,
        "custom SuperDepth still protects tactical moves");
}

void test_countermove_sentinel() {
  for (int threshold : {-5000, 0, 5000})
  {
      check(Search::countermove_history_below(-1, threshold, false),
            "missing history is below any tuned pruning threshold");
      check(Search::countermove_history_below(threshold - 1, threshold, true),
            "real history below the threshold is prunable");
      check(!Search::countermove_history_below(threshold, threshold, true),
            "real history at the threshold is not prunable");
  }
}

void test_quiescence_checks_and_tt() {
  Position pos;
  StateInfo state;
  Thread* thread = Threads.main();
  const PieceToHistory* sentinel = &thread->continuationHistory[0][0][NO_PIECE][0];
  const PieceToHistory* histories[] = {sentinel, sentinel, nullptr, sentinel, nullptr, sentinel};
  const std::string open = "6k1/8/8/8/8/8/R7/6K1 w - - 0 40";
  const Move quietCheck = make_move(SQ_A2, SQ_G2);
  set(pos, state, open);
  check(MoveList<LEGAL>(pos).contains(quietCheck) && pos.gives_check(quietCheck),
        "quiescence test move is a legal quiet check");

  thread->settings.useQChecks = true;
  MovePicker enabled(pos, quietCheck, DEPTH_QS_CHECKS, &thread->mainHistory,
                     &thread->captureHistory, histories, SQ_NONE);
  check(enabled.next_move() == quietCheck, "enabled quiet-check TT move is returned");

  thread->settings.useQChecks = false;
  MovePicker disabled(pos, quietCheck, DEPTH_QS_CHECKS, &thread->mainHistory,
                      &thread->captureHistory, histories, SQ_NONE);
  check(disabled.next_move() == MOVE_NONE, "disabled quiet checks do not leak through a TT move");

  set(pos, state, "r5k1/8/8/8/8/8/8/K7 w - - 0 40");
  const Move evasion = make_move(SQ_A1, SQ_B1);
  check(pos.checkers() && MoveList<LEGAL>(pos).contains(evasion),
        "quiescence evasion is legal");
  MovePicker evasions(pos, evasion, DEPTH_QS_CHECKS, &thread->mainHistory,
                      &thread->captureHistory, histories, SQ_NONE);
  check(evasions.next_move() == evasion,
        "quiet-check switch must not suppress a quiet check evasion from TT");
  MovePicker generated(pos, MOVE_NONE, DEPTH_QS_CHECKS, &thread->mainHistory,
                       &thread->captureHistory, histories, SQ_NONE);
  bool found = false;
  for (Move move; (move = generated.next_move()) != MOVE_NONE;)
      found |= move == evasion;
  check(found, "quiet check evasions are still generated when quiet checks are disabled");
  thread->settings = EngineSettings();
}

void test_sacrifice_candidates() {
  Position pos;
  StateInfo state;

  set(pos, state, "6k1/8/8/3p4/8/8/1N6/6K1 w - - 0 40");
  Move offer = make_move(SQ_B2, SQ_C4);
  Move safe = make_move(SQ_B2, SQ_A4);
  check(MoveList<LEGAL>(pos).contains(offer) && MoveList<LEGAL>(pos).contains(safe),
        "sacrifice and safe alternative are legal");
  check(Search::sacrifice_candidate(pos, offer, false, 32, 4, true),
        "a quiet knight offer near the king is recognized");
  check(!Search::sacrifice_candidate(pos, safe, false, 0, 7, true),
        "a SEE-safe move is not a sacrifice candidate");
  check(!Search::sacrifice_candidate(pos, offer, false, 1024, 7, true),
        "minimum SEE loss filters small offers");
  check(!Search::sacrifice_candidate(pos, offer, false, 32, 3, true),
        "king radius filters distant non-checking offers");

  set(pos, state, "6k1/8/3p4/8/4P3/8/8/6K1 w - - 0 40");
  Move pawnOffer = make_move(SQ_E4, SQ_E5);
  check(MoveList<LEGAL>(pos).contains(pawnOffer), "pawn offer is legal");
  check(Search::sacrifice_candidate(pos, pawnOffer, false, 32, 4, true),
        "pawn sacrifices can be included");
  check(!Search::sacrifice_candidate(pos, pawnOffer, false, 32, 4, false),
        "pawn sacrifices can be excluded");

  set(pos, state, "6k1/8/8/4p3/3p4/8/1B6/6K1 w - - 0 40");
  Move captureOffer = make_move(SQ_B2, SQ_D4);
  check(MoveList<LEGAL>(pos).contains(captureOffer), "capture sacrifice is legal");
  check(Search::sacrifice_candidate(pos, captureOffer, false, 32, 7, true),
        "a SEE-negative capture is recognized");

  set(pos, state, "r1bk2nr/p2p1pNp/n2B4/1p1NP2P/6P1/3P1Q2/P1P1K3/q5b1 w - - 1 22");
  Move queen = make_move(SQ_F3, SQ_F6);
  check(pos.gives_check(queen) && Search::sacrifice_candidate(pos, queen, true, 32, 0, true),
        "negative-SEE checking queen offer bypasses the non-check radius");

  set(pos, state, "4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
  Move promotion = make<PROMOTION>(SQ_A7, SQ_A8, QUEEN);
  check(!Search::sacrifice_candidate(pos, promotion, true, 0, 7, true),
        "special moves are not misclassified by normal-move SEE");
  check(!Search::sacrifice_candidate(pos, MOVE_NONE, false, 0, 7, true),
        "a missing move is never a candidate");
  check(Search::sacrifice_lmr_reduction(5, 0) == 5, "zero depth protection keeps LMR");
  check(Search::sacrifice_lmr_reduction(5, 50) == 2, "partial protection reduces LMR");
  check(Search::sacrifice_lmr_reduction(5, 100) == 0, "full protection removes LMR");
  check(Search::sacrifice_lmr_reduction(-2, 100) == -2, "negative LMR is not worsened");
  check(Search::extend_sacrifice_check(true, true, true, false, false, 2, 3),
        "eligible checking sacrifices can be extended");
  check(!Search::extend_sacrifice_check(false, true, true, false, false, 2, 3),
        "the optional extension can be disabled");
  check(!Search::extend_sacrifice_check(true, true, true, false, false, 4, 3),
        "checking extension is bounded by ply");
  check(!Search::extend_sacrifice_check(true, true, true, true, false, 2, 3),
        "defensive evasions do not get this extension");
  check(!Search::extend_sacrifice_check(true, true, true, false, true, 0, 3),
        "root moves do not get this extension");
}

void test_sacrifice_move_picker() {
  Position pos;
  StateInfo state;
  Thread* thread = Threads.main();
  set(pos, state, "6k1/8/8/3p4/8/8/1N6/6K1 w - - 0 40");
  Move offer = make_move(SQ_B2, SQ_C4);
  Move safe = make_move(SQ_B2, SQ_A4);
  Move killers[] = {MOVE_NONE, MOVE_NONE};
  const PieceToHistory* sentinel = &thread->continuationHistory[0][0][NO_PIECE][0];
  const PieceToHistory* histories[] = {sentinel, sentinel, nullptr, sentinel, nullptr, sentinel};
  thread->mainHistory.fill(0);
  thread->mainHistory[WHITE][from_to(safe)] = int16_t(10000);
  thread->settings = EngineSettings();
  thread->settings.sacrificeSearch = true;
  thread->settings.sacrificeMinLoss = 0;
  thread->settings.sacrificeKingRadius = 7;
  thread->settings.sacrificeOrdering = 0;

  MovePicker normal(pos, MOVE_NONE, 4, &thread->mainHistory, &thread->captureHistory,
                    histories, MOVE_NONE, killers);
  check(normal.next_move() == safe, "ordinary history orders a safe quiet move first");
  thread->settings.sacrificeOrdering = 20000;
  MovePicker preferred(pos, MOVE_NONE, 4, &thread->mainHistory, &thread->captureHistory,
                       histories, MOVE_NONE, killers);
  check(preferred.next_move() == offer, "sacrifice ordering boosts a quiet offer");

  thread->settings.sacrificeSearch = false;
  MovePicker disabled(pos, MOVE_NONE, 4, &thread->mainHistory, &thread->captureHistory,
                      histories, MOVE_NONE, killers);
  check(disabled.next_move() == safe, "master switch disables sacrifice ordering");
  thread->settings.sacrificeSearch = true;
  MovePicker pruned(pos, MOVE_NONE, 4, &thread->mainHistory, &thread->captureHistory,
                    histories, MOVE_NONE, killers);
  bool foundOffer = false, foundSafe = false;
  for (Move move; (move = pruned.next_move(true)) != MOVE_NONE;)
  {
      foundOffer |= move == offer;
      foundSafe |= move == safe;
  }
  check(foundOffer && !foundSafe, "move-count pruning keeps the offer but skips ordinary quiets");

  thread->settings.sacrificePruning = false;
  MovePicker notProtected(pos, MOVE_NONE, 4, &thread->mainHistory, &thread->captureHistory,
                          histories, MOVE_NONE, killers);
  foundOffer = false;
  for (Move move; (move = notProtected.next_move(true)) != MOVE_NONE;)
      foundOffer |= move == offer;
  check(!foundOffer, "turning off pruning protection allows the quiet to be pruned");
  thread->settings.sacrificePruning = true;
  thread->settings.sacrificeDepth = 3;
  MovePicker deeper(pos, MOVE_NONE, 4, &thread->mainHistory, &thread->captureHistory,
                    histories, MOVE_NONE, killers);
  foundOffer = false;
  for (Move move; (move = deeper.next_move(true)) != MOVE_NONE;)
      foundOffer |= move == offer;
  check(!foundOffer, "sacrifice search is bounded by configured remaining depth");

  thread->settings = EngineSettings();
  thread->clear();
}

void test_material_style() {
  Position pos;
  StateInfo state;
  Thread* thread = Threads.main();
  thread->contempt = SCORE_ZERO;

  const std::string queenVsRookKnight =
    "r1n4k/ppp5/8/8/8/8/PPP5/K2Q4 w - - 0 10";
  set(pos, state, queenVsRookKnight);
  Material::Entry* entry = Material::probe(pos);
  check(mg_value(entry->asymmetry_bonus()) == Value(50), "queen vs rook and knight bonus");
  check(eg_value(entry->asymmetry_bonus()) == Value(50), "endgame asymmetry bonus");
  check(mg_value(entry->asymmetry_bonus(0)) == VALUE_ZERO, "asymmetry bonus can be disabled");
  check(mg_value(entry->asymmetry_bonus(200)) == Value(200), "cached pattern uses current bonus");

  thread->rootSide = WHITE;
  Value whiteRoot = Eval::evaluate(pos);
  thread->rootSide = BLACK;
  Value blackRoot = Eval::evaluate(pos);
  check(whiteRoot > blackRoot, "style bonus follows the root side, not the material side");
  check(Material::probe(pos) == entry, "root side does not alter the cached material entry");

  // The position object changes side at every node, but the root bias must not.
  Move kingMove = make_move(SQ_A1, SQ_B1);
  check(MoveList<LEGAL>(pos).contains(kingMove), "root-bias test move is legal");
  StateInfo next;
  pos.do_move(kingMove, next);
  check(pos.side_to_move() == BLACK, "root-bias test reaches an opponent node");
  thread->rootSide = WHITE;
  Value blackViewOfWhiteRoot = Eval::evaluate(pos);
  thread->rootSide = BLACK;
  Value blackViewOfBlackRoot = Eval::evaluate(pos);
  check(blackViewOfWhiteRoot < blackViewOfBlackRoot, "bias keeps the root orientation at child nodes");
  pos.undo_move(kingMove);

  set(pos, state, "3q3k/ppp5/8/8/8/8/PPP5/R1N1K3 w - - 0 10");
  check(mg_value(Material::probe(pos)->asymmetry_bonus()) == Value(50),
        "queen vs rook and knight is symmetric across colors");

  set(pos, state, "2n1k1n1/ppp5/8/8/8/8/PPP5/R3K3 w - - 0 10");
  check(mg_value(Material::probe(pos)->asymmetry_bonus()) == Value(50),
        "rook vs two minors bonus");

  set(pos, state, "3q3k/ppp5/8/8/8/8/PPP5/K2Q4 w - - 0 10");
  check(mg_value(Material::probe(pos)->asymmetry_bonus()) == VALUE_ZERO,
        "equal queens do not get a style bonus");

  set(pos, state, "2n1k3/ppp5/8/8/8/8/PPP5/R3K3 w - - 0 10");
  check(mg_value(Material::probe(pos)->asymmetry_bonus()) == VALUE_ZERO,
        "rook vs one minor is not the requested pattern");
}

void test_transposition_context() {
  Position pos;
  StateInfo state;
  Thread* thread = Threads.main();
  thread->rootSide = WHITE;
  const std::string board = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 ";
  std::set<Key> earlyKeys;
  Key boardKey = 0;

  for (int fullmove = 1; fullmove <= 22; ++fullmove)
  {
      set(pos, state, board + std::to_string(fullmove));
      if (fullmove == 1)
          boardKey = pos.key();
      check(pos.key() == boardKey, "game move number does not change the board key");
      check(earlyKeys.insert(Search::tt_key(pos)).second, "each early ply has its own TT key");
  }

  set(pos, state, board + "23");
  Key lateKey = Search::tt_key(pos);
  check(earlyKeys.count(lateKey) == 0, "late position does not reuse an opening TT key");
  set(pos, state, board + "24");
  check(Search::tt_key(pos) == lateKey, "late positions share the same policy context");

  thread->rootSide = BLACK;
  check(Search::tt_key(pos) != lateKey, "opposite root-side biases use separate TT keys");
}

} // namespace

int main() {
  UCI::init(Options);
  PSQT::init();
  Bitboards::init();
  Position::init();
  Bitbases::init();
  Endgames::init();
  Threads.set(1);
  Search::clear();

  test_opening_boundary();
  test_configurable_policy();
  test_see_and_lmr_policy();
  test_sacrifice_candidates();
  test_sacrifice_move_picker();
  test_super_depth_policy();
  test_countermove_sentinel();
  test_quiescence_checks_and_tt();
  test_material_style();
  test_transposition_context();

  Threads.set(0);
  std::cout << "tactical policy, SuperDepth, material style and TT context: OK\n";
}
