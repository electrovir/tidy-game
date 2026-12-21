import {assertWrap, check} from '@augment-vir/assert';
import {
    clamp,
    createArray,
    getObjectTypedKeys,
    getObjectTypedValues,
    omitObjectKeys,
    SeededRandom,
    shuffleArray,
    typedObjectFromEntries,
} from '@augment-vir/common';
import {
    ItemSize,
    roomImageSize,
    type Catalog,
    type CatalogItem,
    type CatalogRoom,
} from '../data/catalog.js';
import {type BucketTag} from './bucket-tag.js';
import {selectRoomCreatures} from './creature.js';
import {getHouseDifficulty, getLevelSettings} from './difficulty.js';
import {
    coversItem,
    getShadowOverlap,
    shadowOffset,
    shakeDistance,
    type ItemRect,
} from './item-shape.js';
import {type Level, type LevelItem} from './level.js';
import {
    createBucketsState,
    getOpenTags,
    pickItem,
    PlayEventType,
    type BucketRules,
    type BucketsState,
} from './play-rules.js';
import {randomPick} from './random.js';
import {measureCarelessLossRate} from './simulate-play.js';
import {selectTagsAndItems} from './tag-selection.js';

/** An item's longest side, in room image pixels, for each size. */
const itemLongSide: Record<ItemSize, number> = {
    [ItemSize.Small]: 76,
    [ItemSize.Medium]: 92,
    [ItemSize.Large]: 110,
};

const roomPadding = {
    x: 5,
    y: 10,
};

/** Where pile bases can sit, in room image pixels. */
export const roomPlayArea = {
    left: 60,
    right: roomImageSize.width - 60,
    top: roomImageSize.topInset,
    bottom: roomImageSize.height - shadowOffset.y - roomPadding.y,
} as const;

/**
 * Words in a surface's name that mark it as too narrow, too wet, or not flat enough to pile things
 * on.
 */
const unusableSurfaceWords = [
    'arm',
    'basin',
    'bath',
    'bathtub',
    'fountain',
    'glass',
    'grate',
    'hearth',
    'hob',
    'lift',
    'pool',
    'rail',
    'range',
    'rim',
    'shower',
    'sill',
    'sink',
    'stair',
    'stairs',
    'step',
    'steps',
    'stove',
    'toilet',
    'tub',
    'water',
    'window',
];
/** The smallest surface area, in square room image pixels, that items are piled on. */
const minSurfaceArea = 6000;

/** How many differently seeded rooms to build before keeping the one closest to the target. */
const candidateCount = 6;
/** How many careless plays measure a candidate's loss rate. */
const carelessPlayCount = 24;

type Point = {
    x: number;
    y: number;
};

function isPointInPolygon(point: Readonly<Point>, polygon: Readonly<Polygon>) {
    return polygon.reduce(
        (
            isInside,
            [
                x1,
                y1,
            ],
            index,
        ) => {
            const [
                x2,
                y2,
            ] = assertWrap.isDefined(polygon.at(index - 1));
            const crosses =
                y1 > point.y !== y2 > point.y &&
                point.x < ((x2 - x1) * (point.y - y1)) / (y2 - y1) + x1;
            return crosses ? !isInside : isInside;
        },
        false,
    );
}

type Polygon = CatalogRoom['surfaces'][number]['polygon'];

