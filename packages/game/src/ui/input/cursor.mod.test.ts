import {MenuNavBinding} from '@antha/input';
import {assert, assertWrap} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {createCursorMod, cursorBindings, GoBackEvent, type CursorModState} from './cursor.mod.js';

type CursorMod = ReturnType<typeof createCursorMod>;

function activeBinding({
    holdMs = 0,
    actCount = 0,
}: Partial<{holdMs: number; actCount: number}> = {}) {
    return {
        rawInputs: [],
        holdDuration: {
            milliseconds: holdMs,
        },
        value: 1,
        actCount,
        lastActDuration: {
            milliseconds: 0,
        },
    };
}

async function run({
    mod,
    state,
    bindings,
    ms = 1000,
}: Readonly<{
    mod: CursorMod;
    state: Partial<CursorModState>;
    bindings?: Record<string, ReturnType<typeof activeBinding>> | undefined;
    ms?: number;
}>) {
    if (bindings) {
        state.activeBindings = {
            1: bindings,
        };
    }
    return await mod.execute({
        state,
        msSinceLastExecute: ms,
    } as unknown as Parameters<CursorMod['execute']>[0]);
}

async function cleanup({mod, state}: Readonly<{mod: CursorMod; state: Partial<CursorModState>}>) {
    await mod.cleanup?.({
        state,
    } as unknown as Parameters<NonNullable<CursorMod['cleanup']>>[0]);
}

describe('cursorBindings', () => {
    it('binds the cursor directions and menu buttons', () => {
        assert.isTrue(JSON.stringify(cursorBindings).includes(MenuNavBinding.MenuEnter));
    });
});

describe(GoBackEvent.name, () => {
    it('uses the shared event type', () => {
        assert.strictEquals(new GoBackEvent().type, GoBackEvent.eventType);
    });
});

