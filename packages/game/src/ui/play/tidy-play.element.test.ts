import {Assets, Texture} from '@antha/graphics-2d';
import {assert, assertWrap, waitUntil} from '@augment-vir/assert';
import {createArray} from '@augment-vir/common';
import {describe, it, testWeb} from '@augment-vir/test';
import {calculateRelativeDate, getNowInUtcTimezone} from 'date-vir';
import {ItemSize, type Catalog} from '../../data/catalog.js';
import {recordCompanionHelp} from '../../data/companion.js';
import {recordRoom, type Progress} from '../../data/progress.js';
import {BucketTag} from '../../level/bucket-tag.js';
import {generateLevel, roomPlayArea} from '../../level/generate-level.js';
import {type LevelItem} from '../../level/level.js';
import {
    createPlayState,
    findHelpfulItem,
    getOpenTags,
    PlayEventType,
    PlayStatus,
    tapItem,
} from '../../level/play-rules.js';
import {HouseStyle} from '../../level/room-theme.js';
import {findItemAtPoint, getItemCanvasRect, getRoomLayout} from './room-layout.js';
import {TidyPlay} from './tidy-play.element.js';

const testTags = [
    BucketTag.Toy,
    BucketTag.Bag,
    BucketTag.Fruit,
    BucketTag.Dessert,
    BucketTag.Utensil,
    BucketTag.Tableware,
    BucketTag.Cookware,
    BucketTag.Drinkware,
    BucketTag.Cheese,
    BucketTag.Meat,
];

const catalog: Readonly<Catalog> = {
    items: testTags.flatMap((tag) => {
        return createArray(8, (index) => {
            return {
                id: `kitchen/${tag}-${index}`,
                name: `${tag} ${index}`,
                size: ItemSize.Small,
                tags: [tag],
                aspect: 1,
                mask: createArray(32, () => -1),
            };
        });
    }),
    rooms: [
        {
            id: 'test/kitchen',
            surfaces: [
                {
                    name: 'floor',
                    polygon: [
                        [
                            roomPlayArea.left,
                            roomPlayArea.top,
                        ],
                        [
                            roomPlayArea.right,
                            roomPlayArea.top,
                        ],
                        [
                            roomPlayArea.right,
                            roomPlayArea.bottom,
                        ],
                        [
                            roomPlayArea.left,
                            roomPlayArea.bottom,
                        ],
                    ],
                },
            ],
        },
    ],
    houses: [
        {
            id: 'house',
            name: 'House',
            roomIds: ['test/kitchen'],
        },
    ],
};

const level = generateLevel({
    catalog,
    houseIndex: 0,
    roomIndex: 0,
});

const emptyProgress: Readonly<Progress> = {
    finishedRooms: [],
    sessions: [],
};

/** Plays the first `moveCount` moves of the winning order. */
function playIntended(moveCount: number) {
    return level.intendedOrder.slice(0, moveCount).reduce((playState, itemId) => {
        return tapItem({
            level,
            playState,
            itemId,
        }).playState;
    }, createPlayState(level));
}

/** The smallest number of winning moves whose next move produces the given event. */
function movesBefore(isWanted: (events: ReturnType<typeof tapItem>['events']) => boolean) {
    return level.intendedOrder.findIndex((itemId, index) => {
        return isWanted(
            tapItem({
                level,
                playState: playIntended(index),
                itemId,
            }).events,
        );
    });
}

function progressAfter(moveCount: number): Readonly<Progress> {
    return recordRoom({
        progress: emptyProgress,
        level,
        playState: playIntended(moveCount),
    });
}

function stubAssets(shouldLoad = true) {
    Object.assign(Assets, {
        load(urls: string[]) {
            return shouldLoad
                ? Promise.resolve(
                      Object.fromEntries(
                          urls.map((url) => {
                              return [
                                  url,
                                  Texture.WHITE,
                              ];
                          }),
                      ),
                  )
                : new Promise(() => undefined);
        },
    });
}

type PlayElement = InstanceType<typeof TidyPlay>;

