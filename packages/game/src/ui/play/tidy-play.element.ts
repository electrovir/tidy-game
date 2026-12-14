import {AnthaEngine, AnthaUi} from '@antha/engine';
import {createAnthaGraphics2dMod} from '@antha/graphics-2d';
import {assertWrap} from '@augment-vir/assert';
import {awaitedForEach, createArray, type MaybePromise, type SelectFrom} from '@augment-vir/common';
import {type AnyDuration} from 'date-vir';
import {css, defineElement, defineElementEvent, html, listen, nothing} from 'element-vir';
import {BucketContainer, getItemImageUrl, type Catalog} from '../../data/catalog.js';
import {recordRoom, resumeRoom, type Progress} from '../../data/progress.js';
import {BucketTag, bucketTagLabels} from '../../level/bucket-tag.js';
import {generateLevel} from '../../level/generate-level.js';
import {getIdLabel, type LevelItem} from '../../level/level.js';
import {
    createPlayState,
    getOpenTags,
    isItemFree,
    PlayEventType,
    PlayStatus,
    tapItem,
    type PlayEvent,
    type PlayState,
} from '../../level/play-rules.js';
import {buttonStyles} from '../tidy-styles.js';
import {
    createRoomGesture,
    findItemAtPoint,
    getItemCanvasRect,
    getRoomLayout,
} from './room-layout.js';
import {createRoomSceneMod, type RoomSceneModState} from './room-scene.mod.js';

const celebrationDuration = {
    milliseconds: 1100,
} as const satisfies AnyDuration;

const containers: Record<BucketTag, BucketContainer> = {
    [BucketTag.Alien]: BucketContainer.Beach,
    [BucketTag.Appliance]: BucketContainer.Crate,
    [BucketTag.Armor]: BucketContainer.Pail,
    [BucketTag.Bag]: BucketContainer.Hamper,
    [BucketTag.Beauty]: BucketContainer.Hamper,
    [BucketTag.Bedding]: BucketContainer.Knit,
    [BucketTag.Beverage]: BucketContainer.Crate,
    [BucketTag.Bird]: BucketContainer.Knit,
    [BucketTag.Bone]: BucketContainer.Pumpkin,
    [BucketTag.Bread]: BucketContainer.Bread,
    [BucketTag.Cake]: BucketContainer.Bread,
    [BucketTag.Candle]: BucketContainer.Knit,
    [BucketTag.Candy]: BucketContainer.Beach,
    [BucketTag.Cheese]: BucketContainer.Bread,
    [BucketTag.Clock]: BucketContainer.Crate,
    [BucketTag.Clothing]: BucketContainer.Hamper,
    [BucketTag.Cookie]: BucketContainer.Bread,
    [BucketTag.Cookware]: BucketContainer.Pail,
    [BucketTag.Costume]: BucketContainer.Pumpkin,
    [BucketTag.Cushion]: BucketContainer.Knit,
    [BucketTag.Cutlery]: BucketContainer.Pail,
    [BucketTag.Dessert]: BucketContainer.Bread,
    [BucketTag.Drinkware]: BucketContainer.Crate,
    [BucketTag.Electronics]: BucketContainer.Crate,
    [BucketTag.Flower]: BucketContainer.Barrel,
    [BucketTag.Footwear]: BucketContainer.Hamper,
    [BucketTag.Fruit]: BucketContainer.Crate,
    [BucketTag.Ghost]: BucketContainer.Pumpkin,
    [BucketTag.Gift]: BucketContainer.Knit,
    [BucketTag.Gingerbread]: BucketContainer.Bread,
    [BucketTag.Headwear]: BucketContainer.Hamper,
    [BucketTag.Herb]: BucketContainer.Barrel,
    [BucketTag.Insect]: BucketContainer.Beach,
    [BucketTag.Instrument]: BucketContainer.Crate,
    [BucketTag.Jewelry]: BucketContainer.Knit,
    [BucketTag.Mask]: BucketContainer.Pumpkin,
    [BucketTag.Meat]: BucketContainer.Crate,
    [BucketTag.Mushroom]: BucketContainer.Barrel,
    [BucketTag.Ornament]: BucketContainer.Knit,
    [BucketTag.Pasta]: BucketContainer.Bread,
    [BucketTag.Pillow]: BucketContainer.Knit,
    [BucketTag.Planet]: BucketContainer.Pail,
    [BucketTag.Plush]: BucketContainer.Knit,
    [BucketTag.Potion]: BucketContainer.Barrel,
    [BucketTag.Potted]: BucketContainer.Barrel,
    [BucketTag.Pumpkin]: BucketContainer.Pumpkin,
    [BucketTag.Robot]: BucketContainer.Crate,
    [BucketTag.Seafood]: BucketContainer.Pail,
    [BucketTag.Seed]: BucketContainer.Barrel,
    [BucketTag.Skeleton]: BucketContainer.Pumpkin,
    [BucketTag.Spaceship]: BucketContainer.Crate,
    [BucketTag.Sports]: BucketContainer.Beach,
    [BucketTag.Stationery]: BucketContainer.Beach,
    [BucketTag.Tableware]: BucketContainer.Crate,
    [BucketTag.Tool]: BucketContainer.Pail,
    [BucketTag.Toy]: BucketContainer.Beach,
    [BucketTag.Utensil]: BucketContainer.Pail,
    [BucketTag.Vegetable]: BucketContainer.Crate,
    [BucketTag.Vehicle]: BucketContainer.Crate,
    [BucketTag.Wand]: BucketContainer.Barrel,
};

