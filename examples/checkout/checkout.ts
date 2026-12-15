// Isolated checkout example. All state belongs to one synthetic request.
type StoredItem = { sku: string } | { productId: string };
type Restore = (item: StoredItem) => string | undefined;

function service(restore: Restore, refresh = false) {
  return (saved: boolean) => {
    const session = { account: 'demo', refreshed: refresh };
    const cart: StoredItem[] = saved ? [{ sku: 'book' }] : [{ productId: 'book' }];
    const items = cart.map(restore);
    if (items.some(item => !item)) return { status: 500, error: 'CART_ITEM_MISSING', session };
    return { status: 200, items, session };
  };
}
const original: Restore = item => 'sku' in item ? item.sku : item.productId;
const migrated: Restore = item => 'productId' in item ? item.productId : undefined;
const corrected: Restore = item => migrated(item) ?? ('sku' in item ? item.sku : undefined);

export const builds = {
  '180': service(original),
  '181': service(migrated),
  '182': service(migrated, true),
  '183': service(corrected, true),
};

export function runCheckout(checkout: ReturnType<typeof service>, saved: boolean) {
  const response = checkout(saved);
  const pass = response.status === 200 && response.items?.length === 1 && response.items[0] === 'book';
  const match = response.status === 500 && response.error === 'CART_ITEM_MISSING';
  return {
    outcome: pass ? 'pass' as const : match ? 'matching-failure' as const : 'failure' as const,
    detail: 'HTTP ' + response.status + ' · ' + (response.error ?? response.items?.join(', ')),
  };
}
