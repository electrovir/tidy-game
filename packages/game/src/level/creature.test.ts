import {assert} from '@augment-vir/assert';
import {createArray, removeDuplicates, SeededRandom} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {ItemSize, type CatalogItem} from '../data/catalog.js';
import {selectRoomCreatures} from './creature.js';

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

function selectIds({houseId, seed}: Readonly<{houseId: string; seed: string}>) {
    return selectRoomCreatures({
        catalogItems,
        roomId: 'test/kitchen',
        houseId,
        count: 40,
        random: SeededRandom.fromSeed(seed),
    }).map((item) => item.id);
}

describe(selectRoomCreatures.name, () => {
    it("picks only creatures of the house's own theme", () => {
        const ids = selectIds({
            houseId: 'highcastle',
            seed: 'first',
        });
        assert.isLengthExactly(ids, 40);
        assert.isTrue(ids.every((id) => id.startsWith('fantasy/living-creature-')));
    });

    it('gives an everyday house the creatures no styled house owns', () => {
        assert.isTrue(
            selectIds({
                houseId: 'cottage',
                seed: 'first',
            }).every((id) => id.startsWith('garden/')),
        );
    });

    it('draws every room of a house from the same few creatures', () => {
        const houseCreatures = removeDuplicates([
            ...selectIds({
                houseId: 'highcastle',
                seed: 'first',
            }),
            ...selectIds({
                houseId: 'highcastle',
                seed: 'second',
            }),
        ]);
        assert.isLengthExactly(houseCreatures, 3);
        assert.notDeepEquals(
            houseCreatures.toSorted(),
            removeDuplicates(
                selectIds({
                    houseId: 'ravenhurst',
                    seed: 'first',
                }),
            ).toSorted(),
        );
    });

    it('picks nothing when the house has no creatures', () => {
        assert.isEmpty(
            selectRoomCreatures({
                catalogItems: createItems('kitchen', ['fruit']),
                roomId: 'test/kitchen',
                houseId: 'cottage',
                count: 4,
                random: SeededRandom.fromSeed('none'),
            }),
        );
    });
});
