/** The same items in a random order. */
export const shuffled = <Item>(items: readonly Item[]) => {
  const pool = [...items];
  const order: Item[] = [];

  while (pool.length > 0) {
    order.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
  }

  return order;
};
