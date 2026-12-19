import {join, resolve} from 'node:path';

const repoDir = resolve(import.meta.dirname, '../../..');
export const itemsSourceDir = join(repoDir, 'art', 'items');
export const roomsSourceDir = join(repoDir, 'art', 'rooms');
export const outputDir = join(repoDir, 'packages', 'game', 'www-static', 'generated');
