import {defineAnthaMod, SkipExecution} from '@antha/engine';
import {
    Assets,
    BlurFilter,
    ColorMatrixFilter,
    Container,
    Sprite,
    type AnthaGraphics2dModState,
    type Texture,
} from '@antha/graphics-2d';
import {assertWrap} from '@augment-vir/assert';
import {createArray, removeDuplicates, type SelectFrom} from '@augment-vir/common';
import {type AnyDuration} from 'date-vir';
import {css, html, listen} from 'element-vir';
import {getItemImageUrl, getRoomImageUrl} from '../../data/catalog.js';
import {shadowOffset} from '../../level/item-shape.js';
import {type Level, type LevelItem} from '../../level/level.js';
import {tidyColors} from '../tidy-styles.js';
import {getRoomLayout, shakeDistance, type RoomCamera} from './room-layout.js';

/** What the play screen tells the scene to draw. */
export type RoomSceneInput = {
    camera?: RoomCamera | undefined;
    level: Readonly<Level>;
    removedItemIds: ReadonlyArray<LevelItem['id']>;
    /** The item the player last tapped without effect, so it can shake. */
    refusal: {itemId: LevelItem['id']; atMs: number} | undefined;
    /** The item the companion is pointing at, which glows while it is still in the room. */
    hintedItemId: LevelItem['id'] | undefined;
};

export function getRoomView({level, removedItemIds, camera}: Readonly<RoomSceneInput>) {
    const removed = new Set(removedItemIds);
    return {
        camera,
        removed,
        items: level.items.filter((item) => !removed.has(item.id)),
    };
}

type BuiltScene = {
    level: Readonly<Level>;
    root: Container;
    itemNodes: {
        item: Readonly<LevelItem>;
        node: Container;
        sprite: Sprite;
    }[];
    /**
     * Drawn over every item: a blurred halo and an outline of the hinted item, then a copy of the
     * item itself so that both only show around its edge.
     */
    glow: {
        root: Container;
        halo: Sprite;
        outline: Container;
        sprites: Sprite[];
    };
};

export type RoomSceneModState = AnthaGraphics2dModState & {
    roomScene: RoomSceneInput;
    /** Set once the scene's textures have loaded and its sprites exist. */
    builtRoomScene: BuiltScene | undefined;
    loadingRoomScene: {level: Readonly<Level>; failed: boolean} | undefined;
};

const shakeDuration = {
    milliseconds: 320,
} as const satisfies AnyDuration;

/** How long one brighten-and-fade of the hinted item's glow takes. */
const glowPulseDuration = {
    milliseconds: 2400,
} as const satisfies AnyDuration;

/** How far the hinted item's outline reaches past its edge, in room pixels. */
const outlineWidth = 5;
/** How much bigger than the hinted item its halo is drawn, before blurring. */
const haloScale = 1.18;
const outlineCopyCount = 8;
/** The directions the outline's copies of the item are shifted in. */
const outlineOffsets = createArray(outlineCopyCount, (index) => {
    const angle = (index / outlineCopyCount) * Math.PI * 2;
    return {
        x: Math.cos(angle) * outlineWidth,
        y: Math.sin(angle) * outlineWidth,
    };
});

function createItemSprite(
    texture: Texture | undefined,
    item: Readonly<SelectFrom<LevelItem, {width: true; height: true}>>,
) {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5, 1);
    sprite.width = item.width;
    sprite.height = item.height;
    return sprite;
}

async function buildScene(level: Readonly<Level>): Promise<BuiltScene> {
    const itemUrls = removeDuplicates(
        level.items.map((item) => getItemImageUrl(item.catalogItemId)),
    );
    const roomUrl = getRoomImageUrl(level.roomId);
    /** A blocked worker can leave Pixi waiting forever for its image support check. */
    Assets.setPreferences({
        preferWorkers: false,
    });
    const textures = await Assets.load<Texture>(
        [
            roomUrl,
            ...itemUrls,
        ],
        {
            strategy: 'retry',
            retryCount: 2,
        },
    );

    const root = new Container();
    root.addChild(new Sprite(assertWrap.isDefined(textures[roomUrl])));

    const itemNodes = level.items
        .toSorted((first, second) => first.z - second.z)
        .map((item) => {
            const node = new Container();
            const sprite = createItemSprite(textures[getItemImageUrl(item.catalogItemId)], item);
            const silhouette = createItemSprite(sprite.texture, item);
            silhouette.tint = 0x20_10_08;
            silhouette.alpha = 0.34;
            silhouette.position.set(shadowOffset.x, shadowOffset.y);
            node.addChild(silhouette, sprite);
            node.position.set(item.x, item.y);
            root.addChild(node);
            return {
                item,
                node,
                sprite,
            };
        });

    /** Replaces every color with yellow and keeps the alpha, which a tint cannot do. */
    const yellow = new ColorMatrixFilter();
    yellow.matrix = [
        0,
        0,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        0.86,
        0,
        0,
        0,
        0,
        0.3,
        0,
        0,
        0,
        1,
        0,
    ];
    const halo = new Sprite();
    halo.filters = [
        yellow,
        new BlurFilter({
            strength: 18,
            quality: 6,
        }),
    ];
    const outlineSprites = outlineOffsets.map((offset) => {
        const sprite = new Sprite();
        sprite.position.set(offset.x, offset.y);
        return sprite;
    });
    const outline = new Container();
    outline.filters = [yellow];
    outline.addChild(...outlineSprites);
    const itemCopy = new Sprite();
    const glowRoot = new Container();
    glowRoot.addChild(halo, outline, itemCopy);
    glowRoot.visible = false;
    root.addChild(glowRoot);
    const glow = {
        root: glowRoot,
        halo,
        outline,
        sprites: [
            halo,
            ...outlineSprites,
            itemCopy,
        ],
    };
    glow.sprites.forEach((sprite) => sprite.anchor.set(0.5, 1));
    halo.anchor.set(0.5);

    return {
        level,
        root,
        itemNodes,
        glow,
    };
}

