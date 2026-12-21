import {AnthaEngine, type AnthaMod} from '@antha/engine';
import {AnthaMockPixiMod, Assets, Texture} from '@antha/graphics-2d';
import {assert, assertWrap, waitUntil} from '@augment-vir/assert';
import {createArray, wait, type SelectFrom} from '@augment-vir/common';
import {describe, it, testWeb} from '@augment-vir/test';
import {defineElement, type HtmlInterpolation} from 'element-vir';
import {getItemImageUrl, getRoomImageUrl, roomImageSize} from '../../data/catalog.js';
import {BucketTag} from '../../level/bucket-tag.js';
import {type Level} from '../../level/level.js';
import {createRoomSceneMod, type RoomSceneInput, type RoomSceneModState} from './room-scene.mod.js';

const level: Readonly<Level> = {
    houseId: 'house',
    roomId: 'test/room',
    items: [
        {
            id: 0,
            catalogItemId: 'test/top',
            mask: createArray(32, () => -1),
            tag: BucketTag.Toy,
            x: 300,
            y: 500,
            width: 80,
            height: 80,
            z: 2,
            coveredBy: [],
        },
        {
            id: 1,
            catalogItemId: 'test/bottom',
            mask: createArray(32, () => -1),
            tag: BucketTag.Toy,
            x: 320,
            y: 510,
            width: 80,
            height: 80,
            z: 1,
            coveredBy: [0],
        },
        {
            id: 2,
            catalogItemId: 'test/top',
            mask: createArray(32, () => -1),
            tag: BucketTag.Toy,
            x: 900,
            y: 600,
            width: 80,
            height: 80,
            z: 0,
            coveredBy: [],
        },
    ],
    bucketQueue: [],
    activeBucketCount: 1,
    trayCapacity: 3,
    intendedOrder: [
        0,
        1,
        2,
    ],
};

const otherLevel: Readonly<Level> = {
    ...level,
    roomId: 'test/other-room',
};

function createDeferred<T>() {
    const deferred = {} as {promise: Promise<T>; resolve: (value: T) => void};
    deferred.promise = new Promise<T>((resolve) => {
        deferred.resolve = resolve;
    });
    return deferred;
}

type LoadedUrls = string[][];

/** Replaces `Assets.load` for a test, since the fixture images don't exist on the dev server. */
function stubAssets(
    load: (urls: ReadonlyArray<string>) => Promise<Record<string, Texture>>,
): LoadedUrls {
    const requests: LoadedUrls = [];
    Object.assign(Assets, {
        load(urls: string[]) {
            requests.push(urls);
            return load(urls);
        },
    });
    return requests;
}

function whiteTextures(urls: ReadonlyArray<string>) {
    return Promise.resolve(
        Object.fromEntries(
            urls.map((url) => {
                return [
                    url,
                    Texture.WHITE,
                ];
            }),
        ),
    );
}

function setup(inputOverrides: Partial<RoomSceneModState['roomScene']> = {}) {
    const mod = createRoomSceneMod();
    const engine = new AnthaEngine<RoomSceneModState>({
        mods: [
            AnthaMockPixiMod,
            mod,
        ],
        initState: {
            roomScene: {
                level,
                removedItemIds: [],
                refusal: undefined,
                hintedItemId: undefined,
                ...inputOverrides,
            },
        },
    });
    return {
        engine,
        mod,
    };
}

const TemplateHost = defineElement<{template: HtmlInterpolation}>()({
    tagName: 'room-scene-template-host',
    render({inputs}) {
        return inputs.template;
    },
});

async function renderTemplate({
    engine,
    mod,
}: Readonly<{engine: AnthaEngine<RoomSceneModState>; mod: AnthaMod}>) {
    const host = await testWeb.renderElement(TemplateHost, {
        template: engine.currentTemplateMap.get(mod),
    });
    return host.shadowRoot;
}

function getStage(engine: AnthaEngine<RoomSceneModState>) {
    return assertWrap.isDefined(assertWrap.isDefined(engine.state.pixi).pixiApplication).stage;
}

async function setupBuilt(inputOverrides: Partial<RoomSceneModState['roomScene']> = {}) {
    const {engine, mod} = setup(inputOverrides);
    await engine.runSingleTick();
    await waitUntil(() => engine.state.builtRoomScene);
    const scene = assertWrap.isDefined(engine.state.builtRoomScene);
    const application = assertWrap.isDefined(engine.state.pixi?.pixiApplication);
    function render() {
        assertWrap.isDefined(scene.root.onRender)(application.renderer);
    }
    render();
    return {
        engine,
        mod,
        scene,
        render,
        screen: application.screen,
    };
}

