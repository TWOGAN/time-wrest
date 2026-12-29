import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { run } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { nowIso } from '@/lib/utils';
import { enforceRateLimit } from '@/lib/rate-limit';

const schema = z.object({
  necessary: z.literal(true),
  analytics: z.boolean(),
  marketing: z.boolean(),
  visitorId: z.string().max(80).optional(),
});

/** Журнал согласий на cookie (выбор категорий). */
export const POST = route(async (req) => {
  const ip = getIp(req);
  enforceRateLimit(`consent:${ip}`, 60, 10 * 60 * 1000);
  const body = await parseBody(req, schema);
  const user = await getSessionUser();
  run(
    'INSERT INTO consent_log (user_id, visitor_id, necessary, analytics, marketing, ip, user_agent, created_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?)',
    user?.id ?? null, body.visitorId ?? null, body.analytics ? 1 : 0, body.marketing ? 1 : 0, ip,
    (req.headers.get('user-agent') ?? '').slice(0, 300), nowIso(),
  );
  return ok({ saved: true });
});
