// cspell:words beforeinstallprompt

import {assert, assertWrap, waitUntil} from '@augment-vir/assert';
import {describe, it, testWeb} from '@augment-vir/test';
import {type Catalog} from '../../data/catalog.js';
import {progressDb, type Progress} from '../../data/progress.js';
import {TidyFloorPlan} from '../house/tidy-floor-plan.element.js';
import {TidyHouseList} from '../house/tidy-house-list.element.js';
import {GoBackEvent} from '../input/cursor.mod.js';
import {TidyPlay} from '../play/tidy-play.element.js';
import {VirApp} from './vir-app.element.js';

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
        {
            id: 'one',
            name: 'House one',
            roomIds,
        },
    ],
};

const originalFetch = globalThis.fetch;

function stubCatalogFetch(response: () => Promise<Response>) {
    globalThis.fetch = async (input, init) => {
        return (input instanceof Request ? input.url : input.toString()).includes('catalog.json')
            ? await response()
            : await originalFetch(input, init);
    };
}

function stubCatalog() {
    stubCatalogFetch(() => Promise.resolve(Response.json(catalog)));
}

async function saveProgress(progress: Readonly<Progress>) {
    const db = await progressDb;
    await db.set.progress(progress);
}

async function renderApp(path = '') {
    history.replaceState(undefined, '', `/${path}`);
    return await testWeb.renderElement(VirApp);
}

function getScreen(app: InstanceType<typeof VirApp>) {
    return {
        houseList: app.shadowRoot.querySelector(TidyHouseList.tagName),
        floorPlan: app.shadowRoot.querySelector(TidyFloorPlan.tagName),
        play: app.shadowRoot.querySelector(TidyPlay.tagName),
    };
}

