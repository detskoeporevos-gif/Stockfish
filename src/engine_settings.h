/*
  Stockfish, a UCI chess playing engine derived from Glaurung 2.1
  Copyright (C) 2004-2020 the Stockfish developers

  Stockfish is free software: you can redistribute it and/or modify
  it under the terms of the GNU General Public License as published by
  the Free Software Foundation, either version 3 of the License, or
  (at your option) any later version.
*/

#ifndef ENGINE_SETTINGS_H_INCLUDED
#define ENGINE_SETTINGS_H_INCLUDED

#include "types.h"
#include "endgame.h"

// One immutable copy is taken for each search thread. The defaults reproduce
// the tactical SF11 build before these parameters were made configurable.
struct EngineSettings {
  int openingPlies = TACTICAL_OPENING_PLIES;
  bool openingFutility = false;
  bool openingProbCut = false;
  bool openingSee = false;
  bool openingMovePruning = false;
  int tacticalLmrPercent = 0;
  bool superDepth = false;

  int openingTempo = 40;
  int normalTempo = 28;
  int asymmetryBonus = 50;
  int kingDangerMgDivisor = 3200;
  int kingDangerEgDivisor = 16;
  int kingAttackWeights[PIECE_TYPE_NB] = { 0, 0, 81, 52, 44, 10 };
  int safeCheckWeights[PIECE_TYPE_NB] = { 0, 0, 790, 635, 1080, 780 };

  int pawnStructureWeight = 100;
  int pieceActivityWeight = 100;
  int mobilityWeight = 100;
  int kingSafetyWeight = 100;
  int threatsWeight = 100;
  int passedPawnsWeight = 100;
  int spaceWeight = 100;
  int initiativeWeight = 100;

  // Incremented whenever a tuning option changes; pawn/material cache entries
  // are valid only for the snapshot that produced them.
  uint64_t cacheRevision = 1;
  bool customizedEvaluation = false;

#define CUSTOM_INT(field, name, value, lo, hi) int field = value;
#define CUSTOM_BOOL(field, name, value) bool field = value;
#include "custom_style_parameters.inc"
#undef CUSTOM_INT
#undef CUSTOM_BOOL

#define TUNE_SCORE(field, name, mg, eg, lo, hi) Score field = make_score(mg, eg);
#define TUNE_INT(field, name, value, lo, hi) int field = value;
#define TUNE_BOOL(field, name, value) bool field = value;
#include "tuning_parameters.inc"
#undef TUNE_SCORE
#undef TUNE_INT
#undef TUNE_BOOL

#define S(mg, eg) make_score(mg, eg)
  // Only reachable mobility entries are exposed; the rest remain zero.
  Score mobilityBonus[4][32] = {
    { S(-62,-81), S(-53,-56), S(-12,-30), S(-4,-14), S(3,8), S(13,15), S(22,23), S(28,27), S(33,33) },
    { S(-48,-59), S(-20,-23), S(16,-3), S(26,13), S(38,24), S(51,42), S(55,54), S(63,57), S(63,65), S(68,73), S(81,78), S(81,86), S(91,88), S(98,97) },
    { S(-58,-76), S(-27,-18), S(-15,28), S(-10,55), S(-5,69), S(-2,82), S(9,112), S(16,118), S(30,132), S(29,142), S(32,155), S(38,165), S(46,166), S(48,169), S(58,171) },
    { S(-39,-36), S(-21,-15), S(3,8), S(3,18), S(14,34), S(22,54), S(28,61), S(41,73), S(43,79), S(48,92), S(56,94), S(60,104), S(60,113), S(66,120), S(67,123), S(70,126), S(71,133), S(73,136), S(79,140), S(88,143), S(88,148), S(99,166), S(102,170), S(102,175), S(106,184), S(109,191), S(113,206), S(116,212) }
  };
  Score rookOnFile[2] = { S(21,4), S(47,25) };
  Score threatMinor[PIECE_TYPE_NB] = { S(0,0), S(6,32), S(59,41), S(79,56), S(90,119), S(79,161) };
  Score threatRook[PIECE_TYPE_NB] = { S(0,0), S(3,44), S(38,71), S(38,61), S(0,38), S(51,38) };
  Score passedRank[RANK_NB] = { S(0,0), S(10,28), S(17,33), S(15,41), S(62,72), S(168,177), S(276,260) };
#undef S

  int connected[RANK_NB] = { 0, 7, 8, 12, 29, 48, 86 };
  int shelter[4][RANK_NB] = {
    { -6, 81, 93, 58, 39, 18, 25 }, { -43, 61, 35, -49, -29, -11, -63 },
    { -10, 75, 23, -2, 32, 3, -45 }, { -39, -13, -29, -52, -48, -67, -166 }
  };
  int storm[4][RANK_NB] = {
    { 85, -289, -166, 97, 50, 45, 50 }, { 46, -25, 122, 45, 37, -10, 20 },
    { -6, 51, 168, 34, -2, -22, -14 }, { -15, -11, 101, 4, 11, -15, -29 }
  };
  int imbalanceOurs[6][6] = {
    {1438}, {40,38}, {32,255,-62}, {0,104,4,0}, {-26,-2,47,105,-208}, {-189,24,117,133,-134,-6}
  };
  int imbalanceTheirs[6][6] = {
    {0}, {36,0}, {9,63,0}, {59,65,42,0}, {46,39,24,-24,0}, {97,100,-42,137,268,0}
  };
  int endgameEdge[SQUARE_NB] = {
    100,90,80,70,70,80,90,100, 90,70,60,50,50,60,70,90,
    80,60,40,30,30,40,60,80, 70,50,30,20,20,30,50,70,
    70,50,30,20,20,30,50,70, 80,60,40,30,30,40,60,80,
    90,70,60,50,50,60,70,90, 100,90,80,70,70,80,90,100
  };
  int endgameCorner[SQUARE_NB] = {
    6400,6080,5760,5440,5120,4800,4480,4160,
    6080,5760,5440,5120,4800,4480,4160,4480,
    5760,5440,4960,4480,4480,4000,4480,4800,
    5440,5120,4480,3840,3520,4480,4800,5120,
    5120,4800,4480,3520,3840,4480,5120,5440,
    4800,4480,4000,4480,4480,4960,5440,5760,
    4480,4160,4480,4800,5120,5440,5760,6080,
    4160,4480,4800,5120,5440,5760,6080,6400
  };
  int endgameClose[8] = {0,0,100,80,60,40,20,10};
  int endgameAway[8] = {0,5,20,40,60,80,90,100};
  int endgameRookPawnScale[RANK_NB] = {0,9,10,14,21,44,0,0};
  bool endgameEnabled[ENDGAME_CODE_NB] = {
    true, true, true, true, true, true, true, true, true, true, true, true,
    true, true, true, true, true, true, true, true, true, true, true, true
  };
};

#endif // #ifndef ENGINE_SETTINGS_H_INCLUDED
