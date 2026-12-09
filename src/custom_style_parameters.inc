// Experimental, opt-in search and attack mechanisms. Defaults leave the
// previous engine's evaluation and search unchanged. The sacrifice controls
// only affect normal moves with a negative destination-square SEE; they are
// heuristics, not a proof that an offer is sound.
CUSTOM_BOOL(sacrificeSearch,       "Sacrifice Search",               false)
CUSTOM_INT (sacrificeDepth,        "Sacrifice Search Depth",           6,    1, 12)
CUSTOM_INT (sacrificeMinLoss,      "Sacrifice Minimum Loss",          32,    0, 1024)
CUSTOM_INT (sacrificeKingRadius,   "Sacrifice King Radius",           4,    0, 7)
CUSTOM_BOOL(sacrificePawns,        "Sacrifice Include Pawns",        true)
CUSTOM_BOOL(sacrificePruning,      "Sacrifice Pruning Protection",   true)
CUSTOM_INT (sacrificeDepthProtect, "Sacrifice Depth Protection",     100,    0, 100)
CUSTOM_INT (sacrificeOrdering,     "Sacrifice Move Ordering",        4000,    0, 20000)
CUSTOM_BOOL(sacrificeCheckExtend,  "Sacrifice Check Extension",     false)
CUSTOM_INT (attackCoordination,    "Attack Coordination",               0,    0, 32)