/** The room's surfaces that piles can sit on, each with the grid points inside the play area. */
function findPileSurfaces(room: Readonly<CatalogRoom>) {
    const step = 16;
    const gridPoints = createArray(
        Math.floor((roomPlayArea.right - roomPlayArea.left) / step),
        (column) => {
            return createArray(
                Math.floor((roomPlayArea.bottom - roomPlayArea.top) / step),
                (row) => {
                    return {
                        x: roomPlayArea.left + column * step,
                        y: roomPlayArea.top + row * step,
                    };
                },
            );
        },
    ).flat();

    const surfaces = room.surfaces
        .filter((surface) => {
            return !surface.name
                .toLowerCase()
                .split(/[^a-z]+/)
                .some((word) => unusableSurfaceWords.includes(word));
        })
        .map((surface) => {
            return {
                polygon: surface.polygon,
                points: gridPoints.filter((point) => {
                    return [
                        -20,
                        0,
                        20,
                    ].every((offset) => {
                        return isPointInPolygon(
                            {
                                x: point.x + offset,
                                y: point.y,
                            },
                            surface.polygon,
                        );
                    });
                }),
            };
        })
        .filter((surface) => surface.points.length * step * step >= minSurfaceArea);

    const floorTop = 760;
    return surfaces.length
        ? surfaces
        : [
              {
                  polygon: [
                      [
                          roomPlayArea.left,
                          floorTop,
                      ],
                      [
                          roomPlayArea.right,
                          floorTop,
                      ],
                      [
                          roomPlayArea.right,
                          roomPlayArea.bottom,
                      ],
                      [
                          roomPlayArea.left,
                          roomPlayArea.bottom,
                      ],
                  ] satisfies Polygon,
                  points: gridPoints.filter((point) => point.y > floorTop),
              },
          ];
}

function getItemSize(catalogItem: Readonly<CatalogItem>) {
    const longSide = itemLongSide[catalogItem.size];
    return catalogItem.aspect >= 1
        ? {
              width: longSide,
              height: longSide / catalogItem.aspect,
          }
        : {
              width: longSide * catalogItem.aspect,
              height: longSide,
          };
}

/** Moves tray items into buckets for as long as one fits, and returns the ids it moved. */
function drainTray({
    buckets,
    rules,
    trayMoves = [],
}: Readonly<{
    buckets: BucketsState;
    rules: Readonly<BucketRules>;
    trayMoves?: ReadonlyArray<number> | undefined;
}>): {buckets: BucketsState; trayMoves: ReadonlyArray<number>} {
    // The return type is annotated because this function is recursive.
    const tags = getOpenTags(buckets);
    const item = buckets.tray.find((entry) => tags.includes(entry.tag));
    return item
        ? drainTray({
              buckets: assertWrap.isDefined(
                  pickItem({
                      buckets,
                      rules,
                      item,
                  }),
              ).buckets,
              rules,
              trayMoves: [
                  ...trayMoves,
                  item.id,
              ],
          })
        : {
              buckets,
              trayMoves,
          };
}

type IntendedPick = {
    trayMoves: ReadonlyArray<number>;
    tag: BucketTag;
    /** The pick goes to the tray instead of a bucket, to uncover something needed sooner. */
    isDetour: boolean;
};

/**
 * Plays the level forward with the real bucket rules, choosing each next tag, and returns the picks
 * in order: each has its tag, whether it is a tray detour, and the ids of the tray items that then
 * move into buckets. Every room is built so this order works.
 */
function planIntendedPicks({
    rules,
    itemCountByTag,
    detourChance,
    random,
}: Readonly<{
    rules: Readonly<BucketRules>;
    itemCountByTag: Readonly<Partial<Record<BucketTag, number>>>;
    detourChance: number;
    random: SeededRandom;
}>) {
    const totalCount = getObjectTypedValues(itemCountByTag).reduce<number>(
        (sum, count) => sum + (count || 0),
        0,
    );

    return createArray(totalCount, (index) => index).reduce<{
        buckets: BucketsState;
        remaining: Partial<Record<BucketTag, number>>;
        picks: IntendedPick[];
    }>(
        (state, pickIndex) => {
            const remainingTags = getObjectTypedKeys(state.remaining).filter((tag) => {
                return (state.remaining[tag] || 0) > 0;
            });
            const openTags = getOpenTags(state.buckets).filter((tag) => {
                return remainingTags.includes(tag);
            });
            const detourTags = remainingTags.filter((tag) => !openTags.includes(tag));
            const canDetour =
                detourTags.length > 0 && state.buckets.tray.length < rules.trayCapacity - 1;
            const shouldDetour = canDetour && (!openTags.length || random.next() < detourChance);
            const tag = assertWrap.isDefined(
                randomPick(random, shouldDetour ? detourTags : openTags),
                'The intended solution ran out of items to pick.',
            );
            const picked = assertWrap.isDefined(
                pickItem({
                    buckets: state.buckets,
                    rules,
                    item: {
                        id: pickIndex,
                        tag,
                    },
                }),
                'The intended solution overfilled the tray.',
            );

            const drained = drainTray({
                buckets: picked.buckets,
                rules,
            });
            return {
                buckets: drained.buckets,
                remaining: {
                    ...state.remaining,
                    [tag]: assertWrap.isDefined(state.remaining[tag]) - 1,
                },
                picks: [
                    ...state.picks,
                    {
                        tag,
                        trayMoves: drained.trayMoves,
                        isDetour: picked.events[0]?.type === PlayEventType.ItemToTray,
                    },
                ],
            };
        },
        {
            buckets: createBucketsState(rules),
            remaining: {
                ...itemCountByTag,
            },
            picks: [],
        },
    ).picks;
}

