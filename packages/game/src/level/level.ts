import {type SelectFrom} from '@augment-vir/common';
import {type CatalogHouse, type CatalogItem, type CatalogRoom} from '../data/catalog.js';
import {type BucketTag} from './bucket-tag.js';

/** One item placed in a room. */
export type LevelItem = {
    /** This item's index in `Level.items`. */
    id: number;
    catalogItemId: CatalogItem['id'];
    mask: CatalogItem['mask'];
    /**
     * The one bucket tag in this level that this item belongs to. `undefined` for a creature, which
     * is collected instead of tidied.
     */
    tag: BucketTag | undefined;
    /** Bottom center of the item, in room image pixels. */
    x: number;
    y: number;
    width: number;
    height: number;
    /** Items with a higher `z` draw on top. */
    z: number;
    /** Ids of the items that must leave the room before this one can be picked up. */
    coveredBy: number[];
};

/** A creature is the only kind of item with no bucket tag. */
export function isCreatureItem(item: Readonly<SelectFrom<LevelItem, {tag: true}>>) {
    return !item.tag;
}

/** A generated, solvable room to tidy. */
export type Level = {
    houseId: CatalogHouse['id'];
    roomId: CatalogRoom['id'];
    items: LevelItem[];
    bucketQueue: {
        tag: BucketTag;
        size: number;
    }[];
    /** How many buckets show at once. */
    activeBucketCount: number;
    trayCapacity: number;
    /** A tap order that wins. The generator builds the room around it. */
    intendedOrder: LevelItem['id'][];
};

/**
 * Turns a tag or catalog id into a label: `new-year` becomes `New Year` and
 * `halloween/haunted-foyer` becomes `Haunted Foyer`.
 */
export function getIdLabel(id: string) {
    return (id.split('/').at(-1) || '')
        .split('-')
        .map((word) => (word[0]?.toUpperCase() || '') + word.slice(1))
        .join(' ');
}
