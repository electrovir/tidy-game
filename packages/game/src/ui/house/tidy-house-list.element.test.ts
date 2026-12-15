import {assert, assertWrap} from '@augment-vir/assert';
import {describe, it, testWeb} from '@augment-vir/test';
import {type Catalog} from '../../data/catalog.js';
import {type Progress} from '../../data/progress.js';
import {HouseStyle} from '../../level/room-theme.js';
import {TidyHouseList} from './tidy-house-list.element.js';

const roomIds = [
    'a/1',
    'a/2',
    'a/3',
    'a/4',
    'a/5',
    'a/6',
];

const catalog: Readonly<Catalog> = {
    items: [],
    rooms: [],
    houses: [
        'one',
        'two',
        'three',
    ].map((id) => {
        return {
            id,
            name: `House ${id}`,
            roomIds,
        };
    }),
};

const emptyProgress: Readonly<Progress> = {
    finishedRooms: [],
    sessions: [],
};

async function renderList(inputs: Partial<typeof TidyHouseList.InputsType> = {}) {
    return await testWeb.renderElement(TidyHouseList, {
        install: undefined,
        catalog,
        progress: emptyProgress,
        ...inputs,
    });
}

function getHouseButtons(list: InstanceType<typeof TidyHouseList>) {
    return Array.from(list.shadowRoot.querySelectorAll<HTMLButtonElement>('.houses button'));
}

describe(TidyHouseList.tagName, () => {
    it('locks every house after the first unfinished one and marks the last house hard', async () => {
        const list = await renderList();

        assert.deepEquals(
            getHouseButtons(list).map((button) => {
                return {
                    disabled: button.disabled,
                    hard: !!button.querySelector('.hard'),
                    detail: button
                        .querySelector('.detail')
                        ?.textContent.replaceAll(/\s+/g, ' ')
                        .trim(),
                };
            }),
            [
                {
                    disabled: false,
                    hard: false,
                    detail: '0 of 6 rooms tidy',
                },
                {
                    disabled: true,
                    hard: false,
                    detail: 'Locked',
                },
                {
                    disabled: true,
                    hard: true,
                    detail: 'Locked Hard',
                },
            ],
        );
    });

    it('unlocks the next house once the previous is finished', async () => {
        const list = await renderList({
            progress: {
                finishedRooms: roomIds.map((roomId) => `one|${roomId}`),
                sessions: [],
            },
        });

        assert.deepEquals(
            getHouseButtons(list).map((button) => button.disabled),
            [
                false,
                false,
                true,
            ],
        );
    });

    it('emits the house id only when an unlocked house is clicked', async () => {
        const list = await renderList();
        const selected: string[] = [];
        list.addEventListener(TidyHouseList.events.houseSelected.type, (event) => {
            selected.push(assertWrap.instanceOf(event, TidyHouseList.events.houseSelected).detail);
        });

        const [
            first,
            second,
        ] = getHouseButtons(list);
        assertWrap.isDefined(first).click();
        /** A disabled native button swallows clicks, so dispatch the event directly. */
        assertWrap.isDefined(second).dispatchEvent(new MouseEvent('click'));

        assert.deepEquals(selected, [
            'one',
        ]);
    });

    it('shows an install button only when an install callback is given', async () => {
        const without = await renderList();
        let installCount = 0;
        const withInstall = await renderList({
            install() {
                installCount++;
                return Promise.resolve();
            },
        });

        withInstall.shadowRoot.querySelector<HTMLButtonElement>('.install')?.click();

        assert.isNull(without.shadowRoot.querySelector('.install'));
        assert.strictEquals(installCount, 1);
    });

    it("shows a style's chosen creature only once it can help", async () => {
        async function renderWithSnails(count: number) {
            const list = await renderList({
                progress: {
                    ...emptyProgress,
                    companions: [
                        {
                            houseStyle: HouseStyle.Everyday,
                            collects: [
                                {
                                    creatureId: 'garden/robin',
                                    count: 9,
                                },
                                {
                                    creatureId: 'garden/garden-snail',
                                    count,
                                },
                            ],
                            collectedKeys: [],
                            selectedCreatureId: 'garden/garden-snail',
                        },
                    ],
                },
            });
            return list.shadowRoot.querySelector('.companion');
        }
        const unlocked = await renderWithSnails(5);

        assert.deepEquals(
            {
                text: unlocked?.textContent.trim(),
                image: unlocked?.querySelector('img')?.src.includes('garden/garden-snail'),
                locked: await renderWithSnails(2),
            },
            {
                text: '',
                image: true,
                locked: null,
            },
        );
    });

    it('renders a house that has no rooms', async () => {
        const list = await renderList({
            catalog: {
                ...catalog,
                houses: [
                    {
                        id: 'empty',
                        name: 'Empty house',
                        roomIds: [],
                    },
                ],
            },
        });

        assert.deepEquals(
            getHouseButtons(list).map((button) => button.querySelector('.name')?.textContent),
            [
                'Empty house',
            ],
        );
    });
});
