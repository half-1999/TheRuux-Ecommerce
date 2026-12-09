import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import { optionalAuth } from '../middleware/auth.js';
import { resolveGuest } from '../middleware/guest.js';
import { validate } from '../middleware/validate.js';
import { addressSchema, checkoutCreateSchema } from '../validators/commerce.js';
import { previewCheckout, createCheckout, checkoutOffers } from '../services/checkout.service.js';
import { getEnabledCommerce } from '../services/commerce-config.service.js';
import { z } from 'zod';

const router = Router();

router.use(optionalAuth, resolveGuest);

router.get(
  '/options',
  asyncHandler(async (_req, res) => {
    res.json(await getEnabledCommerce());
  }),
);

router.get(
  '/offers',
  asyncHandler(async (req, res) => {
    res.json(
      await checkoutOffers({
        userId: req.user?._id,
        guestToken: req.guestToken,
        shippingMethodId: req.query.shippingMethodId,
        buyNow: req.query.variantId
          ? { productId: req.query.productId, variantId: req.query.variantId, quantity: req.query.quantity }
          : undefined,
      }),
    );
  }),
);

router.post(
  '/preview',
  validate(
    z.object({
      addressId: z.string().optional(),
      shippingAddress: addressSchema.optional(),
      shippingMethodId: z.string().optional(),
      couponCode: z.string().trim().max(24).optional(),
      paymentMethod: z.string().trim().max(40).optional(),
      buyNow: z
        .object({
          productId: z.string(),
          variantId: z.string(),
          quantity: z.coerce.number().int().min(1).default(1),
        })
        .optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    res.json(
      await previewCheckout({
        userId: req.user?._id,
        guestToken: req.guestToken,
        ...req.body,
      }),
    );
  }),
);

router.post(
  '/create',
  validate(checkoutCreateSchema),
  asyncHandler(async (req, res) => {
    const result = await createCheckout({
      userId: req.user?._id,
      guestToken: req.guestToken,
      returnOrigin: req.get('origin') || req.get('referer'),
      ...req.body,
    });
    res.status(201).json(result);
  }),
);

export default router;
