import type { AppDeps } from '../../app.ts';
import {
  addProduct,
  getProduct,
  listCategories,
  listProducts,
  removeProduct,
  searchProducts,
  updateProduct,
} from '../../contract/products.ts';
import type { Input } from '../../contract/endpoint.ts';
import type { Mount } from '../../shared/mount.ts';
import { Problem } from '../../shared/problem.ts';

/** `%`, `_` and `\` have a meaning in LIKE. In a search box they are plain characters. */
function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, String.raw`\$&`)}%`;
}

export function productRoutes(mount: Mount, { db }: Pick<AppDeps, 'db'>): void {
  const products = db.orm.public.Product;

  async function findPage(options: Input<NonNullable<typeof searchProducts.query>>) {
    const { q, limit, skip, sortBy, order, category } = options;
    const found = products.where((product) => product.title.ilike(likePattern(q)));
    const matching = category === undefined ? found : found.where({ category });
    const [rows, { total }] = await Promise.all([
      matching
        // The id decides between equal rows. Without it, one could show on two pages.
        .orderBy([(product) => product[sortBy ?? 'id'][order](), (product) => product.id.asc()])
        .offset(skip)
        .limit(limit)
        .all(),
      matching.aggregate((aggregate) => ({ total: aggregate.count() })),
    ]);
    return { products: rows, total, skip, limit };
  }

  function existing<T>(product: T | null): T {
    if (!product) {
      throw new Problem(404, 'There is no such product');
    }
    return product;
  }

  mount(listProducts, ({ query }) => findPage({ q: '', ...query }));

  mount(searchProducts, ({ query }) => findPage(query));

  // Before `/products/:id`, which would take its path for an id.
  mount(listCategories, async () => {
    const rows = await products.select('category').distinct('category').all();
    return rows.map(({ category }) => category).sort();
  });

  mount(getProduct, async ({ params }) => existing(await products.first({ id: params.id })));

  mount(addProduct, async ({ body: { quantity, ...product } }) =>
    products.create({ ...product, stock: quantity }),
  );

  mount(updateProduct, async ({ params, body }) =>
    existing(await products.where({ id: params.id }).updateFirst(body)),
  );

  mount(removeProduct, async ({ params }) =>
    existing((await products.where({ id: params.id }).deleteAll())[0] ?? null),
  );
}