function drawRoom(
    scene: Readonly<BuiltScene>,
    input: Readonly<RoomSceneInput>,
    screen: Readonly<{width: number; height: number}>,
) {
    const view = getRoomView(input);
    const layout = getRoomLayout({
        width: screen.width,
        height: screen.height,
        ...view,
    });
    scene.root.scale.set(layout.scale);
    scene.root.position.set(layout.offsetX, layout.offsetY);

    const now = performance.now();
    const hinted = scene.itemNodes.find(({item}) => {
        return item.id === input.hintedItemId && !view.removed.has(item.id);
    });
    const glowPulse = (Math.sin((now / glowPulseDuration.milliseconds) * Math.PI * 2) + 1) / 2;
    scene.glow.root.visible = !!hinted;
    if (hinted) {
        scene.glow.sprites.forEach((sprite) => {
            sprite.texture = hinted.sprite.texture;
            sprite.width = hinted.item.width;
            sprite.height = hinted.item.height;
        });
        scene.glow.halo.width = hinted.item.width * haloScale;
        scene.glow.halo.height = hinted.item.height * haloScale;
        scene.glow.halo.y = -hinted.item.height / 2;
        scene.glow.root.position.set(hinted.item.x, hinted.item.y);
        scene.glow.halo.alpha = 0.5 + glowPulse * 0.5;
        scene.glow.outline.alpha = 0.45 + glowPulse * 0.55;
    }
    scene.itemNodes.forEach(({item, node, sprite}) => {
        sprite.tint = item.coveredBy.some((id) => !view.removed.has(id)) ? 0xdd_d8_d4 : 0xff_ff_ff;
        node.visible = !view.removed.has(item.id);

        const shakeProgress =
            input.refusal?.itemId === item.id
                ? (now - input.refusal.atMs) / shakeDuration.milliseconds
                : 1;
        node.x =
            item.x +
            (shakeProgress < 1
                ? Math.sin(shakeProgress * Math.PI * 6) * shakeDistance * (1 - shakeProgress)
                : 0);
    });
}

/** Draws the room and the items still in it, and keeps them fitted to the canvas. */
export function createRoomSceneMod() {
    return defineAnthaMod<RoomSceneModState>({
        modName: 'room-scene',
        execute({state}) {
            const pixiApplication = state.pixi?.pixiApplication;
            const input = state.roomScene;
            if (!pixiApplication || !input) {
                return SkipExecution;
            } else if (state.builtRoomScene?.level === input.level) {
                return undefined;
            } else {
                if (state.loadingRoomScene?.level !== input.level) {
                    state.builtRoomScene?.root.destroy();
                    state.builtRoomScene = undefined;
                    const request = {
                        level: input.level,
                        failed: false,
                    };
                    state.loadingRoomScene = request;
                    void buildScene(input.level).then(
                        (scene) => {
                            if (state.loadingRoomScene !== request) {
                                scene.root.destroy();
                                return;
                            }
                            /** Pixi can draw on resize before the engine runs again. */
                            scene.root.onRender = () => {
                                drawRoom(
                                    scene,
                                    assertWrap.isDefined(state.roomScene),
                                    pixiApplication.screen,
                                );
                            };
                            pixiApplication.stage.addChild(scene.root);
                            state.builtRoomScene = scene;
                            state.loadingRoomScene = undefined;
                        },
                        () => {
                            request.failed = true;
                        },
                    );
                }
                return html`
                    <div
                        role="status"
                        style=${css`
                            position: absolute;
                            inset: 0;
                            display: grid;
                            place-content: center;
                            text-align: center;
                            gap: 12px;
                            color: ${tidyColors.text};
                        `}
                    >
                        ${state.loadingRoomScene.failed
                            ? html`
                                  Room images couldn't load.
                                  <button
                                      style=${css`
                                          font: inherit;
                                          padding: 10px;
                                          border-radius: 12px;
                                          background: ${tidyColors.button};
                                          color: ${tidyColors.buttonText};
                                          cursor: pointer;
                                      `}
                                      ${listen('click', () => {
                                          state.loadingRoomScene = undefined;
                                      })}
                                  >
                                      Retry
                                  </button>
                              `
                            : 'Loading room…'}
                    </div>
                `;
            }
        },
        cleanup({state}) {
            state.loadingRoomScene = undefined;
            state.builtRoomScene = undefined;
        },
    });
}
