import {createArray, SeededRandom, shuffleArray, type SelectFrom} from '@augment-vir/common';
import {type CatalogHouse, type CatalogItem, type CatalogRoom} from '../data/catalog.js';
import {getItemTheme, getRoomItemThemes} from './room-theme.js';

/** The catalog tag on every living thing. Creatures are collected, never tidied into a bucket. */
const creatureTag = 'living-creature';

/** How many different creatures live in one house, so the same few keep turning up in its rooms. */
const creaturesPerHouse = 3;

export function isCreature(item: Readonly<SelectFrom<CatalogItem, {tags: true}>>) {
    return item.tags.includes(creatureTag);
}

/**
 * Picks the creatures hiding in a room, with repeats. They come from the few creatures that live in
 * the room's house, dealt in turn from room to room so a house hides each of its creatures equally
 * often. Empty when the house's item themes have no creatures.
 */
export function selectRoomCreatures({
    catalogItems,
    roomId,
    houseId,
    roomIndex,
    count,
}: Readonly<{
    catalogItems: ReadonlyArray<CatalogItem>;
    roomId: CatalogRoom['id'];
    houseId: CatalogHouse['id'];
    /** The room's position in its house. */
    roomIndex: number;
    count: number;
}>) {
    const {houseThemes, otherHouseThemes} = getRoomItemThemes({
        roomId,
        houseId,
    });
    const houseCreatures = shuffleArray(
        catalogItems.filter((item) => {
            const theme = getItemTheme(item.id);
            return (
                isCreature(item) &&
                (houseThemes.length
                    ? houseThemes.some((houseTheme) => houseTheme === theme)
                    : !otherHouseThemes.some((otherTheme) => otherTheme === theme))
            );
        }),
        SeededRandom.fromSeed(houseId),
    ).slice(0, creaturesPerHouse);

    return createArray(count, (index) => {
        return houseCreatures[(roomIndex * count + index) % houseCreatures.length];
    }).filter((creature) => !!creature);
}
