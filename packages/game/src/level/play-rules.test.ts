import {assert} from '@augment-vir/assert';
import {type SelectFrom} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {BucketTag} from './bucket-tag.js';
import {type Level, type LevelItem} from './level.js';
import {
    createPlayState,
    findHelpfulItem,
    PlayEventType,
    PlayStatus,
    tapItem,
} from './play-rules.js';

function createItem(
    item: Readonly<SelectFrom<LevelItem, {id: true; tag: true; coveredBy: true}>>,
): LevelItem {
    return {
        ...item,
        catalogItemId: `kitchen/${item.tag}-${item.id}`,
        mask: [1],
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        z: item.id,
    };
}

/** Item 0 sits under item 1, and the one bucket wants fruit while the tray holds one item. */
const level: Level = {
    houseId: 'house',
    roomId: 'test/kitchen',
    items: [
        createItem({
            id: 0,
            tag: BucketTag.Fruit,
            coveredBy: [1],
        }),
        createItem({
            id: 1,
            tag: BucketTag.Bread,
            coveredBy: [],
        }),
        createItem({
            id: 2,
            tag: BucketTag.Bread,
            coveredBy: [],
        }),
    ],
    bucketQueue: [
        {
            tag: BucketTag.Fruit,
            size: 1,
        },
    ],
    activeBucketCount: 1,
    trayCapacity: 1,
    intendedOrder: [
        1,
        0,
    ],
};

describe(tapItem.name, () => {
    it('refuses an item that another item covers', () => {
        assert.deepEquals(
            tapItem({
                level,
                playState: createPlayState(level),
                itemId: 0,
            }).events,
            [
                {
                    type: PlayEventType.Refused,
                    itemId: 0,
                },
            ],
        );
    });

    it('refuses an item that fits no bucket while the tray is full but a bucket could still be filled', () => {
        const open = {
            ...level,
            items: level.items.map((item) => {
                return {
                    ...item,
                    coveredBy: [],
                };
            }),
        };
        const full = tapItem({
            level: open,
            playState: createPlayState(open),
            itemId: 1,
        }).playState;
        assert.strictEquals(full.status, PlayStatus.Playing);

        const refused = tapItem({
            level: open,
            playState: full,
            itemId: 2,
        });
        assert.deepEquals(refused.events, [
            {
                type: PlayEventType.Refused,
                itemId: 2,
            },
        ]);
        assert.deepEquals(refused.playState, full);
    });

    it('loses when the tray fills and no free item fits a bucket', () => {
        const afterFirst = tapItem({
            level,
            playState: createPlayState(level),
            itemId: 2,
        }).playState;
        assert.strictEquals(afterFirst.status, PlayStatus.Lost);
    });
});

it('defers duplicate tags until the active bucket finishes', () => {
    const room = {
        ...level,
        bucketQueue: [
            {
                tag: BucketTag.Fruit,
                size: 1,
            },
            {
                tag: BucketTag.Fruit,
                size: 1,
            },
            {
                tag: BucketTag.Bread,
                size: 1,
            },
        ],
        items: level.items.map((item) => {
            return {
                ...item,
                coveredBy: [],
            };
        }),
        trayCapacity: 2,
    };
    const two = {
        ...room,
        activeBucketCount: 2,
    };
    const initial = createPlayState(two);
    assert.deepEquals(
        initial.buckets.slots.map((slot) => slot?.tag),
        [
            BucketTag.Fruit,
            BucketTag.Bread,
        ],
    );
    const after = tapItem({
        level: two,
        playState: initial,
        itemId: 1,
    }).playState;
    assert.deepEquals(after.buckets.queue, [
        {
            tag: BucketTag.Fruit,
            size: 1,
        },
    ]);
    assert.isUndefined(after.buckets.slots[1]);
});

it('keeps a matching item in a full tray until tapped and replays that tap', () => {
    const room = {
        ...level,
        bucketQueue: [
            ...level.bucketQueue,
            {
                tag: BucketTag.Bread,
                size: 2,
            },
        ],
    };
    const opened = [
        1,
        0,
    ].reduce((playState, itemId) => {
        return tapItem({
            level: room,
            playState,
            itemId,
        }).playState;
    }, createPlayState(room));
    assert.strictEquals(opened.status, PlayStatus.Playing);
    assert.deepEquals(opened.buckets.tray, [
        {
            id: 1,
            tag: BucketTag.Bread,
        },
    ]);
    const moved = tapItem({
        level: room,
        playState: opened,
        itemId: 1,
    }).playState;
    assert.deepEquals(moved.buckets.slots[0]?.itemIds, [1]);
    assert.isLengthExactly(moved.buckets.tray, 0);
});

