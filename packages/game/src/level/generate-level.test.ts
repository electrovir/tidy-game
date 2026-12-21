import {assert, assertWrap} from '@augment-vir/assert';
import {createArray, removeDuplicates} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {ItemSize, roomImageSize, type Catalog} from '../data/catalog.js';
import {BucketTag} from './bucket-tag.js';
import {generateLevel, roomPlayArea} from './generate-level.js';
import {shadowOffset, shakeDistance, type ItemRect} from './item-shape.js';
import {isCreatureItem, type Level} from './level.js';
import {createPlayState, PlayEventType, PlayStatus, tapItem} from './play-rules.js';

const testTags = [
    BucketTag.Stationery,
    BucketTag.Toy,
    BucketTag.Bag,
    BucketTag.Fruit,
    BucketTag.Dessert,
    BucketTag.Utensil,
    BucketTag.Tableware,
    BucketTag.Cookware,
    BucketTag.Drinkware,
    BucketTag.Cheese,
    BucketTag.Meat,
    BucketTag.Bread,
    BucketTag.Pasta,
];

/** Four houses of one kitchen each, so the fourth is a hard house at the top difficulty. */
const testCatalog: Catalog = {
    items: testTags.flatMap((tag) => {
        return createArray(14, (index) => {
            return {
                id: `kitchen/${tag}-${index}`,
                name: `${tag} ${index}`,
                size: ItemSize.Small,
                tags: [
                    tag,
                    'food',
                ],
                aspect: 1,
                mask: createArray(32, () => -1),
            };
        });
    }),
    rooms: [
        {
            id: 'test/kitchen',
            surfaces: [
                {
                    name: 'floor',
                    polygon: [
                        [
                            70,
                            192,
                        ],
                        [
                            1466,
                            192,
                        ],
                        [
                            1466,
                            1010,
                        ],
                        [
                            70,
                            1010,
                        ],
                    ],
                },
            ],
        },
    ],
    houses: createArray(4, (index) => {
        return {
            id: `house-${index}`,
            name: `House ${index}`,
            roomIds: ['test/kitchen'],
        };
    }),
};

const creatureCatalog: Catalog = {
    ...testCatalog,
    /** Without a surface, a creature lands on top of another. */
    rooms: testCatalog.rooms.map((room) => {
        return {
            ...room,
            surfaces: [],
        };
    }),
    items: [
        ...testCatalog.items,
        ...createArray(5, (index) => {
            return {
                id: `garden/creature-${index}`,
                name: `Creature ${index}`,
                size: ItemSize.Large,
                tags: [
                    BucketTag.Bird,
                    'living-creature',
                ],
                aspect: 1,
                mask: createArray(32, () => -1),
            };
        }),
    ],
};

function playIntendedOrder(level: Level) {
    return level.intendedOrder.reduce((playState, itemId) => {
        const result = tapItem({
            level,
            playState,
            itemId,
        });
        assert.notStrictEquals(result.events[0]?.type, PlayEventType.Refused);
        return result.playState;
    }, createPlayState(level));
}

const levels = testCatalog.houses.map((_house, houseIndex) => {
    return generateLevel({
        catalog: testCatalog,
        houseIndex,
        roomIndex: 0,
    });
});

function isItemInsideRoom(item: Readonly<ItemRect>) {
    return (
        item.y - item.height >= roomImageSize.topInset &&
        item.y + shadowOffset.y <= roomImageSize.height &&
        item.x - item.width / 2 - shakeDistance >= 0 &&
        item.x + item.width / 2 + shakeDistance + shadowOffset.x <= roomImageSize.width
    );
}