describe(createRoomSceneMod.name, () => {
    it('draws nothing without a pixi application', async () => {
        const mod = createRoomSceneMod();
        const engine = new AnthaEngine<RoomSceneModState>({
            mods: [mod],
            initState: {
                roomScene: {
                    level,
                    removedItemIds: [],
                    refusal: undefined,
                    hintedItemId: undefined,
                },
            },
        });
        const requests = stubAssets(whiteTextures);
        await engine.runSingleTick();

        assert.deepEquals(requests, []);
        assert.isUndefined(engine.state.loadingRoomScene);
    });

    it('shows a loading message while loading one deduplicated request of the room and item images', async () => {
        const requests = stubAssets(() => new Promise(() => undefined));
        const {engine, mod} = setup();
        await engine.runSingleTick();
        await engine.runSingleTick();

        assert.deepEquals(requests, [
            [
                getRoomImageUrl(level.roomId),
                getItemImageUrl('test/top'),
                getItemImageUrl('test/bottom'),
            ],
        ]);
        assert.strictEquals(
            (
                await renderTemplate({
                    engine,
                    mod,
                })
            )
                .querySelector('[role="status"]')
                ?.textContent.trim(),
            'Loading room…',
        );
    });

    it('adds the scene to the stage once loaded and fits it to the canvas', async () => {
        stubAssets(whiteTextures);
        const {engine, scene} = await setupBuilt();

        assert.isUndefined(engine.state.loadingRoomScene);
        assert.deepEquals(
            getStage(engine).children.map((child) => child === scene.root),
            [true],
        );
        assert.deepEquals(
            scene.itemNodes.map(({item}) => item.id),
            [
                2,
                1,
                0,
            ],
        );
        assert.isAbove(scene.root.scale.x, 0);
    });

    it('fits the first draw and resizes before another engine pass', async () => {
        stubAssets(whiteTextures);
        const {scene, screen, render} = await setupBuilt({
            removedItemIds: [0],
        });
        assert.isFalse(
            assertWrap.isDefined(scene.itemNodes.find(({item}) => item.id === 0)).node.visible,
        );

        screen.width = 240;
        render();
        assert.strictEquals(
            scene.root.x + (roomImageSize.width / 2) * scene.root.scale.x,
            screen.width / 2,
        );
        assert.isBelow(scene.root.x, 0);
    });

    it('zooms a populated room and holds the zoom when an outer item leaves', async () => {
        stubAssets(whiteTextures);
        const {engine, scene, render} = await setupBuilt();
        const fittedScale = scene.root.scale.x;
        engine.state.roomScene = {
            ...assertWrap.isDefined(engine.state.roomScene),
            camera: {
                zoom: 5,
                x: 300,
                y: 500,
            },
        };
        render();
        assert.strictEquals(scene.root.scale.x, fittedScale * 5);

        engine.state.roomScene = {
            ...engine.state.roomScene,
            removedItemIds: [2],
        };
        render();
        assert.strictEquals(scene.root.scale.x, fittedScale * 5);
    });

    it('hides removed items and dims items that are still covered', async () => {
        stubAssets(whiteTextures);
        const {engine, scene, render} = await setupBuilt();
        function nodeFor(id: number) {
            return assertWrap.isDefined(scene.itemNodes.find(({item}) => item.id === id));
        }

        assert.deepEquals(
            scene.itemNodes.map(({item, node, sprite}) => {
                return {
                    id: item.id,
                    visible: node.visible,
                    tint: sprite.tint,
                };
            }),
            [
                {
                    id: 2,
                    visible: true,
                    tint: 0xff_ff_ff,
                },
                {
                    id: 1,
                    visible: true,
                    tint: 0xdd_d8_d4,
                },
                {
                    id: 0,
                    visible: true,
                    tint: 0xff_ff_ff,
                },
            ],
        );

        engine.state.roomScene = {
            level,
            removedItemIds: [0],
            refusal: undefined,
            hintedItemId: undefined,
        };
        render();

        assert.deepEquals(
            {
                topVisible: nodeFor(0).node.visible,
                bottomTint: nodeFor(1).sprite.tint,
            },
            {
                topVisible: false,
                bottomTint: 0xff_ff_ff,
            },
        );
    });

    it('shakes only the refused item, and only while the shake lasts', async () => {
        stubAssets(whiteTextures);
        const {engine, scene, render} = await setupBuilt();
        function nodeFor(id: number) {
            return assertWrap.isDefined(scene.itemNodes.find(({item}) => item.id === id)).node;
        }

        engine.state.roomScene = {
            level,
            removedItemIds: [],
            refusal: {
                itemId: 0,
                atMs: performance.now() - 40,
            },
            hintedItemId: undefined,
        };
        render();

        assert.notStrictEquals(nodeFor(0).x, 300);
        assert.strictEquals(nodeFor(2).x, 900);

        engine.state.roomScene = {
            level,
            removedItemIds: [],
            refusal: {
                itemId: 0,
                atMs: performance.now() - 100_000,
            },
            hintedItemId: undefined,
        };
        render();

        assert.strictEquals(nodeFor(0).x, 300);
    });

    it('glows around the hinted item until it leaves the room', async () => {
        stubAssets(whiteTextures);
        const {engine, scene, render} = await setupBuilt();
        const hinted = assertWrap.isDefined(level.items[2]);
        function glowFor(
            input: Readonly<SelectFrom<RoomSceneInput, {hintedItemId: true; removedItemIds: true}>>,
        ) {
            engine.state.roomScene = {
                level,
                refusal: undefined,
                ...input,
            };
            render();
            return {
                isVisible: scene.glow.root.visible,
                x: scene.glow.root.x,
                y: scene.glow.root.y,
                isHaloWider: scene.glow.halo.width > hinted.width,
                isHaloTaller: scene.glow.halo.height > hinted.height,
            };
        }

        assert.deepEquals(
            glowFor({
                hintedItemId: hinted.id,
                removedItemIds: [],
            }),
            {
                isVisible: true,
                x: hinted.x,
                y: hinted.y,
                isHaloWider: true,
                isHaloTaller: true,
            },
        );
        assert.isFalse(
            glowFor({
                hintedItemId: hinted.id,
                removedItemIds: [hinted.id],
            }).isVisible,
        );
        assert.isFalse(
            glowFor({
                hintedItemId: undefined,
                removedItemIds: [],
            }).isVisible,
        );
    });

    it('replaces the old scene with the new level once it loads', async () => {
        stubAssets(whiteTextures);
        const {engine, scene: oldScene} = await setupBuilt();

        engine.state.roomScene = {
            level: otherLevel,
            removedItemIds: [],
            refusal: undefined,
            hintedItemId: undefined,
        };
        await engine.runSingleTick();
        await waitUntil(() => engine.state.builtRoomScene?.level === otherLevel);

        assert.isTrue(oldScene.root.destroyed);
        assert.deepEquals(
            getStage(engine).children.map((child) => {
                return child === engine.state.builtRoomScene?.root;
            }),
            [true],
        );
    });

    it('discards a load that was superseded by a newer level', async () => {
        const staleLoad = createDeferred<Record<string, Texture>>();
        stubAssets((urls) => {
            return urls.includes(getRoomImageUrl(otherLevel.roomId))
                ? whiteTextures(urls)
                : staleLoad.promise;
        });
        const {engine} = setup();
        await engine.runSingleTick();

        engine.state.roomScene = {
            level: otherLevel,
            removedItemIds: [],
            refusal: undefined,
            hintedItemId: undefined,
        };
        await engine.runSingleTick();
        await waitUntil(() => engine.state.builtRoomScene?.level === otherLevel);
        const currentRoot = assertWrap.isDefined(engine.state.builtRoomScene).root;

        staleLoad.resolve(await whiteTextures([getRoomImageUrl(level.roomId)]));
        await wait({
            milliseconds: 20,
        });

        assert.strictEquals(engine.state.builtRoomScene?.root, currentRoot);
        assert.isFalse(currentRoot.destroyed);
        assert.deepEquals(getStage(engine).children.length, 1);
    });

    it('offers a retry after the images fail to load', async () => {
        const requests = stubAssets(() => Promise.reject(new Error('offline')));
        const {engine, mod} = setup();
        await engine.runSingleTick();
        await waitUntil(() => engine.state.loadingRoomScene?.failed);
        await engine.runSingleTick();

        const message = await renderTemplate({
            engine,
            mod,
        });
        assert.strictEquals(
            message.textContent.replaceAll(/\s+/g, ' ').trim(),
            "Room images couldn't load. Retry",
        );

        assertWrap.instanceOf(message.querySelector('button'), HTMLButtonElement).click();
        assert.isUndefined(engine.state.loadingRoomScene);

        await engine.runSingleTick();
        assert.isLengthExactly(requests, 2);
    });

    it('forgets its scene when the engine resets', async () => {
        stubAssets(whiteTextures);
        const {engine} = await setupBuilt();

        await engine.reset();

        assert.deepEquals(
            [
                engine.state.builtRoomScene,
                engine.state.loadingRoomScene,
            ],
            [
                undefined,
                undefined,
            ],
        );
    });
});
