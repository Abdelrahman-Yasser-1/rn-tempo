import { describe, expect, it } from 'vitest';

import type { RunnerGraphqlSchema } from '../api/admin-api.gen';

import { graphqlCompletions, indexSchema, namedType } from './graphqlComplete';

// As graphql-js printSchema writes it: descriptions, arguments on one line or one to a line, a directive, a union.
const sdl = `"""The shop's entry points."""
type Query {
  """One cart by id."""
  cart(id: ID!, locale: Locale): Cart
  search(
    """Words to look for."""
    text: String!
    first: Int = 10
  ): [SearchResult!]!
  me: Customer
}

type Mutation {
  placeOrder(cartId: ID!): Order
}

type Cart implements Node {
  id: ID!
  itemCount: Int!
  subtotal: Money!
  items: [CartItem!]!
  legacyTotal: Float @deprecated(reason: "Use subtotal.")
}

type CartItem {
  sku: String!
  name(locale: Locale): String!
  unitPrice: Money!
}

type Money {
  amount: Float!
  currency: String!
}

interface Node {
  id: ID!
}

union SearchResult = Cart | CartItem

input CartInput {
  sku: String!
}

enum Locale {
  EN
  AR
}

type Customer {
  name: String
}

type Order {
  id: ID!
}`;

const schema: RunnerGraphqlSchema = {
  sdl,
  queryType: 'Query',
  mutationType: 'Mutation',
  operations: { query: ['cart', 'search', 'me'], mutation: ['placeOrder'], subscription: [] },
  typeCount: 12,
};
const index = indexSchema(schema);

/** The suggestions where `|` stands in the text. */
const at = (text: string) => {
  const cursor = text.indexOf('|');
  return graphqlCompletions(index, text.replace('|', ''), cursor);
};
const labels = (text: string) => at(text)?.items.map((item) => item.label) ?? [];

describe('GraphQL schema completion', () => {
  it('reads object types, interfaces and unions from printed SDL, and leaves inputs and enums out', () => {
    expect(index.types.get('Query')?.fields.map((field) => field.name)).toEqual([
      'cart',
      'search',
      'me',
    ]);
    expect(index.types.get('Query')?.fields[1]).toEqual({
      name: 'search',
      type: '[SearchResult!]!',
      args: '(text: String!, first: Int = 10)',
    });
    expect(index.types.get('Cart')?.fields.map((field) => field.name)).toEqual([
      'id',
      'itemCount',
      'subtotal',
      'items',
      'legacyTotal',
    ]);
    expect(index.types.get('Node')?.kind).toBe('interface');
    expect(index.types.get('SearchResult')).toMatchObject({
      kind: 'union',
      members: ['Cart', 'CartItem'],
    });
    expect(index.types.has('CartInput')).toBe(false);
    expect(index.types.has('Locale')).toBe(false);
    expect(namedType('[CartItem!]!')).toBe('CartItem');
  });

  it('offers the root fields with their arguments and type, filtered by what is typed', () => {
    expect(at('query Shop { | }')?.items).toEqual([
      { label: 'cart', detail: '(id: ID!, locale: Locale): Cart' },
      { label: 'search', detail: '(text: String!, first: Int = 10): [SearchResult!]!' },
      { label: 'me', detail: ': Customer' },
      { label: '__typename', detail: ': String!' },
    ]);
    expect(at('{ ca| }')).toMatchObject({ from: 2, to: 4, items: [{ label: 'cart' }] });
    expect(labels('mutation { | }')).toEqual(['placeOrder', '__typename']);
  });

  it('follows fields, aliases, arguments and directives down to the type at the cursor', () => {
    expect(labels('query($id: ID!) { cart(id: $id, locale: EN) { items { unit| } } }')).toEqual([
      'unitPrice',
    ]);
    expect(labels('{ mine: cart(id: "1") @include(if: true) { subtotal { | } } }')).toEqual([
      'amount',
      'currency',
      '__typename',
    ]);
    expect(labels('{ cart(id: "1") { subtotal { amount } i| } }')).toEqual([
      'id',
      'itemCount',
      'items',
    ]);
  });

  it('handles fragments, inline fragments and union members', () => {
    expect(labels('fragment Line on CartItem { s| }')).toEqual(['sku']);
    expect(labels('{ search(text: "a") { | } }')).toEqual([
      '... on Cart',
      '... on CartItem',
      '__typename',
    ]);
    expect(labels('{ search(text: "a") { ... on CartItem { na| } } }')).toEqual(['name']);
    expect(labels('{ search(text: "a") { ... on Car| } }')).toEqual(['Cart', 'CartItem']);
  });

  it('offers the operation keywords at the top level, and nothing inside arguments, strings or for an unknown field', () => {
    expect(labels('qu|')).toEqual(['query']);
    expect(at('{ cart(id: |) { id } }')).toBeNull();
    expect(at('{ cart(id: "x|") { id } }')).toBeNull();
    expect(at('{ nope { | } }')).toBeNull();
    expect(at('# { cart { |')).toMatchObject({
      items: [
        { label: 'query' },
        { label: 'mutation' },
        { label: 'subscription' },
        { label: 'fragment' },
      ],
    });
  });
});
