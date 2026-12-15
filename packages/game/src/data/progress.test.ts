import {assert} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {createUtcFullDate} from 'date-vir';
import {BucketTag} from '../level/bucket-tag.js';
import {type Level} from '../level/level.js';
import {createPlayState, tapItem} from '../level/play-rules.js';
import {HouseStyle} from '../level/room-theme.js';
import {recordCompanionHelp, recordCreatureCollect} from './companion.js';
import {
    countFinishedRooms,
    getHouseGroups,
    getRoomStages,
    loadProgress,
    progressDb,
    recordRoom,
    resumeRoom,
} from './progress.js';

const fruitItem = {
    catalogItemId: 'kitchen/fruit',
    mask: [1],
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    tag: BucketTag.Fruit,
    coveredBy: [],
};

const level: Level = {
    houseId: 'house',
    roomId: 'test/kitchen',
    items: [
        {
            ...fruitItem,
            id: 0,
            z: 0,
        },
        {
            ...fruitItem,
            id: 1,
            z: 1,
        },
    ],
    bucketQueue: [
        {
            tag: BucketTag.Fruit,
            size: 2,
        },
    ],
    activeBucketCount: 1,
    trayCapacity: 1,
    intendedOrder: [
        0,
        1,
    ],
};

it('unlocks only the next house of the same theme while preserving catalog indices', () => {
    const groups = getHouseGroups({
        catalog: {
            items: [],
            rooms: [],
            houses: [
                'highcastle',
                'bellweather',
                'ravenhurst',
                'undercroft',
            ].map((id) => {
                return {
                    id,
                    name: id,
                    roomIds: [
                        'kitchen',
                        'study',
                    ],
                };
            }),
        },
        progress: {
            sessions: [],
            finishedRooms: [
                'highcastle|kitchen',
                'highcastle|study',
                'bellweather|kitchen',
            ],
        },
    });

    assert.deepEquals(
        groups.map((group) => {
            return {
                houseStyle: group.houseStyle,
                unlocked: group.houses
                    .filter(({isUnlocked}) => isUnlocked)
                    .map(({houseIndex}) => houseIndex),
            };
        }),
        [
            {
                houseStyle: HouseStyle.Fantasy,
                unlocked: [
                    0,
                    2,
                ],
            },
            {
                houseStyle: HouseStyle.Halloween,
                unlocked: [1],
            },
        ],
    );
});

it('opens each branch independently and joins them at the final room', () => {
    function unlockedRooms(finishedRooms: string[]) {
        return getRoomStages({
            house: {
                id: 'house',
                name: 'House',
                roomIds: [
                    'entry',
                    'kitchen',
                    'bath',
                    'lounge',
                    'hall',
                    'library',
                ],
            },
            progress: {
                finishedRooms,
                sessions: [],
            },
        })
            .flat()
            .filter((room) => room.isUnlocked)
            .map((room) => room.roomId);
    }
    assert.deepEquals(unlockedRooms([]), ['entry']);
    assert.deepEquals(
        unlockedRooms([
            'house|entry',
            'house|kitchen',
        ]),
        [
            'entry',
            'kitchen',
            'bath',
            'lounge',
        ],
    );
    const oneBranch = [
        'house|entry',
        'house|bath',
        'house|kitchen',
        'house|hall',
    ];
    assert.isFalse(unlockedRooms(oneBranch).includes('library'));
    assert.isTrue(
        unlockedRooms([
            ...oneBranch,
            'house|lounge',
        ]).includes('library'),
    );
});

it('resumes a recorded room at the same play state', () => {
    const playState = tapItem({
        level,
        playState: createPlayState(level),
        itemId: 1,
    }).playState;
    const progress = recordRoom({
        level,
        playState,
        progress: {
            finishedRooms: [],
            sessions: [],
        },
    });

    assert.deepEquals(
        resumeRoom({
            level,
            progress,
        }),
        playState,
    );
});

it('starts a room with no saved moves from the beginning', () => {
    assert.deepEquals(
        resumeRoom({
            level,
            progress: {
                finishedRooms: [],
                sessions: [],
            },
        }),
        createPlayState(level),
    );
});

it('starts a room over when its saved moves no longer fit the level', () => {
    assert.deepEquals(
        resumeRoom({
            level,
            progress: {
                finishedRooms: [],
                sessions: [
                    {
                        key: 'house|test/kitchen',
                        moves: [99],
                    },
                ],
            },
        }),
        createPlayState(level),
    );
});

it('records a won room once and drops its saved moves', () => {
    const won = [
        0,
        1,
    ].reduce((playState, itemId) => {
        return tapItem({
            level,
            playState,
            itemId,
        }).playState;
    }, createPlayState(level));
    const once = recordRoom({
        level,
        playState: won,
        progress: {
            finishedRooms: [],
            sessions: [
                {
                    key: 'house|test/kitchen',
                    moves: [0],
                },
            ],
        },
    });
    assert.deepEquals(once, {
        finishedRooms: ['house|test/kitchen'],
        sessions: [],
    });
    const companions = [
        {
            houseStyle: HouseStyle.Scifi,
            collects: [
                {
                    creatureId: 'scifi/slug',
                    count: 1,
                },
            ],
            collectedKeys: ['house|test/kitchen|0'],
        },
    ];
    assert.deepEquals(
        recordRoom({
            level,
            playState: won,
            progress: {
                ...once,
                companions,
            },
        }).companions,
        companions,
    );
    assert.deepEquals(
        recordRoom({
            level,
            playState: won,
            progress: once,
        }),
        once,
    );
    assert.strictEquals(
        countFinishedRooms({
            progress: once,
            house: {
                id: 'house',
                name: 'House',
                roomIds: [
                    'test/kitchen',
                    'test/study',
                ],
            },
        }),
        1,
    );
});

describe(loadProgress.name, () => {
    it('starts empty, then returns what was saved', async () => {
        const db = await progressDb;
        await db.clear();
        assert.deepEquals(await loadProgress(), {
            finishedRooms: [],
            sessions: [],
        });

        const saved = {
            finishedRooms: ['house|test/kitchen'],
            sessions: [],
        };
        await db.set.progress(saved);
        assert.deepEquals(await loadProgress(), saved);

        const withCompanion = recordCompanionHelp({
            progress: recordCreatureCollect({
                progress: saved,
                houseStyle: HouseStyle.Scifi,
                level: {
                    houseId: 'house',
                    roomId: 'test/kitchen',
                },
                item: {
                    id: 0,
                    catalogItemId: 'scifi/slug',
                },
            }),
            houseStyle: HouseStyle.Scifi,
            now: createUtcFullDate('2025-03-04T10:00:00.000Z'),
        });
        await db.set.progress(withCompanion);
        assert.deepEquals(await loadProgress(), withCompanion);
        await db.clear();
    });
});
