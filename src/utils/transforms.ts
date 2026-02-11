/**
 * Inner join two arrays on key functions (equivalent to R's merge()).
 * Returns items that exist in both left and right based on key match.
 */
export function innerJoin<L, R>(
  left: L[],
  right: R[],
  leftKey: (item: L) => string,
  rightKey: (item: R) => string,
): Array<L & R> {
  const rightMap = new Map<string, R>();
  for (const item of right) {
    rightMap.set(rightKey(item), item);
  }

  const result: Array<L & R> = [];
  for (const item of left) {
    const match = rightMap.get(leftKey(item));
    if (match) {
      result.push({ ...item, ...match });
    }
  }
  return result;
}

/**
 * Left join two arrays on key functions.
 * Returns all items from left with matching right data (or undefined fields).
 */
export function leftJoin<L, R>(
  left: L[],
  right: R[],
  leftKey: (item: L) => string,
  rightKey: (item: R) => string,
): Array<L & Partial<R>> {
  const rightMap = new Map<string, R>();
  for (const item of right) {
    rightMap.set(rightKey(item), item);
  }

  return left.map((item) => {
    const match = rightMap.get(leftKey(item));
    return { ...item, ...(match || {}) } as L & Partial<R>;
  });
}

/**
 * Round a number to a given number of decimal places.
 */
export function round(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}
