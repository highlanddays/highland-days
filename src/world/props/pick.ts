export const pickIndex = (count: number, seed: number): number => (count <= 0 ? 0 : Math.min(count - 1, Math.floor(seed * count)));

export const varied = (seed: number, amount: number): number => 1 + amount * (2 * ((seed * 7.31) % 1) - 1);
