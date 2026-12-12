import {defineAnthaMod} from '@antha/engine';
import {
    actOnBinding,
    createDefaultBindings,
    getDirectionalInputVector,
    MenuNavBinding,
    type AnthaInputBindingsModState,
} from '@antha/input';
import {clamp, getObjectTypedValues} from '@augment-vir/common';
import {css, html} from 'element-vir';
import {tidyColors} from '../tidy-styles.js';

enum CursorBinding {
    Up = 'cursor-up',
    Down = 'cursor-down',
    Left = 'cursor-left',
    Right = 'cursor-right',
}

const cursorDirections = {
    up: CursorBinding.Up,
    down: CursorBinding.Down,
    left: CursorBinding.Left,
    right: CursorBinding.Right,
};

/** Sticks, d-pads, and arrow keys move the cursor. The menu enter and exit buttons tap and go back. */
export const cursorBindings = createDefaultBindings({
    directionalBindingNames: cursorDirections,
});

/** Dispatched on `window` when a controller or keyboard asks to leave the current screen. */
export class GoBackEvent extends Event {
    public static readonly eventType = 'tidy-go-back';

    constructor() {
        super(GoBackEvent.eventType);
    }
}

export type CursorModState = AnthaInputBindingsModState<CursorBinding | MenuNavBinding> & {
    cursor:
        | {
              x: number;
              y: number;
              isVisible: boolean;
              /** Removes the listener that hides the cursor when a finger or mouse takes over. */
              removePointerListener: (() => void) | undefined;
          }
        | undefined;
};

/**
 * `document.elementFromPoint` stops at the first shadow host, so this keeps asking each shadow root
 * until it reaches the innermost element.
 */
function getDeepElementFromPoint({x, y}: Readonly<{x: number; y: number}>) {
    function dig(root: Readonly<DocumentOrShadowRoot>): Element | undefined {
        const element = root.elementFromPoint(x, y);
        const shadowRoot = element?.shadowRoot;
        const deeper = shadowRoot ? dig(shadowRoot) : undefined;
        return deeper || element || undefined;
    }
    return dig(document);
}

/** Taps whatever is under the cursor, the same way a finger or mouse would. */
function tapAt({x, y}: Readonly<{x: number; y: number}>) {
    const target = getDeepElementFromPoint({
        x,
        y,
    });
    if (!target) {
        return;
    }
    const pointerInit = {
        bubbles: true,
        composed: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        button: 0,
        isPrimary: true,
        pointerType: 'mouse',
    };
    target.dispatchEvent(new PointerEvent('pointerdown', pointerInit));
    target.dispatchEvent(new PointerEvent('pointerup', pointerInit));
    target.dispatchEvent(new MouseEvent('click', pointerInit));
}

/**
 * Turns controller and keyboard input into a cursor that taps, so every screen only needs to handle
 * taps. The cursor hides whenever a real finger or mouse is used, and shows again on the next
 * controller or keyboard input.
 */
export function createCursorMod() {
    return defineAnthaMod<CursorModState>({
        modName: 'cursor',
        execute({state, msSinceLastExecute}) {
            if (!state.cursor) {
                const cursor: NonNullable<CursorModState['cursor']> = {
                    x: globalThis.innerWidth / 2,
                    y: globalThis.innerHeight / 2,
                    isVisible: false,
                    removePointerListener: undefined,
                };
                function hideCursor(event: Event) {
                    if (event.isTrusted) {
                        cursor.isVisible = false;
                    }
                }
                globalThis.addEventListener('pointerdown', hideCursor, true);
                globalThis.addEventListener('pointermove', hideCursor, true);
                cursor.removePointerListener = () => {
                    globalThis.removeEventListener('pointerdown', hideCursor, true);
                    globalThis.removeEventListener('pointermove', hideCursor, true);
                };
                state.cursor = cursor;
            }
            const cursor = state.cursor;
            const bindings = state.activeBindings?.[1];

            const direction = getDirectionalInputVector({
                activeBindings: bindings,
                bindingNames: cursorDirections,
            });
            if (direction && (direction.x || direction.y)) {
                const holdMs = Math.max(
                    ...getObjectTypedValues(cursorDirections).map((bindingName) => {
                        return bindings?.[bindingName]?.holdDuration.milliseconds || 0;
                    }),
                );
                const speed =
                    Math.min(globalThis.innerWidth, globalThis.innerHeight) *
                    (0.6 + Math.min(holdMs / 700, 1) * 0.9);
                cursor.x = clamp(cursor.x + direction.x * speed * (msSinceLastExecute / 1000), {
                    min: 0,
                    max: globalThis.innerWidth - 1,
                });
                cursor.y = clamp(cursor.y + direction.y * speed * (msSinceLastExecute / 1000), {
                    min: 0,
                    max: globalThis.innerHeight - 1,
                });
                cursor.isVisible = true;
            }

            if (
                actOnBinding({
                    activeBinding: bindings?.[MenuNavBinding.MenuEnter],
                })
            ) {
                if (cursor.isVisible) {
                    tapAt({
                        x: cursor.x,
                        y: cursor.y,
                    });
                }
                cursor.isVisible = true;
            }
            if (
                actOnBinding({
                    activeBinding: bindings?.[MenuNavBinding.MenuExit],
                })
            ) {
                globalThis.dispatchEvent(new GoBackEvent());
            }

            return cursor.isVisible
                ? html`
                      <div
                          style=${css`
                              position: fixed;
                              left: 0;
                              top: 0;
                              width: 28px;
                              height: 28px;
                              transform: translate(${cursor.x - 14}px, ${cursor.y - 14}px);
                              border-radius: 50%;
                              border: 4px solid white;
                              box-shadow:
                                  0 0 0 2px ${tidyColors.buttonText},
                                  0 4px 10px rgba(0, 0, 0, 0.4);
                              background: rgba(255, 214, 120, 0.35);
                              box-sizing: border-box;
                              pointer-events: none;
                          `}
                      ></div>
                  `
                : undefined;
        },
        cleanup({state}) {
            state.cursor?.removePointerListener?.();
            state.cursor = undefined;
        },
    });
}