/**
 * Orders the buckets so ones with the same tag stay at least `spacing` apart, so two buckets on
 * screen don't ask for the same thing. Ties break randomly.
 */
function spreadBucketQueue({
    bucketCountByTag,
    spacing,
    random,
}: Readonly<{
    bucketCountByTag: ReadonlyArray<Readonly<{tagIndex: number; count: number}>>;
    spacing: number;
    random: SeededRandom;
}>) {
    const totalCount = bucketCountByTag.reduce((sum, entry) => sum + entry.count, 0);
    return createArray(totalCount, (index) => index).reduce<number[]>((queue) => {
        const remaining = bucketCountByTag
            .map(({tagIndex, count}) => {
                return {
                    tagIndex,
                    count: count - queue.filter((queued) => queued === tagIndex).length,
                };
            })
            .filter(({count}) => count > 0);
        const recentTagIndexes = queue.slice(-Math.max(1, spacing - 1));
        const candidates = remaining.filter(({tagIndex}) => !recentTagIndexes.includes(tagIndex));
        const mostCount = Math.max(...candidates.map(({count}) => count));
        const tagIndex = assertWrap.isDefined(
            randomPick(
                random,
                candidates.filter(({count}) => count === mostCount).map((entry) => entry.tagIndex),
            ),
        );
        return [
            ...queue,
            tagIndex,
        ];
    }, []);
}

/**
 * Sorts picks into piles. A detour goes on top of the pile holding the next item a bucket needs, so
 * the tray detour is what uncovers it. Other picks spread over the piles.
 */
function assignPiles({
    picks,
    pileCount,
    random,
}: Readonly<{
    picks: ReadonlyArray<IntendedPick>;
    pileCount: number;
    random: SeededRandom;
}>) {
    const directPiles = picks.reduce<{
        pileByPick: (number | undefined)[];
        pileSizes: number[];
    }>(
        (state, pick) => {
            if (pick.isDetour) {
                return {
                    ...state,
                    pileByPick: [
                        ...state.pileByPick,
                        undefined,
                    ],
                };
            }
            const first = Math.floor(random.next() * pileCount);
            const second = Math.floor(random.next() * pileCount);
            const pileIndex =
                (state.pileSizes[first] || 0) <= (state.pileSizes[second] || 0) ? first : second;
            return {
                pileByPick: [
                    ...state.pileByPick,
                    pileIndex,
                ],
                pileSizes: state.pileSizes.with(pileIndex, (state.pileSizes[pileIndex] || 0) + 1),
            };
        },
        {
            pileByPick: [],
            pileSizes: createArray(pileCount, () => 0),
        },
    ).pileByPick;

    return directPiles.map((pileIndex, pickIndex) => {
        return assertWrap.isDefined(
            pileIndex ?? directPiles.slice(pickIndex + 1).find(check.isNumber),
        );
    });
}

