import { useAuthStore } from '../store/authStore';

const PRODUCTION_API = 'https://theruux-ecommerce-jbpe.onrender.com/api';

const resolveApiUrl = () => {
  const configured = String(import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
  if (configured && configured !== '/api') return configured;
  if (import.meta.env.PROD) return PRODUCTION_API;
  return '/api';
};

const API_URL = resolveApiUrl();
const GUEST_KEY = 'theruux_guest';
const SKIP_REFRESH = new Set([
  '/auth/refresh',
  '/auth/login',
  '/auth/register',
  '/auth/mfa',
  '/auth/forgot-password',
  '/auth/reset-password',
]);

let refreshInFlight = null;

const accessTokenExpired = (token) => {
  const part = String(token || '').split('.')[1];
  if (!part) return false;
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(window.atob(padded));
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now() + 15000;
  } catch {
    return false;
  }
};

const refreshAccessToken = () => {
  if (!refreshInFlight) {
    refreshInFlight = useAuthStore
      .getState()
      .refresh()
      .catch((err) => {
        useAuthStore.getState().clearSession();
        throw err;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
};

export const getGuestToken = () => {
  let token = localStorage.getItem(GUEST_KEY);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(GUEST_KEY, token);
  }
  return token;
};

async function request(path, { method = 'GET', body, token, headers, guest = false, retry = true } = {}) {
  const isForm = body instanceof window.FormData;
  let accessToken = token ?? useAuthStore.getState().accessToken;
  if (retry && !SKIP_REFRESH.has(path) && accessToken && accessTokenExpired(accessToken)) {
    try {
      const refreshed = await refreshAccessToken();
      accessToken = refreshed.accessToken;
    } catch {
      accessToken = null;
    }
  }

  const res = await fetch(`${API_URL}${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(guest ? { 'X-Guest-Token': getGuestToken() } : {}),
      ...headers,
    },
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const canRefresh = retry && res.status === 401 && !SKIP_REFRESH.has(path) && useAuthStore.getState().user;
    if (canRefresh) {
      try {
        const refreshed = await refreshAccessToken();
        return request(path, {
          method,
          body,
          token: refreshed.accessToken,
          headers,
          guest,
          retry: false,
        });
      } catch {
        /* session cleared; surface the original 401 */
      }
    }
    const err = new Error(data?.error?.message || 'Request failed');
    err.code = data?.error?.code;
    err.status = res.status;
    err.details = data?.error?.details;
    throw err;
  }
  return data;
}

export const api = {
  get: (path, opts) => request(path, { ...opts, method: 'GET' }),
  post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
  patch: (path, body, opts) => request(path, { ...opts, method: 'PATCH', body }),
  put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body }),
  delete: (path, opts) => request(path, { ...opts, method: 'DELETE' }),
};

export const catalogApi = {
  homepage: () => api.get('/homepage'),
  products: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/products${q ? `?${q}` : ''}`);
  },
  product: (slug) => api.get(`/products/${slug}`),
  newArrivals: (limit = 4) => api.get(`/products/new-arrivals?limit=${limit}`),
  bestsellers: (limit = 12) => api.get(`/products/bestsellers?limit=${limit}`),
  categories: () => api.get('/categories'),
  category: (slug, params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/categories/${slug}${q ? `?${q}` : ''}`);
  },
  collection: (slug) => api.get(`/collections/${slug}`),
  search: (q) => api.get(`/search?q=${encodeURIComponent(q)}`),
  page: (slug) => api.get(`/pages/${slug}`),
  subscribe: (email) => api.post('/newsletter/subscribe', { email }),
  contact: (payload) => api.post('/contact', payload),
  contactInfo: () => api.get('/contact'),
};

export const cartApi = {
  get: () => api.get('/cart', { guest: true }),
  add: (payload) => api.post('/cart/items', payload, { guest: true }),
  update: (id, quantity) => api.patch(`/cart/items/${id}`, { quantity }, { guest: true }),
  remove: (id) => api.delete(`/cart/items/${id}`, { guest: true }),
  merge: () => api.post('/cart/merge', null, { guest: true }),
};

export const wishlistApi = {
  get: () => api.get('/wishlist'),
  add: (productId) => api.post('/wishlist/items', { productId }),
  remove: (productId) => api.delete(`/wishlist/items/${productId}`),
  merge: (productIds) => api.post('/wishlist/merge', { productIds }),
};

export const checkoutApi = {
  options: () => api.get('/checkout/options'),
  offers: (params = {}) => {
    const search = new URLSearchParams();
    if (params.shippingMethodId) search.set('shippingMethodId', params.shippingMethodId);
    if (params.variantId) {
      search.set('productId', params.productId || '');
      search.set('variantId', params.variantId);
      search.set('quantity', String(params.quantity || 1));
    }
    const query = search.toString();
    return api.get(`/checkout/offers${query ? `?${query}` : ''}`);
  },
  preview: (payload) => api.post('/checkout/preview', payload, { guest: true }),
  create: (payload) => api.post('/checkout/create', payload, { guest: true }),
  confirmPayment: (payload) => api.post('/payments/confirm', payload),
  abandonPayment: (payload) => api.post('/payments/abandon', payload),
  paymentStatus: (orderId) => api.get(`/payments/${orderId}/status`),
};

export const ordersApi = {
  list: () => api.get('/orders'),
  get: (orderNumber) => api.get(`/orders/${orderNumber}`),
  cancel: (orderNumber) => api.post(`/orders/${orderNumber}/cancel`),
  quote: (orderNumber, itemId, body) => api.post(`/orders/${orderNumber}/items/${itemId}/quote`, body),
  exchangeOptions: (orderNumber, itemId, params = {}) => {
    const search = new URLSearchParams();
    if (params.mode) search.set('mode', params.mode);
    if (params.q) search.set('q', params.q);
    const query = search.toString();
    return api.get(`/orders/${orderNumber}/items/${itemId}/exchange-options${query ? `?${query}` : ''}`);
  },
  createAftercare: (orderNumber, itemId, form, idempotencyKey) =>
    api.post(`/orders/${orderNumber}/items/${itemId}/aftercare`, form, {
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
  payExchange: (orderNumber, requestId) => api.post(`/orders/${orderNumber}/aftercare/${requestId}/pay`),
  confirmExchange: (orderNumber, body) => api.post(`/orders/${orderNumber}/exchange-payment/confirm`, body),
};

export const meApi = {
  get: () => api.get('/me'),
  update: (payload) => api.patch('/me', payload),
  changePassword: (payload) => api.post('/me/password', payload),
  addresses: () => api.get('/me/addresses'),
  createAddress: (payload) => api.post('/me/addresses', payload),
  updateAddress: (id, payload) => api.patch(`/me/addresses/${id}`, payload),
  deleteAddress: (id) => api.delete(`/me/addresses/${id}`),
  setDefaultAddress: (id) => api.post(`/me/addresses/${id}/default`),
};

const q = (params = {}) => {
  const s = new URLSearchParams(params).toString();
  return s ? `?${s}` : '';
};

export const adminApi = {
  metrics: () => api.get('/admin/metrics'),
  analytics: (params) => api.get(`/admin/analytics/overview${q(params)}`),
  products: (params) => api.get(`/admin/products${q(params)}`),
  product: (id) => api.get(`/admin/products/${id}`),
  createProduct: (body) => api.post('/admin/products', body),
  updateProduct: (id, body) => api.patch(`/admin/products/${id}`, body),
  archiveProduct: (id) => api.post(`/admin/products/${id}/archive`),
  duplicateProduct: (id) => api.post(`/admin/products/${id}/duplicate`),
  bulkProductStatus: (ids, status) => api.post('/admin/products/bulk', { ids, status }),
  upload: (file, folder) => {
    const form = new window.FormData();
    form.append('file', file);
    if (folder) form.append('folder', folder);
    return api.post('/admin/media/upload', form);
  },
  addImages: (id, images) => api.post(`/admin/products/${id}/images`, { images }),
  deleteImage: (id, imageId) => api.delete(`/admin/products/${id}/images/${imageId}`),
  reorderImages: (id, imageIds) => api.patch(`/admin/products/${id}/images/reorder`, { imageIds }),
  createVariant: (id, body) => api.post(`/admin/products/${id}/variants`, body),
  updateVariant: (id, body) => api.patch(`/admin/variants/${id}`, body),
  deactivateVariant: (id) => api.delete(`/admin/variants/${id}`),
  setProductInstagram: (id, urls) => api.put(`/admin/products/${id}/instagram`, { urls }),
  setProductCategories: (id, categoryIds) =>
    api.put(`/admin/products/${id}/categories`, { categoryIds }),
  setProductCollections: (id, collectionIds) =>
    api.put(`/admin/products/${id}/collections`, { collectionIds }),
  categories: () => api.get('/admin/categories'),
  createCategory: (body) => api.post('/admin/categories', body),
  updateCategory: (id, body) => api.patch(`/admin/categories/${id}`, body),
  deleteCategory: (id) => api.delete(`/admin/categories/${id}`),
  collections: () => api.get('/admin/collections'),
  createCollection: (body) => api.post('/admin/collections', body),
  updateCollection: (id, body) => api.patch(`/admin/collections/${id}`, body),
  deleteCollection: (id) => api.delete(`/admin/collections/${id}`),
  inventory: (params) => api.get(`/admin/inventory${q(params)}`),
  adjustInventory: (body) => api.post('/admin/inventory/adjust', body),
  inventoryHistory: (variantId) => api.get(`/admin/inventory/${variantId}/history`),
  orders: (params) => api.get(`/admin/orders${q(params)}`),
  logs: (source) => api.get(`/admin/logs?source=${source}`),
  emails: (params) => api.get(`/admin/emails${q(params)}`),
  emailConfig: () => api.get('/admin/emails/config'),
  emailPreview: (id) => api.get(`/admin/emails/${id}`),
  retryEmail: (id) => api.post(`/admin/emails/${id}/retry`),
  sendTestEmail: (template) => api.post('/admin/emails/test', { template }),
  order: (id) => api.get(`/admin/orders/${id}`),
  transitionOrder: (id, body) => api.post(`/admin/orders/${id}/transition`, body),
  transitionAftercare: (orderId, requestId, body) =>
    api.post(`/admin/orders/${orderId}/aftercare/${requestId}/transition`, body),
  revealBank: (orderId, requestId) => api.post(`/admin/orders/${orderId}/aftercare/${requestId}/reveal`),
  aftercare: (params) => api.get(`/admin/aftercare${q(params)}`),
  aftercareSummary: () => api.get('/admin/aftercare/summary'),
  customers: (params) => api.get(`/admin/customers${q(params)}`),
  customer: (id) => api.get(`/admin/customers/${id}`),
  setCustomerStatus: (id, status) => api.post(`/admin/customers/${id}/status`, { status }),
  updateCustomer: (id, body) => api.patch(`/admin/customers/${id}`, body),
  transactions: (params) => api.get(`/admin/payments/transactions${q(params)}`),
  homepage: () => api.get('/admin/homepage'),
  patchHomepage: (key, body) => api.patch(`/admin/homepage/${key}`, body),
  publishHomepage: (key) => api.post(`/admin/homepage/${key}/publish`),
  discardHomepage: (key) => api.post(`/admin/homepage/${key}/discard`),
  navigation: () => api.get('/admin/navigation'),
  setNavigation: (items) => api.put('/admin/navigation', { items }),
  setHomepageInstagram: (links) => api.put('/admin/instagram/homepage', { links }),
  page: (slug) => api.get(`/admin/pages/${slug}`),
  upsertPage: (slug, body) => api.patch(`/admin/pages/${slug}`, body),
  settings: () => api.get('/admin/settings'),
  patchSettings: (body) => api.patch('/admin/settings', body),
  setupMfa: () => api.post('/admin/mfa/setup'),
  confirmMfa: (code) => api.post('/admin/mfa/confirm', { code }),
  disableMfa: (body) => api.post('/admin/mfa/disable', body),
  commerce: () => api.get('/admin/commerce'),
  createPayment: (body) => api.post('/admin/commerce/payments', body),
  updatePayment: (id, body) => api.patch(`/admin/commerce/payments/${id}`, body),
  deletePayment: (id) => api.delete(`/admin/commerce/payments/${id}`),
  createShipping: (body) => api.post('/admin/commerce/shipping', body),
  updateShipping: (id, body) => api.patch(`/admin/commerce/shipping/${id}`, body),
  deleteShipping: (id) => api.delete(`/admin/commerce/shipping/${id}`),
  engagementSummary: () => api.get('/admin/engagement/summary'),
  staff: () => api.get('/admin/engagement/staff'),
  queries: (params) => api.get(`/admin/queries${q(params)}`),
  query: (id) => api.get(`/admin/queries/${id}`),
  updateQuery: (id, body) => api.patch(`/admin/queries/${id}`, body),
  deleteQuery: (id) => api.delete(`/admin/queries/${id}`),
  celebrations: (params) => api.get(`/admin/celebrations${q(params)}`),
  setCelebrationAutomation: (body) => api.patch('/admin/celebrations/automation', body),
  runCelebrations: () => api.post('/admin/celebrations/run'),
  greet: (userId, kind) => api.post(`/admin/celebrations/${userId}/greet`, { kind }),
  offersAdmin: (params) => api.get(`/admin/offers${q(params)}`),
  saveOffer: (body) => api.post('/admin/offers', body),
  updateOffer: (id, body) => api.patch(`/admin/offers/${id}`, body),
  setOfferStatus: (id, status) => api.post(`/admin/offers/${id}/status`, { status }),
  deleteOffer: (id) => api.delete(`/admin/offers/${id}`),
  redemptions: (params) => api.get(`/admin/redemptions${q(params)}`),
};
