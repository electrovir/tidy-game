import {createArray, type SelectFrom} from '@augment-vir/common';
import {type LevelItem} from './level.js';

export const shakeDistance = 8;

export const shadowOffset = {
    x: 2,
    y: 4,
};

type ItemShape = Omit<LevelItem, 'coveredBy'>;

/** Where an item sits in the room and how big it is. */
export type ItemRect = SelectFrom<LevelItem, {x: true; y: true; width: true; height: true}>;

export function containsInk({
    item,
    x,
    y,
}: Readonly<{
    item: Readonly<ItemShape>;
    x: number;
    y: number;
}>) {
    const column = Math.floor(((x - item.x) / item.width + 0.5) * item.mask.length);
    const row = Math.floor(((y - item.y) / item.height + 1) * item.mask.length);
    return (
        column >= 0 && column < item.mask.length && Boolean((item.mask[row] ?? 0) & (1 << column))
    );
}

export function coversItem(
    pair: Readonly<{upper: Readonly<ItemShape>; lower: Readonly<ItemShape>}>,
) {
    return getShadowOverlap(pair) >= 0.16;
}

export function getShadowOverlap({
    upper,
    lower,
}: Readonly<{
    upper: Readonly<ItemShape>;
    lower: Readonly<ItemShape>;
}>) {
    const shadowX = upper.x + shadowOffset.x;
    const shadowY = upper.y + shadowOffset.y;
    if (
        Math.abs(lower.x - shadowX) >= (upper.width + lower.width) / 2 ||
        shadowY <= lower.y - lower.height ||
        shadowY - upper.height >= lower.y
    ) {
        return 0;
    }

    const shadow = {
        ...upper,
        x: shadowX,
        y: shadowY,
    };
    return Math.max(
        overlapFraction({
            sample: lower,
            target: shadow,
        }),
        overlapFraction({
            sample: shadow,
            target: lower,
        }),
    );
}

function overlapFraction({
    sample,
    target,
}: Readonly<{
    sample: Readonly<ItemShape>;
    target: Readonly<ItemShape>;
}>) {
    const opaquePoints = sample.mask.flatMap((bits, row) => {
        const y = sample.y + ((row + 0.5) / sample.mask.length - 1) * sample.height;
        return createArray(sample.mask.length, (column) => column)
            .filter((column) => bits & (1 << column))
            .map((column) => {
                return {
                    x: sample.x + ((column + 0.5) / sample.mask.length - 0.5) * sample.width,
                    y,
                };
            });
    });
    const coveredCount = opaquePoints.filter((point) => {
        return containsInk({
            item: target,
            ...point,
        });
    }).length;
    return opaquePoints.length ? coveredCount / opaquePoints.length : 0;
}
