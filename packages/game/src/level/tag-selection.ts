import {assertWrap} from '@augment-vir/assert';
import {createArray, removeDuplicates, shuffleArray, type SeededRandom} from '@augment-vir/common';
import {
    bucketContainerItemIds,
    type CatalogHouse,
    type CatalogItem,
    type CatalogRoom,
} from '../data/catalog.js';
import {areLookalikeTags, BucketTag} from './bucket-tag.js';
import {isCreature} from './creature.js';
import {randomWeightedPick} from './random.js';
import {
    getHouseStyle,
    getItemTheme,
    getRoomItemThemes,
    getRoomKind,
    HouseStyle,
    RoomKind,
} from './room-theme.js';

/** Tags that make good buckets in each kind of room: things a player would expect to tidy there. */
const roomKindBucketTags: Record<RoomKind, ReadonlyArray<BucketTag>> = {
    [RoomKind.Kitchen]: [
        BucketTag.Fruit,
        BucketTag.Vegetable,
        BucketTag.Bread,
        BucketTag.Dessert,
        BucketTag.Cake,
        BucketTag.Cookie,
        BucketTag.Candy,
        BucketTag.Utensil,
        BucketTag.Cutlery,
        BucketTag.Tableware,
        BucketTag.Cookware,
        BucketTag.Drinkware,
        BucketTag.Beverage,
        BucketTag.Appliance,
        BucketTag.Cheese,
        BucketTag.Seafood,
        BucketTag.Meat,
        BucketTag.Pasta,
    ],
    [RoomKind.Bedroom]: [
        BucketTag.Clothing,
        BucketTag.Footwear,
        BucketTag.Headwear,
        BucketTag.Jewelry,
        BucketTag.Toy,
        BucketTag.Plush,
        BucketTag.Vehicle,
        BucketTag.Pillow,
        BucketTag.Bedding,
        BucketTag.Instrument,
        BucketTag.Stationery,
        BucketTag.Electronics,
        BucketTag.Beauty,
        BucketTag.Sports,
        BucketTag.Bag,
        BucketTag.Clock,
    ],
    [RoomKind.Bathroom]: [
        BucketTag.Beauty,
        BucketTag.Jewelry,
        BucketTag.Clothing,
        BucketTag.Footwear,
        BucketTag.Plush,
        BucketTag.Soap,
        BucketTag.Dental,
        BucketTag.Hair,
        BucketTag.Towel,
        BucketTag.Bath,
        BucketTag.Bathtub,
        BucketTag.Hardware,
        BucketTag.Cleaning,
        BucketTag.FirstAid,
        BucketTag.Toy,
    ],
    [RoomKind.Office]: [
        BucketTag.OfficeDecor,
        BucketTag.Stationery,
        BucketTag.Electronics,
        BucketTag.Clock,
        BucketTag.Bag,
        BucketTag.Instrument,
        BucketTag.Drinkware,
        BucketTag.Tool,
    ],
    [RoomKind.Garden]: [
        BucketTag.Flower,
        BucketTag.Potted,
        BucketTag.Herb,
        BucketTag.Seed,
        BucketTag.Insect,
        BucketTag.Bird,
        BucketTag.Tool,
        BucketTag.Mushroom,
        BucketTag.Fruit,
        BucketTag.Vegetable,
    ],
    [RoomKind.Living]: [
        BucketTag.Toy,
        BucketTag.Plush,
        BucketTag.Instrument,
        BucketTag.Clock,
        BucketTag.Cushion,
        BucketTag.Pillow,
        BucketTag.Flower,
        BucketTag.Drinkware,
        BucketTag.Candy,
        BucketTag.Footwear,
        BucketTag.Headwear,
    ],
};

/** Tags that make good buckets for each house style, mixed into every room of the house. */
const houseStyleBucketTags: Record<HouseStyle, ReadonlyArray<BucketTag>> = {
    [HouseStyle.Everyday]: [],
    [HouseStyle.Fantasy]: [
        BucketTag.Potion,
        BucketTag.Wand,
        BucketTag.Armor,
        BucketTag.Jewelry,
        BucketTag.Mushroom,
        BucketTag.Instrument,
    ],
    [HouseStyle.Halloween]: [
        BucketTag.Pumpkin,
        BucketTag.Skeleton,
        BucketTag.Ghost,
        BucketTag.Candy,
        BucketTag.Costume,
        BucketTag.Mask,
    ],
    [HouseStyle.Holiday]: [
        BucketTag.Ornament,
        BucketTag.Gift,
        BucketTag.Gingerbread,
        BucketTag.Candle,
        BucketTag.Candy,
    ],
    [HouseStyle.Scifi]: [
        BucketTag.Robot,
        BucketTag.Spaceship,
        BucketTag.Planet,
        BucketTag.Electronics,
        BucketTag.Anomaly,
        BucketTag.Building,
        BucketTag.City,
        BucketTag.Drone,
        BucketTag.Furniture,
        BucketTag.Lab,
        BucketTag.Machine,
        BucketTag.Mineral,
        BucketTag.Plant,
        BucketTag.Probe,
        BucketTag.Rescue,
        BucketTag.Satellite,
        BucketTag.ShipPart,
        BucketTag.Souvenir,
        BucketTag.SpaceFood,
        BucketTag.Specimen,
        BucketTag.Treasure,
    ],
};

/**
 * How many different catalog items a tag needs to fill `count` spots. Items repeat to fill the
 * rest, but each one only a few times so a bucket's items still look varied.
 */
function getMinItemVariety(count: number) {
    return Math.min(count, Math.max(6, Math.ceil(count / 3)));
}

