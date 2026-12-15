import {getObjectTypedEntries, groupArrayBy} from '@augment-vir/common';
import {utcIsoStringShape} from 'date-vir';
import {LocalDbClient} from 'local-db-client';
import {defineShape, enumShape, optionalShape} from 'object-shape-tester';
import {type Level} from '../level/level.js';
import {createPlayState, PlayStatus, tapItem, type PlayState} from '../level/play-rules.js';
import {getHouseStyle, HouseStyle} from '../level/room-theme.js';
import {type Catalog, type CatalogHouse, type CatalogRoom} from './catalog.js';

const progressShape = defineShape({
    /** Each finished room as `<house id>|<room id>`, since one room can appear in several houses. */
    finishedRooms: [''],
    sessions: [
        {
            key: '',
            moves: [0],
        },
    ],
    /**
     * The creatures collected in each house style. Optional because the database drops a stored
     * value that fails this shape, which would erase progress saved without this key.
     */
    companions: optionalShape(
        [
            {
                houseStyle: enumShape(HouseStyle),
                collects: [
                    {
                        creatureId: '',
                        count: 0,
                    },
                ],
                /**
                 * Each collected hidden creature as `<room key>|<level item id>`, so collecting it
                 * again in a restarted or replayed room adds nothing.
                 */
                collectedKeys: [''],
                /** The creature the player chose. Without one, the most collected creature shows. */
                selectedCreatureId: optionalShape('', {
                    alsoUndefined: true,
                }),
                lastHelpedAt: optionalShape(utcIsoStringShape(), {
                    alsoUndefined: true,
                }),
            },
        ],
        {
            alsoUndefined: true,
        },
    ),
});
export type Progress = typeof progressShape.runtimeType;
export const progressDb = LocalDbClient.createClient(
    {
        progress: {
            shape: progressShape,
        },
    },
    {
        storeName: 'tidy-houses',
    },
);
export async function loadProgress() {
    const db = await progressDb;
    if (db.value.progress) {
        return db.value.progress;
    }
    return {
        finishedRooms: [],
        sessions: [],
    } satisfies Progress;
}

export function getRoomKey({
    houseId,
    roomId,
}: Readonly<{houseId: CatalogHouse['id']; roomId: CatalogRoom['id']}>) {
    return `${houseId}|${roomId}`;
}

export function isRoomFinished({
    progress,
    houseId,
    roomId,
}: Readonly<{
    progress: Readonly<Progress>;
    houseId: CatalogHouse['id'];
    roomId: CatalogRoom['id'];
}>) {
    return progress.finishedRooms.includes(
        getRoomKey({
            houseId,
            roomId,
        }),
    );
}

export function resumeRoom({
    progress,
    level,
}: Readonly<{progress: Readonly<Progress>; level: Readonly<Level>}>) {
    const key = getRoomKey(level);
    const moves = progress.sessions.find((session) => session.key === key)?.moves || [];
    const initial = createPlayState(level);
    const restored = moves.reduce((playState, itemId) => {
        return tapItem({
            level,
            playState,
            itemId,
        }).playState;
    }, initial);
    /**
     * The level is rebuilt from the current catalog and generator, so a new asset build or
     * generator change can make the saved moves stop matching it. The room then starts over.
     */
    return restored.moves.length === moves.length && restored.status === PlayStatus.Playing
        ? restored
        : initial;
}

export function recordRoom({
    progress,
    level,
    playState,
}: Readonly<{
    progress: Readonly<Progress>;
    level: Readonly<Level>;
    playState: Readonly<PlayState>;
}>) {
    const key = getRoomKey(level);
    const sessions = progress.sessions.filter((session) => session.key !== key);
    return {
        ...progress,
        finishedRooms:
            playState.status === PlayStatus.Won && !progress.finishedRooms.includes(key)
                ? [
                      ...progress.finishedRooms,
                      key,
                  ]
                : progress.finishedRooms,
        sessions:
            playState.status === PlayStatus.Playing && playState.moves.length
                ? [
                      ...sessions,
                      {
                          key,
                          moves: playState.moves,
                      },
                  ]
                : sessions,
    };
}

export function countFinishedRooms({
    progress,
    house,
}: Readonly<{
    progress: Readonly<Progress>;
    house: Readonly<CatalogHouse>;
}>) {
    return house.roomIds.filter((roomId) => {
        return isRoomFinished({
            progress,
            houseId: house.id,
            roomId,
        });
    }).length;
}

export function getHouseGroups({
    progress,
    catalog,
}: Readonly<{
    progress: Readonly<Progress>;
    catalog: Readonly<Catalog>;
}>) {
    const houses = catalog.houses.map((house, houseIndex) => {
        return {
            house,
            houseIndex,
            finishedCount: countFinishedRooms({
                progress,
                house,
            }),
        };
    });
    const groups = groupArrayBy(houses, ({house}) => getHouseStyle(house.id));
    return getObjectTypedEntries(groups).map(
        ([
            houseStyle,
            group,
        ]) => {
            return {
                houseStyle,
                houses: group.map((entry, index) => {
                    const previous = group[index - 1];
                    return {
                        ...entry,
                        isUnlocked:
                            !previous || previous.finishedCount === previous.house.roomIds.length,
                    };
                }),
            };
        },
    );
}

export function getRoomStages({
    progress,
    house,
}: Readonly<{
    progress: Readonly<Progress>;
    house: Readonly<CatalogHouse>;
}>) {
    const rooms = house.roomIds.map((roomId, roomIndex) => {
        return {
            roomId,
            roomIndex,
            isFinished: isRoomFinished({
                progress,
                houseId: house.id,
                roomId,
            }),
        };
    });
    const stages = [
        rooms.slice(0, 1),
        rooms.slice(1, 3),
        rooms.slice(3, 5),
        rooms.slice(5),
    ];
    return stages.map((stage, stageIndex) => {
        const previous = stages[stageIndex - 1] || [];
        return stage.map((room, branch) => {
            const prerequisites = previous.filter((_entry, index) => {
                return previous.length === 1 || stage.length === 1 || index === branch;
            });
            return {
                ...room,
                isUnlocked: prerequisites.every((entry) => entry.isFinished),
            };
        });
    });
}