const rims = {
    [BucketContainer.Crate]: css`
        --rim: 43%;
        --front: polygon(0 22%, 42% 43%, 100% 22%, 100% 100%, 0 100%);
    `,
    [BucketContainer.Knit]: css`
        --rim: 39%;
        --front: polygon(0 24%, 24% 36%, 50% 39%, 77% 36%, 100% 24%, 100% 100%, 0 100%);
    `,
    [BucketContainer.Pail]: css`
        --rim: 28%;
        --front: polygon(0 10%, 24% 24%, 50% 28%, 76% 24%, 100% 10%, 100% 100%, 0 100%);
    `,
    [BucketContainer.Hamper]: css`
        --rim: 31%;
        --front: polygon(0 12%, 26% 28%, 50% 31%, 74% 28%, 100% 12%, 100% 100%, 0 100%);
    `,
    [BucketContainer.Bread]: css`
        --rim: 58%;
        --front: polygon(0 27%, 20% 49%, 50% 58%, 80% 49%, 100% 27%, 100% 100%, 0 100%);
    `,
    [BucketContainer.Beach]: css`
        --rim: 30%;
        --front: polygon(0 10%, 25% 27%, 50% 30%, 75% 27%, 100% 10%, 100% 100%, 0 100%);
    `,
    [BucketContainer.Barrel]: css`
        --rim: 24%;
        --front: polygon(0 8%, 26% 21%, 50% 24%, 74% 21%, 100% 8%, 100% 100%, 0 100%);
    `,
    [BucketContainer.Pumpkin]: css`
        --rim: 46%;
        --front: polygon(0 18%, 27% 40%, 50% 46%, 73% 40%, 100% 18%, 100% 100%, 0 100%);
    `,
} satisfies Record<BucketContainer, unknown>;

const flyDuration = {
    milliseconds: 300,
} as const satisfies AnyDuration;

type Rect = SelectFrom<DOMRect, {left: true; top: true; width: true; height: true}>;

