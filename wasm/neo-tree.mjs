// Keep derived coach verdicts in step with the search results on the analysis
// tree. A verdict depends on the previous verdict as well as on the two
// positions (Neo can mark a missed punishment several plies later).
import { isAutomaticGameOver } from './analysis.mjs';
import { gameForLine, pathTo, positionForNode } from './game-tree.mjs';
import { neoFromComparison, neoFromPositions } from './neo-adapter.mjs';

// Call after replacing/removing a position or move result. Refresh the node and
// its dependants in parent-before-child order, including all variations. An
// independently calculated move comparison takes precedence over cached
// position searches. Uncertain verdicts are never supplied as history.
export function refreshNeo(tree, start, onError = error => console.warn('Не удалось построить разбор тренера:', error)) {
  if (!tree?.nodes.includes(start)) return;
  const pending = [{ item: start, forceChildren: true }];
  while (pending.length) {
    const { item, forceChildren } = pending.pop();
    const oldReview = item.neo;
    if (item.move) {
      const previous = item.parent.neo && !item.parent.neo.uncertain ? item.parent.neo.verdict : null;
      let review = null;
      try {
        if (item.result) {
          const game = gameForLine(tree, pathTo(item));
          review = neoFromComparison(game, item.ply - 1, item.result, previous);
        } else if (item.parent.positionResult) {
          const position = positionForNode(tree, item);
          if (item.positionResult || isAutomaticGameOver(position.chess, position.game.positionKeys))
            review = neoFromPositions(position.game, item.ply - 1, item.parent.positionResult, item.positionResult, previous);
        }
      } catch (error) { onError(error, item); }
      item.neo = review;
    }
    // If a node had/has a verdict, its children may depend on that verdict.
    // The start's own position result may also have changed, even when it has
    // no verdict, so visit its immediate children unconditionally.
    if (forceChildren || oldReview || item.neo)
      for (let i = item.children.length - 1; i >= 0; i--)
        pending.push({ item: item.children[i], forceChildren: false });
  }
}
