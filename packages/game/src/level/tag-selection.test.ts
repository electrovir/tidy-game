import {assert, assertWrap} from '@augment-vir/assert';
import {createArray, SeededRandom} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {ItemSize, type CatalogItem} from '../data/catalog.js';
import {BucketTag} from './bucket-tag.js';
import {ItemTheme} from './room-theme.js';
import {selectTagsAndItems} from './tag-selection.js';

function createItems({
    theme,
    tag,
    count,
}: Readonly<{theme: string; tag: BucketTag; count: number}>) {
    return createArray(count, (index): CatalogItem => {
        return {
            id: `${theme}/${tag}-${index}`,
            name: `${tag} ${index}`,
            size: ItemSize.Small,
            tags: [tag],
            aspect: 1,
            mask: [1],
        };
    });
}

const kitchenItems = [
    BucketTag.Fruit,
    BucketTag.Bread,
    BucketTag.Cheese,
].flatMap((tag) => {
    return createItems({
        theme: 'kitchen',
        tag,
        count: 6,
    });
});

const fantasyItems = [
    BucketTag.Potion,
    BucketTag.Wand,
].flatMap((tag) => {
    return createItems({
        theme: 'fantasy',
        tag,
        count: 6,
    });
});

describe(selectTagsAndItems.name, () => {
    it('mixes kitchen and space items in the Odyssey galley without pairing drones and satellites', () => {
        const galley = {
            catalogItems: [
                ...createItems({
                    theme: ItemTheme.Scifi,
                    tag: BucketTag.Drone,
                    count: 3,
                }),
                ...createItems({
                    theme: ItemTheme.Scifi,
                    tag: BucketTag.Satellite,
                    count: 3,
                }),
                ...createItems({
                    theme: ItemTheme.Kitchen,
                    tag: BucketTag.Fruit,
                    count: 3,
                }),
            ],
            roomId: 'scifi/spaceship-galley',
            houseId: 'odyssey',
        };
        const picked = selectTagsAndItems({
            ...galley,
            itemCountPerTag: [
                3,
                3,
            ],
            random: SeededRandom.fromSeed('galley'),
        });
        assert.deepEquals(
            picked?.map(({tag}) => tag),
            [
                BucketTag.Drone,
                BucketTag.Fruit,
            ],
        );
        assert.isUndefined(
            selectTagsAndItems({
                ...galley,
                itemCountPerTag: [
                    3,
                    3,
                    3,
                ],
                random: SeededRandom.fromSeed('galley'),
            }),
        );
    });

    it('mixes house style tags with room tags and gives every item exactly its tag', () => {
        const picked = selectTagsAndItems({
            catalogItems: [
                ...kitchenItems,
                ...fantasyItems,
            ],
            roomId: 'house/kitchen',
            houseId: 'highcastle',
            itemCountPerTag: [
                3,
                3,
                3,
                3,
            ],
            random: SeededRandom.fromSeed('mixed'),
        });

        const tags = assertWrap.isDefined(picked).map(({tag}) => tag);
        assert.isLengthExactly(tags, 4);
        assert.deepEquals(
            tags
                .filter((tag) => {
                    return [
                        BucketTag.Potion,
                        BucketTag.Wand,
                    ].includes(tag);
                })
                .toSorted(),
            [
                BucketTag.Potion,
                BucketTag.Wand,
            ],
        );
        picked?.forEach(({tag, items}) => {
            assert.isLengthExactly(items, 3);
            items.forEach((item) => assert.deepEquals(item.tags, [tag]));
        });
    });

    it('falls back to room tags when the house has too few tags to alternate', () => {
        const picked = selectTagsAndItems({
            catalogItems: [
                ...kitchenItems,
                ...createItems({
                    theme: 'fantasy',
                    tag: BucketTag.Potion,
                    count: 6,
                }),
            ],
            roomId: 'house/kitchen',
            houseId: 'highcastle',
            itemCountPerTag: [
                3,
                3,
                3,
                3,
            ],
            random: SeededRandom.fromSeed('few-house-tags'),
        });

        assert.deepEquals(picked?.map(({tag}) => tag).toSorted(), [
            BucketTag.Bread,
            BucketTag.Cheese,
            BucketTag.Fruit,
            BucketTag.Potion,
        ]);
    });

    it('never puts a creature in a bucket, even when it has a bucket tag', () => {
        assert.isUndefined(
            selectTagsAndItems({
                catalogItems: [
                    ...kitchenItems,
                    ...createItems({
                        theme: 'kitchen',
                        tag: BucketTag.Meat,
                        count: 6,
                    }).map((item) => {
                        return {
                            ...item,
                            tags: [
                                ...item.tags,
                                'living-creature',
                            ],
                        };
                    }),
                ],
                roomId: 'house/kitchen',
                houseId: 'cottage',
                itemCountPerTag: createArray(4, () => 3),
                random: SeededRandom.fromSeed('creatures'),
            }),
        );
    });

    it("does not borrow another house style's items", () => {
        assert.isUndefined(
            selectTagsAndItems({
                catalogItems: [
                    ...kitchenItems,
                    ...createItems({
                        theme: 'scifi',
                        tag: BucketTag.Robot,
                        count: 6,
                    }),
                    ...createItems({
                        theme: 'halloween',
                        tag: BucketTag.Toy,
                        count: 6,
                    }),
                ],
                roomId: 'house/kitchen',
                houseId: 'andromeda',
                itemCountPerTag: createArray(5, () => 3),
                random: SeededRandom.fromSeed('other-house-style'),
            }),
        );
    });

    it('returns nothing when the room has too few items', () => {
        assert.isUndefined(
            selectTagsAndItems({
                catalogItems: kitchenItems,
                roomId: 'house/kitchen',
                houseId: 'house',
                itemCountPerTag: createArray(8, () => 5),
                random: SeededRandom.fromSeed('too-few'),
            }),
        );
    });
});
