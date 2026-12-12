import {assert} from '@augment-vir/assert';
import {describe, it} from '@augment-vir/test';
import {
    getItemImageUrl,
    getRoomImageUrl,
    getRoomThumbnailUrl,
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

it('points image urls at the generated asset folders', () => {
    assert.deepEquals(
        [
            getItemImageUrl('kitchen/apple'),
            getRoomImageUrl('kitchen/galley'),
            getRoomThumbnailUrl('kitchen/galley'),
        ],
        [
            './generated/items/kitchen/apple.webp',
            './generated/rooms/kitchen/galley.webp',
            './generated/rooms/kitchen/galley.thumb.webp',
        ],
    );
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
