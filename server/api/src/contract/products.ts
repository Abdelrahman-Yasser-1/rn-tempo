import { z } from 'zod';

import { defineEndpoint } from '../shared/endpoint.ts';

const MAX_ID = 2 ** 31 - 1;

export const ProductSchema = z
  .object({
    id: z.int(),
    title: z.string(),
    description: z.string(),
    price: z.number(),
    category: z.string(),
    thumbnail: z.string(),
    rating: z.number(),
    stock: z.int(),
  })
  .meta({ id: 'Product' });

const page = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  skip: z.coerce.number().int().min(0).max(MAX_ID).default(0),
});

const ProductPageSchema = z
  .object({
    products: z.array(ProductSchema),
    total: z.int(),
    skip: z.int(),
    limit: z.int(),
  })
  .meta({ id: 'ProductPage' });

export const listProducts = defineEndpoint({
  id: 'products.list',
  method: 'get',
  path: '/products',
  summary: 'List products',
  tag: 'products',
  access: 'public',
  query: page,
  status: 200,
  response: ProductPageSchema,
});

export const searchProducts = defineEndpoint({
  id: 'products.search',
  method: 'get',
  path: '/products/search',
  summary: 'Search products by title',
  tag: 'products',
  access: 'public',
  query: page.extend({ q: z.string().trim().max(200).default('') }),
  status: 200,
  response: ProductPageSchema,
});

export const getProduct = defineEndpoint({
  id: 'products.get',
  method: 'get',
  path: '/products/:id',
  summary: 'Get one product',
  tag: 'products',
  access: 'public',
  params: z.object({ id: z.coerce.number().int().min(1).max(MAX_ID) }),
  status: 200,
  response: ProductSchema,
  problems: { 404: 'There is no such product' },
});

export const addProduct = defineEndpoint({
  id: 'products.add',
  method: 'post',
  path: '/products/add',
  summary: 'Add a product. Fields that are not listed here are ignored',
  tag: 'products',
  access: 'user',
  body: z.object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(5000),
    price: z.number().positive().max(1_000_000_000),
    category: z.string().trim().min(1).max(100),
    quantity: z.int().min(0).max(MAX_ID).default(0).meta({ description: 'Stored as `stock`' }),
  }),
  status: 201,
  response: ProductSchema,
});
