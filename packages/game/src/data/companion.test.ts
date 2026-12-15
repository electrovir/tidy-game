import {assert} from '@augment-vir/assert';
import {createArray, omitObjectKeys} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {calculateRelativeDate, createUtcFullDate} from 'date-vir';
import {HouseStyle} from '../level/room-theme.js';
import {
    getCompanion,
    recordCompanionHelp,
    recordCreatureCollect,
    selectCompanion,
} from './companion.js';
import {type Progress} from './progress.js';

const now = createUtcFullDate('2025-03-04T10:00:00.000Z');

function collect({
    progress,
    creatureId,
    count,
    houseStyle = HouseStyle.Scifi,
}: Readonly<{
    progress: Readonly<Progress>;
    creatureId: string;
    count: number;
    houseStyle?: HouseStyle;
}>) {
    return createArray(count, () => creatureId).reduce((collected, id) => {
        return recordCreatureCollect({
            progress: collected,
            houseStyle,
            creatureId: id,
        });
    }, progress);
}

function summarize(progress: Readonly<Progress>, at = now, houseStyle = HouseStyle.Scifi) {
    return omitObjectKeys(
        getCompanion({
            progress,
            houseStyle,
            now: at,
        }),
        ['collects'],
    );
}

const emptyProgress: Readonly<Progress> = {
    finishedRooms: ['house|test/kitchen'],
    sessions: [],
};

const collected = collect({
    progress: collect({
        progress: emptyProgress,
        creatureId: 'scifi/slug',
        count: 2,
    }),
    creatureId: 'scifi/whale',
    count: 3,
});

describe(getCompanion.name, () => {
    it('has no companion before a creature is collected', () => {
        assert.deepEquals(
            getCompanion({
                progress: emptyProgress,
                houseStyle: HouseStyle.Scifi,
                now,
            }),
            {
                collects: [],
                creatureId: undefined,
                collectsNeeded: 5,
                rest: {
                    minutes: 0,
                },

                canHelp: false,
            },
        );
    });

    it('counts each creature per house style and shows the most collected', () => {
        const withFantasy = collect({
            progress: collected,
            creatureId: 'fantasy/dragon',
            count: 9,
            houseStyle: HouseStyle.Fantasy,
        });
        assert.deepEquals(
            getCompanion({
                progress: withFantasy,
                houseStyle: HouseStyle.Scifi,
                now,
            }),
            {
                collects: [
                    {
                        creatureId: 'scifi/whale',
                        count: 3,
                        collectsNeeded: 2,
                    },
                    {
                        creatureId: 'scifi/slug',
                        count: 2,
                        collectsNeeded: 3,
                    },
                ],
                creatureId: 'scifi/whale',
                collectsNeeded: 2,
                rest: {
                    minutes: 0,
                },

                canHelp: false,
            },
        );
        assert.deepEquals(withFantasy.finishedRooms, emptyProgress.finishedRooms);
    });

    it('shows the creature the player chose over the most collected', () => {
        assert.deepEquals(
            summarize(
                selectCompanion({
                    progress: collected,
                    houseStyle: HouseStyle.Scifi,
                    creatureId: 'scifi/slug',
                }),
            ),
            {
                creatureId: 'scifi/slug',
                collectsNeeded: 3,
                rest: {
                    minutes: 0,
                },

                canHelp: false,
            },
        );
    });

    it('lets a creature with enough collects help, then rests it for an hour', () => {
        const ready = collect({
            progress: collected,
            creatureId: 'scifi/whale',
            count: 2,
        });
        assert.isTrue(summarize(ready).canHelp);

        const helped = recordCompanionHelp({
            progress: ready,
            houseStyle: HouseStyle.Scifi,
            now,
        });
        assert.deepEquals(
            [
                {
                    minutes: 0,
                },
                {
                    minutes: 59,
                },
                {
                    minutes: 60,
                },
            ].map((offset) => {
                const {rest, canHelp} = summarize(helped, calculateRelativeDate(now, offset));
                return {
                    restMinutes: rest.minutes,
                    canHelp,
                };
            }),
            [
                {
                    restMinutes: 60,
                    canHelp: false,
                },
                {
                    restMinutes: 1,
                    canHelp: false,
                },
                {
                    restMinutes: 0,
                    canHelp: true,
                },
            ],
        );
    });

    it('rests every creature of a house style together, and no other house style', () => {
        const helped = recordCompanionHelp({
            progress: collect({
                progress: collect({
                    progress: collect({
                        progress: collected,
                        creatureId: 'scifi/whale',
                        count: 2,
                    }),
                    creatureId: 'scifi/slug',
                    count: 3,
                }),
                creatureId: 'scifi/whale',
                count: 5,
                houseStyle: HouseStyle.Fantasy,
            }),
            houseStyle: HouseStyle.Scifi,
            now,
        });
        const switched = selectCompanion({
            progress: helped,
            houseStyle: HouseStyle.Scifi,
            creatureId: 'scifi/slug',
        });

        assert.deepEquals(
            [
                summarize(switched),
                summarize(switched, now, HouseStyle.Fantasy),
            ],
            [
                {
                    creatureId: 'scifi/slug',
                    collectsNeeded: 0,
                    rest: {
                        minutes: 60,
                    },
                    canHelp: false,
                },
                {
                    creatureId: 'scifi/whale',
                    collectsNeeded: 0,
                    rest: {
                        minutes: 0,
                    },
                    canHelp: true,
                },
            ],
        );
    });
});
