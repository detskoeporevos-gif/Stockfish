/* Verify that every catalogued tuning option reaches the immutable settings
   snapshot. This runs without starting workers, so hundreds of options can be
   checked at both limits without repeatedly clearing the search tables. */
#include <cstdlib>
#include <iostream>
#include <string>

#include "engine_settings.h"
#include "thread.h"
#include "timeman.h"
#include "uci.h"

namespace {

void fail(const std::string& name, int expected, int actual) {
  std::cerr << "FAIL: " << name << " expected " << expected << " got " << actual << '\n';
  std::exit(1);
}

struct Check {
  int mode, index = 0;
  bool write;
  explicit Check(int m, bool w) : mode(m), write(w) {}

  int number(int low, int high) {
    ++index;
    if (mode == 1) return low;
    if (mode == 2) return high;
    return low + int((index * 7919u + 17u) % unsigned(high - low + 1));
  }

  void integer(const std::string& name, int actual, int low, int high) {
    int value = number(low, high);
    auto it = Options.find(name);
    if (it == Options.end()) {
      std::cerr << "Missing UCI option: " << name << '\n';
      std::exit(1);
    }
    if (write) {
      std::string text = std::to_string(value);
      if (!it->second.is_valid(text)) fail(name + " rejected", value, actual);
      it->second = text;
    } else if (actual != value)
      fail(name, value, actual);
  }

  void score(const std::string& name, Score actual, int low, int high) {
    integer(name + " MG", int(mg_value(actual)), low, high);
    integer(name + " EG", int(eg_value(actual)), low, high);
  }

