// cspell:words segoe beforeinstallprompt
import {AnthaEngine, AnthaUi} from '@antha/engine';
import {createAnthaInputBindingsMod, createAnthaReadRawInputMod} from '@antha/input';
import {assertWrap, check} from '@augment-vir/assert';
import {extractErrorMessage} from '@augment-vir/common';
import {css, defineElement, html, keyed, listen, type HtmlInterpolation} from 'element-vir';
import {SpaRouter, type ValidSearchBase} from 'spa-router-vir';
import {gitHubPagesBasePath, loadCatalog, type Catalog} from '../../data/catalog.js';
import {
    getHouseGroups,
    getRoomStages,
    loadProgress,
    progressDb,
    type Progress,
} from '../../data/progress.js';
import {TidyFloorPlan} from '../house/tidy-floor-plan.element.js';
import {TidyHouseList} from '../house/tidy-house-list.element.js';
import {createCursorMod, cursorBindings, GoBackEvent} from '../input/cursor.mod.js';
import {TidyPlay} from '../play/tidy-play.element.js';
import {tidyColors} from '../tidy-styles.js';

type BeforeInstallPromptEvent = Event & {prompt(): Promise<unknown>};

function isInstallPromptEvent(event: Event): event is BeforeInstallPromptEvent {
    return 'prompt' in event && check.isFunction(event.prompt);
}

enum ScreenType {
    HouseList = 'house-list',
    FloorPlan = 'floor-plan',
    Play = 'play',
}

