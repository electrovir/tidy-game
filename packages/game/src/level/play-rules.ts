import {assertWrap} from '@augment-vir/assert';
import {type SelectFrom} from '@augment-vir/common';
import {type BucketTag} from './bucket-tag.js';
import {isCreatureItem, type Level, type LevelItem} from './level.js';

/** An item that belongs in a bucket. */
export type TaggedItem = {
    id: LevelItem['id'];
    tag: BucketTag;
};

/** One bucket on screen, waiting for items with its tag. */
export type ActiveBucket = Level['bucketQueue'][number] & {
    /** Ids of the items already in this bucket, in the order they arrived. */
    itemIds: LevelItem['id'][];
};

/** Which buckets are showing, which are still queued, and what sits in the tray. */
export type BucketsState = {
    /** One entry per bucket position on screen. `undefined` once the queue has run dry. */
    slots: (ActiveBucket | undefined)[];
    queue: Level['bucketQueue'];
    tray: TaggedItem[];
};

export enum PlayStatus {
    Playing = 'playing',
    Won = 'won',
    /** The tray is full and no uncovered item fits a bucket. */
    Lost = 'lost',
}

export type PlayState = {
    buckets: BucketsState;
    /**
     * Ids of the tapped items, in tap order. An item tapped into the tray and again out of it
     * appears twice.
     */
    moves: LevelItem['id'][];
    status: PlayStatus;
};

export enum PlayEventType {
    ItemToBucket = 'item-to-bucket',
    ItemToTray = 'item-to-tray',
    TrayToBucket = 'tray-to-bucket',
    BucketCompleted = 'bucket-completed',
    BucketArrived = 'bucket-arrived',
    /** A creature left the room. It goes to no bucket and takes no tray space. */
    CreatureCollected = 'creature-collected',
    /** The item is covered, or it fits no bucket and the tray is full. Nothing changed. */
    Refused = 'refused',
}

export type PlayEvent =
    | {
          type: PlayEventType.ItemToBucket | PlayEventType.TrayToBucket;
          buckets: BucketsState;
          itemId: LevelItem['id'];
          slotIndex: number;
      }
    | {
          type: PlayEventType.ItemToTray | PlayEventType.CreatureCollected | PlayEventType.Refused;
          itemId: LevelItem['id'];
      }
    | {
          type: PlayEventType.BucketCompleted;
          slotIndex: number;
      }
    | {
          type: PlayEventType.BucketArrived;
          buckets: BucketsState;
          slotIndex: number;
          tag: BucketTag;
      };

/** The level settings that the bucket and tray rules read. */
export type BucketRules = SelectFrom<
    Level,
    {bucketQueue: true; activeBucketCount: true; trayCapacity: true}
>;

export function createBucketsState(rules: Readonly<BucketRules>): BucketsState {
    const initial = rules.bucketQueue
        .filter(
            ({tag}, index) => rules.bucketQueue.findIndex((bucket) => bucket.tag === tag) === index,
        )
        .slice(0, rules.activeBucketCount);
    return {
        slots: initial.map((bucket) => {
            return {
                ...bucket,
                itemIds: [],
            };
        }),
        queue: rules.bucketQueue.filter((bucket) => !initial.includes(bucket)),
        tray: [],
    };
}

export function getOpenTags(buckets: Readonly<BucketsState>) {
    return buckets.slots.flatMap((slot) => {
        return slot && slot.itemIds.length < slot.size ? [slot.tag] : [];
    });
}

/** Whether an open bucket takes the item. Never true for a creature. */
export function fitsOpenBucket(
    openTags: ReadonlyArray<BucketTag>,
    item: Readonly<SelectFrom<LevelItem, {tag: true}>>,
) {
    return !!item.tag && openTags.includes(item.tag);
}

function settleBuckets(
    event: Readonly<Extract<PlayEvent, {itemId: LevelItem['id']; slotIndex: number}>>,
) {
    const {buckets, slotIndex} = event;
    const slot = buckets.slots[slotIndex];
    if (!slot || slot.itemIds.length < slot.size) {
        return {
            buckets,
            events: [event],
        };
    }
    const slots = buckets.slots.with(slotIndex, undefined);
    const queueIndex = buckets.queue.findIndex(({tag}) => !slots.some((slot) => slot?.tag === tag));
    const next = buckets.queue[queueIndex];
    const after = {
        ...buckets,
        slots: next
            ? slots.with(slotIndex, {
                  ...next,
                  itemIds: [],
              })
            : slots,
        queue: next ? buckets.queue.toSpliced(queueIndex, 1) : buckets.queue,
    };
    return {
        buckets: after,
        events: [
            event,
            {
                type: PlayEventType.BucketCompleted,
                slotIndex,
            } satisfies PlayEvent,
            ...(next
                ? [
                      {
                          type: PlayEventType.BucketArrived,
                          slotIndex,
                          tag: next.tag,
                          buckets: after,
                      } satisfies PlayEvent,
                  ]
                : []),
        ],
    };
}

function addToSlot(
    slots: ReadonlyArray<ActiveBucket | undefined>,
    slotIndex: number,
    itemId: LevelItem['id'],
) {
    return slots.map((slot, index) => {
        return index === slotIndex && slot
            ? {
                  ...slot,
                  itemIds: [
                      ...slot.itemIds,
                      itemId,
                  ],
              }
            : slot;
    });
}

/**
 * Moves an item out of the room into the first open bucket with its tag, or into the tray when no
 * bucket takes it. Coverage is not checked here; {@link tapItem} does that.
 */
