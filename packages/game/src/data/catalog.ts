import {getObjectTypedValues} from '@augment-vir/common';
import {assertValidShape, defineShape, enumShape, tupleShape} from 'object-shape-tester';

/** How large an item is in real life. Items draw at a size set by this, not all at one size. */
export enum ItemSize {
    Small = 'small',
    Medium = 'medium',
    Large = 'large',
}

/** The generated catalog of every playable item, room, and house. */
export const catalogShape = defineShape({
    items: [
        {
            /** `<theme>/<item>`, which is also the item's image path under `generated/items/`. */
            id: '',
            name: '',
            size: enumShape(ItemSize),
            tags: [''],
            /** Image width divided by height. */
            aspect: 0,
            /** One 32-bit row per scan line of the opaque silhouette, low bit at the left. */
            mask: [0],
        },
    ],
    rooms: [
        {
            /** `<folder>/<room>`, which is also the room's image path under `generated/rooms/`. */
            id: '',
            /** Horizontal surfaces that items can rest on, in room image pixels. */
            surfaces: [
                {
                    name: '',
                    polygon: [
                        tupleShape(0, 0),
                    ],
                },
            ],
        },
    ],
    houses: [
        {
            id: '',
            name: '',
            roomIds: [''],
        },
    ],
});

export type Catalog = typeof catalogShape.runtimeType;
export type CatalogItem = Catalog['items'][number];
export type CatalogRoom = Catalog['rooms'][number];
export type CatalogHouse = Catalog['houses'][number];

/** The catalog tag on every living thing. Creatures are collected, never tidied into a bucket. */
export const creatureTag = 'living-creature';

/** Every room background is this size, in pixels. */
export const roomImageSize = {
    width: 1536,
    height: 1024,
    /** The highest surface where items can sit. Room previews crop the rows above it. */
    topInset: 192,
} as const;

/** Every house has exactly this many rooms, because the floor plan lays out one fixed set of stages. */
export const roomsPerHouse = 6;

export const roomArtHeight = roomImageSize.height - roomImageSize.topInset;

export enum BucketContainer {
    Crate = 'garden/wooden-crate',
    Knit = 'bedroom/knitted-basket',
    Pail = 'garden/galvanized-bucket',
    Hamper = 'bedroom/laundry-hamper',
    Bread = 'kitchen/bread-proofing-basket',
    Beach = 'garden/beach-bucket',
    Barrel = 'garden/barrel-planter',
    Pumpkin = 'halloween/orange-candy-bucket',
}
export const bucketContainerItemIds: ReadonlyArray<string> = getObjectTypedValues(BucketContainer);

/** The path GitHub Pages serves the game under. The router and every asset URL start with it. */
export const gitHubPagesBasePath = 'tidy-game';

function getGeneratedUrl(path: string) {
    return globalThis.location.pathname.startsWith(`/${gitHubPagesBasePath}`)
        ? `/${gitHubPagesBasePath}/generated/${path}`
        : `/generated/${path}`;
}

export function getItemImageUrl(itemId: CatalogItem['id']) {
    return getGeneratedUrl(`items/${itemId}.webp`);
}

export function getRoomImageUrl(roomId: CatalogRoom['id']) {
    return getGeneratedUrl(`rooms/${roomId}.webp`);
}

export function getRoomThumbnailUrl(roomId: CatalogRoom['id']) {
    return getGeneratedUrl(`rooms/${roomId}.thumb.webp`);
}

export async function loadCatalog() {
    const response = await fetch(getGeneratedUrl('catalog.json'));
    if (!response.ok) {
        throw new Error(
            `Failed to load the asset catalog (${response.status}). Run \`npm run build:assets\` first.`,
        );
    }
    return parseCatalog(await response.json());
}

export function parseCatalog(catalog: unknown) {
    assertValidShape(catalog, catalogShape);
    return catalog;
}
