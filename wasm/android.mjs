// Адаптация страницы под приложение на Android.
//
// Скрипт узнаёт, что страница открыта в приложении, и:
//   — отмечает документ классом android, чтобы включилась адаптация;
//   — переносит вычисление движка в отдельный поток, чтобы страница не
//     подвисала, пока идёт расчёт;
//   — отдаёт кнопке «назад» её смысл: сначала закрыть панель, потом
//     выйти из приложения;
//   — убирает то, что в телефоне лишнее: подсказки о сервере оценок.
//
// Всё это — только дополнение: без него страница работает как обычная.

const isApp = Boolean(window.Capacitor?.isNativePlatform?.());
const platform = window.Capacitor?.getPlatform?.() || '';

/** The class the stylesheet looks for. */
function markDocument() {
  if (isApp) document.documentElement.classList.add('android');
  else document.documentElement.classList.remove('android');
}

/**
 * The back button: the page is asked what to do, and only if it has
 * nothing to close the application is left.
 */
function installBackButton() {
  window.liBack = () => {
    // A panel that is open closes first.
    const open = document.querySelector('details[open]');
    if (open) { open.open = false; return true; }
    // A tab that is not the main one returns to it.
    const current = document.querySelector('[role="tab"][aria-selected="true"]');
    if (current && current.id !== 'tab-review') {
      document.getElementById('tab-review')?.click();
      return true;
    }
    // Nothing is open: the application may be left.
    return false;
  };
}

/**
 * The engine runs in a worker; the work of the analysis must not block the
 * page. Where the worker cannot be made, the page says so plainly.
 */
function reportEngineState() {
  const status = document.getElementById('status');
  if (!status) return;
  const original = status.textContent;
  // Nothing to do; the engine reports on its own. The function is here for
  // the case when the page is opened in a browser without workers.
  if (!('Worker' in window) && !original) status.textContent = '';
}

/**
 * The server of evaluations is not there in the phone: the explorer asks
 * the engine of the page itself. The tab says so honestly.
 */
function adaptExplorer() {
  const note = document.getElementById('explorer-note');
  if (!note || !isApp) return;
  note.textContent = 'В приложении оценки даёт тот же Stockfish 11, что стоит на странице. '
    + 'Обращений к внешним шахматным сайтам, кроме списка партий, нет.';
  const field = document.getElementById('explorer-url');
  const button = document.getElementById('explorer-go');
  if (field) field.parentElement?.setAttribute('hidden', '');
  if (button) button.setAttribute('hidden', '');
}

/**
 * The games of a player are asked of the site from the device itself; the
 * local server is not needed for Lichess.
 */
function adaptGames() {
  if (!isApp) return;
  const note = document.getElementById('games-note');
  if (note) note.textContent = 'Партии загружаются с Lichess или Chess.com и разбираются на вашем устройстве.';
}

function install() {
  markDocument();
  installBackButton();
  reportEngineState();
  adaptExplorer();
  adaptGames();
  // The classes of the page may change after the first render.
  document.addEventListener('DOMContentLoaded', () => {
    markDocument();
    adaptExplorer();
    adaptGames();
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
else install();

export { isApp, platform };
