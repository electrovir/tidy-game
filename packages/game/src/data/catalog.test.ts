import {assert} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {
    getItemImageUrl,
    getRoomImageUrl,
    getRoomThumbnailUrl,
    gitHubPagesBasePath,
    ItemSize,
    loadCatalog,
    type Catalog,
} from './catalog.js';

const validCatalog: Catalog = {
    items: [
        {
            id: 'kitchen/apple',
            name: 'Apple',
            size: ItemSize.Small,
            tags: ['fruit'],
            aspect: 1,
            mask: [1],
        },
    ],
    rooms: [
        {
            id: 'kitchen/galley',
            surfaces: [
                {
                    name: 'counter',
                    polygon: [
                        [
                            0,
                            0,
                        ],
                        [
                            1,
                            1,
                        ],
                    ],
                },
            ],
        },
    ],
    houses: [
        {
            id: 'house',
            name: 'House',
            roomIds: ['kitchen/galley'],
        },
    ],
};

function getImageUrls() {
    return [
        getItemImageUrl('kitchen/apple'),
        getRoomImageUrl('kitchen/galley'),
        getRoomThumbnailUrl('kitchen/galley'),
    ];
}

describe('image urls', () => {
    it('point at the generated asset folders', () => {
        assert.deepEquals(getImageUrls(), [
            '/generated/items/kitchen/apple.webp',
            '/generated/rooms/kitchen/galley.webp',
            '/generated/rooms/kitchen/galley.thumb.webp',
        ]);
    });

    it('start with the GitHub Pages base path when served under it', () => {
        const originalUrl = globalThis.location.href;
        globalThis.history.replaceState(undefined, '', `/${gitHubPagesBasePath}`);
        try {
            assert.deepEquals(getImageUrls(), [
                '/tidy-game/generated/items/kitchen/apple.webp',
                '/tidy-game/generated/rooms/kitchen/galley.webp',
                '/tidy-game/generated/rooms/kitchen/galley.thumb.webp',
            ]);
        } finally {
            globalThis.history.replaceState(undefined, '', originalUrl);
        }
    });
});

describe(loadCatalog.name, () => {
    const originalFetch = globalThis.fetch;

    function stubFetch(response: Response) {
        globalThis.fetch = () => Promise.resolve(response);
    }

    async function withStub(response: Response, callback: () => Promise<void>) {
        stubFetch(response);
        try {
            await callback();
        } finally {
            globalThis.fetch = originalFetch;
        }
    }

    it('returns a catalog that matches its shape', async () => {
        await withStub(Response.json(validCatalog), async () => {
            assert.deepEquals(await loadCatalog(), validCatalog);
        });
    });

    it('explains how to build the catalog when it is missing', async () => {
        await withStub(
            new Response('', {
                status: 404,
            }),
            async () => {
                await assert.throws(loadCatalog(), {
                    matchMessage: 'build:assets',
                });
            },
        );
    });

    it('rejects a catalog with the wrong shape', async () => {
        await withStub(
            Response.json({
                items: 'nope',
            }),
            async () => {
                await assert.throws(loadCatalog());
            },
        );
    });
});
