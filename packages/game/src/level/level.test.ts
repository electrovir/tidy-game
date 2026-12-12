import {itCases} from '@augment-vir/test';
import {getIdLabel} from './level.js';

itCases(getIdLabel, [
    {
        it: 'labels a hyphenated tag',
        input: 'new-year',
        expect: 'New Year',
    },
    {
        it: 'labels only the last path segment of a catalog id',
        input: 'halloween/haunted-foyer',
        expect: 'Haunted Foyer',
    },
    {
        it: 'labels an empty id as nothing',
        input: '',
        expect: '',
    },
]);
