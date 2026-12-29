import { route, ok, getIp } from '@/lib/api';
import { createCaptcha } from '@/lib/captcha';
import { enforceRateLimit } from '@/lib/rate-limit';

export const GET = route(async (req) => {
  enforceRateLimit(`captcha:${getIp(req)}`, 60, 10 * 60 * 1000);
  const challenge = createCaptcha();
  return ok({ ...challenge });
});
