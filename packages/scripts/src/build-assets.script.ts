/**
 * Converts the item cutouts and room backgrounds in `art/` into webp files and one catalog JSON
 * under `www-static/generated/`. Items without tags are skipped because levels pair items to
 * buckets by tag. Re-running only converts images whose output is missing or stale.
 */
import {
    awaitedBlockingMap,
    chunkArray,
    createArray,
    getObjectTypedValues,
    log,
    removeDuplicates,
} from '@augment-vir/common';
import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdir, open, readdir, readFile, stat, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {promisify} from 'node:util';
import {defineShape, enumShape, readJsonWithShape, tupleShape} from 'object-shape-tester';
import {
    houseStyleIds,
    parseCatalog,
    roomImageSize,
    roomsPerHouse,
    type Catalog,
    type CatalogHouse,
    type CatalogRoom,
} from 'tidy-game';
import {itemsSourceDir, outputDir, roomsSourceDir} from './file-paths.ts';
import {parseItemManifest} from './item-manifest.ts';

const execFileAsync = promisify(execFile);

/** Item masks are this many pixels square, so each row fits in one 32-bit number. */
const maskSize = 32;

enum SurfaceKind {
    Horizontal = 'horizontal',
    Vertical = 'vertical',
}

const roomSourceShape = defineShape({
    surfaces: [
        {
            name: '',
            kind: enumShape(SurfaceKind),
            polygon: [
                tupleShape(0, 0),
            ],
        },
    ],
});

const houseSourceShape = defineShape({
    levels: [
        {
            id: '',
            name: '',
            rooms: [''],
        },
    ],
});

async function isStale({
    sourcePath,
    outputPath,
}: Readonly<{sourcePath: string; outputPath: string}>) {
    if (!existsSync(outputPath)) {
        return true;
    }
    const [
        sourceStat,
        outputStat,
    ] = await Promise.all([
        stat(sourcePath),
        stat(outputPath),
    ]);
    return sourceStat.mtimeMs > outputStat.mtimeMs;
}

async function convertToWebp({
    sourcePath,
    outputPath,
    resize,
    quality,
}: Readonly<{
    sourcePath: string;
    outputPath: string;
    resize: Readonly<{width: number; height: number}> | undefined;
    quality: number;
}>) {
    if (
        !(await isStale({
            sourcePath,
            outputPath,
        }))
    ) {
        return;
    }
    await mkdir(dirname(outputPath), {
        recursive: true,
    });
    // cspell:words cwebp dwebp endhdr
    await execFileAsync('cwebp', [
        '-quiet',
        '-q',
        String(quality),
        '-alpha_q',
        '90',
        ...(resize
            ? [
                  '-resize',
                  String(resize.width),
                  String(resize.height),
              ]
            : []),
        sourcePath,
        '-o',
        outputPath,
    ]);
}

/** Same as `Promise.all(values.map(callback))` but runs at most 8 callbacks at once. */
async function mapInBatches<Value, Result>(
    values: ReadonlyArray<Value>,
    callback: (value: Value) => Promise<Result>,
) {
    const batches = await awaitedBlockingMap(
        chunkArray(values, {
            chunkSize: 8,
        }),
        async (batch) => await Promise.all(batch.map(callback)),
    );
    return batches.flat();
}

async function readPngSize(path: string) {
    const header = Buffer.alloc(8);
    const file = await open(path, 'r');
    try {
        const {bytesRead} = await file.read(header, 0, header.length, 16);
        if (bytesRead !== header.length) {
            throw new Error(`Incomplete PNG header in '${path}'.`);
        }
    } finally {
        await file.close();
    }
    return {
        width: header.readUInt32BE(0),
        height: header.readUInt32BE(4),
    };
}

async function buildItems() {
    const themes = (
        await readdir(itemsSourceDir, {
            withFileTypes: true,
        })
    )
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);

    const themeItems = await awaitedBlockingMap(themes, async (theme) => {
        const manifest = parseItemManifest({
            theme,
            json: await readFile(join(itemsSourceDir, theme, 'manifest.json'), 'utf8'),
        });
        const usable = manifest.filter((entry) => {
            return entry.tags?.length && existsSync(join(itemsSourceDir, theme, `${entry.id}.png`));
        });
        return mapInBatches(usable, async (entry) => {
            const pixelSize = await readPngSize(join(itemsSourceDir, theme, `${entry.id}.png`));
            return {
                id: `${theme}/${entry.id}`,
                name: entry.name,
                size: entry.size,
                tags: entry.tags || [],
                aspect: pixelSize.width / pixelSize.height,
            };
        });
    });
    return themeItems.flat();
}

