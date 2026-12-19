import {assert} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {BucketTag, ItemSize, ItemTheme} from 'tidy-game';
import {parseItemManifest} from './item-manifest.ts';

const item = {
    id: 'toy-piano',
    name: 'Toy piano',
    size: ItemSize.Small,
    material: 'hard',
};

describe(parseItemManifest.name, () => {
    it('accepts bucket and descriptive tags and preserves untagged entries', () => {
        const manifest = [
            {
                ...item,
                tags: [
                    BucketTag.Instrument,
                    BucketTag.Toy,
                ],
            },
            {
                ...item,
                id: 'piano-case',
                name: 'Piano case',
                tags: ['music-gear'],
            },
            {
                ...item,
                id: 'piano-bench',
                name: 'Piano bench',
            },
        ];
        assert.deepEquals(
            parseItemManifest({
                theme: ItemTheme.Bedroom,
                json: JSON.stringify(manifest),
            }),
            manifest,
        );
    });

    it('identifies the item and the unknown tag even after a valid tag', () => {
        assert.throws(
            () => {
                return parseItemManifest({
                    theme: ItemTheme.Bedroom,
                    json: JSON.stringify([
                        {
                            ...item,
                            tags: [
                                BucketTag.Toy,
                                'instruments',
                            ],
                        },
                    ]),
                });
            },
            {
                matchMessage: "Unknown tag 'instruments' on 'bedroom/toy-piano'",
            },
        );
    });
});
