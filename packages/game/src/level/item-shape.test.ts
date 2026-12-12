import {assert} from '@augment-vir/assert';
import {createArray} from '@augment-vir/common';
import {it} from '@augment-vir/test';
import {BucketTag} from './bucket-tag.js';
import {containsInk, coversItem} from './item-shape.js';

const lower = {
    id: 0,
    catalogItemId: 'kitchen/apple',
    tag: BucketTag.Fruit,
    z: 0,
    x: 50,
    y: 100,
    width: 100,
    height: 100,
    mask: createArray(32, () => -1),
};

it('blocks a large item under a small one but ignores a glancing overlap', () => {
    assert.isTrue(
        coversItem({
            upper: {
                ...lower,
                width: 20,
                height: 20,
                y: 60,
            },
            lower,
        }),
    );
    assert.isFalse(
        coversItem({
            upper: {
                ...lower,
                x: 142,
            },
            lower,
        }),
    );
});

it('ignores transparent space for both taps and stacking', () => {
    const hollow = {
        ...lower,
        mask: createArray(32, () => 255),
    };
    assert.isFalse(
        containsInk({
            item: hollow,
            x: 50,
            y: 50,
        }),
    );
    assert.isFalse(
        coversItem({
            upper: hollow,
            lower: {
                ...lower,
                mask: createArray(32, () => -256),
            },
        }),
    );
});

it('does not let an item with no ink cover anything', () => {
    assert.isFalse(
        coversItem({
            upper: lower,
            lower: {
                ...lower,
                mask: createArray(32, () => 0),
            },
        }),
    );
});
