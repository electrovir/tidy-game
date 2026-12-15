import {type CatalogHouse} from '../data/catalog.js';
import {getHouseStyle} from './room-theme.js';

/**
 * `progress` is the house's position among the houses of its style: 0 for the first and 1 for the
 * last. A house is hard when it is the last of its style or a regular fourth one that is not near
 * the end.
 */
export function getHouseDifficulty({
    houses,
    house,
}: Readonly<{houses: ReadonlyArray<CatalogHouse>; house: Readonly<CatalogHouse>}>) {
    const style = getHouseStyle(house.id);
    const group = houses.filter((entry) => getHouseStyle(entry.id) === style);
    const index = group.findIndex((entry) => entry.id === house.id);
    const isHard =
        index > 0 &&
        (index === group.length - 1 || ((index + 1) % 4 === 0 && group.length - index > 3));
    return {
        isHard,
        progress: index / Math.max(1, group.length - 1),
    };
}

/** The level settings that a difficulty turns into. */
export function getLevelSettings({
    difficulty,
    isHard,
}: Readonly<{
    difficulty: number;
    isHard: boolean;
}>) {
    const tagCount = 8 + Math.round(difficulty * 3);
    const bucketSizes = [
        3,
        5,
        7,
    ];
    const targetItemCount = 120 + difficulty * 100;
    const bucketCount = Math.max(tagCount, Math.round(targetItemCount / 5));
    const baseTrayCapacity = difficulty < 0.7 ? 7 : 6;

    return {
        tagCount,
        bucketSizes,
        bucketCount,
        activeBucketCount: 3,
        /** How many creatures hide in the room. */
        creatureCount: 4,
        trayCapacity: isHard ? baseTrayCapacity - 1 : baseTrayCapacity,
        /** About how many items each pile holds. Deeper piles hide more. */
        pileDepth: (isHard ? 6 : 3) + difficulty * 6,
        /** How often the intended solution parks an item in the tray to dig something out. */
        detourChance: isHard ? 0.6 + difficulty * 0.3 : 0.1 + difficulty * 0.5,
        /** Share of careless plays that should lose. */
        targetCarelessLossRate: isHard ? 0.6 + difficulty * 0.3 : difficulty * 0.4,
    };
}
