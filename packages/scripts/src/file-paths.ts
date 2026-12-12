import {join, resolve} from 'node:path';

const repoDir = resolve(import.meta.dirname, '../../..');
export const itemsSourceDir = join(repoDir, '.not-committed', 'items');
export const roomsSourceDir = join(repoDir, '.not-committed', 'rooms');
export const outputDir = join(repoDir, 'packages', 'game', 'www-static', 'generated');
