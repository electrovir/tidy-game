import {assert} from '@augment-vir/assert';
import {createArray, removeDuplicates} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {createUtcFullDate} from 'date-vir';
import {ItemSize, roomsPerHouse, type CatalogItem} from '../data/catalog.js';
import {getCompanion, recordCreatureCollect} from '../data/companion.js';
import {type Progress} from '../data/progress.js';
import {selectRoomCreatures} from './creature.js';
import {getLevelSettings} from './difficulty.js';
import {HouseStyle} from './room-theme.js';

function createItems(theme: string, tags: ReadonlyArray<string>) {
    return createArray(8, (index): CatalogItem => {
        return {
            id: `${theme}/${tags.join('-')}-${index}`,
            name: `${theme} ${index}`,
            size: ItemSize.Small,
            tags: [...tags],
            aspect: 1,
            mask: [1],
        };
    });
}

const catalogItems = [
    ...createItems('fantasy', ['living-creature']),
    ...createItems('fantasy', ['potion']),
    ...createItems('scifi', ['living-creature']),
    ...createItems('garden', [
        'bird',
        'living-creature',
    ]),
];

function selectIds(houseId: string, roomIndex = 0) {
    return selectRoomCreatures({
        catalogItems,
        roomId: 'test/kitchen',
        houseId,
        roomIndex,
        count: 4,
    }).map((item) => item.id);
}

describe(selectRoomCreatures.name, () => {
    it("picks only creatures of the house's own theme", () => {
        const ids = selectIds('highcastle');
        assert.isLengthExactly(ids, 4);
        assert.isTrue(ids.every((id) => id.startsWith('fantasy/living-creature-')));
    });

    it('gives an everyday house the creatures no styled house owns', () => {
        const ids = selectIds('cottage');
        assert.isLengthExactly(ids, 4);
        assert.isTrue(ids.every((id) => id.startsWith('garden/')));
    });

    it('draws every room of a house from the same few creatures', () => {
        const houseCreatures = removeDuplicates([
            ...selectIds('highcastle'),
            ...selectIds('highcastle', 1),
        ]);
        assert.isLengthExactly(houseCreatures, 3);
        assert.notDeepEquals(
            houseCreatures.toSorted(),
            removeDuplicates(selectIds('ravenhurst')).toSorted(),
        );
    });

    it("hides each of a house's creatures equally often across its rooms", () => {
        const counts = createArray(6, (roomIndex) => selectIds('highcastle', roomIndex))
            .flat()
            .reduce<Record<string, number>>((sums, id) => {
                return {
                    ...sums,
                    [id]: (sums[id] || 0) + 1,
                };
            }, {});
        assert.deepEquals(
            Object.values(counts),
            [
                8,
                8,
                8,
            ],
        );
    });

    it('hides enough of each creature in a full house for every one to help', () => {
        const collected = createArray(roomsPerHouse, (roomIndex) => {
            return selectRoomCreatures({
                catalogItems,
                roomId: 'test/kitchen',
                houseId: 'highcastle',
                roomIndex,
                count: getLevelSettings({
                    difficulty: 0,
                    isHard: false,
                }).creatureCount,
            }).map((creature, id) => {
                return {
                    level: {
                        houseId: 'highcastle',
                        roomId: `test/room-${roomIndex}`,
                    },
                    item: {
                        id,
                        catalogItemId: creature.id,
                    },
                };
            });
        })
            .flat()
            .reduce<Progress>(
                (progress, collect) => {
                    return recordCreatureCollect({
                        progress,
                        ...collect,
                    });
                },
                {
                    finishedRooms: [],
                    sessions: [],
                },
            );
        const {collects} = getCompanion({
            progress: collected,
            houseStyle: HouseStyle.Fantasy,
            now: createUtcFullDate('2025-03-04T10:00:00.000Z'),
        });

        assert.isLengthExactly(collects, 3);
        assert.isTrue(collects.every((collect) => !collect.collectsNeeded));
    });

    it('picks nothing when the house has no creatures', () => {
        assert.isEmpty(
            selectRoomCreatures({
                catalogItems: createItems('kitchen', ['fruit']),
                roomId: 'test/kitchen',
                houseId: 'cottage',
                roomIndex: 0,
                count: 4,
            }),
        );
    });
});
