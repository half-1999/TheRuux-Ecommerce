import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/errors.js';
import { validate } from '../middleware/validate.js';
import * as engagement from '../services/engagement.service.js';

const router = Router();

const offerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  code: z.string().trim().min(3).max(24),
  discountType: z.enum(['percent', 'fixed', 'free_shipping']),
  value: z.coerce.number().min(0).max(100000).optional(),
  minOrder: z.coerce.number().min(0).max(10000000).optional(),
  maxDiscount: z.coerce.number().min(0).max(10000000).optional(),
  startsAt: z.string().optional().nullable(),
  endsAt: z.string().optional().nullable(),
  usageLimit: z.coerce.number().int().min(0).max(1000000).optional(),
  perCustomerLimit: z.coerce.number().int().min(0).max(100).optional(),
  productIds: z.array(z.string()).max(100).optional(),
  categoryIds: z.array(z.string()).max(50).optional(),
  audience: z.enum(['all', 'birthday', 'anniversary', 'first_order', 'returning']).optional(),
  campaign: z.enum(['custom', 'birthday', 'anniversary', 'first_order', 'returning', 'festival', 'seasonal']).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

router.get('/engagement/summary', asyncHandler(async (_req, res) => res.json(await engagement.engagementHome())));
router.get('/engagement/staff', asyncHandler(async (_req, res) => res.json(await engagement.listStaff())));

router.get('/queries', asyncHandler(async (req, res) => res.json(await engagement.listQueries(req.query))));
router.get('/queries/:id', asyncHandler(async (req, res) => res.json(await engagement.getQuery(req.params.id))));
router.patch(
  '/queries/:id',
  validate(
    z.object({
      status: z.enum(['new', 'in_progress', 'waiting', 'resolved', 'closed']).optional(),
      assignedTo: z.string().optional(),
      note: z.string().trim().max(5000).optional(),
      reply: z.string().trim().max(5000).optional(),
    }),
  ),
  asyncHandler(async (req, res) => res.json(await engagement.updateQuery(req.params.id, req.body, req.user))),
);
router.delete('/queries/:id', asyncHandler(async (req, res) => res.json(await engagement.deleteQuery(req.params.id, req.user))));

router.get('/celebrations', asyncHandler(async (req, res) => res.json(await engagement.listCelebrations(req.query))));
router.patch(
  '/celebrations/automation',
  validate(z.object({ birthdayEmails: z.boolean(), anniversaryEmails: z.boolean() })),
  asyncHandler(async (req, res) => res.json(await engagement.setCelebrationAutomation(req.body, req.user))),
);
router.post('/celebrations/run', asyncHandler(async (_req, res) => res.json(await engagement.runDueCelebrations())));
router.post(
  '/celebrations/:userId/greet',
  validate(z.object({ kind: z.enum(['birthday', 'anniversary']) })),
  asyncHandler(async (req, res) => res.json(await engagement.greetCustomer(req.params.userId, req.body.kind, req.user))),
);

router.get('/offers', asyncHandler(async (req, res) => res.json(await engagement.listOffers(req.query))));
router.post('/offers', validate(offerSchema), asyncHandler(async (req, res) => res.status(201).json(await engagement.saveOffer(req.body, req.user))));
router.patch('/offers/:id', validate(offerSchema.partial()), asyncHandler(async (req, res) => res.json(await engagement.saveOffer(req.body, req.user, req.params.id))));
router.post(
  '/offers/:id/status',
  validate(z.object({ status: z.enum(['active', 'inactive']) })),
  asyncHandler(async (req, res) => res.json(await engagement.setOfferStatus(req.params.id, req.body.status, req.user))),
);
router.delete('/offers/:id', asyncHandler(async (req, res) => res.json(await engagement.deleteOffer(req.params.id, req.user))));

router.get('/redemptions', asyncHandler(async (req, res) => res.json(await engagement.listRedemptions(req.query))));

export default router;
