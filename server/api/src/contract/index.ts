import type { Endpoint } from './endpoint.ts';
import { getAppConfig } from './app-config.ts';
import {
  changePassword,
  deleteAccount,
  forgotPassword,
  getMe,
  login,
  logout,
  refresh,
  resendCode,
  resetPassword,
  setPhoto,
  verifyCode,
} from './auth.ts';
import { getContent, listContent } from './content.ts';
import { getHealth } from './health.ts';
import {
  countUnread,
  getNotificationSettings,
  listNotifications,
  readAllNotifications,
  readNotification,
  removeNotification,
  updateNotificationSettings,
} from './notifications.ts';
import {
  addProduct,
  getProduct,
  listCategories,
  listProducts,
  removeProduct,
  searchProducts,
  updateProduct,
} from './products.ts';
import { sendSupportMessage } from './support.ts';
import { addUser, updateUser } from './users.ts';

/** Every endpoint of version 1. The OpenAPI file and the contract test read this list. */
export const endpoints: readonly Endpoint[] = [
  login,
  refresh,
  logout,
  getMe,
  setPhoto,
  forgotPassword,
  verifyCode,
  resendCode,
  resetPassword,
  changePassword,
  deleteAccount,
  addUser,
  updateUser,
  listNotifications,
  countUnread,
  readNotification,
  readAllNotifications,
  removeNotification,
  getNotificationSettings,
  updateNotificationSettings,
  sendSupportMessage,
  listProducts,
  searchProducts,
  getProduct,
  addProduct,
  listCategories,
  updateProduct,
  removeProduct,
  getAppConfig,
  listContent,
  getContent,
  getHealth,
];