async function readMask(path: string) {
    const {stdout} = await execFileAsync(
        'dwebp',
        [
            path,
            '-quiet',
            '-resize',
            String(maskSize),
            String(maskSize),
            '-pam',
            '-o',
            '-',
        ],
        {
            encoding: 'buffer',
        },
    );
    const headerEnd = 'ENDHDR\n';
    const pixels = stdout.subarray(stdout.indexOf(headerEnd) + headerEnd.length);
    const rowLength = maskSize * 4;
    if (pixels.length !== maskSize * rowLength) {
        throw new Error(`Expected a ${maskSize} by ${maskSize} image with alpha for ${path}.`);
    }
    const minOpaqueAlpha = 96;
    return createArray(maskSize, (row) => {
        return pixels
            .subarray(row * rowLength, (row + 1) * rowLength)
            .reduce((bits, value, index) => {
                return index % 4 === 3 && value >= minOpaqueAlpha
                    ? bits | (1 << Math.floor(index / 4))
                    : bits;
            }, 0);
    });
}

async function buildRooms() {
    const houseSource = await readJsonWithShape(
        join(roomsSourceDir, 'levels.json'),
        houseSourceShape,
    );
    const roomIds = removeDuplicates(houseSource.levels.flatMap((house) => house.rooms)).filter(
        (roomId) => {
            return (
                existsSync(join(roomsSourceDir, `${roomId}.png`)) &&
                existsSync(join(roomsSourceDir, `${roomId}.json`))
            );
        },
    );
    const rooms = await mapInBatches(roomIds, async (roomId): Promise<CatalogRoom> => {
        const pixelSize = await readPngSize(join(roomsSourceDir, `${roomId}.png`));
        if (pixelSize.width !== roomImageSize.width || pixelSize.height !== roomImageSize.height) {
            throw new Error(
                `Room '${roomId}' is ${pixelSize.width}x${pixelSize.height} but every room must be ${roomImageSize.width}x${roomImageSize.height}.`,
            );
        }
        const source = await readJsonWithShape(
            join(roomsSourceDir, `${roomId}.json`),
            roomSourceShape,
            {},
            `Invalid room source for '${roomId}'.`,
        );
        return {
            id: roomId,
            surfaces: source.surfaces
                .filter((surface) => surface.kind === SurfaceKind.Horizontal)
                .map((surface) => {
                    return {
                        name: surface.name,
                        polygon: surface.polygon,
                    };
                }),
        };
    });
    const houses = houseSource.levels
        .map((house): CatalogHouse => {
            return {
                id: house.id,
                name: house.name,
                roomIds: house.rooms.filter((roomId) => roomIds.includes(roomId)),
            };
        })
        .filter((house) => house.roomIds.length);
    const wrongSizeHouse = houses.find((house) => house.roomIds.length !== roomsPerHouse);
    if (wrongSizeHouse) {
        throw new Error(
            `House '${wrongSizeHouse.id}' has ${wrongSizeHouse.roomIds.length} rooms with art but every house needs ${roomsPerHouse}.`,
        );
    }

    const missingHouse = getObjectTypedValues(houseStyleIds)
        .flat()
        .find((id) => !houses.some((house) => house.id === id));
    if (missingHouse) {
        throw new Error(
            `Themed house '${missingHouse}' is missing from levels.json or has no room art.`,
        );
    }

    return {
        rooms,
        houses,
    };
}

try {
    const [
        items,
        {rooms, houses},
    ] = await Promise.all([
        buildItems(),
        buildRooms(),
    ]);

    await mapInBatches(
        [
            ...items.map((item) => {
                return {
                    sourcePath: join(itemsSourceDir, `${item.id}.png`),
                    outputPath: join(outputDir, 'items', `${item.id}.webp`),
                    resize:
                        item.aspect >= 1
                            ? {
                                  width: 256,
                                  height: 0,
                              }
                            : {
                                  width: 0,
                                  height: 256,
                              },
                    quality: 82,
                };
            }),
            ...rooms.flatMap((room) => {
                return [
                    {
                        sourcePath: join(roomsSourceDir, `${room.id}.png`),
                        outputPath: join(outputDir, 'rooms', `${room.id}.webp`),
                        resize: undefined,
                        quality: 80,
                    },
                    {
                        sourcePath: join(roomsSourceDir, `${room.id}.png`),
                        outputPath: join(outputDir, 'rooms', `${room.id}.thumb.webp`),
                        resize: {
                            width: 384,
                            height: 0,
                        },
                        quality: 75,
                    },
                ];
            }),
        ],
        convertToWebp,
    );

    const maskedItems = await mapInBatches(items, async (item) => {
        return {
            ...item,
            mask: await readMask(join(outputDir, 'items', `${item.id}.webp`)),
        };
    });
    const catalog = parseCatalog({
        items: maskedItems,
        rooms,
        houses,
    } satisfies Catalog);
    await writeFile(join(outputDir, 'catalog.json'), JSON.stringify(catalog));

    log.success(
        `Built ${items.length} items, ${rooms.length} rooms, and ${houses.length} houses into ${outputDir}.`,
    );
    process.exit(0);
} catch (error) {
    log.error(error);
    process.exit(1);
}