async function flyItem({
    hud,
    src,
    from,
    to,
}: Readonly<{hud: HTMLElement; src: string; from: Readonly<Rect>; to: Readonly<Rect>}>) {
    const ghost = document.createElement('img');
    ghost.src = src;
    ghost.className = 'flight';
    Object.assign(ghost.style, {
        left: `${from.left}px`,
        top: `${from.top}px`,
        width: `${from.width}px`,
        height: `${from.height}px`,
    });
    hud.append(ghost);
    const scale = (Math.min(to.width, to.height) * 0.55) / Math.max(from.width, from.height);
    const deltaX = to.left + to.width / 2 - from.left - from.width / 2;
    const deltaY = to.top + to.height / 2 - from.top - from.height / 2;
    try {
        await ghost.animate(
            [
                {
                    transform: 'none',
                },
                {
                    transform: `translate(${deltaX * 0.55}px,${deltaY * 0.55 - 30}px) scale(1.12)`,
                },
                {
                    transform: `translate(${deltaX}px,${deltaY}px) scale(${scale})`,
                },
            ],
            {
                duration: flyDuration.milliseconds,
                easing: 'ease-in-out',
            },
        ).finished;
    } finally {
        ghost.remove();
    }
}

async function celebrate(bucket: HTMLElement) {
    const badge = document.createElement('strong');
    badge.className = 'success';
    badge.textContent = '✓ Tidy!';
    badge.setAttribute('role', 'status');
    bucket.append(badge);
    try {
        await bucket.animate(
            [
                {
                    transform: 'scale(1)',
                },
                {
                    transform: 'scale(1.2) rotate(-5deg)',
                    filter: 'brightness(1.35)',
                },
                {
                    transform: 'scale(1.08) rotate(4deg)',
                },
                {
                    transform: 'scale(1.1)',
                },
                {
                    transform: 'scale(1)',
                },
            ],
            {
                duration: celebrationDuration.milliseconds,
                easing: 'ease-out',
            },
        ).finished;
    } finally {
        badge.remove();
    }
}