/** The part of an item's image that its art fills, for judging how bare the floor under it is. */
function getBodyRect(item: Readonly<ItemRect>) {
    return {
        left: item.x - item.width * 0.4,
        right: item.x + item.width * 0.4,
        top: item.y - item.height * 0.9,
        bottom: item.y - item.height * 0.1,
    };
}

/** How much of `item` would sit over items already placed. Lower is barer floor. */
function measureCrowding(item: Readonly<ItemRect>, placed: ReadonlyArray<Readonly<ItemRect>>) {
    const body = getBodyRect(item);
    return placed.reduce((sum, other) => {
        const otherBody = getBodyRect(other);
        const width = Math.min(body.right, otherBody.right) - Math.max(body.left, otherBody.left);
        const height = Math.min(body.bottom, otherBody.bottom) - Math.max(body.top, otherBody.top);
        return width > 0 && height > 0 ? sum + width * height : sum;
    }, 0);
}

/** Spreads pile bases over the available surfaces, then stacks each pile from bottom to top. */
function placePiles({
    pileItems,
    room,
    random,
}: Readonly<{
    /** Each pile's items, bottom to top. */
    pileItems: ReadonlyArray<ReadonlyArray<Omit<LevelItem, 'x' | 'y' | 'coveredBy'>>>;
    room: Readonly<CatalogRoom>;
    random: SeededRandom;
}>) {
    const surfaces = findPileSurfaces(room).toSorted(
        (first, second) => second.points.length - first.points.length,
    );
    const choicesBySurface = surfaces.map((surface) => {
        return surface.points.map((point) => {
            return {
                point,
                polygon: surface.polygon,
            };
        });
    });

    const anchorChoices = choicesBySurface.flat();
    return pileItems
        .reduce<(Omit<LevelItem, 'coveredBy'> & {ground: Point; lift: number})[]>(
            (placed, items, pileIndex) => {
                const firstItem = assertWrap.isDefined(items[0]);
                const choices = choicesBySurface[pileIndex] || anchorChoices;
                const anchor = assertWrap.isDefined(
                    createArray(24, () => randomPick(random, choices))
                        .filter(check.isDefined)
                        .map((candidate) => {
                            return {
                                candidate,
                                crowding: measureCrowding(
                                    {
                                        ...firstItem,
                                        ...candidate.point,
                                    },
                                    placed,
                                ),
                            };
                        })
                        .toSorted((a, b) => a.crowding - b.crowding)[0]?.candidate,
                    'The room has nowhere to put items.',
                );

                return items.reduce((pilePlaced, item, heightIndex) => {
                    const below = pilePlaced.at(-1);
                    if (!below || !heightIndex) {
                        return [
                            ...pilePlaced,
                            {
                                ...item,
                                ...anchor.point,
                                ground: anchor.point,
                                lift: 0,
                            },
                        ];
                    }
                    const lift = Math.min(40, below.lift + 8);
                    const targetOverlap = 0.41 + random.next() * 0.17;
                    const candidates = createArray(8, () => {
                        return {
                            x: Math.round(
                                below.x + (random.next() - 0.5) * (below.width + item.width) * 0.54,
                            ),
                            y: Math.round(
                                below.y +
                                    (item.height - below.height) / 2 +
                                    (random.next() - 0.5) * (below.height + item.height) * 0.38 +
                                    below.lift,
                            ),
                        };
                    }).filter((point) => {
                        return (
                            point.x >= roomPlayArea.left &&
                            point.x <= roomPlayArea.right &&
                            point.y <= roomPlayArea.bottom &&
                            point.y - lift - item.height >= roomPlayArea.top &&
                            isPointInPolygon(point, anchor.polygon)
                        );
                    });
                    const best = assertWrap.isDefined(
                        [
                            ...candidates,
                            below.ground,
                        ]
                            .map((ground) => {
                                const upper = {
                                    ...item,
                                    x: ground.x,
                                    y: ground.y - lift,
                                    ground,
                                    lift,
                                };
                                const overlap = getShadowOverlap({
                                    upper,
                                    lower: below,
                                });
                                return {
                                    upper,
                                    score:
                                        Math.abs(overlap - targetOverlap) +
                                        Math.min(
                                            0.15,
                                            (measureCrowding(upper, pilePlaced) /
                                                (item.width * item.height)) *
                                                0.1,
                                        ),
                                };
                            })
                            .toSorted((first, second) => first.score - second.score)[0],
                    );
                    return [
                        ...pilePlaced,
                        best.upper,
                    ];
                }, placed);
            },
            [],
        )
        .map((item) => {
            return omitObjectKeys(item, [
                'ground',
                'lift',
            ]);
        });
}