/** Bread 0 is free, fruit 1 sits under bread 2, and creature 3 is free. */
const creatureLevel: Level = {
    ...level,
    items: [
        createItem({
            id: 0,
            tag: BucketTag.Bread,
            coveredBy: [],
        }),
        createItem({
            id: 1,
            tag: BucketTag.Fruit,
            coveredBy: [2],
        }),
        createItem({
            id: 2,
            tag: BucketTag.Bread,
            coveredBy: [],
        }),
        createItem({
            id: 3,
            tag: undefined,
            coveredBy: [],
        }),
    ],
    bucketQueue: [
        {
            tag: BucketTag.Fruit,
            size: 1,
        },
        {
            tag: BucketTag.Bread,
            size: 1,
        },
    ],
    trayCapacity: 2,
};

function tapAll(tappedLevel: Readonly<Level>, itemIds: ReadonlyArray<number>) {
    return itemIds.reduce((playState, itemId) => {
        return tapItem({
            level: tappedLevel,
            playState,
            itemId,
        }).playState;
    }, createPlayState(tappedLevel));
}

describe('creatures', () => {
    it('collects a creature without touching the buckets or the tray', () => {
        const initial = createPlayState(creatureLevel);
        assert.deepEquals(
            tapItem({
                level: creatureLevel,
                playState: initial,
                itemId: 3,
            }),
            {
                playState: {
                    ...initial,
                    moves: [3],
                },
                events: [
                    {
                        type: PlayEventType.CreatureCollected,
                        itemId: 3,
                    },
                ],
            },
        );
    });

    it('keeps the game going with a full tray while a creature can still be collected', () => {
        const buried: Level = {
            ...creatureLevel,
            items: creatureLevel.items.map((item) => {
                return item.id === 1
                    ? {
                          ...item,
                          coveredBy: [3],
                      }
                    : item;
            }),
        };
        assert.strictEquals(
            tapAll(
                buried,
                [
                    0,
                    2,
                ],
            ).status,
            PlayStatus.Playing,
        );
        assert.strictEquals(
            tapAll(
                {
                    ...buried,
                    items: buried.items.slice(0, 3).map((item) => {
                        return {
                            ...item,
                            coveredBy: item.id === 1 ? [0] : [],
                        };
                    }),
                    trayCapacity: 1,
                },
                [2],
            ).status,
            PlayStatus.Lost,
        );
    });
});

describe(findHelpfulItem.name, () => {
    function findAfter(tappedLevel: Readonly<Level>, itemIds: ReadonlyArray<number>) {
        return findHelpfulItem({
            level: tappedLevel,
            playState: tapAll(tappedLevel, itemIds),
        });
    }
    const withoutCreature: Level = {
        ...creatureLevel,
        items: creatureLevel.items.slice(0, 3),
    };

    it('points at a creature before digging', () => {
        assert.strictEquals(findAfter(creatureLevel, []), 3);
    });
    it('digs out an item a bucket wants when nothing fits', () => {
        assert.strictEquals(findAfter(withoutCreature, []), 2);
    });
    it('digs anywhere when the item a bucket wants is more than one layer down', () => {
        assert.strictEquals(
            findAfter(
                {
                    ...level,
                    items: [
                        createItem({
                            id: 0,
                            tag: BucketTag.Fruit,
                            coveredBy: [1],
                        }),
                        createItem({
                            id: 1,
                            tag: BucketTag.Bread,
                            coveredBy: [2],
                        }),
                        createItem({
                            id: 2,
                            tag: BucketTag.Bread,
                            coveredBy: [],
                        }),
                    ],
                },
                [],
            ),
            2,
        );
    });
    it('points at an uncovered item that fits a bucket', () => {
        assert.strictEquals(findAfter(creatureLevel, [2]), 1);
    });
    it('points at a tray item before a room item that fits the same bucket', () => {
        assert.strictEquals(
            findAfter(
                creatureLevel,
                [
                    2,
                    1,
                ],
            ),
            2,
        );
    });
    it('points at nothing once the game is over', () => {
        assert.isUndefined(
            findAfter(
                withoutCreature,
                [
                    2,
                    1,
                    0,
                ],
            ),
        );
    });
});
