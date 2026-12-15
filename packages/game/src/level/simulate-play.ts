import {createArray, type SeededRandom} from '@augment-vir/common';
import {type Level} from './level.js';
import {
    createPlayState,
    fitsOpenBucket,
    getFreeItems,
    getOpenTags,
    PlayStatus,
    tapItem,
    type PlayState,
} from './play-rules.js';
import {randomPick} from './random.js';

/**
 * Plays a level the way a careless player would: a tray item that fits a bucket first, else any
 * uncovered item that fits a bucket, else any uncovered item. Returns how the game ended.
 */
export function playCarelessly({
    level,
    random,
}: Readonly<{
    level: Readonly<Level>;
    random: SeededRandom;
}>) {
    return playFrom({
        level,
        random,
        playState: createPlayState(level),
    });
}

/** Keeps tapping from `playState` until the game ends. */
function playFrom({
    level,
    random,
    playState,
}: Readonly<{
    level: Readonly<Level>;
    random: SeededRandom;
    playState: Readonly<PlayState>;
}>): PlayStatus {
    // The return type is annotated because this function is recursive.
    if (playState.status !== PlayStatus.Playing) {
        return playState.status;
    }
    const freeItems = getFreeItems({
        level,
        removedItemIds: playState.moves,
    });
    const openTags = getOpenTags(playState.buckets);
    const fittingItems = freeItems.filter((item) => fitsOpenBucket(openTags, item));
    const picked =
        playState.buckets.tray.find((entry) => openTags.includes(entry.tag)) ||
        randomPick(random, fittingItems.length ? fittingItems : freeItems);
    return picked
        ? playFrom({
              level,
              random,
              playState: tapItem({
                  level,
                  playState,
                  itemId: picked.id,
              }).playState,
          })
        : playState.status;
}

/** Plays `level` carelessly `playCount` times and returns the share of plays that lost. */
export function measureCarelessLossRate({
    level,
    random,
    playCount,
}: Readonly<{
    level: Readonly<Level>;
    random: SeededRandom;
    playCount: number;
}>) {
    const lossCount = createArray(playCount, () => {
        return playCarelessly({
            level,
            random,
        });
    }).filter((status) => status === PlayStatus.Lost).length;
    return lossCount / playCount;
}
