import {assert, assertWrap} from '@augment-vir/assert';
import {createArray, selectFrom} from '@augment-vir/common';
import {describe, it} from '@augment-vir/test';
import {roomImageSize} from '../../data/catalog.js';
import {BucketTag} from '../../level/bucket-tag.js';
import {type Level, type LevelItem} from '../../level/level.js';
import {
    createRoomGesture,
    findItemAtPoint,
    getItemCanvasRect,
    getRoomLayout,
    type RoomCamera,
} from './room-layout.js';

const roomSize = {
    width: roomImageSize.width,
    height: roomImageSize.height,
    items: [],
};

const rect = new DOMRect(10, 20, roomSize.width, roomSize.height);

function createItem(overrides: Partial<LevelItem>): LevelItem {
    return {
        id: 0,
        catalogItemId: 'kitchen/apple',
        mask: createArray(32, () => -1),
        tag: BucketTag.Fruit,
        x: 100,
        y: 200,
        width: 40,
        height: 40,
        z: 0,
        coveredBy: [],
        ...overrides,
    };
}

function pointer({
    type = 'pointerdown',
    pointerId = 1,
    clientX = 0,
    clientY = 0,
    button = 0,
}: Partial<{
    type: string;
    pointerId: number;
    clientX: number;
    clientY: number;
    button: number;
}>) {
    return new PointerEvent(type, {
        pointerId,
        clientX,
        clientY,
        button,
    });
}

function wheel(init: WheelEventInit) {
    return new WheelEvent('wheel', {
        cancelable: true,
        ...init,
    });
}

describe(getRoomLayout.name, () => {
    it('fits the canvas and centers the room without a camera', () => {
        assert.deepEquals(
            getRoomLayout({
                ...roomSize,
            }),
            {
                scale: 1,
                offsetX: 0,
                offsetY: 0,
                minScale: 1,
                maxScale: 5,
            },
        );
    });

    it('zooms toward the camera center and never zooms out past the whole room', () => {
        const camera: RoomCamera = {
            zoom: 2,
            x: roomImageSize.width / 2,
            y: roomImageSize.height / 2,
        };
        assert.deepEquals(
            selectFrom(
                getRoomLayout({
                    ...roomSize,
                    camera,
                }),
                {
                    scale: true,
                },
            ),
            {
                scale: 2,
            },
        );
        assert.strictEquals(
            getRoomLayout({
                ...roomSize,
                camera: {
                    ...camera,
                    zoom: 0.1,
                },
            }).scale,
            1,
        );
    });

    it('keeps every item on screen above the preview crop and at both camera limits', () => {
        const items = [
            createItem({
                x: 60,
                y: 176,
                height: 92,
            }),
            createItem({
                x: roomImageSize.width - 60,
                y: roomImageSize.height - 14,
            }),
        ];
        [
            {
                width: 390,
                height: 620,
            },
            {
                width: 850,
                height: 390,
            },
        ].forEach(({width, height}) => {
            [
                undefined,
                {
                    zoom: 5,
                    x: 0,
                    y: 0,
                },
                {
                    zoom: 5,
                    x: roomImageSize.width,
                    y: roomImageSize.height,
                },
            ].forEach((camera) => {
                const layout = getRoomLayout({
                    width,
                    height,
                    items,
                    camera,
                });
                items.forEach((item) => {
                    const box = getItemCanvasRect({
                        item,
                        layout,
                    });
                    assert.isTrue(
                        box.left >= 0 &&
                            box.top >= 0 &&
                            box.left + box.width <= width &&
                            box.top + box.height <= height,
                    );
                });
            });
        });
    });

    it('keeps the image covering the canvas when the camera looks past an edge', () => {
        const layout = getRoomLayout({
            ...roomSize,
            camera: {
                zoom: 2,
                x: 0,
                y: 0,
            },
        });
        assert.deepEquals(
            selectFrom(layout, {
                offsetX: true,
                offsetY: true,
            }),
            {
                offsetX: 0,
                offsetY: 0,
            },
        );
    });
});

describe(getItemCanvasRect.name, () => {
    it('places an item by its bottom center', () => {
        assert.deepEquals(
            getItemCanvasRect({
                item: createItem({}),
                layout: {
                    scale: 2,
                    offsetX: 10,
                    offsetY: 20,
                },
            }),
            {
                left: 170,
                top: 340,
                width: 80,
                height: 80,
            },
        );
    });
});

describe(findItemAtPoint.name, () => {
    const layout = {
        scale: 2,
        offsetX: 10,
        offsetY: 20,
    };
    const lower = createItem({
        id: 0,
    });
    const upper = createItem({
        id: 1,
        z: 1,
    });
    const level = {
        items: [
            lower,
            upper,
        ],
    } as Level;
    const point = {
        layout,
        x: 100 * 2 + 10,
        y: 180 * 2 + 20,
    };

    it('picks the topmost item at the point', () => {
        assert.strictEquals(
            findItemAtPoint({
                ...point,
                level,
                removedItemIds: [],
            })?.id,
            1,
        );
    });

    it('skips removed items and misses empty space', () => {
        assert.strictEquals(
            findItemAtPoint({
                ...point,
                level,
                removedItemIds: [1],
            })?.id,
            0,
        );
        assert.isUndefined(
            findItemAtPoint({
                ...point,
                x: 0,
                level,
                removedItemIds: [],
            }),
        );
    });
});

