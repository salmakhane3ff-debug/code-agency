/**
 * src/lib/landingCodForm.js
 * ─────────────────────────────────────────────────────────────────────────────
 * The language of a landing page's COD form (and of its sticky order button).
 *
 * SOURCE OF TRUTH: the page's own `codFormLanguage` ("ar" | "fr"), chosen in the Landing Page Builder
 * and stored on landing_pages (migration 20261203_landing_cod_form_language, default "ar").
 * It is NEVER taken from the website language, the visitor's market / store_lang, the browser or
 * the page's text: those can say anything, the form always follows the Builder setting.
 *
 * Every visible text of the form comes from LANDING_TEXT[<that language>] (title, labels,
 * placeholders, required-field messages, errors, loading, success, submit), and the direction is
 * fixed by the language (ar → rtl, fr → ltr). Pure: no React, no Next.js — server, browser, tests.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { LANDING_TEXT } from './landingI18n.js';

export const COD_FORM_LANGUAGES = Object.freeze(['ar', 'fr']);
/** Safe default for pages that never chose (= the column default). */
export const DEFAULT_COD_FORM_LANGUAGE = 'ar';

export const isCodFormLanguage = (v) => COD_FORM_LANGUAGES.includes(v);

/** The page's COD form language: its saved setting, else the safe default. Nothing else is consulted. */
export function codFormLanguageOf(landingPage) {
  const v = landingPage?.codFormLanguage;
  return isCodFormLanguage(v) ? v : DEFAULT_COD_FORM_LANGUAGE;
}

/** Direction of the form for a language. */
export const codFormDir = (lang) => (lang === 'fr' ? 'ltr' : 'rtl');

/** Every text the shared COD form (InlineCodForm) shows, in `lang`. */
export function codFormText(lang) {
  const t = LANDING_TEXT[isCodFormLanguage(lang) ? lang : DEFAULT_COD_FORM_LANGUAGE];
  return {
    heading: t.offer_form_heading,
    name: t.offer_form_name,
    phone: t.offer_form_phone,
    city: t.offer_form_city,
    address: t.offer_form_address,
    submit: t.offer_order_now,
    sending: t.offer_form_sending,
    error: t.offer_form_error,
    successTitle: t.offer_form_success_title,
    successSub: t.offer_form_success_sub,
    requiredName: t.offer_form_required_name,
    requiredPhone: t.offer_form_required_phone,
  };
}

// Texts the Builder pre-fills into new blocks (order form / CTA), in any language. A block still holding
// one of them never chose a wording: it shows the selected language's own label instead. A text the admin
// actually typed is kept as written (it is page content, not form chrome).
const BUILDER_DEFAULT_BUTTON_TEXTS = new Set([
  'اطلب الآن', 'اطلب الآن بسعر مميز', 'Commander maintenant',
]);
const BUILDER_DEFAULT_SUCCESS_TEXTS = new Set([
  'تم استلام طلبك بنجاح! 🎉 سنتصل بك قريباً',
]);
const clean = (v) => (typeof v === 'string' ? v.trim() : '');

/** Order-button label: the admin's own wording, else the selected language's "Order now". */
export function orderButtonLabel(text, lang) {
  const v = clean(text);
  return v && !BUILDER_DEFAULT_BUTTON_TEXTS.has(v) ? v : codFormText(lang).submit;
}

/**
 * The order-form block config as the form must see it: builder default wordings are cleared
 * so the form falls back to the language's texts; custom wordings and every other option are kept.
 */
export function codFormBlockConfig(cfg = {}) {
  const out = { ...(cfg || {}) };
  if (!clean(out.buttonText) || BUILDER_DEFAULT_BUTTON_TEXTS.has(clean(out.buttonText))) delete out.buttonText;
  if (!clean(out.successMessage) || BUILDER_DEFAULT_SUCCESS_TEXTS.has(clean(out.successMessage))) delete out.successMessage;
  return out;
}
