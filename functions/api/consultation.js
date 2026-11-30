// Patient consultation requests. Webhook: FORM_WEBHOOK_URL.
// Each valid request is also sent to Zoie CRM (src/server/zoie.js) once the three ZOIE_* values are set in Cloudflare.
import { forward } from './_forward.js';
import { sendLeadToZoie } from '../../src/server/zoie.js';

export const onRequestPost = (context) => {
  const { request, env } = context;
  return forward({
    request,
    env,
    kind: 'consultation',
    webhookVar: 'FORM_WEBHOOK_URL',
    fields: ['first_name', 'last_name', 'phone', 'email', 'existing_patient', 'treatment', 'preferred_time', 'financing', 'referral_source', 'message'],
    required: ['first_name', 'phone'],
    // Runs after the form passed the spam trap and the required-field check. It never changes what the visitor sees:
    // the lead is sent in the background where the platform allows it, and sendLeadToZoie never throws.
    onValid: (form) => {
      if (!env.ZOIE_BACKEND_URL && !env.ZOIE_FORM_ID && !env.ZOIE_FORM_API_KEY) return; // Zoie not connected yet
      const sending = sendLeadToZoie(env, Object.fromEntries(form), { ip: request.headers.get('CF-Connecting-IP') || '' });
      if (typeof context.waitUntil === 'function') context.waitUntil(sending);
      else return sending;
    },
  });
};
