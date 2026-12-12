import {assert, assertWrap} from '@augment-vir/assert';
import {describe, it, testWeb} from '@augment-vir/test';
import {type CatalogHouse} from '../../data/catalog.js';
import {type Progress} from '../../data/progress.js';
import {TidyFloorPlan} from './tidy-floor-plan.element.js';

const house: Readonly<CatalogHouse> = {
    id: 'one',
    name: 'House one',
    roomIds: [
        'a/1',
        'a/2',
        'a/3',
        'a/4',
        'a/5',
        'a/6',
    ],
};

async function renderPlan(finishedRoomIds: ReadonlyArray<string>) {
    const progress: Progress = {
        finishedRooms: finishedRoomIds.map((roomId) => `${house.id}|${roomId}`),
        sessions: [],
    };
    const plan = await testWeb.renderElement(TidyFloorPlan, {
        progress,
        house,
    });
    const roomButtons = Array.from(plan.shadowRoot.querySelectorAll<HTMLButtonElement>('.room'));
    return {
        plan,
        roomButtons,
    };
}

describe(TidyFloorPlan.tagName, () => {
    it('shows the house name and finished count', async () => {
        const {plan} = await renderPlan([
            'a/1',
        ]);

        assert.deepEquals(
            [
                plan.shadowRoot.querySelector('h1')?.textContent,
                plan.shadowRoot.querySelector('.count')?.textContent,
            ],
            [
                'House one',
                '1 / 6',
            ],
        );
    });

    it('marks each room as locked, open, or finished', async () => {
        const {roomButtons} = await renderPlan([
            'a/1',
        ]);

        assert.deepEquals(
            roomButtons.map((button) => {
                return {
                    disabled: button.disabled,
                    finished: button.classList.contains('finished'),
                    status: button.querySelector('.status')?.textContent.trim(),
                };
            }),
            [
                {
                    disabled: false,
                    finished: true,
                    status: '✓',
                },
                {
                    disabled: false,
                    finished: false,
                    status: undefined,
                },
                {
                    disabled: false,
                    finished: false,
                    status: undefined,
                },
                {
                    disabled: true,
                    finished: false,
                    status: '🔒',
                },
                {
                    disabled: true,
                    finished: false,
                    status: '🔒',
                },
                {
                    disabled: true,
                    finished: false,
                    status: '🔒',
                },
            ],
        );
    });

    it('emits room selection only for unlocked rooms', async () => {
        const {plan, roomButtons} = await renderPlan([]);
        const selected: string[] = [];
        plan.addEventListener(TidyFloorPlan.events.roomSelected.type, (event) => {
            selected.push(assertWrap.instanceOf(event, TidyFloorPlan.events.roomSelected).detail);
        });

        assertWrap.isDefined(roomButtons[0]).click();
        /** A disabled native button swallows clicks, so dispatch the event directly. */
        assertWrap.isDefined(roomButtons[3]).dispatchEvent(new MouseEvent('click'));

        assert.deepEquals(selected, [
            'a/1',
        ]);
    });

    it('emits back when the back button is clicked', async () => {
        const {plan} = await renderPlan([]);
        let backCount = 0;
        plan.addEventListener(TidyFloorPlan.events.back.type, () => {
            backCount++;
        });

        plan.shadowRoot.querySelector('button')?.click();

        assert.strictEquals(backCount, 1);
    });
});
