# Каталог параметров UCI

Движок объявляет **73 опции**: 41 прежняя настройка профиля,
10 новых и 22 дополнительных служебных поля. Таблица создана из команды `uci`:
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
| `King Attack Knight` | spin | 81; 0…200 |
| `King Attack Bishop` | spin | 52; 0…200 |
| `King Attack Rook` | spin | 44; 0…200 |
| `King Attack Queen` | spin | 10; 0…200 |
| `Pawn Structure Weight` | spin | 100; 0…200 |
| `Piece Activity Weight` | spin | 100; 0…200 |
| `Mobility Weight` | spin | 100; 0…200 |
| `King Safety Weight` | spin | 100; 0…200 |
| `Threats Weight` | spin | 100; 0…200 |
| `Space Weight` | spin | 100; 0…200 |
| `King Danger Weak Ring` | spin | 185; 0…500 |
| `King Danger Unsafe Checks` | spin | 148; 0…500 |
| `King Danger No Queen` | spin | 873; 0…2000 |
| `Initiative Both Flanks` | spin | 21; -64…64 |
| `Initiative Base` | spin | 100; 0…256 |
| `Eval Lazy` | check | true |
| `Search Razoring` | check | true |
| `Search Futility` | check | true |
| `Search Null Move` | check | true |
| `Search ProbCut` | check | true |
| `Search Move Count Pruning` | check | true |
| `Search Countermove Pruning` | check | true |
| `Search SEE Pruning` | check | true |
| `Search LMR` | check | true |
| `Search Check Extension` | check | true |
| `Search Quiescence Checks` | check | true |
| `Search LMR Percent` | spin | 100; 0…200 |
| `SuperDepth Extra Reduction` | spin | 1; 0…3 |
| `Sacrifice Search` | check | false |
| `Sacrifice Search Depth` | spin | 6; 1…12 |
| `Sacrifice Minimum Loss` | spin | 32; 0…1024 |
| `Sacrifice King Radius` | spin | 4; 0…7 |
| `Sacrifice Include Pawns` | check | true |
| `Sacrifice Pruning Protection` | check | true |
| `Sacrifice Depth Protection` | spin | 100; 0…100 |
| `Sacrifice Move Ordering` | spin | 4000; 0…20000 |
| `Sacrifice Check Extension` | check | false |
| `Attack Coordination` | spin | 0; 0…32 |
| `Settings File` | string | stockfish-setting.ini |
| `Save Settings` | button | — |
| `Load Settings` | button | — |