  void boolean(const std::string& name, bool actual) {
    bool value = number(0, 1) != 0;
    auto it = Options.find(name);
    if (it == Options.end()) {
      std::cerr << "Missing UCI option: " << name << '\n';
      std::exit(1);
    }
    if (write)
      it->second = std::string(value ? "true" : "false");
    else if (actual != value)
      fail(name, value, actual);
  }
};

void scalars(Check& c, EngineSettings& s) {
#define TUNE_SCORE(field, name, mg, eg, lo, hi) c.score(name, s.field, lo, hi);
#define TUNE_INT(field, name, value, lo, hi) c.integer(name, s.field, lo, hi);
#define TUNE_BOOL(field, name, value) c.boolean(name, s.field);
#include "tuning_parameters.inc"
#undef TUNE_SCORE
#undef TUNE_INT
#undef TUNE_BOOL
#define CUSTOM_INT(field, name, value, lo, hi) c.integer(name, s.field, lo, hi);
#define CUSTOM_BOOL(field, name, value) c.boolean(name, s.field);
#include "custom_style_parameters.inc"
#undef CUSTOM_INT
#undef CUSTOM_BOOL
}

void tables(Check& c, EngineSettings& s) {
  const char* const pieceNames[] = {"Knight", "Bishop", "Rook", "Queen"};
  const int counts[] = {9, 14, 15, 28};
  for (int pt = 0; pt < 4; ++pt)
    for (int n = 0; n < counts[pt]; ++n)
      c.score(std::string("Mobility ") + pieceNames[pt] + " " + std::to_string(n),
              s.mobilityBonus[pt][n], -512, 512);
  c.score("Rook Semi Open File", s.rookOnFile[0], -256, 256);
  c.score("Rook Open File", s.rookOnFile[1], -256, 256);
  const char* const victims[] = {"", "Pawn", "Knight", "Bishop", "Rook", "Queen"};
  for (int pt = PAWN; pt <= QUEEN; ++pt) {
    c.score(std::string("Threat Minor ") + victims[pt], s.threatMinor[pt], -256, 256);
    c.score(std::string("Threat Rook ") + victims[pt], s.threatRook[pt], -256, 256);
  }
  for (int rank = 1; rank <= 6; ++rank) {
    c.score("Passed Rank " + std::to_string(rank + 1), s.passedRank[rank], -512, 512);
    c.integer("Pawn Connected Rank " + std::to_string(rank + 1), s.connected[rank], -128, 256);
  }
  for (int file = 0; file < 4; ++file)
    for (int rank = 0; rank <= 6; ++rank) {
      std::string suffix = std::string(" File ") + char('A' + file) + " Rank " + std::to_string(rank + 1);
      c.integer("King Shelter" + suffix, s.shelter[file][rank], -512, 512);
      c.integer("King Storm" + suffix, s.storm[file][rank], -512, 512);
    }
  const char* const material[] = {"BishopPair", "Pawn", "Knight", "Bishop", "Rook", "Queen"};
  for (int a = 0; a <= QUEEN; ++a)
    for (int b = 0; b <= a; ++b) {
      std::string suffix = std::string(" ") + material[a] + " " + material[b];
      c.integer("Material Ours" + suffix, s.imbalanceOurs[a][b], -2048, 2048);
      if (a != b) c.integer("Material Theirs" + suffix, s.imbalanceTheirs[a][b], -2048, 2048);
    }
  for (int square = 0; square < SQUARE_NB; ++square) {
    std::string suffix = std::string(" ") + char('A' + square % 8) + char('1' + square / 8);
    c.integer("Endgame Push Edge" + suffix, s.endgameEdge[square], 0, 256);
    c.integer("Endgame Push Corner" + suffix, s.endgameCorner[square], 0, 10000);
  }
  for (int distance = 1; distance < 8; ++distance) {
    std::string suffix = " " + std::to_string(distance);
    if (distance >= 2) c.integer("Endgame Push Close" + suffix, s.endgameClose[distance], 0, 256);
    c.integer("Endgame Push Away" + suffix, s.endgameAway[distance], 0, 256);
  }
  for (int rank = 1; rank <= 5; ++rank)
    c.integer("Endgame KRPPKRP Rank " + std::to_string(rank + 1), s.endgameRookPawnScale[rank], 0, 64);
  const char* const names[ENDGAME_CODE_NB] = {
    "", "KNNK", "KNNKP", "KXK", "KBNK", "KPK", "KRKP", "KRKB", "KRKN", "KQKP", "KQKR", "",
    "KBPsK", "KQKRPs", "KRPKR", "KRPKB", "KRPPKRP", "KPsK", "KBPKB", "KBPPKB", "KBPKN", "KNPK", "KNPKB", "KPKP"
  };
  for (int code = 1; code < ENDGAME_CODE_NB; ++code)
    if (code != SCALING_FUNCTIONS)
      c.boolean(std::string("Endgame Function ") + names[code], s.endgameEnabled[code]);
}

// Non-evaluation options must not silently enable the evaluation saturation
// path. Evaluation scalars, table cells and endgame functions must enable it.
void evaluation_classification() {
  if (UCI::current_settings().customizedEvaluation)
    fail("default evaluation classification", 0, 1);
  Options["Search Null Reduction Offset"] = std::string("3");
  Options["Time Move Horizon"] = std::string("1");
  Options["SuperDepth"] = std::string("true");
  EngineSettings s = UCI::current_settings();
  if (s.customizedEvaluation || s.nullReductionOffset != 3 || s.timeHorizon != 1 || !s.superDepth)
    fail("search/time changes are not evaluation changes", 0, s.customizedEvaluation);
  Options["Search Null Reduction Offset"] = std::string("0");
  Options["Time Move Horizon"] = std::string("50");
  Options["SuperDepth"] = std::string("false");
  for (const auto& item : {std::pair<const char*, const char*>("Pawn Isolated MG", "256"),
                           {"King Shelter File B Rank 2", "512"},
                           {"Endgame Function KPK", "false"},
                           {"Attack Coordination", "32"}}) {
    std::string previous = Options[item.first].current_value();
    Options[item.first] = std::string(item.second);
    if (!UCI::current_settings().customizedEvaluation)
      fail(std::string("evaluation classification ") + item.first, 1, 0);
    Options[item.first] = previous;
    if (UCI::current_settings().customizedEvaluation)
      fail(std::string("evaluation classification restored ") + item.first, 0, 1);
  }
  std::cout << "Evaluation/search/time option isolation: OK\n";
}

// Exercise actual time calculations, not just option storage. Some parameters
// only matter for certain controls, so compare several move counts and plies.
void time_controls() {
  Threads.set(1);
  struct Case { const char* name; int EngineSettings::* field; int value; bool ponder; };
  const Case cases[] = {
    {"horizon", &EngineSettings::timeHorizon, 1, false},
    {"maximum ratio", &EngineSettings::timeMaxRatio, 1500, false},
    {"steal ratio", &EngineSettings::timeStealRatio, 0, false},
    {"importance scale", &EngineSettings::timeImportanceScale, 2000, false},
    {"importance shift", &EngineSettings::timeImportanceShift, 0, false},
    {"importance skew", &EngineSettings::timeImportanceSkew, 1000, false},
    {"overhead base", &EngineSettings::timeOverheadBase, 10, false},
    {"overhead cap", &EngineSettings::timeOverheadCap, 0, false},
    {"ponder bonus", &EngineSettings::timePonderBonus, 100, true}
  };
  for (const Case& item : cases) {
    Options["Ponder"] = std::string(item.ponder ? "true" : "false");
    bool changed = false;
    for (int moves : {0, 10, 40})
      for (int ply : {0, 40, 100}) {
        EngineSettings defaults;
        // Permit the maximum ratio to be the limiting factor in this case.
        if (item.field == &EngineSettings::timeMaxRatio) defaults.timeStealRatio = 100;
        Threads.main()->settings = defaults;
        Search::LimitsType limits;
        limits.time[WHITE] = 300000;
        limits.inc[WHITE] = 1000;
        limits.movestogo = moves;
        limits.startTime = now();
        Time.init(limits, WHITE, ply);
        TimePoint optimum = Time.optimum(), maximum = Time.maximum();
        Threads.main()->settings.*(item.field) = item.value;
        Time.init(limits, WHITE, ply);
        changed |= optimum != Time.optimum() || maximum != Time.maximum();
      }
    if (!changed) fail(std::string("time control ") + item.name, 1, 0);
  }
  Threads.set(0);
  std::cout << "Time allocation parameters: OK\n";
}

} // namespace

int main() {
  UCI::init(Options);
  evaluation_classification();
  Score large = make_score(30000, -30000) + make_score(30000, -30000);
  if (mg_value(large) != 60000 || eg_value(large) != -60000)
    fail("wide evaluation lanes", 60000, mg_value(large));
  EngineSettings defaults;
  for (int mode = 0; mode < 3; ++mode) {
    Check setter(mode, true);
    scalars(setter, defaults);
    tables(setter, defaults);
    EngineSettings snapshot = UCI::current_settings();
    Check verifier(mode, false);
    scalars(verifier, snapshot);
    tables(verifier, snapshot);
    if (setter.index != verifier.index || setter.index < 600)
      fail("catalogue count", setter.index, verifier.index);
    std::cout << "Snapshot check " << mode << ": " << verifier.index << " options OK\n";
  }
  time_controls();
}