export function pickItem({
    buckets,
    rules,
    item,
}: Readonly<{
    buckets: Readonly<BucketsState>;
    rules: Readonly<BucketRules>;
    item: Readonly<TaggedItem>;
}>) {
    const trayIndex = buckets.tray.findIndex(({id}) => id === item.id);
    const slotIndex = buckets.slots.findIndex(
        (slot) => slot?.tag === item.tag && slot.itemIds.length < slot.size,
    );
    if (slotIndex !== -1) {
        const after = {
            ...buckets,
            slots: addToSlot(buckets.slots, slotIndex, item.id),
            tray: trayIndex === -1 ? buckets.tray : buckets.tray.toSpliced(trayIndex, 1),
        };
        return settleBuckets({
            type: trayIndex === -1 ? PlayEventType.ItemToBucket : PlayEventType.TrayToBucket,
            buckets: after,
            itemId: item.id,
            slotIndex,
        });
    } else if (trayIndex === -1 && buckets.tray.length < rules.trayCapacity) {
        return {
            buckets: {
                ...buckets,
                tray: [
                    ...buckets.tray,
                    {
                        id: item.id,
                        tag: item.tag,
                    },
                ],
            },
            events: [
                {
                    type: PlayEventType.ItemToTray,
                    itemId: item.id,
                } satisfies PlayEvent,
            ],
        };
    } else {
        return undefined;
    }
}

export function createPlayState(level: Readonly<Level>): PlayState {
    return {
        buckets: createBucketsState(level),
        moves: [],
        status: PlayStatus.Playing,
    };
}

/** An item is free when no item still in the room covers it. */
export function isItemFree({
    level,
    removedItemIds,
    itemId,
}: Readonly<{
    level: Readonly<Level>;
    removedItemIds: ReadonlyArray<LevelItem['id']>;
    itemId: LevelItem['id'];
}>) {
    return (
        !removedItemIds.includes(itemId) &&
        assertWrap.isDefined(level.items[itemId]).coveredBy.every((covererId) => {
            return removedItemIds.includes(covererId);
        })
    );
}

export function getFreeItems({
    level,
    removedItemIds,
}: Readonly<{
    level: Readonly<Level>;
    removedItemIds: ReadonlyArray<LevelItem['id']>;
}>) {
    return level.items.filter((item) => {
        return isItemFree({
            level,
            removedItemIds,
            itemId: item.id,
        });
    });
}

function calculateStatus({
    level,
    buckets,
    removedItemIds,
}: Readonly<{
    level: Readonly<Level>;
    buckets: Readonly<BucketsState>;
    removedItemIds: ReadonlyArray<LevelItem['id']>;
}>) {
    if (buckets.slots.every((slot) => !slot)) {
        return PlayStatus.Won;
    } else if (buckets.tray.length < level.trayCapacity) {
        return PlayStatus.Playing;
    }

    const openTags = getOpenTags(buckets);
    const canMove =
        buckets.tray.some((item) => openTags.includes(item.tag)) ||
        getFreeItems({
            level,
            removedItemIds,
        }).some((item) => isCreatureItem(item) || fitsOpenBucket(openTags, item));

    return canMove ? PlayStatus.Playing : PlayStatus.Lost;
}

/** Applies a tap in the room or the tray. */
export function tapItem({
    level,
    playState,
    itemId,
}: Readonly<{
    level: Readonly<Level>;
    playState: Readonly<PlayState>;
    itemId: LevelItem['id'];
}>): {playState: PlayState; events: PlayEvent[]} {
    const item = level.items[itemId];
    const refused = {
        playState: {
            ...playState,
        },
        events: [
            {
                type: PlayEventType.Refused,
                itemId,
            } satisfies PlayEvent,
        ],
    };
    if (
        !item ||
        playState.status !== PlayStatus.Playing ||
        (!playState.buckets.tray.some((entry) => entry.id === itemId) &&
            !isItemFree({
                level,
                removedItemIds: playState.moves,
                itemId,
            }))
    ) {
        return refused;
    }

    const moves = [
        ...playState.moves,
        itemId,
    ];
    if (!item.tag) {
        return {
            playState: {
                buckets: playState.buckets,
                moves,
                status: calculateStatus({
                    level,
                    buckets: playState.buckets,
                    removedItemIds: moves,
                }),
            },
            events: [
                {
                    type: PlayEventType.CreatureCollected,
                    itemId,
                },
            ],
        };
    }

    const picked = pickItem({
        buckets: playState.buckets,
        rules: level,
        item: {
            id: item.id,
            tag: item.tag,
        },
    });
    if (!picked) {
        return refused;
    }

    return {
        playState: {
            buckets: picked.buckets,
            moves,
            status: calculateStatus({
                level,
                buckets: picked.buckets,
                removedItemIds: moves,
            }),
        },
        events: picked.events,
    };
}

/**
 * The tap that helps most right now: a tray item that fits a bucket, else an uncovered item that
 * fits one, else a creature, else an uncovered item sitting on something a bucket wants, else any
 * uncovered item. `undefined` when nothing can be tapped.
 */
export function findHelpfulItem({
    level,
    playState,
}: Readonly<{
    level: Readonly<Level>;
    playState: Readonly<PlayState>;
}>) {
    if (playState.status !== PlayStatus.Playing) {
        return undefined;
    }
    const openTags = getOpenTags(playState.buckets);
    const freeItems = getFreeItems({
        level,
        removedItemIds: playState.moves,
    });
    const helpful =
        playState.buckets.tray.find((item) => openTags.includes(item.tag)) ||
        freeItems.find((item) => fitsOpenBucket(openTags, item)) ||
        freeItems.find(isCreatureItem) ||
        freeItems.find((item) => {
            return level.items.some((covered) => {
                return (
                    fitsOpenBucket(openTags, covered) &&
                    !playState.moves.includes(covered.id) &&
                    covered.coveredBy.includes(item.id)
                );
            });
        }) ||
        freeItems[0];
    return helpful?.id;
}