async function renderPlay({
    progress = emptyProgress,
    isSceneLoading = false,
}: {progress?: Readonly<Progress>; isSceneLoading?: boolean} = {}) {
    stubAssets(!isSceneLoading);
    const wrapper = document.createElement('div');
    wrapper.style.width = '900px';
    wrapper.style.height = '600px';
    document.body.append(wrapper);
    const progressEvents: Progress[] = [];
    const backEvents: Event[] = [];
    const play = await testWeb.renderElement(TidyPlay, {
        catalog,
        progress,
        houseIndex: 0,
        roomIndex: 0,
    });
    play.addEventListener(TidyPlay.events.progressChanged.type, (event) => {
        progressEvents.push(assertWrap.instanceOf(event, TidyPlay.events.progressChanged).detail);
    });
    play.addEventListener(TidyPlay.events.back.type, (event) => {
        backEvents.push(event);
    });
    wrapper.append(play);
    if (!isSceneLoading) {
        await waitUntil(() => play.instanceState.engine.state.builtRoomScene);
    }
    return {
        play,
        progressEvents,
        backEvents,
    };
}

function query<T extends Element>(play: PlayElement, selector: string, type: new () => T) {
    return assertWrap.instanceOf(play.shadowRoot.querySelector(selector), type);
}

function getRoom(play: PlayElement) {
    return query(play, '.room', HTMLElement);
}

function getCanvasLayout(play: PlayElement) {
    const roomRect = getRoom(play).getBoundingClientRect();
    return {
        roomRect,
        layout: getRoomLayout({
            width: roomRect.width,
            height: roomRect.height,
            camera: play.instanceState.engine.state.roomScene?.camera,
        }),
    };
}

/** A client point on the room where the given item is the one a tap would hit, if any. */
function findPointOnItem(play: PlayElement, itemId: LevelItem['id']) {
    const {roomRect, layout} = getCanvasLayout(play);
    const rect = getItemCanvasRect({
        item: assertWrap.isDefined(level.items[itemId]),
        layout,
    });
    const points = createArray(225, (index) => {
        return {
            x: rect.left + (rect.width * ((index % 15) + 0.5)) / 15,
            y: rect.top + (rect.height * (Math.floor(index / 15) + 0.5)) / 15,
        };
    });
    const point = points.find(({x, y}) => {
        return (
            findItemAtPoint({
                level,
                removedItemIds: play.instanceState.playState.moves,
                layout,
                x,
                y,
            })?.id === itemId
        );
    });
    return point
        ? {
              clientX: point.x + roomRect.left,
              clientY: point.y + roomRect.top,
          }
        : undefined;
}

/** A client point on the room that no item covers. */
function findEmptyPoint(play: PlayElement) {
    const {roomRect, layout} = getCanvasLayout(play);
    const point = createArray(400, (index) => {
        return {
            x: (roomRect.width * ((index % 20) + 0.5)) / 20,
            y: (roomRect.height * (Math.floor(index / 20) + 0.5)) / 20,
        };
    }).find(({x, y}) => {
        return !findItemAtPoint({
            level,
            removedItemIds: play.instanceState.playState.moves,
            layout,
            x,
            y,
        });
    });
    const empty = assertWrap.isDefined(point);
    return {
        clientX: empty.x + roomRect.left,
        clientY: empty.y + roomRect.top,
    };
}

function pointOnItem(play: PlayElement, itemId: LevelItem['id']) {
    return assertWrap.isDefined(findPointOnItem(play, itemId));
}

/** An item that is covered but still has a visible spot to tap. */
function findTappableCoveredItem(play: PlayElement) {
    const covered = level.items
        .filter((item) => item.coveredBy.length)
        .map((item) => {
            return {
                item,
                point: findPointOnItem(play, item.id),
            };
        })
        .find(({point}) => point);
    return {
        item: assertWrap.isDefined(covered?.item),
        point: assertWrap.isDefined(covered?.point),
    };
}

function firePointer(
    play: PlayElement,
    type: string,
    {
        clientX,
        clientY,
        pointerType = 'touch',
    }: {clientX: number; clientY: number; pointerType?: string},
) {
    getRoom(play).dispatchEvent(
        new PointerEvent(type, {
            bubbles: true,
            button: 0,
            pointerId: 1,
            pointerType,
            clientX,
            clientY,
        }),
    );
}

async function tapRoomPoint(
    play: PlayElement,
    point: {clientX: number; clientY: number},
    {isAwaited = true}: {isAwaited?: boolean} = {},
) {
    firePointer(play, 'pointerdown', point);
    firePointer(play, 'pointerup', point);
    if (isAwaited) {
        await waitUntil(() => !play.instanceState.busy);
    }
}

