import {assert} from '@augment-vir/assert';
import {SeededRandom, type SelectFrom} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {BucketTag} from './bucket-tag.js';
import {type Level, type LevelItem} from './level.js';
import {PlayStatus} from './play-rules.js';
import {measureCarelessLossRate, playCarelessly} from './simulate-play.js';

function createItem({
    id,
    coveredBy,
}: Readonly<SelectFrom<LevelItem, {id: true; coveredBy: true}>>): LevelItem {
    return {
        id,
        catalogItemId: `kitchen/fruit-${id}`,
        mask: [1],
        tag: BucketTag.Fruit,
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        z: id,
        coveredBy,
    };
}

const easyLevel: Level = {
    houseId: 'house',
    roomId: 'test/kitchen',
    items: [
        createItem({
            id: 0,
            coveredBy: [1],
        }),
        createItem({
            id: 1,
            coveredBy: [],
        }),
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
        1,
        0,
    ],
};

/** Each item covers the other, so nothing can be tapped. */
const stuckLevel: Level = {
    ...easyLevel,
    items: [
        createItem({
            id: 0,
            coveredBy: [1],
        }),
        createItem({
            id: 1,
            coveredBy: [0],
        }),
    ],
};

/** Only bread items, which fit no bucket, and a tray with room for one of them. */
const losingLevel: Level = {
    ...easyLevel,
    items: [
        {
            ...createItem({
                id: 0,
                coveredBy: [],
            }),
            tag: BucketTag.Bread,
        },
        {
            ...createItem({
                id: 1,
                coveredBy: [],
            }),
            tag: BucketTag.Bread,
        },
    ],
};

describe(playCarelessly.name, () => {
    it('wins a level that has nothing to get wrong', () => {
        assert.strictEquals(
            playCarelessly({
                level: easyLevel,
                random: SeededRandom.fromSeed('easy'),
            }),
            PlayStatus.Won,
        );
    });

    it('stops playing when nothing can be tapped', () => {
        assert.strictEquals(
            playCarelessly({
                level: stuckLevel,
                random: SeededRandom.fromSeed('stuck'),
            }),
            PlayStatus.Playing,
        );
    });
});

describe(measureCarelessLossRate.name, () => {
    it('is the share of plays that lost', () => {
        assert.strictEquals(
            measureCarelessLossRate({
                level: losingLevel,
                random: SeededRandom.fromSeed('lose'),
                playCount: 4,
            }),
            1,
        );
        assert.strictEquals(
            measureCarelessLossRate({
                level: easyLevel,
                random: SeededRandom.fromSeed('win'),
                playCount: 4,
            }),
            0,
        );
    });
});