/** One room being tidied: the room on a canvas, with the buckets and tray above or beside it. */
export const TidyPlay = defineElement<{
    catalog: Readonly<Catalog>;
    progress: Readonly<Progress>;
    houseIndex: number;
    roomIndex: number;
}>()({
    tagName: 'tidy-play',
    events: {
        back: defineElementEvent<void>(),
        progressChanged: defineElementEvent<Progress>(),
    },
    styles: css`
        :host {
            display: flex;
            flex-direction: column;
            height: 100%;
            width: 100%;
            background: #2b211b;
            color: #fff6e8;
            position: relative;
            overflow: hidden;
        }

        @media (min-aspect-ratio: 5/4) {
            :host {
                flex-direction: row;
            }

            .hud {
                width: clamp(210px, 28vw, 360px);
                justify-content: center;
            }
        }

        .hud {
            box-sizing: border-box;
            display: flex;
            flex-direction: column;
            flex-shrink: 0;
            gap: 10px;
            padding: 10px 12px;
            background: #3d2e24;
            box-shadow: 0 0 16px rgba(0, 0, 0, 0.35);
            z-index: 1;
        }

        .top-bar {
            display: flex;
            align-items: center;
            gap: 10px;

            & h1 {
                flex-grow: 1;
                font-size: 18px;
                margin: 0;
            }
        }

        .buckets {
            display: flex;
            gap: 6px;
        }

        .bucket {
            position: relative;
            flex-grow: 1;
            flex-basis: 0;
            min-width: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 2px;

            &.empty {
                opacity: 0.35;
            }
        }

        .basket {
            position: relative;
            width: 100%;
            max-width: 120px;
            aspect-ratio: 1.15;

            & .vessel {
                position: absolute;
                height: 82%;
                aspect-ratio: 1.05;
                bottom: 0;
                left: 50%;
                translate: -50% 0;
            }
            & .container {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                &.front {
                    clip-path: var(--front);
                }
            }
        }

        .contents {
            position: absolute;
            width: 100%;
            top: var(--rim);
            & img {
                position: absolute;
                width: 46%;
                aspect-ratio: 1;
                object-fit: contain;
                filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35));
                left: 50%;
                translate: -50% -78%;
                &:nth-child(3n + 1):not(:only-child) {
                    left: 30%;
                    rotate: -14deg;
                }
                &:nth-child(3n + 2) {
                    left: 70%;
                    rotate: 14deg;
                }
                &:nth-child(n + 4) {
                    translate: -50% -96%;
                }
                &:nth-child(7) {
                    left: 50%;
                    translate: -50% -115%;
                }
            }
        }

        .plate {
            position: absolute;
            bottom: 8%;
            left: 50%;
            translate: -50% 0;
            display: flex;
            align-items: center;
            gap: 3px;
            padding: 1px 7px;
            border-radius: 8px;
            border: 2px solid #8a5a33;
            background: #fff3df;
            color: #3b2a1e;
            font-weight: bold;
            font-size: 13px;
            white-space: nowrap;
        }

        .label {
            max-width: 100%;
            font-weight: bold;
            font-size: 14px;
            text-align: center;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .cell {
            padding: 0;
            box-shadow: none;
            &:disabled {
                opacity: 1;
            }
            width: 52px;
            flex-shrink: 1;
            min-width: 0;
            aspect-ratio: 1;
            border-radius: 9px;
            background: rgba(0, 0, 0, 0.18);
            display: flex;
            align-items: center;
            justify-content: center;

            & img {
                width: 96%;
                height: 96%;
                object-fit: contain;
            }
        }

        .tray-row {
            display: flex;
            flex-direction: column;
            gap: 4px;
            font-size: 13px;
            color: #d9c3a9;
        }

        .tray {
            display: flex;
            gap: 4px;
            padding: 6px;
            border-radius: 12px;
            background: #2b211b;
            border: 2px solid transparent;
            justify-content: center;

            &.nearly-full {
                border-color: #e2574c;
            }
        }

        .room {
            flex-grow: 1;
            min-height: 0;
            min-width: 0;
            position: relative;
            /* The graphics mod puts its canvas at z-index -1, which would otherwise sit behind this element's background. */
            isolation: isolate;
            touch-action: none;
        }

        ${AnthaUi} {
            position: absolute;
            inset: 0;
            height: 100%;
            width: 100%;
            padding: 0;
        }

        .overlay {
            position: absolute;
            inset: 0;
            z-index: 5;
            display: flex;
            align-items: center;
            justify-content: center;
            background: rgba(20, 14, 10, 0.6);
        }

        .dialog {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 14px;
            padding: 24px 28px;
            border-radius: 20px;
            background: #fff3df;
            color: #3b2a1e;
            text-align: center;
            max-width: 80%;

            & h2 {
                margin: 0;
            }

            & p {
                margin: 0;
            }
        }

        .dialog-buttons {
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
            justify-content: center;
        }

        ${buttonStyles}
        .flight {
            position: fixed;
            object-fit: contain;
            pointer-events: none;
            z-index: 10;
        }
        .success {
            position: absolute;
            top: 20%;
            left: 50%;
            translate: -50% 0;
            background: #166341;
            color: white;
            border: 2px solid #fff2a0;
            padding: 5px 8px;
            border-radius: 15px;
            white-space: nowrap;
            box-shadow: 0 0 18px #ffcb39;
            animation: pop ${celebrationDuration.milliseconds}ms ease-out;
            &::before,
            &::after {
                content: '✦';
                position: absolute;
                color: #ffdd57;
                font-size: 24px;
                top: -19px;
                text-shadow: 0 1px 4px #794206;
            }
            &::before {
                left: 0;
            }
            &::after {
                right: 0;
            }
        }
        @keyframes pop {
            from {
                transform: scale(0.2);
            }
            30%,
            70% {
                transform: scale(1.2);
            }
            to {
                transform: scale(1) translateY(-8px);
            }
        }
        @media (max-width: 700px), (max-height: 520px) {
            .hud {
                gap: 5px;
                padding: 6px 8px;
            }
            .top-bar {
                font-size: 12px;
                gap: 5px;
                & h1 {
                    font-size: 14px;
                }
                & button {
                    padding: 7px 10px;
                }
            }
            .basket {
                max-width: 62px;
                aspect-ratio: 1.35;
            }
            .plate {
                font-size: 11px;
                bottom: 0;
                padding: 0 5px;
            }
            .label {
                font-size: 12px;
                white-space: normal;
            }
            .tray-row {
                font-size: 11px;
                gap: 2px;
            }
            .tray {
                padding: 2px;
            }
        }
        @media (min-aspect-ratio: 5/4) {
            .tray {
                flex-wrap: wrap;
            }
            .cell {
                width: calc(25% - 3px);
                max-width: 64px;
            }
        }
        @media (min-aspect-ratio: 5/4) and (max-height: 520px) {
            .hud {
                width: clamp(183px, 26vw, 226px);
                overflow: auto;
                justify-content: safe center;
            }
        }
    `,
    state({inputs}) {
        const level = generateLevel({
            catalog: inputs.catalog,
            houseIndex: inputs.houseIndex,
            roomIndex: inputs.roomIndex,
        });
        const playState = resumeRoom({
            progress: inputs.progress,
            level,
        });
        const engine = new AnthaEngine<RoomSceneModState>({
            mods: [
                createAnthaGraphics2dMod({
                    pixiOptions: {
                        background: '#2b211b',
                        resolution: globalThis.devicePixelRatio,
                        autoDensity: true,
                    },
                }),
                createRoomSceneMod(),
            ],
            initState: {
                roomScene: {
                    level,
                    removedItemIds: playState.moves,
                    refusal: undefined,
                },
            },
        });
        return {
            level,
            playState,
            engine,
            gesture: createRoomGesture(),
            busy: false,
        };
    },
    render({inputs, state, updateState, dispatch, events, host}) {
        function save(playState: Readonly<PlayState>) {
            dispatch(
                new events.progressChanged({
                    detail: recordRoom({
                        progress: inputs.progress,
                        level: state.level,
                        playState,
                    }),
                }),
            );
        }
        function restart() {
            const playState = createPlayState(state.level);
            updateState({
                playState,
            });
            state.engine.state.roomScene = {
                level: state.level,
                removedItemIds: [],
                refusal: undefined,
            };
            save(playState);
        }

        const buckets = state.playState.buckets;
        const openTags = getOpenTags(buckets);

        function locateTap(event: PointerEvent | WheelEvent) {
            const roomElement = assertWrap.instanceOf(event.currentTarget, HTMLElement);
            const roomRect = roomElement.getBoundingClientRect();
            const layout = getRoomLayout({
                width: roomRect.width,
                height: roomRect.height,
                camera: state.engine.state.roomScene?.camera,
            });
            const tapped = findItemAtPoint({
                level: state.level,
                removedItemIds: state.playState.moves,
                layout,
                x: event.clientX - roomRect.left,
                y: event.clientY - roomRect.top,
            });
            return {
                roomElement,
                roomRect,
                layout,
                tapped,
            };
        }

        function handleRoomPointerMove(event: PointerEvent | WheelEvent) {
            const scene = assertWrap.isDefined(state.engine.state.roomScene);
            scene.camera = state.gesture.move({
                event,
                rect: assertWrap
                    .instanceOf(event.currentTarget, HTMLElement)
                    .getBoundingClientRect(),
                camera: scene.camera,
            });
            if (event instanceof WheelEvent || event.pointerType === 'mouse') {
                const {roomElement, tapped} = locateTap(event);
                const clickable =
                    tapped &&
                    !state.busy &&
                    isItemFree({
                        level: state.level,
                        removedItemIds: state.playState.moves,
                        itemId: tapped.id,
                    }) &&
                    (buckets.tray.length < state.level.trayCapacity ||
                        openTags.includes(tapped.tag));
                roomElement.style.cursor = clickable ? 'pointer' : '';
            }
        }

        async function handleRoomTap(event: PointerEvent) {
            if (!state.gesture.end(event) || state.busy || !state.engine.state.builtRoomScene) {
                return;
            }
            const {roomRect, layout, tapped} = locateTap(event);
            if (!tapped || state.playState.status !== PlayStatus.Playing) {
                return;
            }

            const canvasRect = getItemCanvasRect({
                item: tapped,
                layout,
            });
            await moveItem(tapped, {
                ...canvasRect,
                left: canvasRect.left + roomRect.left,
                top: canvasRect.top + roomRect.top,
            });
        }

        async function moveItem(tapped: Readonly<LevelItem>, tappedFrom: Readonly<Rect>) {
            const hud = assertWrap.instanceOf(host.shadowRoot.querySelector('.hud'), HTMLElement);
            const result = tapItem({
                level: state.level,
                playState: state.playState,
                itemId: tapped.id,
            });
            if (result.events[0]?.type === PlayEventType.Refused) {
                state.engine.state.roomScene = {
                    ...assertWrap.isDefined(state.engine.state.roomScene),
                    removedItemIds: state.playState.moves,
                    refusal: {
                        itemId: tapped.id,
                        atMs: performance.now(),
                    },
                };
                return;
            }

            updateState({
                busy: true,
            });
            state.engine.state.roomScene = {
                ...assertWrap.isDefined(state.engine.state.roomScene),
                removedItemIds: result.playState.moves,
                refusal: undefined,
            };
            save(result.playState);
            const bucketElements = [...hud.querySelectorAll<HTMLElement>('.bucket')];

            async function showBuckets(event: Readonly<Extract<PlayEvent, {buckets: unknown}>>) {
                updateState({
                    playState: {
                        ...state.playState,
                        buckets: event.buckets,
                    },
                });
                await host.updateComplete;
            }

            async function flyToBucket(
                event: Readonly<
                    PlayEvent & {type: PlayEventType.ItemToBucket | PlayEventType.TrayToBucket}
                >,
            ) {
                const trayItem = hud.querySelector<HTMLElement>(`[data-item-id="${event.itemId}"]`);

                if (trayItem) {
                    trayItem.style.visibility = 'hidden';
                }
                await flyItem({
                    hud,
                    src: getItemImageUrl(
                        assertWrap.isDefined(state.level.items[event.itemId]).catalogItemId,
                    ),
                    from: tappedFrom,
                    to: assertWrap
                        .isDefined(
                            assertWrap
                                .isDefined(bucketElements[event.slotIndex])
                                .querySelector('.basket'),
                        )
                        .getBoundingClientRect(),
                });
                if (trayItem) {
                    trayItem.style.visibility = '';
                }
                await showBuckets(event);
            }

            /** A refusal returns before any animation, so it has none. */
            const eventAnimations: {
                [Type in Exclude<PlayEventType, PlayEventType.Refused>]: (
                    event: Readonly<PlayEvent & {type: Type}>,
                ) => MaybePromise<void>;
            } = {
                async [PlayEventType.ItemToTray]() {
                    await flyItem({
                        hud,
                        src: getItemImageUrl(tapped.catalogItemId),
                        from: tappedFrom,
                        to: assertWrap
                            .isDefined(
                                hud.querySelectorAll('.cell')[
                                    result.playState.buckets.tray.length - 1
                                ],
                            )
                            .getBoundingClientRect(),
                    });
                },
                [PlayEventType.ItemToBucket]: flyToBucket,
                [PlayEventType.TrayToBucket]: flyToBucket,
                async [PlayEventType.BucketCompleted](event) {
                    await celebrate(assertWrap.isDefined(bucketElements[event.slotIndex]));
                },
                [PlayEventType.BucketArrived]: showBuckets,
            };

            try {
                await awaitedForEach(result.events, async (event) => {
                    if (host.isConnected) {
                        await (
                            eventAnimations[event.type as keyof typeof eventAnimations] satisfies (
                                event: any,
                            ) => MaybePromise<void> as (event: PlayEvent) => MaybePromise<void>
                        )(event);
                    }
                });
            } finally {
                updateState({
                    playState: result.playState,
                    busy: false,
                });
            }
        }

        const queuedCount = buckets.queue.length;
        const itemsLeft = state.level.items.length - new Set(state.playState.moves).size;

        function renderItemImage(itemId: LevelItem['id']) {
            return html`
                <img
                    data-item-id=${itemId}
                    src=${getItemImageUrl(
                        assertWrap.isDefined(state.level.items[itemId]).catalogItemId,
                    )}
                    alt=""
                />
            `;
        }

        function goBack() {
            return dispatch(
                new events.back({
                    detail: undefined,
                }),
            );
        }

        const overlay =
            state.playState.status === PlayStatus.Won
                ? html`
                      <div class="overlay">
                          <div class="dialog">
                              <h2>All tidy!</h2>
                              <p>${getIdLabel(state.level.roomId)} is spotless.</p>
                              <div class="dialog-buttons">
                                  <button class="primary" ${listen('click', goBack)}>
                                      Back to the house
                                  </button>
                              </div>
                          </div>
                      </div>
                  `
                : state.playState.status === PlayStatus.Lost
                  ? html`
                        <div class="overlay">
                            <div class="dialog">
                                <h2>The tray is full</h2>
                                <p>No uncovered item fits a bucket.</p>
                                <div class="dialog-buttons">
                                    <button
                                        class="primary"
                                        ${listen('click', () => {
                                            restart();
                                        })}
                                    >
                                        Try again
                                    </button>
                                    <button ${listen('click', goBack)}>Leave</button>
                                </div>
                            </div>
                        </div>
                    `
                  : nothing;

        return html`
            <div class="hud">
                <div class="top-bar">
                    <button ${listen('click', goBack)}>Back</button>
                    <h1>${getIdLabel(state.level.roomId)}</h1>
                    <span>${itemsLeft} left</span>
                </div>
                <div class="buckets">
                    ${buckets.slots.map((slot) => {
                        if (!slot) {
                            return html`
                                <div class="bucket empty">
                                    <div class="basket"></div>
                                    <div class="label">Done</div>
                                </div>
                            `;
                        }

                        const container = getItemImageUrl(containers[slot.tag]);
                        return html`
                            <div class="bucket">
                                <div class="basket">
                                    <div class="vessel" style=${rims[containers[slot.tag]]}>
                                        <img class="container" src=${container} alt="" />
                                        <div class="contents">
                                            ${slot.itemIds.map((itemId) => renderItemImage(itemId))}
                                        </div>
                                        <img class="container front" src=${container} alt="" />
                                    </div>
                                    <div class="plate">${slot.itemIds.length}/${slot.size}</div>
                                </div>
                                <div class="label">${bucketTagLabels[slot.tag]}</div>
                            </div>
                        `;
                    })}
                </div>
                <div class="tray-row">
                    <span>
                        Tray
                        ${queuedCount
                            ? html`
                                  · ${queuedCount} more ${queuedCount === 1 ? 'bucket' : 'buckets'}
                                  to come
                              `
                            : nothing}
                    </span>
                    <div
                        class="tray ${buckets.tray.length >= state.level.trayCapacity - 1
                            ? 'nearly-full'
                            : ''}"
                    >
                        ${createArray(state.level.trayCapacity, (index) => {
                            const trayItem = buckets.tray[index];
                            const item = trayItem && state.level.items[trayItem.id];
                            return html`
                                <button
                                    class="cell"
                                    ?disabled=${state.busy || !item || !openTags.includes(item.tag)}
                                    aria-label=${item
                                        ? getIdLabel(item.catalogItemId)
                                        : 'Empty tray slot'}
                                    ${listen('click', async (event) => {
                                        if (item && !state.busy) {
                                            await moveItem(
                                                item,
                                                assertWrap
                                                    .instanceOf(event.currentTarget, HTMLElement)
                                                    .getBoundingClientRect(),
                                            );
                                        }
                                    })}
                                >
                                    ${item ? renderItemImage(item.id) : nothing}
                                </button>
                            `;
                        })}
                    </div>
                </div>
            </div>
            <div
                class="room"
                ${listen('pointerdown', (event) => {
                    if (state.engine.state.builtRoomScene) {
                        state.gesture.start(event);
                    }
                })}
                ${listen('pointermove', handleRoomPointerMove)}
                ${listen('wheel', handleRoomPointerMove)}
                ${listen('pointercancel', state.gesture.end)}
                ${listen('lostpointercapture', state.gesture.end)}
                ${listen('pointerup', handleRoomTap)}
            >
                <${AnthaUi.assign({
                    engine: state.engine,
                })}></${AnthaUi}>
            </div>
            ${overlay}
        `;
    },
});
