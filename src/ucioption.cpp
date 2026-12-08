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

#include <algorithm>
#include <cassert>
#include <cerrno>
#include <chrono>
#include <cctype>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <ostream>
#include <set>
#include <sstream>
#include <utility>
#include <vector>

#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#endif

#include "engine_settings.h"
#include "misc.h"
#include "search.h"
#include "thread.h"
#include "tt.h"
#include "uci.h"
#include "syzygy/tbprobe.h"

using std::string;

UCI::OptionsMap Options; // Global object

namespace UCI {

namespace {

const char* const SettingsHeader = "# Stockfish 11 Tactical settings v1";
// Saved snapshots omit unchanged hidden options; this marker makes loading
// them restore hidden factory defaults first. Ordinary partial and legacy
// profiles without the marker still affect only the listed entries.
const char* const HiddenDefaultsMarker = "# Stockfish 11 Tactical implicit hidden defaults v1";
bool loadingSettings = false;
bool pendingSearchClear = false;
uint64_t tuningRevision = 1;

// UCI normally changes options between searches. In addition, make interactive
// changes safe if a GUI sends them during an infinite/pondering search.
void stop_search() {
  if (!Threads.empty())
  {
      Threads.stop = true;
      Threads.main()->wait_for_search_finished();
  }
}

void clear_after_parameter_change() {
  if (Threads.empty())
      return;
  if (loadingSettings)
      pendingSearchClear = true;
  else
      Search::clear();
}

bool same_name(const string& a, const string& b) {
  return !CaseInsensitiveLess()(a, b) && !CaseInsensitiveLess()(b, a);
}

// Keep the usual UCI controls and the 41 fields of the original Hyper-Tal
// profile visible. Older fine-grained parameters remain in Options so legacy
// profiles can still be validated, loaded and saved without data loss.
bool publicly_visible(const string& name) {
  static const std::set<string, CaseInsensitiveLess> visible = {
    "Debug Log File", "Contempt", "Analysis Contempt", "Threads", "Hash",
    "Clear Hash", "Ponder", "MultiPV", "SuperDepth", "Skill Level",
    "Move Overhead", "Minimum Thinking Time", "Slow Mover", "nodestime",
    "UCI_Chess960", "UCI_AnalyseMode", "UCI_LimitStrength", "UCI_Elo",
    "SyzygyPath", "SyzygyProbeDepth", "Syzygy50MoveRule", "SyzygyProbeLimit",
    "Settings File", "Save Settings", "Load Settings",
    "Tactical Opening Moves", "Opening Futility", "Opening ProbCut",
    "Opening SEE Pruning", "Opening Move Pruning", "Tactical LMR Percent",
    "Search Futility", "Search ProbCut", "Search SEE Pruning",
    "Search Move Count Pruning", "Search Countermove Pruning", "Search LMR",
    "Search LMR Percent", "Search Razoring", "Search Quiescence Checks",
    "Search Check Extension", "Search Null Move", "SuperDepth Extra Reduction",
    "Eval Lazy", "Pawn Structure Weight", "Piece Activity Weight", "Mobility Weight",
    "Threats Weight", "Space Weight", "King Safety Weight", "King Danger MG Divisor",
    "King Danger No Queen", "King Danger Weak Ring", "King Danger Unsafe Checks",
    "King Attack Knight", "King Attack Bishop", "King Attack Rook", "King Attack Queen",
    "Asymmetry Bonus", "Opening Tempo", "Normal Tempo", "Initiative Both Flanks",
    "Initiative Base",
#define CUSTOM_INT(field, name, value, lo, hi) name,
#define CUSTOM_BOOL(field, name, value) name,
#include "custom_style_parameters.inc"
#undef CUSTOM_INT
#undef CUSTOM_BOOL
  };
  return visible.count(name) != 0;
}

#ifdef _WIN32
// UCI clients commonly send UTF-8 paths. Use wide Windows APIs so profiles
// also work in directories with non-ASCII user names. Fall back to the system
// ANSI code page for older clients which do not send UTF-8.
std::wstring wide_path(const string& path) {
  UINT codePage = CP_UTF8;
  DWORD flags = MB_ERR_INVALID_CHARS;
  int count = MultiByteToWideChar(codePage, flags, path.c_str(), int(path.size()), nullptr, 0);
  if (!count)
  {
      codePage = CP_ACP;
      flags = 0;
      count = MultiByteToWideChar(codePage, flags, path.c_str(), int(path.size()), nullptr, 0);
  }
  if (!count)
      return std::wstring();
  std::wstring result(size_t(count), L'\0');
  MultiByteToWideChar(codePage, flags, path.c_str(), int(path.size()), &result[0], count);
  return result;
}
#endif

std::FILE* open_file(const string& path, bool write) {
#ifdef _WIN32
  std::wstring wpath = wide_path(path);
  if (wpath.empty())
      return nullptr;
#ifdef _MSC_VER
  std::FILE* file = nullptr;
  return _wfopen_s(&file, wpath.c_str(), write ? L"wb" : L"rb") == 0 ? file : nullptr;
#else
  return _wfopen(wpath.c_str(), write ? L"wb" : L"rb");
#endif
#else
  return std::fopen(path.c_str(), write ? "wb" : "rb");
#endif
}

void remove_file(const string& path) {
#ifdef _WIN32
  std::wstring wpath = wide_path(path);
  if (!wpath.empty())
      _wremove(wpath.c_str());
#else
  std::remove(path.c_str());
#endif
}

bool replace_file(const string& from, const string& to) {
#ifdef _WIN32
  std::wstring source = wide_path(from), destination = wide_path(to);
  return !source.empty() && !destination.empty()
      && MoveFileExW(source.c_str(), destination.c_str(),
                     MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH) != 0;
#else
  return std::rename(from.c_str(), to.c_str()) == 0;
#endif
}

} // namespace

/// 'On change' actions, triggered by an option's value change
void on_clear_hash(const Option&) { stop_search(); if (!Threads.empty()) Search::clear(); }
void on_hash_size(const Option& o) { TT.resize(o); }
void on_logger(const Option& o) {
  // The original logger must be closed before it can switch to a new path.
  start_logger("");
  start_logger(o);
}
void on_threads(const Option& o) { Threads.set(o); }
void on_tb_path(const Option& o) {
  if (Threads.empty())
      Tablebases::init(o);
  else if (loadingSettings)
  {
      Tablebases::init(o);
      pendingSearchClear = true;
  }
  else
      Search::clear(); // Includes reinitialization of the tablebase path.
}
void on_search_parameter(const Option&) {
  // Each worker owns its cache; a revision invalidates configurable cached
  // evaluations lazily without clearing hundreds of thousands of entries.
  if (++tuningRevision == 0)
      ++tuningRevision;
  clear_after_parameter_change();
}

// Save explicitly: never create or overwrite a file just because the engine
// starts. A temporary file is replaced only after all data was written.
void on_save_settings(const Option&) {
  const string path = Options["Settings File"];
  if (path.empty() || path == "<empty>")
  {
      sync_cout << "info string Settings save failed: empty file path" << sync_endl;
      return;
  }

  const auto stamp = std::chrono::high_resolution_clock::now().time_since_epoch().count();
  const string temporary = path + ".tmp." + std::to_string(stamp);
  std::FILE* file = open_file(temporary, true);
  if (!file)
  {
      sync_cout << "info string Settings save failed: cannot create file " << path << sync_endl;
      return;
  }

  std::ostringstream out;
  out << SettingsHeader << '\n' << HiddenDefaultsMarker << '\n';
  for (const auto& item : Options)
      if (!item.second.is_button() && !same_name(item.first, "Settings File")
          && (publicly_visible(item.first) || !item.second.is_factory_default()))
          out << item.first << '=' << item.second.current_value() << '\n';
  const string contents = out.str();
  bool written = std::fwrite(contents.data(), 1, contents.size(), file) == contents.size();
  if (std::fflush(file) != 0)
      written = false;
  if (std::fclose(file) != 0)
      written = false;

  if (!written || !replace_file(temporary, path))
  {
      remove_file(temporary);
      sync_cout << "info string Settings save failed: cannot write file " << path << sync_endl;
      return;
  }
  sync_cout << "info string Settings saved to " << path << sync_endl;
}

// Parse and validate the entire file before changing any option. Unknown,
// duplicate or invalid entries are rejected; action buttons and the path of
// the file itself cannot be invoked or changed through the file.
void on_load_settings(const Option&) {
  const string path = Options["Settings File"];
  std::FILE* file = open_file(path, false);
  if (!file)
  {
      sync_cout << "info string Settings load failed: cannot open file " << path << sync_endl;
      return;
  }

  // Bound memory even for a malformed file without line breaks.
  string contents;
  char buffer[4096];
  bool readError = false;
  for (size_t count; (count = std::fread(buffer, 1, sizeof(buffer), file)) != 0;)
  {
      contents.append(buffer, count);
      if (contents.size() > 2 * 1024 * 1024)
      {
          readError = true;
          break;
      }
  }
  readError = readError || std::ferror(file);
  std::fclose(file);
  if (readError)
  {
      sync_cout << "info string Settings load failed: file too large or read error" << sync_endl;
      return;
  }
  std::istringstream in(contents);
  string line, error;
  std::vector<std::pair<OptionsMap::iterator, string>> values;
  std::set<string, CaseInsensitiveLess> seen;
  size_t lineNumber = 0;
  bool haveHeader = false, restoreHiddenDefaults = false;
  while (std::getline(in, line))
  {
      ++lineNumber;
      if (!line.empty() && line.back() == '\r')
          line.pop_back();
      if (lineNumber > 8192 || line.size() > 4096)
      {
          error = "file too large";
          break;
      }
      if (lineNumber == 1)
      {
          haveHeader = line == SettingsHeader;
          if (!haveHeader)
          {
              error = "invalid header";
              break;
          }
          continue;
      }
      if (line == HiddenDefaultsMarker)
          restoreHiddenDefaults = true;
      if (line.empty() || line[0] == '#')
          continue;

      size_t equals = line.find('=');
      if (equals == string::npos)
      {
          error = "missing equals sign on line " + std::to_string(lineNumber);
          break;
      }
      string name = line.substr(0, equals);
      string value = line.substr(equals + 1);
      auto it = Options.find(name);
      if (it == Options.end() || it->second.is_button() || same_name(name, "Settings File")
          || !seen.insert(name).second || !it->second.is_valid(value))
      {
          error = "invalid, unknown or duplicate option on line " + std::to_string(lineNumber);
          break;
      }
      values.emplace_back(it, value);
  }
  if (in.bad())
      error = "read error";
  if (!haveHeader && error.empty())
      error = "missing header";
  if (!error.empty())
  {
      sync_cout << "info string Settings load failed: " << error << sync_endl;
      return;
  }

  stop_search();
  loadingSettings = true;
  pendingSearchClear = false;
  if (restoreHiddenDefaults)
      for (auto& item : Options)
          if (!publicly_visible(item.first) && !item.second.is_button() && !item.second.is_factory_default())
              item.second = item.second.factory_value();
  for (const auto& entry : values)
      entry.first->second = entry.second;
  loadingSettings = false;
  if (pendingSearchClear && !Threads.empty())
      Search::clear();
  pendingSearchClear = false;
  sync_cout << "info string Settings loaded from " << path << sync_endl;
}


/// Our case insensitive less() function as required by UCI protocol
bool CaseInsensitiveLess::operator() (const string& s1, const string& s2) const {
  return std::lexicographical_compare(s1.begin(), s1.end(), s2.begin(), s2.end(),
         [](char c1, char c2) { return std::tolower(static_cast<unsigned char>(c1))
                                      < std::tolower(static_cast<unsigned char>(c2)); });
}


// Register and read table cells through the same traversal so the GUI names,
// defaults, profile values and per-search snapshot cannot drift apart.
void table_parameters(OptionsMap& o, EngineSettings& s, bool registerOptions) {
  auto score = [&](const string& name, Score& value, int minimum, int maximum) {
    if (registerOptions)
    {
        o[name + " MG"] << Option(mg_value(value), minimum, maximum, on_search_parameter);
        o[name + " EG"] << Option(eg_value(value), minimum, maximum, on_search_parameter);
    }
    else
    {
        Score next = make_score(int(o[name + " MG"]), int(o[name + " EG"]));
        s.customizedEvaluation |= next != value;
        value = next;
    }
  };
  auto integer = [&](const string& name, int& value, int minimum, int maximum) {
    if (registerOptions)
        o[name] << Option(value, minimum, maximum, on_search_parameter);
    else
    {
        int next = int(o[name]);
        s.customizedEvaluation |= next != value;
        value = next;
    }
  };
  auto checkbox = [&](const string& name, bool& value) {
    if (registerOptions)
        o[name] << Option(value, on_search_parameter);
    else
    {
        bool next = bool(o[name]);
        s.customizedEvaluation |= next != value;
        value = next;
    }
  };
  const char* const pieceNames[] = { "Knight", "Bishop", "Rook", "Queen" };
  const int mobilityCounts[] = { 9, 14, 15, 28 };
  for (int pt = 0; pt < 4; ++pt)
      for (int n = 0; n < mobilityCounts[pt]; ++n)
          score(string("Mobility ") + pieceNames[pt] + " " + std::to_string(n),
                s.mobilityBonus[pt][n], -512, 512);
  score("Rook Semi Open File", s.rookOnFile[0], -256, 256);
  score("Rook Open File", s.rookOnFile[1], -256, 256);
  const char* const victims[] = { "", "Pawn", "Knight", "Bishop", "Rook", "Queen" };
  for (int pt = PAWN; pt <= QUEEN; ++pt)
  {
      score(string("Threat Minor ") + victims[pt], s.threatMinor[pt], -256, 256);
      score(string("Threat Rook ") + victims[pt], s.threatRook[pt], -256, 256);
  }
  for (int rank = 1; rank <= 6; ++rank)
  {
      score("Passed Rank " + std::to_string(rank + 1), s.passedRank[rank], -512, 512);
      integer("Pawn Connected Rank " + std::to_string(rank + 1), s.connected[rank], -128, 256);
  }
  for (int file = 0; file < 4; ++file)
      for (int rank = 0; rank <= 6; ++rank)
      {
          string suffix = string(" File ") + char('A' + file) + " Rank " + std::to_string(rank + 1);
          integer("King Shelter" + suffix, s.shelter[file][rank], -512, 512);
          integer("King Storm" + suffix, s.storm[file][rank], -512, 512);
      }
  const char* const materialNames[] = { "BishopPair", "Pawn", "Knight", "Bishop", "Rook", "Queen" };
  for (int a = 0; a <= QUEEN; ++a)
      for (int b = 0; b <= a; ++b)
      {
          string suffix = string(" ") + materialNames[a] + " " + materialNames[b];
          integer("Material Ours" + suffix, s.imbalanceOurs[a][b], -2048, 2048);
          // Opposite-side diagonal products cancel exactly between colors.
          if (a != b)
              integer("Material Theirs" + suffix, s.imbalanceTheirs[a][b], -2048, 2048);
      }
  for (int square = 0; square < SQUARE_NB; ++square)
  {
      string suffix = string(" ") + char('A' + square % 8) + char('1' + square / 8);
      integer("Endgame Push Edge" + suffix, s.endgameEdge[square], 0, 256);
      integer("Endgame Push Corner" + suffix, s.endgameCorner[square], 0, 10000);
  }
  for (int distance = 1; distance < 8; ++distance)
  {
      string suffix = " " + std::to_string(distance);
      // Two legal kings cannot be less than two squares apart.
      if (distance >= 2)
          integer("Endgame Push Close" + suffix, s.endgameClose[distance], 0, 256);
      integer("Endgame Push Away" + suffix, s.endgameAway[distance], 0, 256);
  }
  for (int rank = 1; rank <= 5; ++rank)
      integer("Endgame KRPPKRP Rank " + std::to_string(rank + 1), s.endgameRookPawnScale[rank], 0, 64);
  const char* const endgameNames[ENDGAME_CODE_NB] = {
    "", "KNNK", "KNNKP", "KXK", "KBNK", "KPK", "KRKP", "KRKB", "KRKN", "KQKP", "KQKR", "",
    "KBPsK", "KQKRPs", "KRPKR", "KRPKB", "KRPPKRP", "KPsK", "KBPKB", "KBPPKB", "KBPKN", "KNPK", "KNPKB", "KPKP"
  };
  for (int code = 1; code < ENDGAME_CODE_NB; ++code)
      if (code != SCALING_FUNCTIONS)
          checkbox(string("Endgame Function ") + endgameNames[code], s.endgameEnabled[code]);
}


/// init() initializes the UCI options to their hard-coded default values
void init(OptionsMap& o) {

  // Browsers have a bounded pthread worker pool and linear-memory budget.
  // Keep the native limits unchanged; expose the real WASM limits over UCI.
#ifdef __EMSCRIPTEN__
  constexpr int MaxHashMB = 128;
  constexpr int MaxThreads = 4;
#else
  constexpr int MaxHashMB = Is64Bit ? 131072 : 2048;
  constexpr int MaxThreads = 512;
#endif
  const EngineSettings defaults;

  o["Debug Log File"]        << Option("", on_logger);
  o["Contempt"]              << Option(24, -100, 100, on_search_parameter);
  o["Analysis Contempt"]     << Option("Both var Off var White var Black var Both", "Both", on_search_parameter);
  o["Threads"]               << Option(1, 1, MaxThreads, on_threads);
  o["Hash"]                  << Option(16, 1, MaxHashMB, on_hash_size);
  o["Clear Hash"]            << Option(on_clear_hash);
  o["Ponder"]                << Option(false);
  o["MultiPV"]               << Option(4, 1, 500);
  o["SuperDepth"]            << Option(defaults.superDepth, on_search_parameter);
  o["Skill Level"]           << Option(20, 0, 20);
  o["Move Overhead"]         << Option(30, 0, 5000);
  o["Minimum Thinking Time"] << Option(20, 0, 5000);
  o["Slow Mover"]            << Option(84, 10, 1000);
  o["nodestime"]             << Option(0, 0, 10000);
  o["UCI_Chess960"]          << Option(false);
  o["UCI_AnalyseMode"]       << Option(false, on_search_parameter);
  o["UCI_LimitStrength"]     << Option(false);
  o["UCI_Elo"]               << Option(1350, 1350, 2850);
  o["SyzygyPath"]            << Option("<empty>", on_tb_path);
  o["SyzygyProbeDepth"]      << Option(1, 1, 100, on_search_parameter);
  o["Syzygy50MoveRule"]      << Option(true, on_search_parameter);
  o["SyzygyProbeLimit"]      << Option(7, 0, 7, on_search_parameter);

  // The end of this interval affects search, SuperDepth and opening tempo.
  o["Tactical Opening Moves"] << Option(defaults.openingPlies / 2, 0, MAX_TACTICAL_OPENING_PLIES / 2, on_search_parameter);
  o["Opening Futility"]       << Option(defaults.openingFutility, on_search_parameter);
  o["Opening ProbCut"]        << Option(defaults.openingProbCut, on_search_parameter);
  o["Opening SEE Pruning"]    << Option(defaults.openingSee, on_search_parameter);
  o["Opening Move Pruning"]   << Option(defaults.openingMovePruning, on_search_parameter);
  o["Tactical LMR Percent"]   << Option(defaults.tacticalLmrPercent, 0, 50, on_search_parameter);
  o["Opening Tempo"]          << Option(defaults.openingTempo, -100, 100, on_search_parameter);
  o["Normal Tempo"]           << Option(defaults.normalTempo, -100, 100, on_search_parameter);
  o["Asymmetry Bonus"]        << Option(defaults.asymmetryBonus, 0, 200, on_search_parameter);

  o["King Danger MG Divisor"] << Option(defaults.kingDangerMgDivisor, 1000, 10000, on_search_parameter);
  o["King Danger EG Divisor"] << Option(defaults.kingDangerEgDivisor, 4, 64, on_search_parameter);
  o["King Attack Knight"]     << Option(defaults.kingAttackWeights[KNIGHT], 0, 200, on_search_parameter);
  o["King Attack Bishop"]     << Option(defaults.kingAttackWeights[BISHOP], 0, 200, on_search_parameter);
  o["King Attack Rook"]       << Option(defaults.kingAttackWeights[ROOK], 0, 200, on_search_parameter);
  o["King Attack Queen"]      << Option(defaults.kingAttackWeights[QUEEN], 0, 200, on_search_parameter);
  o["King Safe Check Knight"] << Option(defaults.safeCheckWeights[KNIGHT], 0, 2000, on_search_parameter);
  o["King Safe Check Bishop"] << Option(defaults.safeCheckWeights[BISHOP], 0, 2000, on_search_parameter);
  o["King Safe Check Rook"]   << Option(defaults.safeCheckWeights[ROOK], 0, 2000, on_search_parameter);
  o["King Safe Check Queen"]  << Option(defaults.safeCheckWeights[QUEEN], 0, 2000, on_search_parameter);

  o["Pawn Structure Weight"]  << Option(defaults.pawnStructureWeight, 0, 200, on_search_parameter);
  o["Piece Activity Weight"]  << Option(defaults.pieceActivityWeight, 0, 200, on_search_parameter);
  o["Mobility Weight"]        << Option(defaults.mobilityWeight, 0, 200, on_search_parameter);
  o["King Safety Weight"]     << Option(defaults.kingSafetyWeight, 0, 200, on_search_parameter);
  o["Threats Weight"]         << Option(defaults.threatsWeight, 0, 200, on_search_parameter);
  o["Passed Pawns Weight"]    << Option(defaults.passedPawnsWeight, 0, 200, on_search_parameter);
  o["Space Weight"]           << Option(defaults.spaceWeight, 0, 200, on_search_parameter);
  // At most 100% preserves the original no-sign-flip initiative safeguard.
  o["Initiative Weight"]      << Option(defaults.initiativeWeight, 0, 100, on_search_parameter);

#define TUNE_SCORE(field, name, mg, eg, lo, hi) \
  o[string(name) + " MG"] << Option(mg, lo, hi, on_search_parameter); \
  o[string(name) + " EG"] << Option(eg, lo, hi, on_search_parameter);
#define TUNE_INT(field, name, value, lo, hi) o[name] << Option(value, lo, hi, on_search_parameter);
#define TUNE_BOOL(field, name, value) o[name] << Option(value, on_search_parameter);
#include "tuning_parameters.inc"
#undef TUNE_SCORE
#undef TUNE_INT
#undef TUNE_BOOL
  EngineSettings tableDefaults = defaults;
  table_parameters(o, tableDefaults, true);

#define CUSTOM_INT(field, name, value, lo, hi) o[name] << Option(value, lo, hi, on_search_parameter);
#define CUSTOM_BOOL(field, name, value) o[name] << Option(value, on_search_parameter);
#include "custom_style_parameters.inc"
#undef CUSTOM_INT
#undef CUSTOM_BOOL

  o["Settings File"]          << Option("stockfish-setting.ini");
  o["Save Settings"]          << Option(on_save_settings);
  o["Load Settings"]          << Option(on_load_settings);
}


EngineSettings current_settings() {
  EngineSettings s;
  s.openingPlies = 2 * int(Options["Tactical Opening Moves"]);
  s.openingFutility = bool(Options["Opening Futility"]);
  s.openingProbCut = bool(Options["Opening ProbCut"]);
  s.openingSee = bool(Options["Opening SEE Pruning"]);
  s.openingMovePruning = bool(Options["Opening Move Pruning"]);
  s.tacticalLmrPercent = int(Options["Tactical LMR Percent"]);
  s.superDepth = bool(Options["SuperDepth"]);
  s.openingTempo = int(Options["Opening Tempo"]);
  s.normalTempo = int(Options["Normal Tempo"]);
  s.asymmetryBonus = int(Options["Asymmetry Bonus"]);
  s.kingDangerMgDivisor = int(Options["King Danger MG Divisor"]);
  s.kingDangerEgDivisor = int(Options["King Danger EG Divisor"]);
  s.kingAttackWeights[KNIGHT] = int(Options["King Attack Knight"]);
  s.kingAttackWeights[BISHOP] = int(Options["King Attack Bishop"]);
  s.kingAttackWeights[ROOK] = int(Options["King Attack Rook"]);
  s.kingAttackWeights[QUEEN] = int(Options["King Attack Queen"]);
  s.safeCheckWeights[KNIGHT] = int(Options["King Safe Check Knight"]);
  s.safeCheckWeights[BISHOP] = int(Options["King Safe Check Bishop"]);
  s.safeCheckWeights[ROOK] = int(Options["King Safe Check Rook"]);
  s.safeCheckWeights[QUEEN] = int(Options["King Safe Check Queen"]);
  s.pawnStructureWeight = int(Options["Pawn Structure Weight"]);
  s.pieceActivityWeight = int(Options["Piece Activity Weight"]);
  s.mobilityWeight = int(Options["Mobility Weight"]);
  s.kingSafetyWeight = int(Options["King Safety Weight"]);
  s.threatsWeight = int(Options["Threats Weight"]);
  s.passedPawnsWeight = int(Options["Passed Pawns Weight"]);
  s.spaceWeight = int(Options["Space Weight"]);
  s.initiativeWeight = int(Options["Initiative Weight"]);
#define CUSTOM_INT(field, name, value, lo, hi) s.field = int(Options[name]);
#define CUSTOM_BOOL(field, name, value) s.field = bool(Options[name]);
#include "custom_style_parameters.inc"
#undef CUSTOM_INT
#undef CUSTOM_BOOL
  s.cacheRevision = tuningRevision;
  const EngineSettings defaults;
  s.customizedEvaluation = s.openingTempo != defaults.openingTempo
                        || s.normalTempo != defaults.normalTempo
                        || s.asymmetryBonus != defaults.asymmetryBonus
                        || s.kingDangerMgDivisor != defaults.kingDangerMgDivisor
                        || s.kingDangerEgDivisor != defaults.kingDangerEgDivisor
                        || s.pawnStructureWeight != defaults.pawnStructureWeight
                        || s.pieceActivityWeight != defaults.pieceActivityWeight
                        || s.mobilityWeight != defaults.mobilityWeight
                        || s.kingSafetyWeight != defaults.kingSafetyWeight
                        || s.threatsWeight != defaults.threatsWeight
                        || s.passedPawnsWeight != defaults.passedPawnsWeight
                        || s.spaceWeight != defaults.spaceWeight
                        || s.initiativeWeight != defaults.initiativeWeight
                        || s.attackCoordination != defaults.attackCoordination;
  for (PieceType pt : { KNIGHT, BISHOP, ROOK, QUEEN })
      s.customizedEvaluation |= s.kingAttackWeights[pt] != defaults.kingAttackWeights[pt]
                             || s.safeCheckWeights[pt] != defaults.safeCheckWeights[pt];
  // Only evaluation changes should activate its overflow safeguards. Search
  // and clock settings must not silently alter a static evaluation.
#define TUNE_SCORE(field, name, mg, eg, lo, hi) \
  s.field = make_score(int(Options[string(name) + " MG"]), int(Options[string(name) + " EG"])); \
  s.customizedEvaluation |= s.field != defaults.field;
#define TUNE_INT(field, name, value, lo, hi) \
  s.field = int(Options[name]); s.customizedEvaluation |= s.field != defaults.field;
#define TUNE_BOOL(field, name, value) \
  s.field = bool(Options[name]); s.customizedEvaluation |= s.field != defaults.field;
#include "evaluation_parameters.inc"
#undef TUNE_SCORE
#undef TUNE_INT
#undef TUNE_BOOL
#define TUNE_SCORE(field, name, mg, eg, lo, hi) \
  s.field = make_score(int(Options[string(name) + " MG"]), int(Options[string(name) + " EG"]));
#define TUNE_INT(field, name, value, lo, hi) s.field = int(Options[name]);
#define TUNE_BOOL(field, name, value) s.field = bool(Options[name]);
#include "search_parameters.inc"
#include "time_parameters.inc"
#undef TUNE_SCORE
#undef TUNE_INT
#undef TUNE_BOOL
  table_parameters(Options, s, false);
  return s;
}


/// Print UCI options and their defaults in insertion order.
std::ostream& operator<<(std::ostream& os, const OptionsMap& om) {
  for (size_t idx = 0; idx < om.size(); ++idx)
      for (const auto& it : om)
          if (it.second.idx == idx && publicly_visible(it.first))
          {
              const Option& o = it.second;
              os << "\noption name " << it.first << " type " << o.type;
              if (o.type == "string" || o.type == "check" || o.type == "combo")
                  os << " default " << o.defaultValue;
              if (o.type == "spin")
                  os << " default " << o.defaultValue << " min " << o.min << " max " << o.max;
              break;
          }
  return os;
}

Option::Option(const char* v, OnChange f) : type("string"), min(0), max(0), on_change(f)
{ defaultValue = currentValue = factoryValue = v; }

Option::Option(bool v, OnChange f) : type("check"), min(0), max(0), on_change(f)
{ defaultValue = currentValue = factoryValue = (v ? "true" : "false"); }

Option::Option(OnChange f) : type("button"), min(0), max(0), on_change(f)
{}

Option::Option(double v, int minv, int maxv, OnChange f) : type("spin"), min(minv), max(maxv), on_change(f)
{ defaultValue = currentValue = factoryValue = std::to_string(int(v)); }

Option::Option(const char* v, const char* cur, OnChange f) : type("combo"), min(0), max(0), on_change(f)
{ defaultValue = v; currentValue = factoryValue = cur; }

Option::operator double() const {
  assert(type == "check" || type == "spin");
  return type == "spin" ? std::strtol(currentValue.c_str(), nullptr, 10) : currentValue == "true";
}

Option::operator std::string() const {
  assert(type == "string");
  return currentValue;
}

bool Option::operator==(const char* s) const {
  assert(type == "combo");
  return same_name(currentValue, s);
}

void Option::operator<<(const Option& o) {
  static size_t insert_order = 0;
  *this = o;
  idx = insert_order++;
}

// UCI spin values are integers. A malformed value must not throw or terminate
// the engine, and the same validator is used before loading a settings file.
bool Option::is_valid(const string& v) const {
  if (type == "button")
      return true;
  if (v.size() > 3072 || v.find_first_of("\r\n") != string::npos || v.find('\0') != string::npos)
      return false;
  if (type == "string")
      return true;
  if (type == "check")
      return v == "true" || v == "false";
  if (type == "spin")
  {
      if (v.empty())
          return false;
      errno = 0;
      char* end = nullptr;
      long number = std::strtol(v.c_str(), &end, 10);
      return errno != ERANGE && end != v.c_str() && *end == '\0' && number >= min && number <= max;
  }
  if (type == "combo")
  {
      std::istringstream ss(defaultValue);
      string token;
      while (ss >> token)
          if (token != "var" && same_name(token, v))
              return true;
  }
  return false;
}

Option& Option::operator=(const string& v) {
  assert(!type.empty());
  if (!is_valid(v))
      return *this;

  if (type != "button")
  {
      if (v == currentValue)
          return *this;
      // Stop before changing a value that any search thread might be reading.
      stop_search();
      currentValue = v;
  }
  if (on_change)
      on_change(*this);
  return *this;
}

} // namespace UCI
