import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { addressSchema } from '../validators/commerce.js';
import { aftercareUpload } from '../services/media.service.js';
import {
  quoteAftercare,
  exchangeOptions,
  createAftercareRequest,
  startExchangePayment,
  confirmExchangePayment,
} from '../services/aftercare.service.js';
import {
  getMe,
  updateMe,
  changePassword,
  listAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  listMyOrders,
  getMyOrder,
  cancelMyOrder,
  requestAftercare,
} from '../services/me.service.js';

export const meRouter = Router();
meRouter.use(requireAuth);

meRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ user: await getMe(req.user._id) });
  }),
);

meRouter.patch(
  '/',
  validate(
    z.object({
      name: z.string().trim().min(1).max(120).optional(),
      phone: z.string().trim().max(32).optional(),
      gender: z.enum(['male', 'female', 'undisclosed']).optional(),
      dateOfBirth: z
        .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(''), z.null()])
        .optional(),
      weddingAnniversary: z
        .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(''), z.null()])
        .optional(),
      marketingConsent: z.boolean().optional(),
      username: z
        .union([z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9._]+$/), z.literal(''), z.null()])
        .optional(),
      jobTitle: z.string().trim().max(80).optional(),
      department: z.string().trim().max(80).optional(),
      company: z.string().trim().max(120).optional(),
      employeeId: z.string().trim().max(40).optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    res.json({ user: await updateMe(req.user._id, req.body) });
  }),
);

meRouter.post(
  '/password',
  validate(
    z.object({
      currentPassword: z.string().min(1).max(128),
      newPassword: z.string().min(8).max(128),
    }),
  ),
  asyncHandler(async (req, res) => {
    res.json(await changePassword(req.user._id, req.body));
  }),
);

meRouter.get(
  '/addresses',
  asyncHandler(async (req, res) => {
    res.json(await listAddresses(req.user._id));
  }),
);

meRouter.post(
  '/addresses',
  validate(addressSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(await createAddress(req.user._id, req.body));
  }),
);

meRouter.patch(
  '/addresses/:id',
  validate(addressSchema.partial()),
  asyncHandler(async (req, res) => {
    res.json(await updateAddress(req.user._id, req.params.id, req.body));
  }),
);

meRouter.delete(
  '/addresses/:id',
  asyncHandler(async (req, res) => {
    res.json(await deleteAddress(req.user._id, req.params.id));
  }),
);

meRouter.post(
  '/addresses/:id/default',
  asyncHandler(async (req, res) => {
    res.json(await setDefaultAddress(req.user._id, req.params.id));
  }),
);

export const ordersRouter = Router();
ordersRouter.use(requireAuth);

ordersRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await listMyOrders(req.user._id));
  }),
);

ordersRouter.get(
  '/:orderNumber',
  asyncHandler(async (req, res) => {
    res.json(await getMyOrder(req.user._id, req.params.orderNumber));
  }),
);

ordersRouter.post(
  '/:orderNumber/cancel',
  asyncHandler(async (req, res) => {
    res.json(await cancelMyOrder(req.user._id, req.params.orderNumber));
  }),
);

ordersRouter.post(
  '/:orderNumber/items/:itemId/quote',
  asyncHandler(async (req, res) => {
    res.json(await quoteAftercare(req.user._id, req.params.orderNumber, req.params.itemId, req.body || {}));
  }),
);

ordersRouter.get(
  '/:orderNumber/items/:itemId/exchange-options',
  asyncHandler(async (req, res) => {
    res.json(
      await exchangeOptions(req.user._id, req.params.orderNumber, req.params.itemId, {
        mode: req.query.mode,
        q: req.query.q,
      }),
    );
  }),
);

ordersRouter.post(
  '/:orderNumber/items/:itemId/aftercare',
  aftercareUpload.array('images', 6),
  asyncHandler(async (req, res) => {
    const result = await createAftercareRequest(
      req.user._id,
      req.params.orderNumber,
      req.params.itemId,
      req.body || {},
      req.files,
      req.get('Idempotency-Key'),
    );
    res.status(result.reused ? 200 : 201).json(await getMyOrder(req.user._id, req.params.orderNumber));
  }),
);

ordersRouter.post(
  '/:orderNumber/aftercare/:requestId/pay',
  asyncHandler(async (req, res) => {
    res.json(await startExchangePayment(req.user._id, req.params.orderNumber, req.params.requestId));
  }),
);

ordersRouter.post(
  '/:orderNumber/exchange-payment/confirm',
  validate(z.object({ cashfreeOrderId: z.string().trim().min(4).max(50) })),
  asyncHandler(async (req, res) => {
    await confirmExchangePayment(req.user._id, req.params.orderNumber, req.body.cashfreeOrderId);
    res.json(await getMyOrder(req.user._id, req.params.orderNumber));
  }),
);

ordersRouter.post(
  '/:orderNumber/aftercare',
  validate(
    z.object({
      type: z.enum(['return', 'exchange']),
      reason: z.string().trim().min(8).max(500),
    }),
  ),
  asyncHandler(async (req, res) => {
    res.json(await requestAftercare(req.user._id, req.params.orderNumber, req.body));
  }),
);