async function tapRoomItem(
    play: PlayElement,
    itemId: LevelItem['id'],
    options?: {isAwaited?: boolean},
) {
    await tapRoomPoint(play, pointOnItem(play, itemId), options);
}

function getMoves(play: PlayElement) {
    return play.instanceState.playState.moves;
}

function normalizedText(element: Element | null | undefined) {
    return (element?.textContent || '').replaceAll(/\s+/g, ' ').trim();
}

/** Progress with `robinCount` robins and one snail collected in everyday houses. */
function withCollects(robinCount: number, snailCount = 1): Readonly<Progress> {
    return {
        ...emptyProgress,
        companions: [
            {
                houseStyle: HouseStyle.Everyday,
                collects: [
                    {
                        creatureId: 'garden/snail',
                        count: snailCount,
                    },
                    {
                        creatureId: 'garden/robin',
                        count: robinCount,
                    },
                ],
                collectedKeys: [],
            },
        ],
    };
}

function getCells(play: PlayElement) {
    return [...play.shadowRoot.querySelectorAll<HTMLButtonElement>('.cell')];
}

describe(TidyPlay.tagName, () => {
    it('shows the room name, the items left, and one tray cell per tray slot', async () => {
        const {play} = await renderPlay();

        assert.deepEquals(
            {
                title: normalizedText(play.shadowRoot.querySelector('h1')),
                left: normalizedText(play.shadowRoot.querySelector('.top-bar span')),
                cells: getCells(play).length,
                openCells: getCells(play).filter((cell) => !cell.disabled).length,
                buckets: play.shadowRoot.querySelectorAll('.bucket:not(.empty)').length,
            },
            {
                title: 'Kitchen',
                left: `${level.items.length} left`,
                cells: level.trayCapacity,
                openCells: 0,
                buckets: level.activeBucketCount,
            },
        );
    });

    it('counts queued buckets with the right plural', async () => {
        const texts = [
            1,
            2,
        ].map((queued) => {
            const moves = level.intendedOrder.findIndex((_id, index) => {
                return playIntended(index).buckets.queue.length === queued;
            });
            assert.isAtLeast(moves, 0);
            return moves;
        });
        const rendered = await Promise.all(
            texts.map(async (moves) => {
                const {play} = await renderPlay({
                    progress: progressAfter(moves),
                });
                return normalizedText(play.shadowRoot.querySelector('.tray-row span'));
            }),
        );

        assert.deepEquals(rendered, [
            'Tray · 1 more bucket to come',
            'Tray · 2 more buckets to come',
        ]);
    });

    it('resumes saved moves and shows Done for buckets that have run out', async () => {
        const moves = level.intendedOrder.length - 1;
        const {play} = await renderPlay({
            progress: progressAfter(moves),
        });

        assert.deepEquals(
            {
                left: normalizedText(play.shadowRoot.querySelector('.top-bar span')),
                done: play.shadowRoot.querySelectorAll('.bucket.empty').length,
            },
            {
                left: '1 left',
                done: playIntended(moves).buckets.slots.filter((slot) => !slot).length,
            },
        );
    });

    it('moves a tapped item into a bucket, saves, and hides the item from the room', async () => {
        const itemId = assertWrap.isDefined(
            level.intendedOrder.find((id) => {
                return (
                    tapItem({
                        level,
                        playState: createPlayState(level),
                        itemId: id,
                    }).events[0]?.type === PlayEventType.ItemToBucket
                );
            }),
        );
        const {play, progressEvents} = await renderPlay();

        await tapRoomItem(play, itemId);

        assert.deepEquals(
            {
                moves: getMoves(play),
                removed: play.instanceState.engine.state.roomScene?.removedItemIds,
                saved: progressEvents.map((progress) => progress.sessions[0]?.moves),
                filledPlates: [...play.shadowRoot.querySelectorAll('.plate')].map((plate) => {
                    return normalizedText(plate).startsWith('1/');
                }),
            },
            {
                moves: [itemId],
                removed: [itemId],
                saved: [[itemId]],
                filledPlates: level.bucketQueue
                    .slice(0, level.activeBucketCount)
                    .map(({tag}) => tag === level.items[itemId]?.tag),
            },
        );
    });

    it('puts an item that fits no bucket into the tray, then moves it from the tray into its bucket', async () => {
        const trayRoomTap = assertWrap.isDefined(
            level.items.find((item) => {
                return (
                    !item.coveredBy.length &&
                    tapItem({
                        level,
                        playState: createPlayState(level),
                        itemId: item.id,
                    }).events[0]?.type === PlayEventType.ItemToTray
                );
            }),
        );
        const {play} = await renderPlay();

        await tapRoomItem(play, trayRoomTap.id);

        assert.deepEquals(
            {
                moves: getMoves(play),
                trayItems: getCells(play).map((cell) => !!cell.querySelector('img')),
            },
            {
                moves: [trayRoomTap.id],
                trayItems: getCells(play).map((_cell, index) => index === 0),
            },
        );
    });

    it('moves a tray item into its bucket when its tray cell is clicked', async () => {
        const trayMoves = level.intendedOrder.findIndex((_id, index) => {
            return playIntended(index).buckets.tray.some((trayItem) => {
                return playIntended(index).buckets.slots.some((slot) => {
                    return slot && slot.tag === trayItem.tag && slot.itemIds.length < slot.size;
                });
            });
        });
        assert.isAtLeast(trayMoves, 0);
        const {play} = await renderPlay({
            progress: progressAfter(trayMoves),
        });
        const enabledCell = assertWrap.isDefined(getCells(play).find((cell) => !cell.disabled));
        const trayLengthBefore = play.instanceState.playState.buckets.tray.length;

        enabledCell.click();
        await waitUntil(() => play.instanceState.busy);
        await waitUntil(() => !play.instanceState.busy);

        assert.deepEquals(
            {
                moves: getMoves(play).length,
                tray: play.instanceState.playState.buckets.tray.length,
            },
            {
                moves: trayMoves + 1,
                tray: trayLengthBefore - 1,
            },
        );
    });

    it('ignores a click on an empty tray cell', async () => {
        const {play, progressEvents} = await renderPlay();
        const emptyCell = assertWrap.isDefined(getCells(play)[0]);

        /** A disabled native button swallows clicks, so dispatch the event directly. */
        emptyCell.dispatchEvent(new MouseEvent('click'));

        assert.deepEquals(
            {
                moves: getMoves(play),
                progressEvents,
            },
            {
                moves: [],
                progressEvents: [],
            },
        );
    });

    it('celebrates a completed bucket and brings in the next one', async () => {
        const moves = movesBefore((events) => {
            return events.some((event) => event.type === PlayEventType.BucketArrived);
        });
        assert.isAtLeast(moves, 0);
        const {play, progressEvents} = await renderPlay({
            progress: progressAfter(moves),
        });
        const expected = playIntended(moves + 1);

        await tapRoomItem(play, assertWrap.isDefined(level.intendedOrder[moves]));

        assert.deepEquals(
            {
                slotTags: play.instanceState.playState.buckets.slots.map((slot) => slot?.tag),
                progressCount: progressEvents.length,
                badges: play.shadowRoot.querySelectorAll('.success').length,
            },
            {
                slotTags: expected.buckets.slots.map((slot) => slot?.tag),
                progressCount: 1,
                badges: 0,
            },
        );
    });

    it('shows the win dialog after the last item and goes back from it', async () => {
        const {play, backEvents, progressEvents} = await renderPlay({
            progress: progressAfter(level.intendedOrder.length - 1),
        });

        await tapRoomItem(play, assertWrap.isDefined(level.intendedOrder.at(-1)));

        assert.strictEquals(play.instanceState.playState.status, PlayStatus.Won);
        assert.strictEquals(
            normalizedText(play.shadowRoot.querySelector('.dialog')),
            'All tidy! Kitchen is spotless. Back to the house',
        );
        assert.deepEquals(
            progressEvents.map((progress) => progress.finishedRooms),
            [
                [
                    'house|test/kitchen',
                ],
            ],
        );

        query(play, '.dialog button', HTMLButtonElement).click();
        assert.isLengthExactly(backEvents, 1);
    });

    it('offers to retry or leave when the tray is full, and restarting clears the room', async () => {
        const {play, backEvents, progressEvents} = await renderPlay({
            progress: progressAfter(3),
        });
        play.instanceState.playState = {
            ...play.instanceState.playState,
            status: PlayStatus.Lost,
        };
        await play.updateComplete;
        assert.strictEquals(
            normalizedText(play.shadowRoot.querySelector('.dialog h2')),
            'The tray is full',
        );

        /** Tapping the room while lost does nothing. */
        await tapRoomItem(play, assertWrap.isDefined(level.intendedOrder[3]), {
            isAwaited: false,
        });
        assert.deepEquals(progressEvents, []);

        const [
            retry,
            leave,
        ] = [...play.shadowRoot.querySelectorAll<HTMLButtonElement>('.dialog button')];
        assertWrap.isDefined(retry).click();
        await play.updateComplete;

        assert.deepEquals(
            {
                moves: getMoves(play),
                status: play.instanceState.playState.status,
                removed: play.instanceState.engine.state.roomScene?.removedItemIds,
                saved: progressEvents.map((progress) => progress.sessions),
                dialogs: play.shadowRoot.querySelectorAll('.dialog').length,
            },
            {
                moves: [],
                status: PlayStatus.Playing,
                removed: [],
                saved: [[]],
                dialogs: 0,
            },
        );

        assertWrap.isDefined(leave).click();
        assert.isLengthExactly(backEvents, 0);
    });

    it('goes back from the top bar and from the lost dialog', async () => {
        const {play, backEvents} = await renderPlay();

        query(play, '.top-bar button', HTMLButtonElement).click();
        play.instanceState.playState = {
            ...play.instanceState.playState,
            status: PlayStatus.Lost,
        };
        await play.updateComplete;
        const leave = assertWrap.isDefined(
            [...play.shadowRoot.querySelectorAll<HTMLButtonElement>('.dialog button')][1],
        );
        leave.click();

        assert.isLengthExactly(backEvents, 2);
    });

    it('shakes instead of moving when a covered item is tapped', async () => {
        const {play, progressEvents} = await renderPlay();
        const {item, point} = findTappableCoveredItem(play);
        const before = performance.now();

        await tapRoomPoint(play, point);

        const refusal = play.instanceState.engine.state.roomScene?.refusal;
        assert.deepEquals(
            {
                itemId: refusal?.itemId,
                isRecent: (refusal?.atMs || 0) >= before,
                moves: getMoves(play),
                saved: progressEvents,
            },
            {
                itemId: item.id,
                isRecent: true,
                moves: [],
                saved: [],
            },
        );
    });

    it('ignores a tap on empty space, a second tap while busy, and a drag', async () => {
        const {play, progressEvents} = await renderPlay();
        const itemId = assertWrap.isDefined(
            level.items.find((item) => {
                return !item.coveredBy.length;
            }),
        ).id;
        const point = pointOnItem(play, itemId);

        await tapRoomPoint(play, findEmptyPoint(play));

        firePointer(play, 'pointerdown', point);
        firePointer(play, 'pointermove', {
            clientX: point.clientX + 40,
            clientY: point.clientY,
        });
        firePointer(play, 'pointerup', {
            clientX: point.clientX + 40,
            clientY: point.clientY,
        });
        await play.updateComplete;

        assert.deepEquals(
            {
                moves: getMoves(play),
                progressEvents,
                hasCamera: !!play.instanceState.engine.state.roomScene?.camera,
            },
            {
                moves: [],
                progressEvents: [],
                hasCamera: true,
            },
        );

        /** The drag panned the camera, so the item moved on screen. */
        const pannedPoint = pointOnItem(play, itemId);
        await tapRoomPoint(play, pannedPoint, {
            isAwaited: false,
        });
        firePointer(play, 'pointerdown', pannedPoint);
        firePointer(play, 'pointerup', pannedPoint);
        await waitUntil(() => !play.instanceState.busy);

        assert.strictEquals(progressEvents.length, 1);
    });

    it('ignores taps until the room has loaded', async () => {
        const {play, progressEvents} = await renderPlay({
            isSceneLoading: true,
        });
        const {roomRect} = getCanvasLayout(play);
        const point = {
            clientX: roomRect.left + roomRect.width / 2,
            clientY: roomRect.top + roomRect.height / 2,
        };

        await tapRoomPoint(play, point, {
            isAwaited: false,
        });

        assert.deepEquals(progressEvents, []);
    });

    it('shows a pointer cursor over a movable item for mouse input and the wheel', async () => {
        const {play} = await renderPlay();
        const freeItem = assertWrap.isDefined(level.items.find((item) => !item.coveredBy.length));
        const freePoint = pointOnItem(play, freeItem.id);
        const room = getRoom(play);
        const emptyPoint = findEmptyPoint(play);

        firePointer(play, 'pointermove', {
            ...freePoint,
            pointerType: 'mouse',
        });
        const overFree = room.style.cursor;

        firePointer(play, 'pointermove', {
            ...emptyPoint,
            pointerType: 'touch',
        });
        const afterTouch = room.style.cursor;

        firePointer(play, 'pointermove', {
            ...emptyPoint,
            pointerType: 'mouse',
        });
        const overNothing = room.style.cursor;

        room.dispatchEvent(
            new WheelEvent('wheel', {
                bubbles: true,
                cancelable: true,
                deltaY: -200,
                clientX: freePoint.clientX,
                clientY: freePoint.clientY,
            }),
        );

        assert.deepEquals(
            {
                overFree,
                afterTouch,
                overNothing,
                isZoomed: (play.instanceState.engine.state.roomScene?.camera?.zoom || 1) > 1,
            },
            {
                overFree: 'pointer',
                afterTouch: 'pointer',
                overNothing: '',
                isZoomed: true,
            },
        );
    });

    it('shows the pointer over a free item with a tray that is full only when a bucket takes it', async () => {
        const {play} = await renderPlay();
        const room = getRoom(play);
        const openTags = play.instanceState.playState.buckets.slots.flatMap((slot) => {
            return slot ? [slot.tag] : [];
        });
        const free = level.items.filter((item) => !item.coveredBy.length);
        const fits = assertWrap.isDefined(
            free.find((item) => item.tag && openTags.includes(item.tag)),
        );
        const misfit = assertWrap.isDefined(
            free.find((item) => item.tag && !openTags.includes(item.tag)),
        );
        const trayFillers = level.items
            .filter((item) => item.coveredBy.length)
            .slice(0, level.trayCapacity);
        play.instanceState.playState = {
            ...play.instanceState.playState,
            buckets: {
                ...play.instanceState.playState.buckets,
                tray: trayFillers.map(({id, tag}) => {
                    return {
                        id,
                        tag: assertWrap.isDefined(tag),
                    };
                }),
            },
        };
        await play.updateComplete;

        const cursors = [
            fits,
            misfit,
        ].map((item) => {
            firePointer(play, 'pointermove', {
                ...pointOnItem(play, item.id),
                pointerType: 'mouse',
            });
            return room.style.cursor;
        });

        assert.deepEquals(cursors, [
            'pointer',
            '',
        ]);
        assert.isTrue(!!play.shadowRoot.querySelector('.tray.nearly-full'));
    });

    it('leaves the cursor plain over covered items and while busy', async () => {
        const {play} = await renderPlay();
        const room = getRoom(play);
        const {point} = findTappableCoveredItem(play);
        const freePoint = pointOnItem(
            play,
            assertWrap.isDefined(level.items.find((item) => !item.coveredBy.length)).id,
        );

        firePointer(play, 'pointermove', {
            ...point,
            pointerType: 'mouse',
        });
        const overCovered = room.style.cursor;

        play.instanceState.busy = true;
        firePointer(play, 'pointermove', {
            ...freePoint,
            pointerType: 'mouse',
        });

        assert.deepEquals(
            [
                overCovered,
                room.style.cursor,
            ],
            [
                '',
                '',
            ],
        );
    });

    it('collects a tapped creature for the house style and leaves the tray empty', async () => {
        const {play, progressEvents} = await renderPlay();
        const creature = assertWrap.isDefined(level.items.find((item) => !item.coveredBy.length));
        play.instanceState.level = {
            ...level,
            items: level.items.map((item) => {
                return item.id === creature.id
                    ? {
                          ...item,
                          tag: undefined,
                      }
                    : item;
            }),
        };
        await play.updateComplete;
        const leftBefore = normalizedText(play.shadowRoot.querySelector('.top-bar span'));

        await tapRoomItem(play, creature.id);

        assert.deepEquals(
            {
                left: [
                    leftBefore,
                    normalizedText(play.shadowRoot.querySelector('.top-bar span')),
                ],
                companions: progressEvents.at(-1)?.companions,
                tray: play.instanceState.playState.buckets.tray,
                moves: getMoves(play),
            },
            {
                companions: [
                    {
                        houseStyle: HouseStyle.Everyday,
                        collects: [
                            {
                                creatureId: creature.catalogItemId,
                                count: 1,
                            },
                        ],
                        collectedKeys: [`${level.houseId}|${level.roomId}|${creature.id}`],
                    },
                ],
                left: [
                    `${level.items.length - 1} left`,
                    `${level.items.length - 1} left`,
                ],
                tray: [],
                moves: [creature.id],
            },
        );
    });

    it('shows the most collected creature asleep, and cannot pick one that needs more collects', async () => {
        const {play, progressEvents} = await renderPlay({
            progress: withCollects(3),
        });
        const companion = query(play, '.companion', HTMLButtonElement);

        companion.dispatchEvent(
            new MouseEvent('contextmenu', {
                cancelable: true,
            }),
        );
        await play.updateComplete;
        const choices = [
            ...play.shadowRoot.querySelectorAll<HTMLButtonElement>('.creatures button'),
        ];
        assertWrap.isDefined(choices[1]).click();
        await play.updateComplete;

        assert.deepEquals(
            {
                isAsleep: companion.classList.contains('asleep'),
                shown: companion.querySelector('img')?.src.includes('garden/robin'),
                choices: choices.map((choice) => normalizedText(choice)),
                selected: progressEvents.at(-1)?.companions?.[0]?.selectedCreatureId,
                isPickerOpen: !!play.shadowRoot.querySelector('.creatures'),
            },
            {
                isAsleep: true,
                shown: true,
                choices: [
                    'Robin 2 more to help',
                    'Snail 4 more to help',
                ],
                selected: undefined,
                isPickerOpen: true,
            },
        );
    });

    it('switches to another creature that can help from the right-click list', async () => {
        const {play, progressEvents} = await renderPlay({
            progress: withCollects(6, 5),
        });

        query(play, '.companion', HTMLButtonElement).dispatchEvent(
            new MouseEvent('contextmenu', {
                cancelable: true,
            }),
        );
        await play.updateComplete;
        assertWrap
            .isDefined(play.shadowRoot.querySelectorAll<HTMLButtonElement>('.creatures button')[1])
            .click();
        await play.updateComplete;

        assert.deepEquals(
            {
                selected: progressEvents.at(-1)?.companions?.[0]?.selectedCreatureId,
                isPickerOpen: !!play.shadowRoot.querySelector('.creatures'),
            },
            {
                selected: 'garden/snail',
                isPickerOpen: false,
            },
        );
    });

    it('opens the creature list on a long press without asking for help', async () => {
        const {play, progressEvents} = await renderPlay({
            progress: withCollects(5),
        });
        const companion = query(play, '.companion', HTMLButtonElement);

        companion.dispatchEvent(new PointerEvent('pointerdown'));
        await waitUntil(() => play.shadowRoot.querySelector('.creatures'));
        companion.dispatchEvent(new PointerEvent('pointerup'));
        companion.click();

        assert.deepEquals(
            {
                hinted: play.instanceState.hintedItemId,
                saves: progressEvents.length,
            },
            {
                hinted: undefined,
                saves: 0,
            },
        );
    });

    it('points at a helpful item when a ready companion is tapped, until the next move', async () => {
        const {play, progressEvents} = await renderPlay({
            progress: withCollects(5),
        });
        const companion = query(play, '.companion', HTMLButtonElement);
        const helpfulId = assertWrap.isDefined(
            findHelpfulItem({
                level,
                playState: createPlayState(level),
            }),
        );
        const wasReady = companion.classList.contains('ready');

        companion.click();
        const hinted = {
            state: play.instanceState.hintedItemId,
            scene: play.instanceState.engine.state.roomScene?.hintedItemId,
            hasRested: !!progressEvents.at(-1)?.companions?.[0]?.lastHelpedAt,
        };
        await tapRoomItem(play, helpfulId);

        assert.deepEquals(
            {
                wasReady,
                hinted,
                afterMove: play.instanceState.engine.state.roomScene?.hintedItemId,
            },
            {
                wasReady: true,
                hinted: {
                    state: helpfulId,
                    scene: helpfulId,
                    hasRested: true,
                },
                afterMove: undefined,
            },
        );
    });

    it('opens the creature list instead of helping while the companion rests', async () => {
        const {play, progressEvents} = await renderPlay({
            progress: recordCompanionHelp({
                progress: withCollects(5),
                houseStyle: HouseStyle.Everyday,
                now: calculateRelativeDate(getNowInUtcTimezone(), {
                    minutes: -10,
                }),
            }),
        });
        const companion = query(play, '.companion', HTMLButtonElement);

        companion.click();
        await play.updateComplete;

        assert.deepEquals(
            {
                isAsleep: companion.classList.contains('asleep'),
                label: normalizedText(companion),
                choices: [
                    ...play.shadowRoot.querySelectorAll<HTMLButtonElement>('.creatures button'),
                ].map((choice) => normalizedText(choice)),
                hinted: play.instanceState.hintedItemId,
                saves: progressEvents.length,
            },
            {
                isAsleep: true,
                label: '50 min',
                choices: [
                    'Robin Resting for 50 min',
                    'Snail 4 more to help',
                ],
                hinted: undefined,
                saves: 0,
            },
        );
    });

    it('points at a tray item that fits a bucket without moving the camera', async () => {
        const trayMoves = level.intendedOrder.findIndex((_id, index) => {
            return playIntended(index).buckets.tray.some((trayItem) => {
                return getOpenTags(playIntended(index).buckets).includes(trayItem.tag);
            });
        });
        const {play} = await renderPlay({
            progress: {
                ...progressAfter(trayMoves),
                companions: withCollects(5).companions,
            },
        });
        const cameraBefore = play.instanceState.engine.state.roomScene?.camera;

        query(play, '.companion', HTMLButtonElement).click();
        await play.updateComplete;

        assert.deepEquals(
            {
                hintedCells: getCells(play).filter((cell) => cell.classList.contains('hinted'))
                    .length,
                isHintInTray: play.instanceState.playState.buckets.tray.some((trayItem) => {
                    return trayItem.id === play.instanceState.hintedItemId;
                }),
                camera: play.instanceState.engine.state.roomScene?.camera,
            },
            {
                hintedCells: 1,
                isHintInTray: true,
                camera: cameraBefore,
            },
        );
    });

    it('keeps the companion ready when there is nothing left to point at', async () => {
        const {play, progressEvents} = await renderPlay({
            progress: withCollects(5),
        });
        play.instanceState.playState = {
            ...play.instanceState.playState,
            status: PlayStatus.Lost,
        };

        query(play, '.companion', HTMLButtonElement).click();

        assert.deepEquals(
            {
                hinted: play.instanceState.hintedItemId,
                saves: progressEvents.length,
            },
            {
                hinted: undefined,
                saves: 0,
            },
        );
    });

    it('explains how to collect when the creature list is empty', async () => {
        const {play} = await renderPlay();

        query(play, '.companion', HTMLButtonElement).click();
        await play.updateComplete;

        assert.deepEquals(
            {
                explanation: normalizedText(play.shadowRoot.querySelector('.dialog p')),
                choices: play.shadowRoot.querySelectorAll('.creatures button').length,
            },
            {
                explanation: 'Tap a creature in a room to collect it.',
                choices: 0,
            },
        );
    });

    it('closes the creature list without switching creatures', async () => {
        const {play, progressEvents} = await renderPlay({
            progress: withCollects(6, 5),
        });
        query(play, '.companion', HTMLButtonElement).dispatchEvent(
            new MouseEvent('contextmenu', {
                cancelable: true,
            }),
        );
        await play.updateComplete;

        query(play, '.dialog-buttons button', HTMLButtonElement).click();
        await play.updateComplete;

        assert.deepEquals(
            {
                isPickerOpen: !!play.shadowRoot.querySelector('.creatures'),
                saves: progressEvents.length,
            },
            {
                isPickerOpen: false,
                saves: 0,
            },
        );
    });

    it('stops animating when the screen is removed mid-move', async () => {
        const {play, progressEvents} = await renderPlay();
        const itemId = assertWrap.isDefined(level.intendedOrder[0]);

        await tapRoomItem(play, itemId, {
            isAwaited: false,
        });
        play.remove();
        await waitUntil(() => !play.instanceState.busy);

        assert.strictEquals(progressEvents.length, 1);
    });
});
