import {assertWrap, checkWrap} from '@augment-vir/assert';
import {getObjectTypedEntries, getObjectTypedValues} from '@augment-vir/common';
import {type CatalogHouse, type CatalogItem, type CatalogRoom} from '../data/catalog.js';

/** The item art sets. Each is the first path segment of a catalog item's id. */
export enum ItemTheme {
    Kitchen = 'kitchen',
    Bathroom = 'bathroom',
    Bedroom = 'bedroom',
    Office = 'office',
    Garden = 'garden',
    Fantasy = 'fantasy',
    Halloween = 'halloween',
    Holiday = 'holiday',
    Scifi = 'scifi',
}

/** What a room is used for, which decides what everyday items belong in it. */
export enum RoomKind {
    Kitchen = 'kitchen',
    Bathroom = 'bathroom',
    Bedroom = 'bedroom',
    Office = 'office',
    Garden = 'garden',
    Living = 'living',
}

/** A house's setting, which mixes its own items into every room. */
export enum HouseStyle {
    Everyday = 'everyday',
    Fantasy = 'fantasy',
    Halloween = 'halloween',
    Holiday = 'holiday',
    Scifi = 'scifi',
}

/**
 * Word starts in a room id that mark its kind, checked in this order so that, for example, a
 * `breakfast-nook` counts as a kitchen and not a bedroom. A keyword matches the start of one
 * hyphenated word, so `spa` does not match `dispatch-hall`. A keyword that contains a hyphen
 * matches anywhere in the room name.
 */
const roomKindKeywords: Record<Exclude<RoomKind, RoomKind.Living>, ReadonlyArray<string>> = {
    [RoomKind.Kitchen]: [
        'kitchen',
        'galley',
        'pantry',
        'canteen',
        'mess-hall',
        'breakfast',
        'tavern',
        'parlor',
        'icing',
        'bakery',
        'dining',
    ],
    [RoomKind.Bathroom]: [
        'bath',
        'spa',
        'sauna',
        'shower',
        'powder',
        'wet-room',
        'splash',
        'wash',
        'grotto',
        'cistern',
        'decontamination',
        'laundry',
    ],
    [RoomKind.Bedroom]: [
        'bedroom',
        'suite',
        'chamber',
        'bunk',
        'bed',
        'sleeper',
        'nook',
        'quarters',
        'dressing',
        'clothes',
        'nursery',
        'attic',
    ],
    [RoomKind.Office]: [
        'study',
        'office',
        'library',
        'reading',
        'records',
        'map',
        'lab',
        'calligraphy',
        'workroom',
        'workshop',
        'craft',
        'clock-room',
        'sleigh-bay',
        'repair',
        'dispatch',
        'navigation',
        'bridge',
    ],
    [RoomKind.Garden]: [
        'greenhouse',
        'garden',
        'patio',
        'porch',
        'veranda',
        'terrace',
        'deck',
        'balcony',
        'loggia',
        'shed',
        'stable',
        'kiln',
        'solarium',
        'summer',
        'conservatory',
    ],
};

export function getRoomKind(roomId: CatalogRoom['id']) {
    const roomName = assertWrap.isDefined(roomId.split('/').at(-1));
    const words = roomName.split('-');
    const match = getObjectTypedEntries(roomKindKeywords).find(
        ([
            ,
            keywords,
        ]) => {
            return keywords.some((keyword) => {
                return keyword.includes('-')
                    ? roomName.includes(keyword)
                    : words.some((word) => word.startsWith(keyword));
            });
        },
    );
    return match?.[0] || RoomKind.Living;
}

/** The everyday item themes each kind of room draws from. */
const roomKindThemes: Record<RoomKind, ReadonlyArray<ItemTheme>> = {
    [RoomKind.Kitchen]: [ItemTheme.Kitchen],
    [RoomKind.Bathroom]: [
        ItemTheme.Bathroom,
        ItemTheme.Bedroom,
    ],
    [RoomKind.Bedroom]: [ItemTheme.Bedroom],
    [RoomKind.Office]: [
        ItemTheme.Office,
        ItemTheme.Bedroom,
    ],
    [RoomKind.Garden]: [ItemTheme.Garden],
    [RoomKind.Living]: [
        ItemTheme.Bedroom,
        ItemTheme.Kitchen,
        ItemTheme.Garden,
    ],
};

/** The extra item themes each house style mixes into all of its rooms. */
const houseStyleThemes: Record<HouseStyle, ReadonlyArray<ItemTheme>> = {
    [HouseStyle.Everyday]: [],
    [HouseStyle.Fantasy]: [ItemTheme.Fantasy],
    [HouseStyle.Halloween]: [ItemTheme.Halloween],
    [HouseStyle.Holiday]: [ItemTheme.Holiday],
    [HouseStyle.Scifi]: [ItemTheme.Scifi],
};

// cspell:words kingsroad gravewood
export const houseStyleIds: Record<
    Exclude<HouseStyle, HouseStyle.Everyday>,
    ReadonlyArray<string>
> = {
    [HouseStyle.Fantasy]: [
        'highcastle',
        'ravenhurst',
        'briar-hollow',
        'astral-spire',
        'verdigris',
        'wayside',
        'kingsroad',
    ],
    [HouseStyle.Halloween]: [
        'bellweather',
        'undercroft',
        'moonrise',
        'gravewood',
    ],
    [HouseStyle.Holiday]: [
        'sugarplum',
        'snowfall',
        'north-pole',
        'tinsel',
    ],
    [HouseStyle.Scifi]: [
        'andromeda',
        'redshift',
        'europa',
        'nautilus',
        'odyssey',
    ],
};

export function getHouseStyle(houseId: CatalogHouse['id']) {
    const match = getObjectTypedEntries(houseStyleIds).find(
        ([
            ,
            houseIds,
        ]) => {
            return houseIds.includes(houseId);
        },
    );
    return match?.[0] || HouseStyle.Everyday;
}

export function getItemTheme(itemId: CatalogItem['id']) {
    const folder = itemId.split('/')[0];
    return checkWrap.isEnumValue(folder, ItemTheme);
}

/**
 * Item themes a room uses: those for its kind of room, then those for its house's style.
 * `otherHouseThemes` are the themes of every other house style, which never belong in the room.
 */
export function getRoomItemThemes({
    roomId,
    houseId,
}: Readonly<{
    roomId: CatalogRoom['id'];
    houseId: CatalogHouse['id'];
}>) {
    const houseThemes = houseStyleThemes[getHouseStyle(houseId)];
    return {
        roomThemes: roomKindThemes[getRoomKind(roomId)],
        houseThemes,
        otherHouseThemes: getObjectTypedValues(houseStyleThemes)
            .flat()
            .filter((theme) => !houseThemes.includes(theme)),
    };
}