describe(VirApp.tagName, () => {
    it('shows the load error when the catalog fails to load', async () => {
        stubCatalogFetch(() => {
            return Promise.resolve(
                new Response('', {
                    status: 500,
                }),
            );
        });
        const app = await renderApp();

        await waitUntil.isTrue(
            () => !!app.shadowRoot.querySelector('.message')?.textContent.includes('500'),
        );

        assert.isNull(getScreen(app).houseList);
    });

    it('shows a loading message until the catalog arrives', async () => {
        stubCatalogFetch(() => new Promise(() => {}));
        const app = await renderApp();

        assert.strictEquals(app.shadowRoot.querySelector('.message')?.textContent, 'Loading…');
    });

    it('routes between the house list and a floor plan', async () => {
        stubCatalog();
        await saveProgress({
            finishedRooms: [],
            sessions: [],
        });
        const app = await renderApp();

        await waitUntil.isTrue(() => !!getScreen(app).houseList);
        assertWrap
            .isDefined(
                getScreen(app).houseList?.shadowRoot?.querySelector<HTMLButtonElement>(
                    '.houses button',
                ),
            )
            .click();
        await waitUntil.isTrue(() => !!getScreen(app).floorPlan);

        assert.isNull(getScreen(app).houseList);

        assertWrap
            .isDefined(
                getScreen(app).floorPlan?.shadowRoot?.querySelector<HTMLButtonElement>('.room'),
            )
            .click();
        await waitUntil.isTrue(() => !!getScreen(app).play);
        assert.strictEquals(location.pathname, '/one/a/1');

        globalThis.dispatchEvent(new GoBackEvent());
        await waitUntil.isTrue(() => !!getScreen(app).floorPlan);
        assertWrap.isDefined(getScreen(app).floorPlan?.shadowRoot?.querySelector('button')).click();
        await waitUntil.isTrue(() => !!getScreen(app).houseList);

        assert.isNull(getScreen(app).floorPlan);
    });

    it('opens a floor plan directly from the URL path and ignores locked or unknown rooms', async () => {
        stubCatalog();
        const app = await renderApp('one/missing');

        await waitUntil.isTrue(() => !!getScreen(app).floorPlan);

        assert.isNull(getScreen(app).play);
    });

    it('drops a hash from the URL', async () => {
        stubCatalog();
        const app = await renderApp('one#one/a/1');

        await waitUntil.isTrue(() => !!getScreen(app).floorPlan);

        assert.deepEquals(
            {
                pathname: location.pathname,
                hash: location.hash,
            },
            {
                pathname: '/one',
                hash: '',
            },
        );
    });

    it('opens a room and goes back to its floor plan', async () => {
        stubCatalog();
        const app = await renderApp('one/a/1');

        await waitUntil.isTrue(() => !!getScreen(app).play);
        globalThis.dispatchEvent(new GoBackEvent());
        await waitUntil.isTrue(() => !!getScreen(app).floorPlan);

        assert.isNull(getScreen(app).play);
    });

    it('falls back to the house list for an unknown house', async () => {
        stubCatalog();
        const app = await renderApp('nope');

        await waitUntil.isTrue(() => !!getScreen(app).houseList);
    });

    it('offers installing only after a beforeinstallprompt event', async () => {
        stubCatalog();
        const app = await renderApp();
        await waitUntil.isTrue(() => !!getScreen(app).houseList);
        let promptCount = 0;
        const installEvent = Object.assign(
            new Event('beforeinstallprompt', {
                cancelable: true,
            }),
            {
                prompt() {
                    promptCount++;
                    return Promise.resolve();
                },
            },
        );

        globalThis.dispatchEvent(
            new Event('beforeinstallprompt', {
                cancelable: true,
            }),
        );
        await app.updateComplete;
        assert.isNull(getScreen(app).houseList?.shadowRoot?.querySelector('.install'));

        globalThis.dispatchEvent(installEvent);
        await waitUntil.isTrue(
            () => !!getScreen(app).houseList?.shadowRoot?.querySelector('.install'),
        );
        getScreen(app).houseList?.shadowRoot?.querySelector<HTMLButtonElement>('.install')?.click();
        await waitUntil.isTrue(
            () => !getScreen(app).houseList?.shadowRoot?.querySelector('.install'),
        );

        assert.deepEquals(
            {
                promptCount,
                isPrevented: installEvent.defaultPrevented,
            },
            {
                promptCount: 1,
                isPrevented: true,
            },
        );
    });

    it('saves progress reported by the play screen', async () => {
        stubCatalog();
        const app = await renderApp('one/a/1');
        await waitUntil.isTrue(() => !!getScreen(app).play);
        const progress: Progress = {
            finishedRooms: [
                'one|a/1',
            ],
            sessions: [],
        };

        getScreen(app).play?.dispatchEvent(
            new TidyPlay.events.progressChanged({
                detail: progress,
            }),
        );
        const db = await progressDb;
        await waitUntil.isTrue(() => db.value.progress?.finishedRooms.includes('one|a/1') ?? false);

        assert.isNull(app.shadowRoot.querySelector('[role="alert"]'));
    });

    it('shows an alert when progress cannot be saved', async () => {
        stubCatalog();
        const db = await progressDb;
        const originalSet = db.set.progress;
        db.set.progress = () => Promise.reject(new Error('disk full'));
        const app = await renderApp('one/a/1');
        await waitUntil.isTrue(() => !!getScreen(app).play);

        try {
            getScreen(app).play?.dispatchEvent(
                new TidyPlay.events.progressChanged({
                    detail: {
                        finishedRooms: [],
                        sessions: [],
                    },
                }),
            );
            await waitUntil.isTrue(() => !!app.shadowRoot.querySelector('[role="alert"]'));
        } finally {
            db.set.progress = originalSet;
        }
    });

    it('stops reacting to global events once removed', async () => {
        stubCatalog();
        const app = await renderApp('one');
        await waitUntil.isTrue(() => !!getScreen(app).floorPlan);

        app.remove();
        globalThis.dispatchEvent(new GoBackEvent());
        const installEvent = new Event('beforeinstallprompt', {
            cancelable: true,
        });
        Object.assign(installEvent, {
            prompt() {
                return Promise.resolve();
            },
        });
        globalThis.dispatchEvent(installEvent);

        assert.deepEquals(
            {
                pathname: location.pathname,
                isPrevented: installEvent.defaultPrevented,
            },
            {
                pathname: '/one',
                isPrevented: false,
            },
        );
    });
});
