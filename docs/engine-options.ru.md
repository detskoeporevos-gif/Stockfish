# Каталог параметров UCI

Движок объявляет **730 опций**. Таблица создана из команды `uci`:
это заводские значения и диапазоны, а не текущие значения загруженного профиля.
Назначение групп, правила индексации и примеры описаны в
[руководстве по настройкам](engine-settings.ru.md).

`MG` — миттельшпиль, `EG` — эндшпиль; единицы коэффициентов внутренние.
`check` — переключатель, `spin` — целое, `button` — действие, `string` — строка.

| Опция | Тип | По умолчанию и диапазон |
|---|---|---|
| `Debug Log File` | string | пустая строка |
| `Contempt` | spin | 24; -100…100 |
| `Analysis Contempt` | combo | Both; Off; White; Black; Both |
| `Threads` | spin | 1; 1…512 |
| `Hash` | spin | 16; 1…131072 |
| `Clear Hash` | button | — |
| `Ponder` | check | false |
| `MultiPV` | spin | 4; 1…500 |
| `SuperDepth` | check | false |
| `Skill Level` | spin | 20; 0…20 |
| `Move Overhead` | spin | 30; 0…5000 |
| `Minimum Thinking Time` | spin | 20; 0…5000 |
| `Slow Mover` | spin | 84; 10…1000 |
| `nodestime` | spin | 0; 0…10000 |
| `UCI_Chess960` | check | false |
| `UCI_AnalyseMode` | check | false |
| `UCI_LimitStrength` | check | false |
| `UCI_Elo` | spin | 1350; 1350…2850 |
| `SyzygyPath` | string | <empty> |
| `SyzygyProbeDepth` | spin | 1; 1…100 |
| `Syzygy50MoveRule` | check | true |
| `SyzygyProbeLimit` | spin | 7; 0…7 |
| `Tactical Opening Moves` | spin | 22; 0…100 |
| `Opening Futility` | check | false |
| `Opening ProbCut` | check | false |
| `Opening SEE Pruning` | check | false |
| `Opening Move Pruning` | check | false |
| `Tactical LMR Percent` | spin | 0; 0…50 |
| `Opening Tempo` | spin | 40; -100…100 |
| `Normal Tempo` | spin | 28; -100…100 |
| `Asymmetry Bonus` | spin | 50; 0…200 |
| `King Danger MG Divisor` | spin | 3200; 1000…10000 |
| `King Danger EG Divisor` | spin | 16; 4…64 |
| `King Attack Knight` | spin | 81; 0…200 |
| `King Attack Bishop` | spin | 52; 0…200 |
| `King Attack Rook` | spin | 44; 0…200 |
| `King Attack Queen` | spin | 10; 0…200 |
| `King Safe Check Knight` | spin | 790; 0…2000 |
| `King Safe Check Bishop` | spin | 635; 0…2000 |
| `King Safe Check Rook` | spin | 1080; 0…2000 |
| `King Safe Check Queen` | spin | 780; 0…2000 |
| `Pawn Structure Weight` | spin | 100; 0…200 |
| `Piece Activity Weight` | spin | 100; 0…200 |
| `Mobility Weight` | spin | 100; 0…200 |
| `King Safety Weight` | spin | 100; 0…200 |
| `Threats Weight` | spin | 100; 0…200 |
| `Passed Pawns Weight` | spin | 100; 0…200 |
| `Space Weight` | spin | 100; 0…200 |
| `Initiative Weight` | spin | 100; 0…100 |
| `Eval Bishop Pawns MG` | spin | 3; -256…256 |
| `Eval Bishop Pawns EG` | spin | 7; -256…256 |
| `Eval Cornered Bishop MG` | spin | 50; -256…256 |
| `Eval Cornered Bishop EG` | spin | 50; -256…256 |
| `Eval Flank Attacks MG` | spin | 8; -256…256 |
| `Eval Flank Attacks EG` | spin | 0; -256…256 |
| `Eval Hanging Piece MG` | spin | 69; -256…256 |
| `Eval Hanging Piece EG` | spin | 36; -256…256 |
| `Eval King Protector MG` | spin | 7; -256…256 |
| `Eval King Protector EG` | spin | 8; -256…256 |
| `Eval Knight On Queen MG` | spin | 16; -256…256 |
| `Eval Knight On Queen EG` | spin | 12; -256…256 |
| `Eval Long Diagonal Bishop MG` | spin | 45; -256…256 |
| `Eval Long Diagonal Bishop EG` | spin | 0; -256…256 |
| `Eval Minor Behind Pawn MG` | spin | 18; -256…256 |
| `Eval Minor Behind Pawn EG` | spin | 3; -256…256 |
| `Eval Outpost MG` | spin | 30; -256…256 |
| `Eval Outpost EG` | spin | 21; -256…256 |
| `Eval Passed File MG` | spin | 11; -256…256 |
| `Eval Passed File EG` | spin | 8; -256…256 |
| `Eval Pawnless Flank MG` | spin | 17; -256…256 |
| `Eval Pawnless Flank EG` | spin | 95; -256…256 |
| `Eval Restricted Piece MG` | spin | 7; -256…256 |
| `Eval Restricted Piece EG` | spin | 7; -256…256 |
| `Eval Reachable Outpost MG` | spin | 32; -256…256 |
| `Eval Reachable Outpost EG` | spin | 10; -256…256 |
| `Eval Rook On Queen File MG` | spin | 7; -256…256 |
| `Eval Rook On Queen File EG` | spin | 6; -256…256 |
| `Eval Slider On Queen MG` | spin | 59; -256…256 |
| `Eval Slider On Queen EG` | spin | 18; -256…256 |
| `Eval Threat By King MG` | spin | 24; -256…256 |
| `Eval Threat By King EG` | spin | 89; -256…256 |
| `Eval Threat By Pawn Push MG` | spin | 48; -256…256 |
| `Eval Threat By Pawn Push EG` | spin | 39; -256…256 |
| `Eval Threat By Safe Pawn MG` | spin | 173; -256…256 |
| `Eval Threat By Safe Pawn EG` | spin | 94; -256…256 |
| `Eval Trapped Rook MG` | spin | 52; -256…256 |
| `Eval Trapped Rook EG` | spin | 10; -256…256 |
| `Eval Weak Queen MG` | spin | 49; -256…256 |
| `Eval Weak Queen EG` | spin | 15; -256…256 |
| `Pawn Backward MG` | spin | 9; -256…256 |
| `Pawn Backward EG` | spin | 24; -256…256 |
| `Pawn Blocked Storm MG` | spin | 82; -256…256 |
| `Pawn Blocked Storm EG` | spin | 82; -256…256 |
| `Pawn Doubled MG` | spin | 11; -256…256 |
| `Pawn Doubled EG` | spin | 56; -256…256 |
| `Pawn Isolated MG` | spin | 5; -256…256 |
| `Pawn Isolated EG` | spin | 15; -256…256 |
| `Pawn Weak Lever MG` | spin | 0; -256…256 |
| `Pawn Weak Lever EG` | spin | 56; -256…256 |
| `Pawn Weak Unopposed MG` | spin | 13; -256…256 |
| `Pawn Weak Unopposed EG` | spin | 27; -256…256 |
| `King Shelter Base MG` | spin | 5; -256…256 |
| `King Danger Weak Ring` | spin | 185; 0…500 |
| `King Danger Unsafe Checks` | spin | 148; 0…500 |
| `King Danger Blockers` | spin | 98; 0…500 |
| `King Danger Contact Attacks` | spin | 69; 0…500 |
| `King Danger Flank Attack` | spin | 3; 0…20 |
| `King Danger Flank Divisor` | spin | 8; 1…32 |
| `King Danger Mobility Percent` | spin | 100; 0…200 |
| `King Danger No Queen` | spin | 873; 0…2000 |
| `King Danger Knight Defense` | spin | 100; 0…500 |
| `King Danger Shelter Factor` | spin | 6; 0…16 |
| `King Danger Shelter Divisor` | spin | 8; 1…32 |
| `King Danger Flank Defense` | spin | 4; 0…32 |
| `King Danger Base` | spin | 37; -500…500 |
| `King Danger Threshold` | spin | 100; 0…1000 |
| `King Pawn Distance EG` | spin | 16; 0…64 |
| `Pawn Connected Support` | spin | 21; -64…128 |
| `Pawn Connected Base` | spin | 2; 0…8 |
| `Pawn Connected Phalanx` | spin | 1; 0…8 |
| `Pawn Connected Opposed` | spin | 1; 0…8 |
| `Pawn Connected EG Rank Offset` | spin | 2; 0…6 |
| `Pawn Connected EG Divisor` | spin | 4; 1…16 |
| `Eval Knight Outpost Factor` | spin | 2; 0…8 |
| `Eval Bishop Blocked Base` | spin | 1; 0…8 |
| `Eval Bishop Blocked Factor` | spin | 1; 0…8 |
| `Eval Cornered Bishop Blocked Factor` | spin | 4; 0…8 |
| `Eval Cornered Bishop Double Factor` | spin | 2; 0…8 |
| `Eval Trapped Rook No Castle Extra` | spin | 1; 0…8 |
| `Passed Rank Slope` | spin | 5; 0…10 |
| `Passed Rank Offset` | spin | 13; 0…30 |
| `Passed Advanced Rank Index` | spin | 2; 1…5 |
| `Passed King Distance Cap` | spin | 5; 1…7 |
| `Passed Enemy King Distance Divisor` | spin | 4; 1…16 |
| `Passed Candidate Divisor` | spin | 2; 1…8 |
| `Passed Enemy King Distance` | spin | 19; 0…40 |
| `Passed Own King Distance` | spin | 2; 0…8 |
| `Passed Own King Second Push` | spin | 1; 0…8 |
| `Passed Safe Span` | spin | 35; 0…64 |
| `Passed Safe Path` | spin | 20; 0…64 |
| `Passed Safe Block` | spin | 9; 0…64 |
| `Passed Defended` | spin | 5; 0…32 |
| `Space Material Threshold` | spin | 12222; 0…30000 |
| `Space Divisor` | spin | 16; 4…64 |
| `Eval Lazy Threshold` | spin | 1400; 0…10000 |
| `Eval Lazy Material Divisor` | spin | 64; 1…256 |
| `Initiative Passed Pawns` | spin | 9; -64…64 |
| `Initiative Pawns` | spin | 11; -64…64 |
| `Initiative Outflanking` | spin | 9; -64…64 |
| `Initiative Infiltration` | spin | 12; -64…64 |
| `Initiative Both Flanks` | spin | 21; -64…64 |
| `Initiative Pawn Only` | spin | 51; -128…128 |
| `Initiative Unwinnable` | spin | 43; 0…128 |
| `Initiative Base` | spin | 100; 0…256 |
| `Initiative MG Offset` | spin | 50; 0…128 |
| `Endgame Opposite Bishops Scale` | spin | 22; 0…64 |
| `Endgame Scale Base` | spin | 36; 0…64 |
| `Endgame Scale Opposite Pawn` | spin | 2; 0…16 |
| `Endgame Scale Pawn` | spin | 7; 0…16 |
| `Endgame Rule50 Scale Offset` | spin | 12; 0…100 |
| `Endgame Rule50 Scale Divisor` | spin | 4; 1…16 |
| `Material No Pawn Minor Scale` | spin | 4; 0…64 |
| `Material No Pawn Other Scale` | spin | 14; 0…64 |
| `Endgame KPK Rank Bonus` | spin | 1; 0…16 |
| `Endgame KRKP Blocked` | spin | 80; 0…500 |
| `Endgame KRKP General` | spin | 200; 0…500 |
| `Endgame KRKP Distance` | spin | 8; 0…32 |
| `Endgame KRPKR King Distance` | spin | 2; 0…16 |
| `Endgame KRPKR Pawn Distance` | spin | 8; 0…16 |
| `Endgame KRPKR Blocked Scale` | spin | 10; 0…128 |
| `Endgame KRPKR Adjacent Scale` | spin | 24; 0…128 |
| `Endgame KRPKR Adjacent Distance` | spin | 2; 0…16 |
| `Endgame KRPKB Near Scale` | spin | 24; 0…128 |
| `Endgame KRPKB Far Scale` | spin | 48; 0…128 |
| `Endgame KRPKB Advanced Scale` | spin | 8; 0…128 |
| `Eval Lazy` | check | true |
| `Endgame Specialized Evaluation` | check | true |
| `Endgame Specialized Scaling` | check | true |
| `Endgame Generic Scaling` | check | true |
| `Search Razoring` | check | true |
| `Search Futility` | check | true |
| `Search Null Move` | check | true |
| `Search ProbCut` | check | true |
| `Search Move Count Pruning` | check | true |
| `Search Countermove Pruning` | check | true |
| `Search SEE Pruning` | check | true |
| `Search LMR` | check | true |
| `Search Internal Iterative Deepening` | check | true |
| `Search Singular Extension` | check | true |
| `Search Multi Cut` | check | true |
| `Search Check Extension` | check | true |
| `Search Passed Pawn Extension` | check | true |
| `Search Last Capture Extension` | check | true |
| `Search Castling Extension` | check | true |
| `Search TT Cutoffs` | check | true |
| `Search Aspiration Windows` | check | true |
| `Search Dynamic Contempt` | check | true |
| `Search Quiescence Checks` | check | true |
| `Search Razor Margin` | spin | 531; 0…2000 |
| `Search Razor Depth` | spin | 2; 1…8 |
| `Search Static History Divisor` | spin | 512; 128…4096 |
| `Search Futility Margin` | spin | 217; 0…1000 |
| `Search Futility Depth` | spin | 6; 1…20 |
| `Search Parent Futility Base` | spin | 235; 0…1000 |
| `Search Parent Futility Slope` | spin | 172; 0…1000 |
| `Search Parent Futility Depth` | spin | 6; 1…20 |
| `Search Parent Futility History` | spin | 25000; -20000…100000 |
| `Search Q Futility Margin` | spin | 154; 0…1000 |
| `Search Move Count Base` | spin | 5; 1…50 |
| `Search Countermove Prune Depth` | spin | 4; 0…12 |
| `Search Countermove Threshold` | spin | 0; -5000…5000 |
| `Search Quiet SEE Base` | spin | 32; 0…64 |
| `Search Quiet SEE Depth Cap` | spin | 18; 0…32 |
| `Search Capture SEE Margin` | spin | 194; 0…500 |
| `Search ProbCut Depth` | spin | 5; 2…16 |
| `Search ProbCut Reduction` | spin | 4; 1…12 |
| `Search ProbCut Margin` | spin | 189; 0…1000 |
| `Search ProbCut Improving` | spin | 45; 0…250 |
| `Search ProbCut Moves` | spin | 2; 1…8 |
| `Search ProbCut Cut Moves` | spin | 2; 0…8 |
| `Search Null History Limit` | spin | 23397; -10000…100000 |
| `Search Null Margin Depth` | spin | 32; 0…100 |
| `Search Null Margin Base` | spin | 292; 0…1000 |
| `Search Null Margin Improving` | spin | 30; 0…200 |
| `Search Null Reduction Base` | spin | 854; 100…1600 |
| `Search Null Reduction Depth` | spin | 68; 10…160 |
| `Search Null Reduction Divisor` | spin | 258; 128…512 |
| `Search Null Eval Divisor` | spin | 192; 64…1024 |
| `Search Null Eval Cap` | spin | 3; 0…6 |
| `Search Null Reduction Offset` | spin | 0; -2…3 |
| `Search Null Verification Depth` | spin | 13; 5…30 |
| `Search IID Depth` | spin | 7; 2…20 |
| `Search IID Reduction` | spin | 7; 1…20 |
| `Search LMR Percent` | spin | 100; 0…200 |
| `Search LMR Minimum Depth` | spin | 3; 2…12 |
| `Search LMR History Offset` | spin | 4926; 0…20000 |
| `Search LMR History Divisor` | spin | 16384; 2048…65536 |
| `Search LMR TT Low` | spin | 375; 0…1024 |
| `Search LMR TT High` | spin | 500; 0…1024 |
| `Search LMR Other Thread` | spin | 1; 0…4 |
| `Search LMR PV Reduction` | spin | 2; 0…4 |
| `Search LMR Previous Moves` | spin | 14; 0…50 |
| `Search LMR Singular Reduction` | spin | 2; 0…4 |
| `Search LMR TT Capture` | spin | 1; 0…4 |
| `Search LMR Cut Node` | spin | 2; 0…4 |
| `Search LMR Escape Reduction` | spin | 2; 0…4 |
| `Search LMR Capture Depth` | spin | 8; 1…20 |
| `Search LMR Capture Moves` | spin | 2; 0…20 |
| `Search LMR Current Good History` | spin | -102; -10000…10000 |
| `Search LMR Previous Bad History` | spin | -114; -10000…10000 |
| `Search LMR Previous Good History` | spin | -116; -10000…10000 |
| `Search LMR Current Bad History` | spin | -154; -10000…10000 |
| `SuperDepth Minimum Move` | spin | 3; 2…20 |
| `SuperDepth Extra Reduction` | spin | 1; 0…3 |
| `History Bonus Max Depth` | spin | 15; 1…30 |
| `History Bonus Quadratic` | spin | 19; 0…40 |
| `History Bonus Linear` | spin | 155; 0…300 |
| `History Bonus Offset` | spin | 132; 0…500 |
| `History Bonus Deep` | spin | -8; -1000…1000 |
| `Search Singular Depth` | spin | 6; 3…20 |
| `Search Singular Margin` | spin | 2; 0…8 |
| `Search Dynamic Contempt Base` | spin | 102; 0…512 |
| `Search Dynamic Contempt Divisor` | spin | 157; 1…1024 |
| `Search Aspiration Depth` | spin | 4; 2…12 |
| `Search Aspiration Base` | spin | 21; 1…200 |
| `Search Aspiration Divisor` | spin | 256; 32…2048 |
| `Search Aspiration Growth Divisor` | spin | 4; 2…16 |
| `Search Aspiration Growth Base` | spin | 5; 1…100 |
| `Order Continuation 1` | spin | 2; 0…4 |
| `Order Continuation 2` | spin | 2; 0…4 |
| `Order Continuation 4` | spin | 2; 0…4 |
| `Order Continuation 6` | spin | 1; 0…4 |
| `Order Capture MVV Multiplier` | spin | 6; 0…16 |
| `Order Good Capture SEE` | spin | 55; 0…200 |
| `Order Quiet Sort Threshold` | spin | 3000; 0…10000 |
| `Time Move Horizon` | spin | 50; 1…200 |
| `Time Maximum Ratio Percent` | spin | 730; 100…1500 |
| `Time Steal Ratio Percent` | spin | 34; 0…100 |
| `Time Importance Scale 100` | spin | 685; 100…2000 |
| `Time Importance Shift 100` | spin | 6450; 0…20000 |
| `Time Importance Skew 1000` | spin | 171; 10…1000 |
| `Time Overhead Base Moves` | spin | 2; 0…10 |
| `Time Overhead Extra Moves` | spin | 40; 0…100 |
| `Time Ponder Bonus Percent` | spin | 25; 0…100 |
| `Time Falling Eval Base` | spin | 332; 0…1000 |
| `Time Falling Eval Factor` | spin | 6; 0…50 |
| `Time Falling Eval Divisor` | spin | 704; 100…2000 |
| `Time Stable Best Move Depth` | spin | 9; 0…50 |
| `Time Stable Ratio Percent` | spin | 194; 20…500 |
| `Time Unstable Ratio Percent` | spin | 91; 20…500 |
| `Time Previous Ratio Percent` | spin | 141; 20…500 |
| `Time Reduction Divisor Percent` | spin | 227; 20…500 |
| `Time Depth Fraction Percent` | spin | 60; 1…100 |
| `Mobility Knight 0 MG` | spin | -62; -512…512 |
| `Mobility Knight 0 EG` | spin | -81; -512…512 |
| `Mobility Knight 1 MG` | spin | -53; -512…512 |
| `Mobility Knight 1 EG` | spin | -56; -512…512 |
| `Mobility Knight 2 MG` | spin | -12; -512…512 |
| `Mobility Knight 2 EG` | spin | -30; -512…512 |
| `Mobility Knight 3 MG` | spin | -4; -512…512 |
| `Mobility Knight 3 EG` | spin | -14; -512…512 |
| `Mobility Knight 4 MG` | spin | 3; -512…512 |
| `Mobility Knight 4 EG` | spin | 8; -512…512 |
| `Mobility Knight 5 MG` | spin | 13; -512…512 |
| `Mobility Knight 5 EG` | spin | 15; -512…512 |
| `Mobility Knight 6 MG` | spin | 22; -512…512 |
| `Mobility Knight 6 EG` | spin | 23; -512…512 |
| `Mobility Knight 7 MG` | spin | 28; -512…512 |
| `Mobility Knight 7 EG` | spin | 27; -512…512 |
| `Mobility Knight 8 MG` | spin | 33; -512…512 |
| `Mobility Knight 8 EG` | spin | 33; -512…512 |
| `Mobility Bishop 0 MG` | spin | -48; -512…512 |
| `Mobility Bishop 0 EG` | spin | -59; -512…512 |
| `Mobility Bishop 1 MG` | spin | -20; -512…512 |
| `Mobility Bishop 1 EG` | spin | -23; -512…512 |
| `Mobility Bishop 2 MG` | spin | 16; -512…512 |
| `Mobility Bishop 2 EG` | spin | -3; -512…512 |
| `Mobility Bishop 3 MG` | spin | 26; -512…512 |
| `Mobility Bishop 3 EG` | spin | 13; -512…512 |
| `Mobility Bishop 4 MG` | spin | 38; -512…512 |
| `Mobility Bishop 4 EG` | spin | 24; -512…512 |
| `Mobility Bishop 5 MG` | spin | 51; -512…512 |
| `Mobility Bishop 5 EG` | spin | 42; -512…512 |
| `Mobility Bishop 6 MG` | spin | 55; -512…512 |
| `Mobility Bishop 6 EG` | spin | 54; -512…512 |
| `Mobility Bishop 7 MG` | spin | 63; -512…512 |
| `Mobility Bishop 7 EG` | spin | 57; -512…512 |
| `Mobility Bishop 8 MG` | spin | 63; -512…512 |
| `Mobility Bishop 8 EG` | spin | 65; -512…512 |
| `Mobility Bishop 9 MG` | spin | 68; -512…512 |
| `Mobility Bishop 9 EG` | spin | 73; -512…512 |
| `Mobility Bishop 10 MG` | spin | 81; -512…512 |
| `Mobility Bishop 10 EG` | spin | 78; -512…512 |
| `Mobility Bishop 11 MG` | spin | 81; -512…512 |
| `Mobility Bishop 11 EG` | spin | 86; -512…512 |
| `Mobility Bishop 12 MG` | spin | 91; -512…512 |
| `Mobility Bishop 12 EG` | spin | 88; -512…512 |
| `Mobility Bishop 13 MG` | spin | 98; -512…512 |
| `Mobility Bishop 13 EG` | spin | 97; -512…512 |
| `Mobility Rook 0 MG` | spin | -58; -512…512 |
| `Mobility Rook 0 EG` | spin | -76; -512…512 |
| `Mobility Rook 1 MG` | spin | -27; -512…512 |
| `Mobility Rook 1 EG` | spin | -18; -512…512 |
| `Mobility Rook 2 MG` | spin | -15; -512…512 |
| `Mobility Rook 2 EG` | spin | 28; -512…512 |
| `Mobility Rook 3 MG` | spin | -10; -512…512 |
| `Mobility Rook 3 EG` | spin | 55; -512…512 |
| `Mobility Rook 4 MG` | spin | -5; -512…512 |
| `Mobility Rook 4 EG` | spin | 69; -512…512 |
| `Mobility Rook 5 MG` | spin | -2; -512…512 |
| `Mobility Rook 5 EG` | spin | 82; -512…512 |
| `Mobility Rook 6 MG` | spin | 9; -512…512 |
| `Mobility Rook 6 EG` | spin | 112; -512…512 |
| `Mobility Rook 7 MG` | spin | 16; -512…512 |
| `Mobility Rook 7 EG` | spin | 118; -512…512 |
| `Mobility Rook 8 MG` | spin | 30; -512…512 |
| `Mobility Rook 8 EG` | spin | 132; -512…512 |
| `Mobility Rook 9 MG` | spin | 29; -512…512 |
| `Mobility Rook 9 EG` | spin | 142; -512…512 |
| `Mobility Rook 10 MG` | spin | 32; -512…512 |
| `Mobility Rook 10 EG` | spin | 155; -512…512 |
| `Mobility Rook 11 MG` | spin | 38; -512…512 |
| `Mobility Rook 11 EG` | spin | 165; -512…512 |
| `Mobility Rook 12 MG` | spin | 46; -512…512 |
| `Mobility Rook 12 EG` | spin | 166; -512…512 |
| `Mobility Rook 13 MG` | spin | 48; -512…512 |
| `Mobility Rook 13 EG` | spin | 169; -512…512 |
| `Mobility Rook 14 MG` | spin | 58; -512…512 |
| `Mobility Rook 14 EG` | spin | 171; -512…512 |
| `Mobility Queen 0 MG` | spin | -39; -512…512 |
| `Mobility Queen 0 EG` | spin | -36; -512…512 |
| `Mobility Queen 1 MG` | spin | -21; -512…512 |
| `Mobility Queen 1 EG` | spin | -15; -512…512 |
| `Mobility Queen 2 MG` | spin | 3; -512…512 |
| `Mobility Queen 2 EG` | spin | 8; -512…512 |
| `Mobility Queen 3 MG` | spin | 3; -512…512 |
| `Mobility Queen 3 EG` | spin | 18; -512…512 |
| `Mobility Queen 4 MG` | spin | 14; -512…512 |
| `Mobility Queen 4 EG` | spin | 34; -512…512 |
| `Mobility Queen 5 MG` | spin | 22; -512…512 |
| `Mobility Queen 5 EG` | spin | 54; -512…512 |
| `Mobility Queen 6 MG` | spin | 28; -512…512 |
| `Mobility Queen 6 EG` | spin | 61; -512…512 |
| `Mobility Queen 7 MG` | spin | 41; -512…512 |
| `Mobility Queen 7 EG` | spin | 73; -512…512 |
| `Mobility Queen 8 MG` | spin | 43; -512…512 |
| `Mobility Queen 8 EG` | spin | 79; -512…512 |
| `Mobility Queen 9 MG` | spin | 48; -512…512 |
| `Mobility Queen 9 EG` | spin | 92; -512…512 |
| `Mobility Queen 10 MG` | spin | 56; -512…512 |
| `Mobility Queen 10 EG` | spin | 94; -512…512 |
| `Mobility Queen 11 MG` | spin | 60; -512…512 |
| `Mobility Queen 11 EG` | spin | 104; -512…512 |
| `Mobility Queen 12 MG` | spin | 60; -512…512 |
| `Mobility Queen 12 EG` | spin | 113; -512…512 |
| `Mobility Queen 13 MG` | spin | 66; -512…512 |
| `Mobility Queen 13 EG` | spin | 120; -512…512 |
| `Mobility Queen 14 MG` | spin | 67; -512…512 |
| `Mobility Queen 14 EG` | spin | 123; -512…512 |
| `Mobility Queen 15 MG` | spin | 70; -512…512 |
| `Mobility Queen 15 EG` | spin | 126; -512…512 |
| `Mobility Queen 16 MG` | spin | 71; -512…512 |
| `Mobility Queen 16 EG` | spin | 133; -512…512 |
| `Mobility Queen 17 MG` | spin | 73; -512…512 |
| `Mobility Queen 17 EG` | spin | 136; -512…512 |
| `Mobility Queen 18 MG` | spin | 79; -512…512 |
| `Mobility Queen 18 EG` | spin | 140; -512…512 |
| `Mobility Queen 19 MG` | spin | 88; -512…512 |
| `Mobility Queen 19 EG` | spin | 143; -512…512 |
| `Mobility Queen 20 MG` | spin | 88; -512…512 |
| `Mobility Queen 20 EG` | spin | 148; -512…512 |
| `Mobility Queen 21 MG` | spin | 99; -512…512 |
| `Mobility Queen 21 EG` | spin | 166; -512…512 |
| `Mobility Queen 22 MG` | spin | 102; -512…512 |
| `Mobility Queen 22 EG` | spin | 170; -512…512 |
| `Mobility Queen 23 MG` | spin | 102; -512…512 |
| `Mobility Queen 23 EG` | spin | 175; -512…512 |
| `Mobility Queen 24 MG` | spin | 106; -512…512 |
| `Mobility Queen 24 EG` | spin | 184; -512…512 |
| `Mobility Queen 25 MG` | spin | 109; -512…512 |
| `Mobility Queen 25 EG` | spin | 191; -512…512 |
| `Mobility Queen 26 MG` | spin | 113; -512…512 |
| `Mobility Queen 26 EG` | spin | 206; -512…512 |
| `Mobility Queen 27 MG` | spin | 116; -512…512 |
| `Mobility Queen 27 EG` | spin | 212; -512…512 |
| `Rook Semi Open File MG` | spin | 21; -256…256 |
| `Rook Semi Open File EG` | spin | 4; -256…256 |
| `Rook Open File MG` | spin | 47; -256…256 |
| `Rook Open File EG` | spin | 25; -256…256 |
| `Threat Minor Pawn MG` | spin | 6; -256…256 |
| `Threat Minor Pawn EG` | spin | 32; -256…256 |
| `Threat Rook Pawn MG` | spin | 3; -256…256 |
| `Threat Rook Pawn EG` | spin | 44; -256…256 |
| `Threat Minor Knight MG` | spin | 59; -256…256 |
| `Threat Minor Knight EG` | spin | 41; -256…256 |
| `Threat Rook Knight MG` | spin | 38; -256…256 |
| `Threat Rook Knight EG` | spin | 71; -256…256 |
| `Threat Minor Bishop MG` | spin | 79; -256…256 |
| `Threat Minor Bishop EG` | spin | 56; -256…256 |
| `Threat Rook Bishop MG` | spin | 38; -256…256 |
| `Threat Rook Bishop EG` | spin | 61; -256…256 |
| `Threat Minor Rook MG` | spin | 90; -256…256 |
| `Threat Minor Rook EG` | spin | 119; -256…256 |
| `Threat Rook Rook MG` | spin | 0; -256…256 |
| `Threat Rook Rook EG` | spin | 38; -256…256 |
| `Threat Minor Queen MG` | spin | 79; -256…256 |
| `Threat Minor Queen EG` | spin | 161; -256…256 |
| `Threat Rook Queen MG` | spin | 51; -256…256 |
| `Threat Rook Queen EG` | spin | 38; -256…256 |
| `Passed Rank 2 MG` | spin | 10; -512…512 |
| `Passed Rank 2 EG` | spin | 28; -512…512 |
| `Pawn Connected Rank 2` | spin | 7; -128…256 |
| `Passed Rank 3 MG` | spin | 17; -512…512 |
| `Passed Rank 3 EG` | spin | 33; -512…512 |
| `Pawn Connected Rank 3` | spin | 8; -128…256 |
| `Passed Rank 4 MG` | spin | 15; -512…512 |
| `Passed Rank 4 EG` | spin | 41; -512…512 |
| `Pawn Connected Rank 4` | spin | 12; -128…256 |
| `Passed Rank 5 MG` | spin | 62; -512…512 |
| `Passed Rank 5 EG` | spin | 72; -512…512 |
| `Pawn Connected Rank 5` | spin | 29; -128…256 |
| `Passed Rank 6 MG` | spin | 168; -512…512 |
| `Passed Rank 6 EG` | spin | 177; -512…512 |
| `Pawn Connected Rank 6` | spin | 48; -128…256 |
| `Passed Rank 7 MG` | spin | 276; -512…512 |
| `Passed Rank 7 EG` | spin | 260; -512…512 |
| `Pawn Connected Rank 7` | spin | 86; -128…256 |
| `King Shelter File A Rank 1` | spin | -6; -512…512 |
| `King Storm File A Rank 1` | spin | 85; -512…512 |
| `King Shelter File A Rank 2` | spin | 81; -512…512 |
| `King Storm File A Rank 2` | spin | -289; -512…512 |
| `King Shelter File A Rank 3` | spin | 93; -512…512 |
| `King Storm File A Rank 3` | spin | -166; -512…512 |
| `King Shelter File A Rank 4` | spin | 58; -512…512 |
| `King Storm File A Rank 4` | spin | 97; -512…512 |
| `King Shelter File A Rank 5` | spin | 39; -512…512 |
| `King Storm File A Rank 5` | spin | 50; -512…512 |
| `King Shelter File A Rank 6` | spin | 18; -512…512 |
| `King Storm File A Rank 6` | spin | 45; -512…512 |
| `King Shelter File A Rank 7` | spin | 25; -512…512 |
| `King Storm File A Rank 7` | spin | 50; -512…512 |
| `King Shelter File B Rank 1` | spin | -43; -512…512 |
| `King Storm File B Rank 1` | spin | 46; -512…512 |
| `King Shelter File B Rank 2` | spin | 61; -512…512 |
| `King Storm File B Rank 2` | spin | -25; -512…512 |
| `King Shelter File B Rank 3` | spin | 35; -512…512 |
| `King Storm File B Rank 3` | spin | 122; -512…512 |
| `King Shelter File B Rank 4` | spin | -49; -512…512 |
| `King Storm File B Rank 4` | spin | 45; -512…512 |
| `King Shelter File B Rank 5` | spin | -29; -512…512 |
| `King Storm File B Rank 5` | spin | 37; -512…512 |
| `King Shelter File B Rank 6` | spin | -11; -512…512 |
| `King Storm File B Rank 6` | spin | -10; -512…512 |
| `King Shelter File B Rank 7` | spin | -63; -512…512 |
| `King Storm File B Rank 7` | spin | 20; -512…512 |
| `King Shelter File C Rank 1` | spin | -10; -512…512 |
| `King Storm File C Rank 1` | spin | -6; -512…512 |
| `King Shelter File C Rank 2` | spin | 75; -512…512 |
| `King Storm File C Rank 2` | spin | 51; -512…512 |
| `King Shelter File C Rank 3` | spin | 23; -512…512 |
| `King Storm File C Rank 3` | spin | 168; -512…512 |
| `King Shelter File C Rank 4` | spin | -2; -512…512 |
| `King Storm File C Rank 4` | spin | 34; -512…512 |
| `King Shelter File C Rank 5` | spin | 32; -512…512 |
| `King Storm File C Rank 5` | spin | -2; -512…512 |
| `King Shelter File C Rank 6` | spin | 3; -512…512 |
| `King Storm File C Rank 6` | spin | -22; -512…512 |
| `King Shelter File C Rank 7` | spin | -45; -512…512 |
| `King Storm File C Rank 7` | spin | -14; -512…512 |
| `King Shelter File D Rank 1` | spin | -39; -512…512 |
| `King Storm File D Rank 1` | spin | -15; -512…512 |
| `King Shelter File D Rank 2` | spin | -13; -512…512 |
| `King Storm File D Rank 2` | spin | -11; -512…512 |
| `King Shelter File D Rank 3` | spin | -29; -512…512 |
| `King Storm File D Rank 3` | spin | 101; -512…512 |
| `King Shelter File D Rank 4` | spin | -52; -512…512 |
| `King Storm File D Rank 4` | spin | 4; -512…512 |
| `King Shelter File D Rank 5` | spin | -48; -512…512 |
| `King Storm File D Rank 5` | spin | 11; -512…512 |
| `King Shelter File D Rank 6` | spin | -67; -512…512 |
| `King Storm File D Rank 6` | spin | -15; -512…512 |
| `King Shelter File D Rank 7` | spin | -166; -512…512 |
| `King Storm File D Rank 7` | spin | -29; -512…512 |
| `Material Ours BishopPair BishopPair` | spin | 1438; -2048…2048 |
| `Material Ours Pawn BishopPair` | spin | 40; -2048…2048 |
| `Material Theirs Pawn BishopPair` | spin | 36; -2048…2048 |
| `Material Ours Pawn Pawn` | spin | 38; -2048…2048 |
| `Material Ours Knight BishopPair` | spin | 32; -2048…2048 |
| `Material Theirs Knight BishopPair` | spin | 9; -2048…2048 |
| `Material Ours Knight Pawn` | spin | 255; -2048…2048 |
| `Material Theirs Knight Pawn` | spin | 63; -2048…2048 |
| `Material Ours Knight Knight` | spin | -62; -2048…2048 |
| `Material Ours Bishop BishopPair` | spin | 0; -2048…2048 |
| `Material Theirs Bishop BishopPair` | spin | 59; -2048…2048 |
| `Material Ours Bishop Pawn` | spin | 104; -2048…2048 |
| `Material Theirs Bishop Pawn` | spin | 65; -2048…2048 |
| `Material Ours Bishop Knight` | spin | 4; -2048…2048 |
| `Material Theirs Bishop Knight` | spin | 42; -2048…2048 |
| `Material Ours Bishop Bishop` | spin | 0; -2048…2048 |
| `Material Ours Rook BishopPair` | spin | -26; -2048…2048 |
| `Material Theirs Rook BishopPair` | spin | 46; -2048…2048 |
| `Material Ours Rook Pawn` | spin | -2; -2048…2048 |
| `Material Theirs Rook Pawn` | spin | 39; -2048…2048 |
| `Material Ours Rook Knight` | spin | 47; -2048…2048 |
| `Material Theirs Rook Knight` | spin | 24; -2048…2048 |
| `Material Ours Rook Bishop` | spin | 105; -2048…2048 |
| `Material Theirs Rook Bishop` | spin | -24; -2048…2048 |
| `Material Ours Rook Rook` | spin | -208; -2048…2048 |
| `Material Ours Queen BishopPair` | spin | -189; -2048…2048 |
| `Material Theirs Queen BishopPair` | spin | 97; -2048…2048 |
| `Material Ours Queen Pawn` | spin | 24; -2048…2048 |
| `Material Theirs Queen Pawn` | spin | 100; -2048…2048 |
| `Material Ours Queen Knight` | spin | 117; -2048…2048 |
| `Material Theirs Queen Knight` | spin | -42; -2048…2048 |
| `Material Ours Queen Bishop` | spin | 133; -2048…2048 |
| `Material Theirs Queen Bishop` | spin | 137; -2048…2048 |
| `Material Ours Queen Rook` | spin | -134; -2048…2048 |
| `Material Theirs Queen Rook` | spin | 268; -2048…2048 |
| `Material Ours Queen Queen` | spin | -6; -2048…2048 |
| `Endgame Push Edge A1` | spin | 100; 0…256 |
| `Endgame Push Corner A1` | spin | 6400; 0…10000 |
| `Endgame Push Edge B1` | spin | 90; 0…256 |
| `Endgame Push Corner B1` | spin | 6080; 0…10000 |
| `Endgame Push Edge C1` | spin | 80; 0…256 |
| `Endgame Push Corner C1` | spin | 5760; 0…10000 |
| `Endgame Push Edge D1` | spin | 70; 0…256 |
| `Endgame Push Corner D1` | spin | 5440; 0…10000 |
| `Endgame Push Edge E1` | spin | 70; 0…256 |
| `Endgame Push Corner E1` | spin | 5120; 0…10000 |
| `Endgame Push Edge F1` | spin | 80; 0…256 |
| `Endgame Push Corner F1` | spin | 4800; 0…10000 |
| `Endgame Push Edge G1` | spin | 90; 0…256 |
| `Endgame Push Corner G1` | spin | 4480; 0…10000 |
| `Endgame Push Edge H1` | spin | 100; 0…256 |
| `Endgame Push Corner H1` | spin | 4160; 0…10000 |
| `Endgame Push Edge A2` | spin | 90; 0…256 |
| `Endgame Push Corner A2` | spin | 6080; 0…10000 |
| `Endgame Push Edge B2` | spin | 70; 0…256 |
| `Endgame Push Corner B2` | spin | 5760; 0…10000 |
| `Endgame Push Edge C2` | spin | 60; 0…256 |
| `Endgame Push Corner C2` | spin | 5440; 0…10000 |
| `Endgame Push Edge D2` | spin | 50; 0…256 |
| `Endgame Push Corner D2` | spin | 5120; 0…10000 |
| `Endgame Push Edge E2` | spin | 50; 0…256 |
| `Endgame Push Corner E2` | spin | 4800; 0…10000 |
| `Endgame Push Edge F2` | spin | 60; 0…256 |
| `Endgame Push Corner F2` | spin | 4480; 0…10000 |
| `Endgame Push Edge G2` | spin | 70; 0…256 |
| `Endgame Push Corner G2` | spin | 4160; 0…10000 |
| `Endgame Push Edge H2` | spin | 90; 0…256 |
| `Endgame Push Corner H2` | spin | 4480; 0…10000 |
| `Endgame Push Edge A3` | spin | 80; 0…256 |
| `Endgame Push Corner A3` | spin | 5760; 0…10000 |
| `Endgame Push Edge B3` | spin | 60; 0…256 |
| `Endgame Push Corner B3` | spin | 5440; 0…10000 |
| `Endgame Push Edge C3` | spin | 40; 0…256 |
| `Endgame Push Corner C3` | spin | 4960; 0…10000 |
| `Endgame Push Edge D3` | spin | 30; 0…256 |
| `Endgame Push Corner D3` | spin | 4480; 0…10000 |
| `Endgame Push Edge E3` | spin | 30; 0…256 |
| `Endgame Push Corner E3` | spin | 4480; 0…10000 |
| `Endgame Push Edge F3` | spin | 40; 0…256 |
| `Endgame Push Corner F3` | spin | 4000; 0…10000 |
| `Endgame Push Edge G3` | spin | 60; 0…256 |
| `Endgame Push Corner G3` | spin | 4480; 0…10000 |
| `Endgame Push Edge H3` | spin | 80; 0…256 |
| `Endgame Push Corner H3` | spin | 4800; 0…10000 |
| `Endgame Push Edge A4` | spin | 70; 0…256 |
| `Endgame Push Corner A4` | spin | 5440; 0…10000 |
| `Endgame Push Edge B4` | spin | 50; 0…256 |
| `Endgame Push Corner B4` | spin | 5120; 0…10000 |
| `Endgame Push Edge C4` | spin | 30; 0…256 |
| `Endgame Push Corner C4` | spin | 4480; 0…10000 |
| `Endgame Push Edge D4` | spin | 20; 0…256 |
| `Endgame Push Corner D4` | spin | 3840; 0…10000 |
| `Endgame Push Edge E4` | spin | 20; 0…256 |
| `Endgame Push Corner E4` | spin | 3520; 0…10000 |
| `Endgame Push Edge F4` | spin | 30; 0…256 |
| `Endgame Push Corner F4` | spin | 4480; 0…10000 |
| `Endgame Push Edge G4` | spin | 50; 0…256 |
| `Endgame Push Corner G4` | spin | 4800; 0…10000 |
| `Endgame Push Edge H4` | spin | 70; 0…256 |
| `Endgame Push Corner H4` | spin | 5120; 0…10000 |
| `Endgame Push Edge A5` | spin | 70; 0…256 |
| `Endgame Push Corner A5` | spin | 5120; 0…10000 |
| `Endgame Push Edge B5` | spin | 50; 0…256 |
| `Endgame Push Corner B5` | spin | 4800; 0…10000 |
| `Endgame Push Edge C5` | spin | 30; 0…256 |
| `Endgame Push Corner C5` | spin | 4480; 0…10000 |
| `Endgame Push Edge D5` | spin | 20; 0…256 |
| `Endgame Push Corner D5` | spin | 3520; 0…10000 |
| `Endgame Push Edge E5` | spin | 20; 0…256 |
| `Endgame Push Corner E5` | spin | 3840; 0…10000 |
| `Endgame Push Edge F5` | spin | 30; 0…256 |
| `Endgame Push Corner F5` | spin | 4480; 0…10000 |
| `Endgame Push Edge G5` | spin | 50; 0…256 |
| `Endgame Push Corner G5` | spin | 5120; 0…10000 |
| `Endgame Push Edge H5` | spin | 70; 0…256 |
| `Endgame Push Corner H5` | spin | 5440; 0…10000 |
| `Endgame Push Edge A6` | spin | 80; 0…256 |
| `Endgame Push Corner A6` | spin | 4800; 0…10000 |
| `Endgame Push Edge B6` | spin | 60; 0…256 |
| `Endgame Push Corner B6` | spin | 4480; 0…10000 |
| `Endgame Push Edge C6` | spin | 40; 0…256 |
| `Endgame Push Corner C6` | spin | 4000; 0…10000 |
| `Endgame Push Edge D6` | spin | 30; 0…256 |
| `Endgame Push Corner D6` | spin | 4480; 0…10000 |
| `Endgame Push Edge E6` | spin | 30; 0…256 |
| `Endgame Push Corner E6` | spin | 4480; 0…10000 |
| `Endgame Push Edge F6` | spin | 40; 0…256 |
| `Endgame Push Corner F6` | spin | 4960; 0…10000 |
| `Endgame Push Edge G6` | spin | 60; 0…256 |
| `Endgame Push Corner G6` | spin | 5440; 0…10000 |
| `Endgame Push Edge H6` | spin | 80; 0…256 |
| `Endgame Push Corner H6` | spin | 5760; 0…10000 |
| `Endgame Push Edge A7` | spin | 90; 0…256 |
| `Endgame Push Corner A7` | spin | 4480; 0…10000 |
| `Endgame Push Edge B7` | spin | 70; 0…256 |
| `Endgame Push Corner B7` | spin | 4160; 0…10000 |
| `Endgame Push Edge C7` | spin | 60; 0…256 |
| `Endgame Push Corner C7` | spin | 4480; 0…10000 |
| `Endgame Push Edge D7` | spin | 50; 0…256 |
| `Endgame Push Corner D7` | spin | 4800; 0…10000 |
| `Endgame Push Edge E7` | spin | 50; 0…256 |
| `Endgame Push Corner E7` | spin | 5120; 0…10000 |
| `Endgame Push Edge F7` | spin | 60; 0…256 |
| `Endgame Push Corner F7` | spin | 5440; 0…10000 |
| `Endgame Push Edge G7` | spin | 70; 0…256 |
| `Endgame Push Corner G7` | spin | 5760; 0…10000 |
| `Endgame Push Edge H7` | spin | 90; 0…256 |
| `Endgame Push Corner H7` | spin | 6080; 0…10000 |
| `Endgame Push Edge A8` | spin | 100; 0…256 |
| `Endgame Push Corner A8` | spin | 4160; 0…10000 |
| `Endgame Push Edge B8` | spin | 90; 0…256 |
| `Endgame Push Corner B8` | spin | 4480; 0…10000 |
| `Endgame Push Edge C8` | spin | 80; 0…256 |
| `Endgame Push Corner C8` | spin | 4800; 0…10000 |
| `Endgame Push Edge D8` | spin | 70; 0…256 |
| `Endgame Push Corner D8` | spin | 5120; 0…10000 |
| `Endgame Push Edge E8` | spin | 70; 0…256 |
| `Endgame Push Corner E8` | spin | 5440; 0…10000 |
| `Endgame Push Edge F8` | spin | 80; 0…256 |
| `Endgame Push Corner F8` | spin | 5760; 0…10000 |
| `Endgame Push Edge G8` | spin | 90; 0…256 |
| `Endgame Push Corner G8` | spin | 6080; 0…10000 |
| `Endgame Push Edge H8` | spin | 100; 0…256 |
| `Endgame Push Corner H8` | spin | 6400; 0…10000 |
| `Endgame Push Away 1` | spin | 5; 0…256 |
| `Endgame Push Close 2` | spin | 100; 0…256 |
| `Endgame Push Away 2` | spin | 20; 0…256 |
| `Endgame Push Close 3` | spin | 80; 0…256 |
| `Endgame Push Away 3` | spin | 40; 0…256 |
| `Endgame Push Close 4` | spin | 60; 0…256 |
| `Endgame Push Away 4` | spin | 60; 0…256 |
| `Endgame Push Close 5` | spin | 40; 0…256 |
| `Endgame Push Away 5` | spin | 80; 0…256 |
| `Endgame Push Close 6` | spin | 20; 0…256 |
| `Endgame Push Away 6` | spin | 90; 0…256 |
| `Endgame Push Close 7` | spin | 10; 0…256 |
| `Endgame Push Away 7` | spin | 100; 0…256 |
| `Endgame KRPPKRP Rank 2` | spin | 9; 0…64 |
| `Endgame KRPPKRP Rank 3` | spin | 10; 0…64 |
| `Endgame KRPPKRP Rank 4` | spin | 14; 0…64 |
| `Endgame KRPPKRP Rank 5` | spin | 21; 0…64 |
| `Endgame KRPPKRP Rank 6` | spin | 44; 0…64 |
| `Endgame Function KNNK` | check | true |
| `Endgame Function KNNKP` | check | true |
| `Endgame Function KXK` | check | true |
| `Endgame Function KBNK` | check | true |
| `Endgame Function KPK` | check | true |
| `Endgame Function KRKP` | check | true |
| `Endgame Function KRKB` | check | true |
| `Endgame Function KRKN` | check | true |
| `Endgame Function KQKP` | check | true |
| `Endgame Function KQKR` | check | true |
| `Endgame Function KBPsK` | check | true |
| `Endgame Function KQKRPs` | check | true |
| `Endgame Function KRPKR` | check | true |
| `Endgame Function KRPKB` | check | true |
| `Endgame Function KRPPKRP` | check | true |
| `Endgame Function KPsK` | check | true |
| `Endgame Function KBPKB` | check | true |
| `Endgame Function KBPPKB` | check | true |
| `Endgame Function KBPKN` | check | true |
| `Endgame Function KNPK` | check | true |
| `Endgame Function KNPKB` | check | true |
| `Endgame Function KPKP` | check | true |
| `Settings File` | string | stockfish-settings.ini |
| `Save Settings` | button | — |
| `Load Settings` | button | — |
