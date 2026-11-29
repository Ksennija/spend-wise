import { Router } from 'express';
import { isValidMonth } from '../domain/comparison/compareMonths.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { InvalidCurrencyError } from '../services/currencyConversionService.js';
import { getMonthlyTransactions } from '../services/transactionsService.js';

const CURRENCY_PATTERN = /^[A-Za-z]{3}$/;

export function transactionsRoutes(): Router {
  const router = Router();

  router.get('/api/transactions', requireAuth, async (req, res) => {
    const month = req.query.month;
    if (month !== undefined && (typeof month !== 'string' || !isValidMonth(month))) {
      res.status(400).json({ code: 'invalid-month', message: 'Month must look like 2026-08' });
      return;
    }

    const currency = req.query.currency;
    if (currency !== undefined && (typeof currency !== 'string' || !CURRENCY_PATTERN.test(currency))) {
      res.status(400).json({ code: 'invalid-currency', message: 'Currency must be a three-letter code' });
      return;
    }

    try {
      const result = await getMonthlyTransactions(req.session.userId!, month, currency);
      res.status(200).json({ code: 'transactions', ...result });
    } catch (error) {
      if (error instanceof InvalidCurrencyError) {
        res.status(400).json({ code: 'invalid-currency', message: error.message });
        return;
      }
      // A rate outage is not an error here: the list is returned without converted amounts.
      console.error('Listing transactions failed', error);
      res.status(500).json({ code: 'server-error', message: 'Something went wrong' });
    }
  });

  return router;
}
