import {css, defineElement, defineElementEvent, html, listen} from 'element-vir';
import {
    getRoomThumbnailUrl,
    roomArtHeight,
    roomImageSize,
    type Catalog,
    type CatalogHouse,
} from '../../data/catalog.js';
import {getHouseGroups, type Progress} from '../../data/progress.js';
import {getHouseDifficulty} from '../../level/difficulty.js';
import {tidyColors} from '../tidy-styles.js';

/** Every house in the game, with locks on the ones the player hasn't reached. */
export const TidyHouseList = defineElement<{
    install: (() => Promise<void>) | undefined;
    catalog: Readonly<Catalog>;
    progress: Readonly<Progress>;
}>()({
    tagName: 'tidy-house-list',
    events: {
        houseSelected: defineElementEvent<CatalogHouse['id']>(),
    },
    styles: css`
        :host {
            display: flex;
            flex-direction: column;
            gap: 16px;
            box-sizing: border-box;
            height: 100%;
            overflow-y: auto;
            padding: 20px 16px 40px;
            background: ${tidyColors.backdrop};
            color: ${tidyColors.text};
        }

        h1 {
            margin: 0;
            text-align: center;
        }

        .houses {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(min(145px, 100%), 1fr));
            & + .houses {
                padding-top: 16px;
                border-top: 1px solid #775d48;
            }
            gap: 14px;
        }

        button {
            font: inherit;
            text-align: start;
            display: flex;
            flex-direction: column;
            gap: 6px;
            padding: 0 0 10px;
            border: none;
            border-radius: 16px;
            overflow: hidden;
            cursor: pointer;
            background: ${tidyColors.button};
            color: ${tidyColors.buttonText};
            box-shadow: inset 0 -4px 0 rgba(0, 0, 0, 0.18);

            &:disabled {
                cursor: default;
                background: #4c3a2d;
                color: #9b8673;

                & img {
                    filter: grayscale(1) brightness(0.5);
                }
            }

            & img {
                width: 100%;
                aspect-ratio: ${roomImageSize.width} / ${roomArtHeight};
                object-fit: cover;
                object-position: bottom;
            }

            & .name,
            & .detail {
                padding: 0 10px;
            }

            & .name {
                font-weight: bold;
            }

            & .detail {
                display: flex;
                gap: 6px;
                align-items: center;
                font-size: 13px;
            }
        }

        .install {
            align-self: center;
            padding: 10px 18px;
        }
        .hard {
            border-radius: 6px;
            padding: 1px 6px;
            background: #b8453a;
            color: white;
            font-size: 11px;
            font-weight: bold;
        }
    `,
    render({inputs, dispatch, events}) {
        return html`
            <h1>Tidy Houses</h1>
            ${inputs.install
                ? html`
                      <button class="install" ${listen('click', inputs.install)}>
                          Install Tidy Houses
                      </button>
                  `
                : ''}
            ${getHouseGroups({
                progress: inputs.progress,
                catalog: inputs.catalog,
            }).map((group) => {
                return html`
                    <div class="houses">
                        ${group.map(({house, finishedCount, isUnlocked}) => {
                            return html`
                                <button
                                    ?disabled=${!isUnlocked}
                                    ${listen('click', () => {
                                        if (isUnlocked) {
                                            dispatch(
                                                new events.houseSelected({
                                                    detail: house.id,
                                                }),
                                            );
                                        }
                                    })}
                                >
                                    <img
                                        src=${getRoomThumbnailUrl(house.roomIds[0] || '')}
                                        alt=""
                                    />
                                    <span class="name">${house.name}</span>
                                    <span class="detail">
                                        ${isUnlocked
                                            ? `${finishedCount} of ${house.roomIds.length} rooms tidy`
                                            : 'Locked'}
                                        ${getHouseDifficulty({
                                            house,
                                            houses: inputs.catalog.houses,
                                        }).isHard
                                            ? html`
                                                  <span class="hard">Hard</span>
                                              `
                                            : ''}
                                    </span>
                                </button>
                            `;
                        })}
                    </div>
                `;
            })}
        `;
    },
});