/** Items in `pool` with `tag` and none of the other chosen tags, so their bucket is never in doubt. */
function getExclusiveItems({
    pool,
    tag,
    chosenTags,
}: Readonly<{
    pool: ReadonlyArray<CatalogItem>;
    tag: BucketTag;
    chosenTags: ReadonlyArray<BucketTag>;
}>) {
    return pool.filter((item) => {
        return (
            item.tags.includes(tag) &&
            chosenTags.every((otherTag) => otherTag === tag || !item.tags.includes(otherTag))
        );
    });
}

function chooseTags({
    pool,
    roomTags,
    extraTags = [],
    houseTags,
    itemCountPerTag,
    random,
}: Readonly<{
    pool: ReadonlyArray<CatalogItem>;
    roomTags: ReadonlyArray<BucketTag>;
    extraTags?: ReadonlyArray<BucketTag> | undefined;
    houseTags: ReadonlyArray<BucketTag>;
    itemCountPerTag: ReadonlyArray<number>;
    random: SeededRandom;
}>) {
    const tagged = new Map(
        [
            ...roomTags,
            ...extraTags,
            ...houseTags,
        ].map((tag) => {
            return [
                tag,
                pool.filter((item) => item.tags.includes(tag)),
            ];
        }),
    );
    function weigh(tags: ReadonlyArray<BucketTag>) {
        return tags
            .map((tag) => {
                return {
                    value: tag,
                    weight: Math.sqrt(assertWrap.isDefined(tagged.get(tag)).length),
                };
            })
            .filter((entry) => entry.weight > 0);
    }
    const extraWeights = weigh(extraTags);
    const roomWeights = weigh(roomTags);
    const houseWeights = weigh(houseTags);

    return itemCountPerTag.reduce<BucketTag[] | undefined>((previous, _count, tagIndex) => {
        if (!previous) {
            return undefined;
        }
        const chosenTags = previous;
        const preferHouse = houseWeights.length > 0 && tagIndex % 2 === 0;
        function fits(candidate: Readonly<{value: BucketTag}>) {
            if (
                chosenTags.some((tag) => {
                    return (
                        tag === candidate.value ||
                        areLookalikeTags({
                            first: tag,
                            second: candidate.value,
                        })
                    );
                })
            ) {
                return false;
            }
            const withCandidate = [
                ...chosenTags,
                candidate.value,
            ];
            return withCandidate.every((tag, index) => {
                return (
                    getExclusiveItems({
                        pool: assertWrap.isDefined(tagged.get(tag)),
                        tag,
                        chosenTags: withCandidate,
                    }).length >= getMinItemVariety(assertWrap.isDefined(itemCountPerTag[index]))
                );
            });
        }
        const preferred = (preferHouse ? houseWeights : roomWeights).filter(fits);
        const alternatives = preferred.length
            ? preferred
            : (preferHouse ? roomWeights : houseWeights).filter(fits);
        const picked = randomWeightedPick(
            random,
            alternatives.length ? alternatives : extraWeights.filter(fits),
        );
        return picked
            ? [
                  ...chosenTags,
                  picked,
              ]
            : undefined;
    }, []);
}

/**
 * Picks a room's bucket tags and the items for each. Tags alternate between the house's style (when
 * it has one) and the kind of room, so a haunted kitchen gets both monsters and utensils. Every
 * picked item carries exactly one of the chosen tags. Items repeat when a tag has fewer than it
 * needs. When the room's own tags can't fill the level, it borrows tags that fit any living space.
 *
 * Returns `undefined` when the room's themes don't have enough items for `itemCountPerTag`.
 */
export function selectTagsAndItems({
    catalogItems,
    roomId,
    houseId,
    itemCountPerTag,
    random,
}: Readonly<{
    catalogItems: ReadonlyArray<CatalogItem>;
    roomId: CatalogRoom['id'];
    houseId: CatalogHouse['id'];
    /** How many items each tag needs. Its length is the number of tags. */
    itemCountPerTag: ReadonlyArray<number>;
    random: SeededRandom;
}>) {
    const {roomThemes, houseThemes, otherHouseThemes} = getRoomItemThemes({
        roomId,
        houseId,
    });
    const eligible = catalogItems.filter((item) => {
        const theme = getItemTheme(item.id);
        return (
            !bucketContainerItemIds.includes(item.id) &&
            !isCreature(item) &&
            !otherHouseThemes.some((itemTheme) => itemTheme === theme)
        );
    });
    const pool = eligible.filter((item) => {
        const theme = getItemTheme(item.id);
        return [
            ...roomThemes,
            ...houseThemes,
        ].some((itemTheme) => itemTheme === theme);
    });
    const roomKind = getRoomKind(roomId);
    const houseTags = houseStyleBucketTags[getHouseStyle(houseId)];

    const themedTags = chooseTags({
        pool,
        roomTags: roomKindBucketTags[roomKind],
        houseTags,
        itemCountPerTag,
        random,
    });
    const available = themedTags ? pool : eligible;
    const chosenTags =
        themedTags ||
        chooseTags({
            pool: available,
            roomTags: roomKindBucketTags[roomKind],
            extraTags: removeDuplicates([
                ...roomKindBucketTags[RoomKind.Living],
                ...roomKindBucketTags[RoomKind.Bedroom],
                ...roomKindBucketTags[RoomKind.Kitchen],
            ]),
            houseTags,
            itemCountPerTag,
            random,
        });

    if (!chosenTags) {
        return undefined;
    }

    return chosenTags.map((tag, index) => {
        const items = shuffleArray(
            getExclusiveItems({
                pool: available,
                tag,
                chosenTags,
            }),
            random,
        );
        return {
            tag,
            items: createArray(assertWrap.isDefined(itemCountPerTag[index]), (itemIndex) => {
                return assertWrap.isDefined(items[itemIndex % items.length]);
            }),
        };
    });
}