function markCoveredItems(placedItems: ReadonlyArray<Omit<LevelItem, 'coveredBy'>>) {
    return placedItems.map((item) => {
        return {
            ...item,
            coveredBy: placedItems
                .filter((other) => {
                    return (
                        other.z > item.z &&
                        coversItem({
                            upper: other,
                            lower: item,
                        })
                    );
                })
                .map((other) => other.id),
        };
    });
}

function buildCandidate({
    catalog,
    room,
    houseId,
    roomIndex,
    settings,
    random,
}: Readonly<{
    catalog: Readonly<Catalog>;
    room: Readonly<CatalogRoom>;
    houseId: Level['houseId'];
    roomIndex: number;
    settings: Readonly<ReturnType<typeof getLevelSettings>>;
    random: SeededRandom;
}>): Level | undefined {
    const bucketCountPerTag = createArray(settings.tagCount, (tagIndex) => {
        return (
            Math.floor(settings.bucketCount / settings.tagCount) +
            (tagIndex < settings.bucketCount % settings.tagCount ? 1 : 0)
        );
    });
    const sizes = createArray(Math.ceil(settings.bucketCount / settings.bucketSizes.length), () => {
        return shuffleArray(settings.bucketSizes, random);
    }).flat();
    const plan = spreadBucketQueue({
        bucketCountByTag: bucketCountPerTag.map((count, tagIndex) => {
            return {
                count,
                tagIndex,
            };
        }),
        spacing: settings.activeBucketCount,
        random,
    }).map((tagIndex, index) => {
        return {
            tagIndex,
            size: assertWrap.isDefined(sizes[index]),
        };
    });
    const tagsAndItems = selectTagsAndItems({
        catalogItems: catalog.items,
        roomId: room.id,
        houseId,
        itemCountPerTag: createArray(settings.tagCount, (index) => {
            return plan.reduce(
                (sum, bucket) => sum + (bucket.tagIndex === index ? bucket.size : 0),
                0,
            );
        }),
        random,
    });
    if (!tagsAndItems) {
        return undefined;
    }

    const rules: BucketRules = {
        bucketQueue: plan.map(({tagIndex, size}) => {
            return {
                tag: assertWrap.isDefined(tagsAndItems[tagIndex]).tag,
                size,
            };
        }),
        activeBucketCount: settings.activeBucketCount,
        trayCapacity: settings.trayCapacity,
    };
    const picks = planIntendedPicks({
        rules,
        itemCountByTag: typedObjectFromEntries(
            tagsAndItems.map(({tag, items}) => {
                return [
                    tag,
                    items.length,
                ];
            }),
        ),
        detourChance: settings.detourChance,
        random,
    });

    const catalogItemsByTag = typedObjectFromEntries(
        tagsAndItems.map(({tag, items}) => {
            return [
                tag,
                items,
            ];
        }),
    );
    const unplacedItems = picks.map((pick, pickIndex) => {
        const itemIndexInTag = picks
            .slice(0, pickIndex)
            .filter((other) => other.tag === pick.tag).length;
        const catalogItem = assertWrap.isDefined(catalogItemsByTag[pick.tag][itemIndexInTag]);
        return {
            id: pickIndex,
            catalogItemId: catalogItem.id,
            mask: catalogItem.mask,
            tag: pick.tag,
            ...getItemSize(catalogItem),
            z: picks.length - 1 - pickIndex,
        };
    });

    const pileCount = Math.max(3, Math.round(picks.length / settings.pileDepth));
    const pileByPick = assignPiles({
        picks,
        pileCount,
        random,
    });
    const pileItems = createArray(pileCount, (pileIndex) => {
        return unplacedItems.filter((item) => pileByPick[item.id] === pileIndex).toReversed();
    }).filter((items) => items.length);

    const creatureItems = selectRoomCreatures({
        catalogItems: catalog.items,
        roomId: room.id,
        houseId,
        roomIndex,
        count: settings.creatureCount,
    }).map((catalogItem, index) => {
        return {
            id: picks.length + index,
            catalogItemId: catalogItem.id,
            mask: catalogItem.mask,
            tag: undefined,
            ...getItemSize(catalogItem),
            z: picks.length + index,
        };
    });

    const placedItems = placePiles({
        pileItems: [
            ...pileItems,
            ...creatureItems.map((item) => [item]),
        ],
        room,
        random,
    }).toSorted((a, b) => a.id - b.id);

    return {
        houseId,
        roomId: room.id,
        items: markCoveredItems(placedItems),
        ...rules,
        intendedOrder: [
            /** A later creature can sit on an earlier one, so the last one goes first. */
            ...creatureItems.toReversed().map((item) => item.id),
            ...picks.flatMap((pick, index) => {
                return [
                    index,
                    ...pick.trayMoves,
                ];
            }),
        ],
    };
}

