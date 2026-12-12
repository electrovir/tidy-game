import {itCases} from '@augment-vir/test';
import {getRoomKind, RoomKind} from './room-theme.js';

itCases(getRoomKind, [
    {
        it: 'matches the start of a hyphenated word',
        input: 'house/breakfast-nook',
        expect: RoomKind.Kitchen,
    },
    {
        it: 'does not match a keyword in the middle of a word',
        input: 'house/dispatch-hall',
        expect: RoomKind.Office,
    },
    {
        it: 'matches a hyphenated keyword anywhere in the name',
        input: 'house/old-mess-hall',
        expect: RoomKind.Kitchen,
    },
    {
        it: 'falls back to a living space',
        input: 'house/foyer',
        expect: RoomKind.Living,
    },
]);
