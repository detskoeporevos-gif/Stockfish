/* Browser and Node adapter for Stockfish 11 Tactical.
 * The native engine continues to use src/main.cpp and stdin unchanged.
 */
#include <string>

#include "bitboard.h"
#include "endgame.h"
#include "position.h"
#include "search.h"
#include "thread.h"
#include "uci.h"

namespace PSQT { void init(); }

namespace {
bool initialized = false;
bool wasInitialized = false;
}

extern "C" {

int sf_initialize() {
  if (initialized)
      return 0;
  // Option insertion order and other engine globals are process-lifetime.
  // Create a fresh worker/module instead of reinitializing a disposed one.
  if (wasInitialized)
      return -1;
  wasInitialized = true;
  UCI::init(Options);
  PSQT::init();
  Bitboards::init();
  Position::init();
  Bitbases::init();
  Endgames::init();
  Threads.set(Options["Threads"]);
  Search::clear();
  UCI::wasm_session_init();
  initialized = true;
  return 0;
}

void sf_command(const char* command) {
  if (initialized && command)
      UCI::wasm_session_command(std::string(command));
}

void sf_shutdown() {
  if (!initialized)
      return;
  UCI::wasm_session_destroy();
  Threads.set(0);
  initialized = false;
}

} // extern "C"
