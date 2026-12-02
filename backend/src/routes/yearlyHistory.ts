import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { InvalidCurrencyError, RateServiceError } from '../services/currencyConversionService.js';
import { getYearlyHistory } from '../services/yearlyHistoryService.js';

const YEAR_PATTERN = /^\d{4}$/;
const CURRENCY_PATTERN = /^[A-Za-z]{3}$/;

export function yearlyHistoryRoutes(): Router {
  const router = Router();

  router.get('/api/yearly-history', requireAuth, async (req, res) => {
    const year = req.query.year;
    if (year !== undefined && (typeof year !== 'string' || !YEAR_PATTERN.test(year))) {
      res.status(400).json({ code: 'invalid-year', message: 'Year must have four digits, like 2026' });
      return;
    }

    const currency = req.query.currency;
    if (currency !== undefined && (typeof currency !== 'string' || !CURRENCY_PATTERN.test(currency))) {
      res.status(400).json({ code: 'invalid-currency', message: 'Currency must be a three-letter code' });
      return;
    }

    try {
      const result = await getYearlyHistory(
        req.session.userId!,
        year === undefined ? undefined : Number(year),
        currency,
      );
      res.status(200).json({ code: 'yearly-history', ...result });
    } catch (error) {
      if (error instanceof InvalidCurrencyError) {
        res.status(400).json({ code: 'invalid-currency', message: error.message });
        return;
      }
      if (error instanceof RateServiceError) {
        console.error('Exchange rates unavailable', error);
        res.status(502).json({ code: 'rates-unavailable', message: 'Exchange rates are currently unavailable' });
        return;
      }
      console.error('Yearly history failed', error);
      res.status(500).json({ code: 'server-error', message: 'Something went wrong' });
    }
  });

  return router;
}
