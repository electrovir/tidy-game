import {type SelectFrom} from '@augment-vir/common';
import {
    calculateRelativeDate,
    createUtcFullDate,
    diffDates,
    toUtcIsoString,
    type AnyDuration,
    type FullDate,
} from 'date-vir';
import {type Level, type LevelItem} from '../level/level.js';
import {type HouseStyle} from '../level/room-theme.js';
import {type CatalogItem} from './catalog.js';
import {getRoomKey, type Progress} from './progress.js';

/** How many of one creature the player must collect before it helps. */
const helpCollectCount = 5;

/** How long a creature rests after helping. Every creature of a house style rests together. */
const restDuration = {
    hours: 1,
} as const satisfies AnyDuration;

type CompanionProgress = NonNullable<Progress['companions']>[number];

/**
 * A house style's collected creatures, most collected first, and the one that shows as its
 * companion: the player's choice, else the most collected. `creatureId` is `undefined` until a
 * creature is collected.
 */
export function getCompanion({
    progress,
    houseStyle,
    now,
}: Readonly<{
    progress: Readonly<Progress>;
    houseStyle: HouseStyle;
    now: Readonly<FullDate>;
}>) {
    const stored = progress.companions?.find((companion) => companion.houseStyle === houseStyle);
    const collects = (stored?.collects || [])
        .toSorted((first, second) => second.count - first.count)
        .map((collect) => {
            return {
                ...collect,
                /** How many more of this creature the player must collect before it helps. */
                collectsNeeded: Math.max(0, helpCollectCount - collect.count),
            };
        });
    const current =
        collects.find((collect) => collect.creatureId === stored?.selectedCreatureId) ||
        collects[0];
    const collectsNeeded = current?.collectsNeeded ?? helpCollectCount;
    const rest = {
        minutes: stored?.lastHelpedAt
            ? Math.max(
                  0,
                  Math.ceil(
                      diffDates(
                          {
                              start: now,
                              end: calculateRelativeDate(
                                  createUtcFullDate(stored.lastHelpedAt),
                                  restDuration,
                              ),
                          },
                          {
                              minutes: true,
                          },
                      ).minutes,
                  ),
              )
            : 0,
    };

    return {
        collects,
        creatureId: current?.creatureId,
        collectsNeeded,
        /** How long until the companion can help again, in whole minutes. */
        rest,
        canHelp: !!current && !collectsNeeded && !rest.minutes,
    };
}

function updateCompanion({
    progress,
    houseStyle,
    update,
}: Readonly<{
    progress: Readonly<Progress>;
    houseStyle: HouseStyle;
    update: (companion: Readonly<CompanionProgress>) => CompanionProgress;
}>) {
    const companions = progress.companions || [];
    return {
        ...progress,
        companions: [
            ...companions.filter((companion) => companion.houseStyle !== houseStyle),
            update(
                companions.find((companion) => companion.houseStyle === houseStyle) || {
                    houseStyle,
                    collects: [],
                    collectedKeys: [],
                },
            ),
        ],
    };
}

/** Counts a creature hidden in a room. Each hidden creature counts only once, ever. */
export function recordCreatureCollect({
    progress,
    houseStyle,
    level,
    item,
}: Readonly<{
    progress: Readonly<Progress>;
    houseStyle: HouseStyle;
    level: Readonly<SelectFrom<Level, {houseId: true; roomId: true}>>;
    item: Readonly<SelectFrom<LevelItem, {id: true; catalogItemId: true}>>;
}>) {
    const key = `${getRoomKey(level)}|${item.id}`;
    return updateCompanion({
        progress,
        houseStyle,
        update(companion) {
            if (companion.collectedKeys.includes(key)) {
                return companion;
            }
            const count =
                companion.collects.find((collect) => collect.creatureId === item.catalogItemId)
                    ?.count || 0;
            return {
                ...companion,
                collects: [
                    ...companion.collects.filter((collect) => {
                        return collect.creatureId !== item.catalogItemId;
                    }),
                    {
                        creatureId: item.catalogItemId,
                        count: count + 1,
                    },
                ],
                collectedKeys: [
                    ...companion.collectedKeys,
                    key,
                ],
            };
        },
    });
}

export function selectCompanion({
    progress,
    houseStyle,
    creatureId,
}: Readonly<{
    progress: Readonly<Progress>;
    houseStyle: HouseStyle;
    creatureId: CatalogItem['id'];
}>) {
    return updateCompanion({
        progress,
        houseStyle,
        update(companion) {
            return {
                ...companion,
                selectedCreatureId: creatureId,
            };
        },
    });
}

/** Starts the house style's rest, as of `now`. */
export function recordCompanionHelp({
    progress,
    houseStyle,
    now,
}: Readonly<{
    progress: Readonly<Progress>;
    houseStyle: HouseStyle;
    now: Readonly<FullDate>;
}>) {
    return updateCompanion({
        progress,
        houseStyle,
        update(companion) {
            return {
                ...companion,
                lastHelpedAt: toUtcIsoString(now),
            };
        },
    });
}
