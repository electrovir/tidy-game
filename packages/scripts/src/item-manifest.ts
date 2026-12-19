import {defineShape, enumShape, optionalShape, parseJsonWithShape} from 'object-shape-tester';
import {ItemSize} from 'tidy-game';
import {itemTagDescriptions} from './item-tag-descriptions.ts';

const manifestShape = defineShape([
    {
        id: '',
        name: '',
        size: enumShape(ItemSize),
        material: '',
        tags: optionalShape(['']),
    },
]);

export function parseItemManifest({theme, json}: Readonly<{theme: string; json: string}>) {
    const manifest = parseJsonWithShape(
        json,
        manifestShape,
        {},
        `Invalid item manifest for '${theme}'.`,
    );
    manifest.forEach(({id, tags}) => {
        tags?.forEach((tag) => {
            if (!Object.hasOwn(itemTagDescriptions, tag)) {
                throw new Error(
                    `Unknown tag '${tag}' on '${theme}/${id}'. See docs/item-tagging.md.`,
                );
            }
        });
    });
    return manifest;
}