describe(generateLevel.name, () => {
    it('preserves saved creature ids when tall piles need to move inside the room', () => {
        const level = generateLevel({
            catalog: {
                ...creatureCatalog,
                rooms: testCatalog.rooms,
                houses: testCatalog.houses.map((house) => {
                    return {
                        ...house,
                        roomIds: createArray(6, () => 'test/kitchen'),
                    };
                }),
                items: creatureCatalog.items.map((item) => {
                    return {
                        ...item,
                        size: ItemSize.Large,
                    };
                }),
            },
            houseIndex: 0,
            roomIndex: 4,
        });
        assert.isTrue(level.items.every(isItemInsideRoom));
        assert.strictEquals(level.items[130]?.catalogItemId, 'garden/creature-1');
        assert.strictEquals(playIntendedOrder(level).status, PlayStatus.Won);
    });

    it('keeps entire items inside the cropped room even on high surfaces', () => {
        levels.forEach(({items}) => {
            assert.isTrue(items.every(isItemInsideRoom));
        });
    });

    it('wins in the intended order without duplicate active buckets', () => {
        levels.forEach((level) => {
            assert.isTrue(new Set(level.bucketQueue.map(({tag}) => tag)).size >= 8);
            assert.deepEquals(
                level.bucketQueue
                    .slice(0, 3)
                    .map(({size}) => size)
                    .toSorted((first, second) => first - second),
                [
                    3,
                    5,
                    7,
                ],
            );
            const end = level.intendedOrder.reduce((playState, itemId) => {
                const result = tapItem({
                    level,
                    playState,
                    itemId,
                });
                assert.notStrictEquals(result.events[0]?.type, PlayEventType.Refused);
                const tags = result.playState.buckets.slots.flatMap((slot) => {
                    return slot ? [slot.tag] : [];
                });
                assert.strictEquals(new Set(tags).size, tags.length);
                return result.playState;
            }, createPlayState(level));
            assert.strictEquals(end.status, PlayStatus.Won);
        });
    });

    it('hides loose creatures that the winning order collects without using a bucket', () => {
        const level = generateLevel({
            catalog: creatureCatalog,
            houseIndex: 3,
            roomIndex: 0,
        });
        const creatures = level.items.filter(isCreatureItem);

        assert.isLengthExactly(creatures, 4);
        assert.isTrue(
            level.items.every((item) => {
                return isCreatureItem(item) === item.catalogItemId.startsWith('garden/creature-');
            }),
        );
        /** The winning order must also hold when one creature hides another. */
        assert.isTrue(creatures.some((creature) => creature.coveredBy.length));
        const end = playIntendedOrder(level);
        assert.strictEquals(end.status, PlayStatus.Won);
        assert.isTrue(creatures.every((creature) => end.moves.includes(creature.id)));
    });

    it("deals a house's creatures differently to each of its rooms", () => {
        const catalog = {
            ...creatureCatalog,
            houses: [
                {
                    id: 'house-0',
                    name: 'House 0',
                    roomIds: [
                        'test/kitchen',
                        'test/kitchen',
                    ],
                },
            ],
        };
        const [
            firstRoom,
            secondRoom,
        ] = createArray(2, (roomIndex) => {
            return generateLevel({
                catalog,
                houseIndex: 0,
                roomIndex,
            })
                .items.filter(isCreatureItem)
                .map((creature) => creature.catalogItemId)
                .toSorted();
        });

        assert.isLengthExactly(assertWrap.isDefined(firstRoom), 4);
        assert.notDeepEquals(firstRoom, secondRoom);
    });

    it('builds the same level for the same room', () => {
        assert.deepEquals(
            generateLevel({
                catalog: testCatalog,
                houseIndex: 3,
                roomIndex: 0,
            }),
            assertWrap.isDefined(levels[3]),
        );
    });

    it("gives every item exactly one of its level's bucket tags", () => {
        levels.forEach((level) => {
            level.items.forEach((item) => {
                const catalogTags =
                    testCatalog.items.find((catalogItem) => catalogItem.id === item.catalogItemId)
                        ?.tags || [];
                assert.deepEquals(
                    catalogTags.filter((tag) => {
                        return level.bucketQueue.some((queued) => queued.tag === tag);
                    }),
                    [assertWrap.isDefined(item.tag)],
                );
            });
        });
    });

    it('piles items on the floor when a room has no usable surface', () => {
        const level = generateLevel({
            catalog: {
                ...testCatalog,
                rooms: [
                    {
                        id: 'test/kitchen',
                        surfaces: [
                            {
                                name: 'kitchen sink',
                                polygon: [
                                    [
                                        roomPlayArea.left,
                                        roomPlayArea.top,
                                    ],
                                    [
                                        roomPlayArea.right,
                                        roomPlayArea.top,
                                    ],
                                    [
                                        roomPlayArea.right,
                                        roomPlayArea.bottom,
                                    ],
                                ],
                            },
                        ],
                    },
                ],
            },
            houseIndex: 0,
            roomIndex: 0,
        });
        assert.strictEquals(playIntendedOrder(level).status, PlayStatus.Won);
    });

    it('sizes a tall item by its height', () => {
        const level = generateLevel({
            catalog: {
                ...testCatalog,
                items: testCatalog.items.map((item) => {
                    return {
                        ...item,
                        aspect: 0.5,
                    };
                }),
            },
            houseIndex: 0,
            roomIndex: 0,
        });
        assert.deepEquals(
            removeDuplicates(level.items.map(({width, height}) => `${width}x${height}`)),
            ['38x76'],
        );
    });

    it('explains when a room has too few items for a level', () => {
        assert.throws(
            () => {
                generateLevel({
                    catalog: {
                        ...testCatalog,
                        items: [],
                    },
                    houseIndex: 0,
                    roomIndex: 0,
                });
            },
            {
                matchMessage: 'too few tagged items',
            },
        );
    });
});
