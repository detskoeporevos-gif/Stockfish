#!/usr/bin/env python3
"""Export the engine's declared UCI option defaults/ranges as a Markdown catalog.

Usage: python tools/export_uci_options.py path/to/stockfish docs/engine-options.ru.md
       python tools/export_uci_options.py path/to/stockfish docs/engine-options.ru.md --check
"""
import re
import subprocess
import sys
from pathlib import Path


def catalog(executable):
    result = subprocess.run(
        [str(Path(executable).resolve())], input="uci\nquit\n", text=True,
        encoding="utf-8", stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        timeout=30, check=True,
    )
    entries = []
    for line in result.stdout.splitlines():
        match = re.fullmatch(r"option name (.+) type (spin|check|string|combo|button)(?: (.*))?", line)
        if match:
            entries.append(match.groups())
    if len(entries) != 73 or "uciok" not in result.stdout.splitlines():
        raise RuntimeError(f"unexpected UCI option list: got {len(entries)}, expected 73")
    out = [
        "# Каталог параметров UCI", "",
        f"Движок объявляет **{len(entries)} опции**: 41 прежняя настройка профиля,",
        "10 новых и 22 дополнительных служебных поля. Таблица создана из команды `uci`:",
        "это заводские значения и диапазоны, а не текущие значения загруженного профиля.",
        "Назначение групп, правила индексации и примеры описаны в",
        "[руководстве по настройкам](engine-settings.ru.md).", "",
        "`MG` — миттельшпиль, `EG` — эндшпиль; единицы коэффициентов внутренние.",
        "`check` — переключатель, `spin` — целое, `button` — действие, `string` — строка.", "",
        "| Опция | Тип | По умолчанию и диапазон |", "|---|---|---|",
    ]
    for name, kind, details in entries:
        details = details or "—"
        if kind == "spin":
            m = re.fullmatch(r"default (-?\d+) min (-?\d+) max (-?\d+)", details)
            if not m:
                raise ValueError((name, details))
            details = f"{m.group(1)}; {m.group(2)}…{m.group(3)}"
        elif kind == "check":
            details = details.removeprefix("default ")
        elif kind == "string":
            details = details.removeprefix("default ") or "пустая строка"
        elif kind == "combo":
            details = details.removeprefix("default ").replace(" var ", "; ")
        details = details.replace("|", "\\|")
        out.append(f"| `{name}` | {kind} | {details} |")
    return "\n".join(out) + "\n"


def main():
    if len(sys.argv) not in (3, 4):
        raise SystemExit(__doc__)
    content = catalog(sys.argv[1])
    path = Path(sys.argv[2])
    if len(sys.argv) == 4:
        if sys.argv[3] != "--check":
            raise SystemExit(__doc__)
        if not path.exists() or path.read_text(encoding="utf-8") != content:
            raise SystemExit("UCI catalog is out of date: " + str(path))
        print("UCI catalog is up to date")
    else:
        path.write_text(content, encoding="utf-8", newline="\n")
        print("Wrote", path)


if __name__ == "__main__":
    main()
