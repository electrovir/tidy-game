import {assert, assertWrap} from '@augment-vir/assert';
import {createArray} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {getHouseDifficulty, getLevelSettings} from './difficulty.js';

const houses = createArray(10, (index) => {
    return {
        id: `house-${index}`,
        name: `House ${index}`,
        roomIds: [],
    };
});

describe(getHouseDifficulty.name, () => {
    it('makes the last house and each regular fourth house hard, but never the first', () => {
        assert.deepEquals(
            houses.flatMap((house, index) => {
                return getHouseDifficulty({
                    houses,
                    house,
                }).isHard
                    ? [index]
                    : [];
            }),
            [
                3,
                9,
            ],
        );
    });

    it('measures progress from the first house to the last', () => {
        assert.deepEquals(
            [
                0,
                9,
            ].map((index) => {
                return getHouseDifficulty({
                    houses,
                    house: assertWrap.isDefined(houses[index]),
                }).progress;
            }),
            [
                0,
                1,
            ],
        );
    });
});

describe(getLevelSettings.name, () => {
    it('shrinks the tray for a hard house', () => {
        assert.strictEquals(
            getLevelSettings({
                difficulty: 0.5,
                isHard: true,
            }).trayCapacity,
            getLevelSettings({
                difficulty: 0.5,
                isHard: false,
            }).trayCapacity - 1,
        );
    });
});