describe(createRoomGesture.name, () => {
    it('reports a tap for a press and release that barely moves', () => {
        const gesture = createRoomGesture();
        gesture.start(pointer({}));
        assert.isTrue(
            gesture.end(
                pointer({
                    type: 'pointerup',
                    clientX: 2,
                }),
            ),
        );
    });

    it('ignores non-primary buttons and releases without a press', () => {
        const gesture = createRoomGesture();
        gesture.start(
            pointer({
                button: 2,
            }),
        );
        assert.isUndefined(
            gesture.end(
                pointer({
                    type: 'pointerup',
                }),
            ),
        );
    });

    it('does not report a tap after the pointer traveled', () => {
        const gesture = createRoomGesture();
        gesture.start(pointer({}));
        gesture.move({
            event: pointer({
                type: 'pointermove',
                clientX: 50,
            }),
            rect,
            items: [],
            camera: undefined,
        });
        assert.isFalse(
            gesture.end(
                pointer({
                    type: 'pointerup',
                    clientX: 50,
                }),
            ),
        );
    });

    it('captures the pointer for trusted events on an element', () => {
        const gesture = createRoomGesture();
        const element = document.createElement('div');
        const captured: number[] = [];
        element.setPointerCapture = (pointerId) => {
            captured.push(pointerId);
        };
        const trustedEvent = {
            button: 0,
            isTrusted: true,
            pointerId: 7,
        } satisfies Partial<PointerEvent>;
        gesture.start({
            ...trustedEvent,
            currentTarget: element,
        } as unknown as PointerEvent);
        gesture.start({
            ...trustedEvent,
            currentTarget: undefined,
        } as unknown as PointerEvent);
        assert.deepEquals(captured, [7]);
    });

    it('leaves the camera alone until the pointer moves past the tap distance', () => {
        const gesture = createRoomGesture();
        const camera: RoomCamera = {
            zoom: 2,
            x: 100,
            y: 400,
        };
        gesture.start(pointer({}));
        assert.strictEquals(
            gesture.move({
                event: pointer({
                    type: 'pointermove',
                    clientX: 1,
                }),
                rect,
                items: [],
                camera,
            }),
            camera,
        );
        assert.strictEquals(
            gesture.move({
                event: pointer({
                    type: 'pointermove',
                    pointerId: 9,
                    clientX: 100,
                }),
                rect,
                items: [],
                camera,
            }),
            camera,
        );
    });

    it('keeps the last camera when the room collapses during a drag', () => {
        const gesture = createRoomGesture();
        const camera = {
            zoom: 2,
            x: 600,
            y: 500,
        };
        gesture.start(pointer({}));
        [
            new DOMRect(0, 0, 180, 0),
            new DOMRect(0, 0, 0, 100),
        ].forEach((collapsed) => {
            assert.strictEquals(
                gesture.move({
                    event: pointer({
                        type: 'pointermove',
                        clientX: 20,
                    }),
                    rect: collapsed,
                    items: [],
                    camera,
                }),
                camera,
            );
        });
    });

    it('pans opposite to the drag', () => {
        const gesture = createRoomGesture();
        const camera: RoomCamera = {
            zoom: 2,
            x: 600,
            y: 500,
        };
        gesture.start(pointer({}));
        const panned = gesture.move({
            event: pointer({
                type: 'pointermove',
                clientX: 20,
                clientY: 10,
            }),
            rect,
            items: [],
            camera,
        });
        assert.deepEquals(panned, {
            zoom: 2,
            x: 590,
            y: 495,
        });
    });

    it('pinch zooms with two pointers and clamps to the zoom range', () => {
        const gesture = createRoomGesture();
        gesture.start(
            pointer({
                pointerId: 1,
            }),
        );
        gesture.start(
            pointer({
                pointerId: 2,
                clientX: 100,
            }),
        );
        const zoomed = gesture.move({
            event: pointer({
                type: 'pointermove',
                pointerId: 2,
                clientX: 200,
            }),
            rect,
            items: [],
            camera: undefined,
        });
        assert.strictEquals(zoomed?.zoom, 2);
        const clamped = gesture.move({
            event: pointer({
                type: 'pointermove',
                pointerId: 2,
                clientX: 100_000,
            }),
            rect,
            items: [],
            camera: undefined,
        });
        assert.strictEquals(clamped?.zoom, 5);
        assert.isFalse(
            gesture.end(
                pointer({
                    type: 'pointerup',
                    pointerId: 2,
                }),
            ),
        );
    });

    it('zooms with the wheel in every delta mode and ignores a zero delta', () => {
        const gesture = createRoomGesture();
        function zoomFor(deltaMode: number) {
            return gesture.move({
                event: wheel({
                    deltaY: -100,
                    deltaMode,
                    clientX: rect.left + rect.width / 2,
                    clientY: rect.top + rect.height / 2,
                }),
                rect,
                items: [],
                camera: undefined,
            })?.zoom;
        }
        const pixelZoom = zoomFor(WheelEvent.DOM_DELTA_PIXEL);
        const lineZoom = zoomFor(WheelEvent.DOM_DELTA_LINE);
        const pageZoom = zoomFor(WheelEvent.DOM_DELTA_PAGE);
        assert.isAbove(assertWrap.isDefined(pixelZoom), 1);
        assert.isAbove(assertWrap.isDefined(lineZoom), assertWrap.isDefined(pixelZoom));
        assert.strictEquals(pageZoom, 5);

        const idle = wheel({
            deltaY: 0,
        });
        assert.isUndefined(
            gesture.move({
                event: idle,
                rect,
                items: [],
                camera: undefined,
            }),
        );
        assert.isFalse(idle.defaultPrevented);
    });
});
