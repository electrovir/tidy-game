import {
    css,
    defineElement,
    defineElementEvent,
    html,
    listen,
    nothing,
    unsafeCSS,
} from 'element-vir';
import {
    getRoomImageUrl,
    roomArtHeight,
    roomImageSize,
    type CatalogHouse,
    type CatalogRoom,
} from '../../data/catalog.js';
import {countFinishedRooms, getRoomStages, type Progress} from '../../data/progress.js';
import {getIdLabel} from '../../level/level.js';
import {buttonStyles, tidyColors} from '../tidy-styles.js';

/**
 * One house's rooms laid out as paths of stages, with locks on rooms the player hasn't reached. The
 * paths meet again at the last room.
 */
export const TidyFloorPlan = defineElement<{
    progress: Readonly<Progress>;
    house: Readonly<CatalogHouse>;
}>()({
    tagName: 'tidy-floor-plan',
    events: {
        back: defineElementEvent<void>(),
        roomSelected: defineElementEvent<CatalogRoom['id']>(),
    },
    styles: css`
        ${buttonStyles}
        :host {
            display: flex;
            flex-direction: column;
            box-sizing: border-box;
            height: 100%;
            padding: clamp(12px, 2.5vmin, 28px);
            color: ${tidyColors.text};
            background: radial-gradient(ellipse at center, #614334, ${tidyColors.backdrop} 78%);
        }
        .top-bar {
            display: grid;
            grid-template-columns: 1fr auto 1fr;
            align-items: center;
            gap: 8px;
            & button {
                justify-self: start;
                padding: 9px 12px;
                white-space: nowrap;
            }
        }
        h1 {
            margin: 0;
            text-align: center;
            font-size: clamp(17px, 3.8vmin, 32px);
        }
        .count {
            justify-self: end;
            font-weight: bold;
            white-space: nowrap;
        }
        .plan {
            container-type: size;
            flex-grow: 1;
            display: grid;
            place-items: center;
        }
        .path {
            --gap: min(10cqw, 6cqh);
            --size: min(42cqw, 19cqh);
            --line: 4px solid #eac08a;
            display: flex;
            flex-direction: column;
            gap: var(--gap);
        }
        @container (aspect-ratio > 1) {
            .path {
                writing-mode: vertical-lr;
                --gap: min(6cqw, 10cqh);
                --size: min(19cqw, 42cqh, 320px);
            }
        }
        .stage {
            position: relative;
            display: flex;
            justify-content: center;
            gap: var(--gap);
            &::before,
            &::after {
                content: '';
                position: absolute;
                box-sizing: border-box;
                pointer-events: none;
                block-size: calc(var(--gap) / 2 + 2px);
            }
            &:first-child::after,
            &:last-child::before {
                border-inline-start: var(--line);
                inset-inline-start: calc(50% - 2px);
            }
            &:first-child::after {
                inset-block-start: 100%;
            }
            &:last-child::before {
                inset-block-end: 100%;
            }
            &:nth-child(2)::before,
            &:nth-child(3)::after,
            &:nth-child(2)::after {
                inset-inline: calc(var(--size) / 2 - 2px);
                border-inline: var(--line);
            }
            &:nth-child(2)::before {
                inset-block-end: 100%;
                border-block-start: var(--line);
                border-start-start-radius: 14px;
                border-start-end-radius: 14px;
            }
            &:nth-child(3)::after {
                inset-block-start: 100%;
                border-block-end: var(--line);
                border-end-start-radius: 14px;
                border-end-end-radius: 14px;
            }
            &:nth-child(2)::after {
                inset-block-start: 100%;
                block-size: var(--gap);
            }
        }
        .room {
            writing-mode: horizontal-tb;
            position: relative;
            z-index: 1;
            width: var(--size);
            height: var(--size);
            padding: 0;
            color: white;
            border: 3px solid ${tidyColors.button};
            border-radius: clamp(12px, 2.4vmin, 24px);
            background-size: auto ${(100 * roomImageSize.height) / roomArtHeight}%;
            background-position: center bottom;
            box-shadow:
                0 4px 0 #94643e,
                0 8px 14px #150d0a80;
            transition: transform 150ms;
            &:disabled {
                filter: grayscale(0.8);
                opacity: 0.6;
            }
            &:enabled:hover,
            &:focus-visible {
                transform: scale(1.04);
                border-color: #ffce69;
            }
            &:active {
                transform: scale(0.98);
            }
            &.finished {
                border-color: #87dcaa;
                box-shadow: 0 4px 0 #35775b;
            }
        }
        .label {
            position: absolute;
            inset: 0;
            border-radius: inherit;
            display: flex;
            align-items: end;
            justify-content: center;
            padding: 6% 3%;
            font-size: clamp(11px, min(4cqw, 2.2cqh), 20px);
            text-shadow: 0 1px 3px #21140d;
            background: linear-gradient(transparent 52%, #24170fea);
        }
        .status {
            position: absolute;
            top: -7px;
            left: -7px;
            display: grid;
            place-items: center;
            width: clamp(22px, 4vmin, 36px);
            aspect-ratio: 1;
            font-size: clamp(12px, 2.4vmin, 19px);
            background: #523326;
            border: 2px solid ${tidyColors.button};
            border-radius: 50%;
        }
        .finished .status {
            background: #246849;
            border-color: #87dcaa;
        }
    `,
    render({inputs, dispatch, events}) {
        const finishedCount = countFinishedRooms({
            progress: inputs.progress,
            house: inputs.house,
        });

        return html`
            <div class="top-bar">
                <button
                    ${listen('click', () => {
                        return dispatch(
                            new events.back({
                                detail: undefined,
                            }),
                        );
                    })}
                >
                    ← Houses
                </button>
                <h1>${inputs.house.name}</h1>
                <span class="count">${finishedCount} / ${inputs.house.roomIds.length}</span>
            </div>
            <div class="plan">
                <div class="path">
                    ${getRoomStages({
                        progress: inputs.progress,
                        house: inputs.house,
                    }).map((stage) => {
                        return html`
                            <div class="stage">
                                ${stage.map(({roomId, isUnlocked, isFinished}) => {
                                    return html`
                                        <button
                                            class=${isFinished ? 'room finished' : 'room'}
                                            ?disabled=${!isUnlocked}
                                            style=${css`
                                                background-image: url('${unsafeCSS(
                                                    getRoomImageUrl(roomId),
                                                )}');
                                            `}
                                            ${listen('click', () => {
                                                if (!isUnlocked) {
                                                    return;
                                                }
                                                dispatch(
                                                    new events.roomSelected({
                                                        detail: roomId,
                                                    }),
                                                );
                                            })}
                                        >
                                            <span class="label">${getIdLabel(roomId)}</span>
                                            ${!isUnlocked || isFinished
                                                ? html`
                                                      <span class="status">
                                                          ${isUnlocked ? '✓' : '🔒'}
                                                      </span>
                                                  `
                                                : nothing}
                                        </button>
                                    `;
                                })}
                            </div>
                        `;
                    })}
                </div>
            </div>
        `;
    },
});
