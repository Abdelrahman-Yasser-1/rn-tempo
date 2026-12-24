import type { AppDeps } from '../../app.ts';
import { addProduct, getProduct, listProducts, searchProducts } from '../../contract/products.ts';
import type { Mount } from '../../shared/endpoint.ts';
import { Problem } from '../../shared/problem.ts';

/** `%`, `_` and `\` have a meaning in LIKE. In a search box they are plain characters. */
function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, String.raw`\$&`)}%`;
}

export function productRoutes(mount: Mount, { db }: Pick<AppDeps, 'db'>): void {
  const products = db.orm.public.Product;

  async function findPage(options: Readonly<{ q: string; limit: number; skip: number }>) {
    const { q, limit, skip } = options;
    const matching = products.where((product) => product.title.ilike(likePattern(q)));
    const [rows, { total }] = await Promise.all([
      matching
        .orderBy((product) => product.id.asc())
        .offset(skip)
        .limit(limit)
        .all(),
      matching.aggregate((aggregate) => ({ total: aggregate.count() })),
    ]);
    return { products: rows, total, skip, limit };
  }

  mount(listProducts, ({ query }) => findPage({ q: '', ...query }));

  mount(searchProducts, ({ query }) => findPage(query));

  mount(getProduct, async ({ params }) => {
    const product = await products.first({ id: params.id });
    if (!product) {
      throw new Problem(404, 'There is no such product');
    }
    return product;
  });

  mount(addProduct, async ({ body: { quantity, ...product } }) =>
    products.create({ ...product, stock: quantity }),
  );
}