/**
 * Builds the room to tidy for a house's room. The same room always builds the same level. The level
 * is solvable by construction: it is built around a winning tap order.
 */
export function generateLevel({
    catalog,
    houseIndex,
    roomIndex,
}: Readonly<{
    catalog: Readonly<Catalog>;
    houseIndex: number;
    roomIndex: number;
}>): Level {
    const house = assertWrap.isDefined(catalog.houses[houseIndex], `No house at ${houseIndex}.`);
    const roomId = assertWrap.isDefined(house.roomIds[roomIndex], `No room at ${roomIndex}.`);
    const room = assertWrap.isDefined(
        catalog.rooms.find((catalogRoom) => catalogRoom.id === roomId),
        `Room '${roomId}' is missing from the catalog.`,
    );
    const {progress, isHard} = getHouseDifficulty({
        house,
        houses: catalog.houses,
    });
    const difficulty = Math.min(1, progress * 0.7 + roomIndex * 0.02 + (isHard ? 0.25 : 0));
    const settings = getLevelSettings({
        difficulty,
        isHard,
    });

    const candidates = createArray(candidateCount, (attempt) => {
        const random = SeededRandom.fromSeed(`${house.id}/${roomId}#${attempt}`);
        const candidate = buildCandidate({
            catalog,
            room,
            houseId: house.id,
            roomIndex,
            settings,
            random,
        });
        return candidate
            ? {
                  level: candidate,
                  carelessLossRate: measureCarelessLossRate({
                      level: candidate,
                      random,
                      playCount: carelessPlayCount,
                  }),
              }
            : undefined;
    }).filter(check.isDefined);

    const level = assertWrap.isDefined(
        candidates.toSorted((a, b) => {
            return (
                Math.abs(a.carelessLossRate - settings.targetCarelessLossRate) -
                Math.abs(b.carelessLossRate - settings.targetCarelessLossRate)
            );
        })[0]?.level,
        `Room '${roomId}' has too few tagged items to build a level.`,
    );

    /**
     * Moving items before scoring can change which level wins. Saved moves and creature collections
     * both use the winning level's item ids.
     */
    const fitted = level.items.map((item) => {
        const sideMargin = item.width / 2 + shakeDistance + roomPadding.x;
        return {
            ...item,
            x: clamp(item.x, {
                min: sideMargin,
                max: roomImageSize.width - sideMargin - shadowOffset.x,
            }),
            y: Math.max(item.y, roomImageSize.topInset + item.height + roomPadding.y),
        };
    });
    return {
        ...level,
        items: markCoveredItems(fitted),
    };
}
