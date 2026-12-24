import type { Endpoint } from './endpoint.ts';
import { getAppConfig } from './app-config.ts';
import {
  forgotPassword,
  getMe,
  login,
  refresh,
  resendCode,
  resetPassword,
  verifyCode,
} from './auth.ts';
import { getContent, listContent } from './content.ts';
import { getHealth } from './health.ts';
import { addProduct, getProduct, listProducts, searchProducts } from './products.ts';
import { addUser, updateUser } from './users.ts';

/** Every endpoint of version 1. The OpenAPI file and the contract test read this list. */
export const endpoints: readonly Endpoint[] = [
  login,
  refresh,
  getMe,
  forgotPassword,
  verifyCode,
  resendCode,
  resetPassword,
  addUser,
  updateUser,
  listProducts,
  searchProducts,
  getProduct,
  addProduct,
  getAppConfig,
  listContent,
  getContent,
  getHealth,
];
