import {type SeededRandom} from '@augment-vir/common';

export function randomPick<T>(random: SeededRandom, values: ReadonlyArray<T>) {
    return values[Math.floor(random.next() * values.length)];
}

/** Picks a value with odds proportional to its weight. */
export function randomWeightedPick<T>(
    random: SeededRandom,
    entries: ReadonlyArray<Readonly<{value: T; weight: number}>>,
) {
    const totalWeight = entries.reduce((sum, entry) => sum + entry.weight, 0);
    const target = random.next() * totalWeight;
    const picked = entries.reduce<{remaining: number; value: T | undefined}>(
        (state, entry) => {
            if (state.value != undefined || state.remaining >= entry.weight) {
                return {
                    remaining: state.remaining - entry.weight,
                    value: state.value,
                };
            }
            return {
                remaining: 0,
                value: entry.value,
            };
        },
        {
            remaining: target,
            value: undefined,
        },
    );
    return picked.value ?? entries.at(-1)?.value;
}