/** Loads the catalog and switches between the house list, a floor plan, and a room being tidied. */
export const VirApp = defineElement()({
    tagName: 'vir-app',
    styles: css`
        :host {
            display: block;
            height: 100dvh;
            width: 100%;
            font-family: 'Trebuchet MS', 'Segoe UI', sans-serif;
            background: ${tidyColors.backdrop};
            color: ${tidyColors.text};
            user-select: none;
            -webkit-user-select: none;
            -webkit-tap-highlight-color: transparent;
        }

        .message {
            display: flex;
            height: 100%;
            align-items: center;
            justify-content: center;
            padding: 20px;
            text-align: center;
        }

        .cursor-layer {
            position: fixed;
            inset: 0;
            z-index: 100;
            pointer-events: none;
            padding: 0;
            height: 100%;
            width: 100%;
        }
    `,
    state() {
        return {
            loaded: undefined as
                | {catalog: Readonly<Catalog>; progress: Readonly<Progress>}
                | undefined,
            loadError: undefined as string | undefined,
            saveFailed: false,
            install: undefined as (() => Promise<void>) | undefined,
            router: new SpaRouter<
                ReadonlyArray<string>,
                ValidSearchBase | undefined,
                string | undefined
            >({
                basePath: gitHubPagesBasePath,
                sanitizeRoute(route) {
                    return route;
                },
            }),
            route: '',
            cursorEngine: new AnthaEngine({
                mods: [
                    createAnthaReadRawInputMod(),
                    createAnthaInputBindingsMod({
                        bindingAssignments: cursorBindings,
                    }),
                    createCursorMod(),
                ],
                engineOptions: {
                    allowScreenSleep: true,
                },
            }),
            removeListeners: undefined as (() => void) | undefined,
        };
    },
    init({state, updateState}) {
        Promise.all([
            loadCatalog(),
            loadProgress(),
        ]).then(
            ([
                catalog,
                progress,
            ]) => {
                updateState({
                    loaded: {
                        catalog,
                        progress,
                    },
                });
            },
            (error: unknown) => {
                updateState({
                    loadError: extractErrorMessage(error),
                });
            },
        );
        state.router.listen(true, ({hash}) => {
            return updateState({
                route: hash || '',
            });
        });
        function goBack() {
            const [
                house,
                ...room
            ] = state.route.split('/');
            state.router.setRoute({
                hash: room.length ? house : undefined,
            });
        }
        function offerInstall(event: Event) {
            if (isInstallPromptEvent(event)) {
                event.preventDefault();
                updateState({
                    async install() {
                        updateState({
                            install: undefined,
                        });
                        await event.prompt();
                    },
                });
            }
        }
        globalThis.addEventListener('beforeinstallprompt', offerInstall);
        globalThis.addEventListener(GoBackEvent.eventType, goBack);
        updateState({
            removeListeners() {
                globalThis.removeEventListener(GoBackEvent.eventType, goBack);
                globalThis.removeEventListener('beforeinstallprompt', offerInstall);
            },
        });
    },
    cleanup({state}) {
        state.removeListeners?.();
        state.router.destroy();
    },
    render({state, updateState}) {
        function requestGoBack() {
            globalThis.dispatchEvent(new GoBackEvent());
        }

        const cursorLayer = html`
            <${AnthaUi.assign({
                engine: state.cursorEngine,
            })}
                class="cursor-layer"
            ></${AnthaUi}>
        `;

        if (!state.loaded) {
            return html`
                <div class="message">${state.loadError || 'Loading…'}</div>
                ${cursorLayer}
            `;
        }
        const {catalog, progress} = state.loaded;
        const [
            houseId,
            ...roomPath
        ] = state.route.split('/');
        const selectedHouse = getHouseGroups({
            catalog,
            progress,
        })
            .flat()
            .find(({house, isUnlocked}) => isUnlocked && house.id === houseId);
        const selectedRoom =
            selectedHouse &&
            getRoomStages({
                house: selectedHouse.house,
                progress,
            })
                .flat()
                .find(({roomId, isUnlocked}) => isUnlocked && roomId === roomPath.join('/'));
        const screen = selectedRoom
            ? ScreenType.Play
            : selectedHouse
              ? ScreenType.FloorPlan
              : ScreenType.HouseList;

        const screenTemplates: Record<ScreenType, () => HtmlInterpolation> = {
            [ScreenType.HouseList]() {
                return html`
                    <${TidyHouseList.assign({
                        install: state.install,
                        catalog,
                        progress,
                    })}
                        ${listen(TidyHouseList.events.houseSelected, (event) => {
                            state.router.setRoute({
                                hash: event.detail,
                            });
                        })}
                    ></${TidyHouseList}>
                `;
            },
            [ScreenType.FloorPlan]() {
                const {house} = assertWrap.isDefined(selectedHouse);
                return html`
                    <${TidyFloorPlan.assign({
                        progress,
                        house,
                    })}
                        ${listen(TidyFloorPlan.events.back, requestGoBack)}
                        ${listen(TidyFloorPlan.events.roomSelected, (event) => {
                            state.router.setRoute({
                                hash: `${house.id}/${event.detail}`,
                            });
                        })}
                    ></${TidyFloorPlan}>
                `;
            },
            [ScreenType.Play]() {
                const {houseIndex} = assertWrap.isDefined(selectedHouse);
                const {roomIndex} = assertWrap.isDefined(selectedRoom);

                return keyed(
                    `${houseIndex}/${roomIndex}`,
                    html`
                        <${TidyPlay.assign({
                            progress,
                            catalog,
                            houseIndex,
                            roomIndex,
                        })}
                            ${listen(TidyPlay.events.back, requestGoBack)}
                            ${listen(TidyPlay.events.progressChanged, async (event) => {
                                updateState({
                                    loaded: {
                                        catalog,
                                        progress: event.detail,
                                    },
                                });
                                try {
                                    const db = await progressDb;
                                    await db.set.progress(event.detail);
                                    updateState({
                                        saveFailed: false,
                                    });
                                } catch {
                                    updateState({
                                        saveFailed: true,
                                    });
                                }
                            })}
                        ></${TidyPlay}>
                    `,
                );
            },
        };

        return html`
            ${screenTemplates[screen]()} ${cursorLayer}
            ${state.saveFailed
                ? html`
                      <div
                          role="alert"
                          style=${css`
                              position: fixed;
                              bottom: 0;
                              background: #722;
                              padding: 8px;
                              z-index: 20;
                          `}
                      >
                          Progress could not be saved.
                      </div>
                  `
                : ''}
        `;
    },
});
