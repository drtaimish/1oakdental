// src/server/zoie.js
// Version: 1.0.0
// Changelog:
//   1.0.0 (2026-11-30) - Initial release. Sends a consultation request
//                        from 1oakdental.ca to Zoie CRM.
// Used by:    functions/api/consultation.js (the /api/consultation handler).
// Depends on: three environment values set in Cloudflare (never in this repository):
//             ZOIE_BACKEND_URL, ZOIE_FORM_ID, ZOIE_FORM_API_KEY (secret).
// Server side only. Never import this from a page or a file under public/.

const TIMEOUT_MS = 8000;
const SHORT = 255;
const LONG = 2000;
const LEAD_TITLE = 'Website Consultation Request';
const SITE = '1oakdental.ca';

function clean(value, max) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, max);
}

function cleanPhone(value) {
  const raw = clean(value, 40);
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) { return '+1' + digits; }
  if (digits.length === 11 && digits.charAt(0) === '1') { return '+' + digits; }
  return raw.charAt(0) === '+' ? '+' + digits : digits;
}

// Zoie rejects an empty utm_medium, so one is always worked out.
export function deriveMedium(source, medium, hasClickId) {
  if (medium) { return medium; }
  if (hasClickId) { return 'paid'; }
  if (source) { return 'referral'; }
  return 'direct';
}

// Builds the request body, or returns { skip: reason } when the lead must not be sent.
export function buildPayload(formId, fields, meta) {
  const f = fields || {};
  if (clean(f.company, SHORT)) { return { skip: 'spam_trap' }; }

  const firstname = clean(f.first_name, 80);
  const lastname = clean(f.last_name, 80);
  const phone = cleanPhone(f.phone);
  if (!firstname || !lastname || phone.replace(/\D/g, '').length < 10) {
    return { skip: 'missing_required' };
  }

  const existing = clean(f.existing_patient, 40);
  const source = clean(f.utm_source, SHORT);
  const gclid = clean(f.gclid, SHORT);
  const gbraid = clean(f.gbraid, SHORT);
  const wbraid = clean(f.wbraid, SHORT);
  const fbclid = clean(f.fbclid, SHORT);
  const hasClickId = Boolean(gclid || gbraid || wbraid || fbclid);

  return {
    payload: {
      formId: formId,
      lead_type: 'Form_lead',
      form_status: 'Form Sent',
      leadDetails: {
        title: LEAD_TITLE,
        firstname: firstname,
        lastname: lastname,
        phone: phone,
        email: clean(f.email, 160).toLowerCase(),
        existing_patient: existing === 'Select' ? '' : existing,
        treatment: clean(f.treatment, 80),
        preferred_time: clean(f.preferred_time, 80),
        financing: clean(f.financing, 20),
        referral_source: clean(f.referral_source, SHORT),
        message: clean(f.message, LONG),
        website: SITE,
        landing_page: clean(f.landing_page, SHORT),
        referrer: clean(f.referrer, SHORT),
        ip_address: clean(meta && meta.ip, 64),
        utm_source: source,
        utm_medium: deriveMedium(source, clean(f.utm_medium, SHORT), hasClickId),
        utm_campaign: clean(f.utm_campaign, SHORT),
        utm_term: clean(f.utm_term, SHORT),
        utm_content: clean(f.utm_content, SHORT),
        gclid: gclid,
        gbraid: gbraid,
        wbraid: wbraid,
        fbclid: fbclid,
      },
    },
  };
}

// fields: a plain object of the submitted form values (by field name).
// meta:   { ip: string } taken from the request on the server.
// Returns { ok: boolean, reason: string }. Never throws. Logs a short reason only:
// no names, phone numbers, emails or keys.
export async function sendLeadToZoie(env, fields, meta) {
  try {
    const base = clean(env && env.ZOIE_BACKEND_URL, SHORT).replace(/\/+$/, '');
    const formId = clean(env && env.ZOIE_FORM_ID, SHORT);
    const apiKey = clean(env && env.ZOIE_FORM_API_KEY, 500);
    if (!base || !formId || !apiKey) {
      console.error('[zoie] not sent: config_missing');
      return { ok: false, reason: 'config_missing' };
    }

    const built = buildPayload(formId, fields, meta);
    if (built.skip) { return { ok: false, reason: built.skip }; }

    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
    let response;
    try {
      response = await fetch(base + '/api/v1/public/submitForm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Form-Api-Key': apiKey,
        },
        body: JSON.stringify(built.payload),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      console.error('[zoie] rejected: http_' + response.status);
      return { ok: false, reason: 'http_' + response.status };
    }
    return { ok: true, reason: 'sent' };
  } catch (error) {
    const reason = error && error.name === 'AbortError' ? 'timeout' : 'network_error';
    console.error('[zoie] failed: ' + reason);
    return { ok: false, reason: reason };
  }
}
