import {assertWrap} from '@augment-vir/assert';
import {clamp, type SelectFrom} from '@augment-vir/common';
import {roomArtHeight, roomImageSize} from '../../data/catalog.js';
import {containsInk} from '../../level/item-shape.js';
import {type Level, type LevelItem} from '../../level/level.js';

/** Where the room image sits on the canvas: canvas px = room px * scale + offset. */
export type RoomLayout = {
    scale: number;
    offsetX: number;
    offsetY: number;
};

function coverScale({width, height}: Readonly<{width: number; height: number}>) {
    return Math.max(width / roomImageSize.width, height / roomArtHeight);
}

function fitOffset({
    offset,
    canvasSize,
    imageSize,
}: Readonly<{
    offset: number;
    canvasSize: number;
    imageSize: number;
}>) {
    return clamp(offset, {
        min: canvasSize - imageSize,
        max: 0,
    });
}

export function getRoomLayout({
    width,
    height,
    camera,
}: Readonly<{
    camera?: RoomCamera | undefined;
    width: number;
    height: number;
}>): RoomLayout {
    const scale =
        coverScale({
            width,
            height,
        }) * Math.max(1, camera?.zoom ?? 1);
    return {
        scale,
        offsetX: fitOffset({
            offset: width / 2 - (camera?.x ?? roomImageSize.width / 2) * scale,
            canvasSize: width,
            imageSize: roomImageSize.width * scale,
        }),
        offsetY:
            fitOffset({
                offset:
                    height / 2 -
                    (camera ? camera.y - roomImageSize.topInset : roomArtHeight / 2) * scale,
                canvasSize: height,
                imageSize: roomArtHeight * scale,
            }) -
            roomImageSize.topInset * scale,
    };
}

/** An item's box on the canvas. */
export function getItemCanvasRect({
    item,
    layout,
}: Readonly<{
    item: Readonly<SelectFrom<LevelItem, {x: true; y: true; width: true; height: true}>>;
    layout: Readonly<RoomLayout>;
}>) {
    return {
        left: (item.x - item.width / 2) * layout.scale + layout.offsetX,
        top: (item.y - item.height) * layout.scale + layout.offsetY,
        width: item.width * layout.scale,
        height: item.height * layout.scale,
    };
}

/** The top item still in the room under a canvas point, if any. */
export function findItemAtPoint({
    level,
    removedItemIds,
    layout,
    x,
    y,
}: Readonly<{
    level: Readonly<Level>;
    removedItemIds: ReadonlyArray<LevelItem['id']>;
    layout: Readonly<RoomLayout>;
    x: number;
    y: number;
}>) {
    const roomX = (x - layout.offsetX) / layout.scale;
    const roomY = (y - layout.offsetY) / layout.scale;
    return level.items
        .toSorted((first, second) => second.z - first.z)
        .find((item) => {
            return (
                !removedItemIds.includes(item.id) &&
                containsInk({
                    item,
                    x: roomX,
                    y: roomY,
                })
            );
        });
}

export type RoomCamera = {
    /** Relative to the scale that just covers the canvas, so 1 is that scale. */
    zoom: number;
    /** The room image pixel shown at the canvas center. */
    x: number;
    /** The room image pixel shown at the canvas center. */
    y: number;
};

/** Pointer travel, in pixels, below which a press and release still counts as a tap. */
const tapDistance = 7;

const maxZoom = 5;

const wheelZoomPerPixel = 0.002;

function hasMovedFromOrigin(event: PointerEvent, origin: Readonly<PointerEvent>) {
    return (
        Math.hypot(event.clientX - origin.clientX, event.clientY - origin.clientY) >= tapDistance
    );
}

function measureGesture(pointers: ReadonlyArray<PointerEvent>) {
    const first = assertWrap.isDefined(pointers[0]);
    const second = pointers[1] || first;
    return {
        x: (first.clientX + second.clientX) / 2,
        y: (first.clientY + second.clientY) / 2,
        distance: Math.max(
            1,
            Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY),
        ),
    };
}

function wheelMovement(event: WheelEvent, rect: Readonly<DOMRect>) {
    if (!event.deltaY) {
        return undefined;
    }
    event.preventDefault();
    const pixelsPerUnit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
            ? 16
            : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
              ? rect.height
              : 1;
    const before = {
        x: event.clientX,
        y: event.clientY,
        distance: 1,
    };
    return {
        before,
        after: {
            ...before,
            distance: Math.exp(-event.deltaY * pixelsPerUnit * wheelZoomPerPixel),
        },
    };
}

/**
 * Tracks pointers and wheel input as a pan and pinch-zoom of the room camera. `end` also reports
 * whether the pointer release was a tap (it neither dragged nor traveled past the tap distance).
 */
export function createRoomGesture() {
    const pointers = new Map<number, PointerEvent>();
    const gesture = {
        dragging: false,
    };
    function pointerMovement(event: PointerEvent) {
        const origin = pointers.get(event.pointerId);
        if (!origin || (!gesture.dragging && !hasMovedFromOrigin(event, origin))) {
            return undefined;
        }
        gesture.dragging = true;
        const before = measureGesture([...pointers.values()]);
        pointers.set(event.pointerId, event);
        return {
            before,
            after: measureGesture([...pointers.values()]),
        };
    }

    return {
        start(this: void, event: PointerEvent) {
            if (event.button !== 0) {
                return;
            }
            if (event.isTrusted && event.currentTarget instanceof HTMLElement) {
                event.currentTarget.setPointerCapture(event.pointerId);
            }
            pointers.set(event.pointerId, event);
            gesture.dragging = pointers.size > 1;
        },
        move({
            event,
            rect,
            camera,
        }: Readonly<{
            event: PointerEvent | WheelEvent;
            rect: DOMRect;
            camera: RoomCamera | undefined;
        }>) {
            const movement =
                event instanceof WheelEvent ? wheelMovement(event, rect) : pointerMovement(event);
            if (!movement) {
                return camera;
            }
            const {before, after} = movement;
            const {width, height} = rect;
            const current = getRoomLayout({
                width,
                height,
                camera,
            });
            const fit = coverScale(rect);

            const scale = clamp((current.scale * after.distance) / before.distance, {
                min: fit,
                max: fit * maxZoom,
            });
            return {
                zoom: scale / fit,
                x:
                    (before.x - rect.left - current.offsetX) / current.scale +
                    (width / 2 - after.x + rect.left) / scale,
                y:
                    (before.y - rect.top - current.offsetY) / current.scale +
                    (height / 2 - after.y + rect.top) / scale,
            };
        },
        end(this: void, event: PointerEvent) {
            const origin = pointers.get(event.pointerId);
            pointers.delete(event.pointerId);
            return origin && !gesture.dragging && !hasMovedFromOrigin(event, origin);
        },
    };
}