describe(createCursorMod.name, () => {
    it('starts hidden at the screen center and removes its listeners on cleanup', async () => {
        const mod = createCursorMod();
        const state: Partial<CursorModState> = {};
        assert.isUndefined(
            await run({
                mod,
                state,
            }),
        );
        assert.deepEquals(
            {
                x: getCursor(state).x,
                y: getCursor(state).y,
                isVisible: getCursor(state).isVisible,
            },
            {
                x: globalThis.innerWidth / 2,
                y: globalThis.innerHeight / 2,
                isVisible: false,
            },
        );

        await cleanup({
            mod,
            state,
        });
        assert.isUndefined(state.cursor);
        await cleanup({
            mod,
            state,
        });
    });

    it('moves and shows the cursor with direction input, faster the longer it is held', async () => {
        const mod = createCursorMod();
        const state: Partial<CursorModState> = {};
        await run({
            mod,
            state,
        });
        const startX = getCursor(state).x;
        const result = await run({
            mod,
            state,
            ms: 100,
            bindings: {
                'cursor-right': activeBinding(),
            },
        });
        assert.isDefined(result);
        const shortStep = getCursor(state).x - startX;
        assert.isAbove(shortStep, 0);

        getCursor(state).x = startX;
        await run({
            mod,
            state,
            ms: 100,
            bindings: {
                'cursor-right': activeBinding({
                    holdMs: 5000,
                }),
            },
        });
        assert.isAbove(getCursor(state).x - startX, shortStep);
        await cleanup({
            mod,
            state,
        });
    });

    it('keeps the cursor on screen', async () => {
        const mod = createCursorMod();
        const state: Partial<CursorModState> = {};
        await run({
            mod,
            state,
        });
        await run({
            mod,
            state,
            ms: 100_000,
            bindings: {
                'cursor-left': activeBinding(),
                'cursor-up': activeBinding(),
            },
        });
        assert.deepEquals(selectPosition(state), {
            x: 0,
            y: 0,
        });
        await run({
            mod,
            state,
            ms: 100_000,
            bindings: {
                'cursor-right': activeBinding(),
                'cursor-down': activeBinding(),
            },
        });
        assert.deepEquals(selectPosition(state), {
            x: globalThis.innerWidth - 1,
            y: globalThis.innerHeight - 1,
        });
        await cleanup({
            mod,
            state,
        });
    });

    it('hides on real pointer input but not synthetic pointer input', async () => {
        const mod = createCursorMod();
        const state: Partial<CursorModState> = {};
        const originalAddEventListener = globalThis.addEventListener;
        const listeners: EventListener[] = [];
        globalThis.addEventListener = ((type: string, listener: EventListener, ...rest: []) => {
            listeners.push(listener);
            originalAddEventListener.call(globalThis, type, listener, ...rest);
        }) as typeof globalThis.addEventListener;
        try {
            await run({
                mod,
                state,
                bindings: {
                    'cursor-right': activeBinding(),
                },
            });
        } finally {
            globalThis.addEventListener = originalAddEventListener;
        }
        assert.isTrue(getCursor(state).isVisible);

        globalThis.dispatchEvent(new PointerEvent('pointermove'));
        assert.isTrue(getCursor(state).isVisible);

        // Real pointer events can't be forged, so the listener gets a stand-in.
        listeners.forEach((listener) => {
            return listener({
                isTrusted: true,
            } as Event);
        });
        assert.isFalse(getCursor(state).isVisible);
        await cleanup({
            mod,
            state,
        });
    });

    it('taps the element under the cursor when enter is pressed while visible', async () => {
        const mod = createCursorMod();
        const state: Partial<CursorModState> = {};
        const target = document.createElement('button');
        target.style.cssText = 'position: fixed; left: 0; top: 0; width: 100vw; height: 100vh;';
        const host = document.createElement('div');
        host.attachShadow({
            mode: 'open',
        }).append(target);
        document.body.append(host);
        const events: string[] = [];
        [
            'pointerdown',
            'pointerup',
            'click',
        ].forEach((type) => {
            target.addEventListener(type, () => events.push(type));
        });

        try {
            await run({
                mod,
                state,
            });
            await run({
                mod,
                state,
                bindings: {
                    [MenuNavBinding.MenuEnter]: activeBinding(),
                },
            });
            assert.isTrue(getCursor(state).isVisible);
            assert.deepEquals(events, []);

            await run({
                mod,
                state,
                bindings: {
                    [MenuNavBinding.MenuEnter]: activeBinding(),
                },
            });
            assert.deepEquals(events, [
                'pointerdown',
                'pointerup',
                'click',
            ]);

            await run({
                mod,
                state,
                bindings: {
                    [MenuNavBinding.MenuEnter]: activeBinding({
                        actCount: 1,
                    }),
                },
            });
            assert.isLengthExactly(events, 3);
        } finally {
            host.remove();
            await cleanup({
                mod,
                state,
            });
        }
    });

    it('does nothing when tapping empty space', async () => {
        const mod = createCursorMod();
        const state: Partial<CursorModState> = {};
        await run({
            mod,
            state,
        });
        getCursor(state).isVisible = true;
        getCursor(state).x = -10;
        getCursor(state).y = -10;
        await run({
            mod,
            state,
            bindings: {
                [MenuNavBinding.MenuEnter]: activeBinding(),
            },
        });
        await cleanup({
            mod,
            state,
        });
    });

    it('dispatches a go back event on exit', async () => {
        const mod = createCursorMod();
        const state: Partial<CursorModState> = {};
        let goBackCount = 0;
        function listener() {
            goBackCount++;
        }
        globalThis.addEventListener(GoBackEvent.eventType, listener);
        try {
            await run({
                mod,
                state,
                bindings: {
                    [MenuNavBinding.MenuExit]: activeBinding(),
                },
            });
            assert.strictEquals(goBackCount, 1);
        } finally {
            globalThis.removeEventListener(GoBackEvent.eventType, listener);
            await cleanup({
                mod,
                state,
            });
        }
    });
});

function selectPosition(state: Partial<CursorModState>) {
    return {
        x: getCursor(state).x,
        y: getCursor(state).y,
    };
}

function getCursor(state: Partial<CursorModState>) {
    return assertWrap.isDefined(state.cursor);
}
