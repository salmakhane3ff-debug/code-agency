#!/usr/bin/env node
/**
 * scripts/landingCodFormQuality.test.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * Landing Page Builder — image quality, COD form language, sticky order button.
 *
 *   1. COD form language (src/lib/landingCodForm.js): ONLY the page's `codFormLanguage` ("ar" | "fr",
 *      default "ar") decides; exact AR / FR texts of the specification; RTL / LTR; builder-default
 *      wordings follow the language, custom wordings are kept.
 *   2. Wiring: the public form / sticky button read the page setting (never the market / site
 *      language); the shared form translates required-field messages, blocks double submission and
 *      sets the direction on the whole form; the Builder shows + saves the setting; the server
 *      validates it; schema + additive migration (default 'ar', CHECK ar / fr).
 *   3. Sticky order button: shown from the first screen on every page with an order path, hidden over
 *      the form, safe-area aware, scrolls to the form (never submits).
 *   4. Image quality: the Builder upload profile keeps web-sized originals byte-for-byte, resizes by
 *      width only (no enlargement, no palette, one encode, ICC kept) and the storefront path is unchanged;
 *      the hero image is no longer faded by an opacity.
 * Run: node scripts/landingCodFormQuality.test.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { readFileSync } from "node:fs";
import sharp from "sharp";
import {
  COD_FORM_LANGUAGES, DEFAULT_COD_FORM_LANGUAGE, codFormLanguageOf, codFormDir, codFormText,
  codFormBlockConfig, orderButtonLabel, isCodFormLanguage,
} from "../src/lib/landingCodForm.js";
import { LANDING_TEXT } from "../src/lib/landingI18n.js";
import { optimizeImageBuffer, optimizeLandingImage, LANDING_IMAGE } from "../src/lib/imageOptimize.js";

let pass = 0, fail = 0;
const ok = (n, c, info) => { if (c) { pass++; console.log("  PASS ", n); } else { fail++; console.log("  FAIL ", n, info !== undefined ? JSON.stringify(info) : ""); } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

// ── 1. Language module ──────────────────────────────────────────────────────────
console.log("\n1. COD form language (src/lib/landingCodForm.js)");
{
  ok("languages: ar + fr, default ar", JSON.stringify(COD_FORM_LANGUAGES) === '["ar","fr"]' && DEFAULT_COD_FORM_LANGUAGE === "ar");
  ok("the page setting decides", codFormLanguageOf({ codFormLanguage: "fr" }) === "fr" && codFormLanguageOf({ codFormLanguage: "ar" }) === "ar");
  ok("no / invalid setting → safe default ar (existing pages)", [undefined, null, {}, { codFormLanguage: "en" }, { codFormLanguage: "" }].every((p) => codFormLanguageOf(p) === "ar"));
  ok("NOTHING else is consulted (market / site / content cannot change it)",
    codFormLanguageOf({ codFormLanguage: "ar", lang: "fr", market: "FR", sections: [{ type: "text", config: { text: "Bonjour tout le monde" } }] }) === "ar"
    && codFormLanguageOf({ codFormLanguage: "fr", lang: "ar", sections: [{ type: "text", config: { text: "مرحبا بكم جميعا" } }] }) === "fr");
  ok("direction: ar → rtl, fr → ltr", codFormDir("ar") === "rtl" && codFormDir("fr") === "ltr");
  const ar = codFormText("ar"), fr = codFormText("fr");
  const spec = [["heading", "أكمل طلبك الآن", "Finalisez votre commande"], ["submit", "اطلب الآن", "Commander maintenant"],
    ["city", "المدينة", "Ville"], ["address", "العنوان التفصيلي", "Adresse complète"]];
  for (const [k, a, f] of spec) ok(`spec text "${k}": ${a} / ${f}`, ar[k] === a && fr[k] === f, [ar[k], fr[k]]);
  ok("spec labels (required marker kept): الاسم الكامل / Nom complet, رقم الهاتف / Numéro de téléphone",
    ar.name.startsWith("الاسم الكامل") && fr.name.startsWith("Nom complet") && ar.phone.startsWith("رقم الهاتف") && fr.phone.startsWith("Numéro de téléphone"));
  const keys = ["heading", "name", "phone", "city", "address", "submit", "sending", "error", "successTitle", "successSub", "requiredName", "requiredPhone"];
  ok("every form text exists in both languages (title, labels, required, error, loading, success)", keys.every((k) => ar[k] && fr[k] && ar[k] !== fr[k]));
  ok("Arabic texts are Arabic, French texts contain no Arabic", keys.every((k) => /[؀-ۿ]/.test(ar[k]) && !/[؀-ۿ]/.test(fr[k])));
  ok("new i18n keys in both dictionaries", ["offer_form_required_name", "offer_form_required_phone"].every((k) => LANDING_TEXT.ar[k] && LANDING_TEXT.fr[k]));
  ok("builder default button texts follow the language", orderButtonLabel("اطلب الآن", "fr") === "Commander maintenant" && orderButtonLabel("اطلب الآن بسعر مميز", "fr") === "Commander maintenant"
    && orderButtonLabel("Commander maintenant", "ar") === "اطلب الآن" && orderButtonLabel("", "fr") === "Commander maintenant" && orderButtonLabel(undefined, "ar") === "اطلب الآن");
  ok("a custom button wording is kept as written", orderButtonLabel("Je le veux !", "ar") === "Je le veux !" && orderButtonLabel("احجز الآن", "fr") === "احجز الآن");
  const c = codFormBlockConfig({ buttonText: "اطلب الآن", successMessage: "تم استلام طلبك بنجاح! 🎉 سنتصل بك قريباً", showAddress: false, productId: "p1" });
  ok("order-form block: builder defaults cleared (→ language texts), other options kept", !("buttonText" in c) && !("successMessage" in c) && c.showAddress === false && c.productId === "p1");
  const k = codFormBlockConfig({ buttonText: "Réservez !", successMessage: "Merci ❤" });
  ok("order-form block: custom wordings kept", k.buttonText === "Réservez !" && k.successMessage === "Merci ❤");
  ok("isCodFormLanguage", isCodFormLanguage("ar") && isCodFormLanguage("fr") && !isCodFormLanguage("en") && !isCodFormLanguage(undefined));
}

// ── 2. Wiring ───────────────────────────────────────────────────────────────────
console.log("\n2. Wiring (public page, shared form, builder, server, schema)");
{
  const offer = strip(read("src/app/offer/[slug]/OfferClient.jsx"));
  const lcf = offer.slice(offer.indexOf("function LandingCodForm"), offer.indexOf("function imgSrc"));
  ok("public form texts / direction / lang come from the page setting", /codFormText\(formLang\)/.test(lcf) && /dir=\{codFormDir\(formLang\)\}/.test(lcf) && /lang=\{formLang\}/.test(lcf));
  ok("public form never reads the market / site language", !/useLandingT|useMarketLocale|useLanguage|store_lang|navigator\.language/.test(lcf));
  ok("page language = codFormLanguageOf(landingPage) and is passed to the form + sticky", /const formLang\s*= codFormLanguageOf\(landingPage\)/.test(offer) && /formLang=\{formLang\}/.test(offer)
    && /dir=\{codFormDir\(formLang\)\}\s*lang=\{formLang\}/.test(offer));
  ok("order form rendered once per block, inside the scroll target", /<div id="lp-order-form" className="scroll-mt-3"><LandingCodForm cfg=\{cfg\} product=\{product\} landingPage=\{landingPage\} focusSignal=\{ctaFocus\} formLang=\{formLang\} \/><\/div>/.test(offer));

  const form = strip(read("src/components/Product/InlineCodForm.jsx"));
  ok("form: browser bubbles replaced by translated required messages (noValidate + requiredName / requiredPhone)", /noValidate/.test(form) && /\{tx\.requiredName\}/.test(form) && /\{tx\.requiredPhone\}/.test(form) && /role="alert"/.test(form));
  ok("form: direction + lang on the WHOLE form (heading, fields, button) and on the confirmation", (form.match(/dir=\{dir\} lang=\{lang\}/g) || []).length === 2 && /<form onSubmit=\{submit\} className="space-y-3" dir=\{dir\} noValidate>/.test(form));
  ok("form: one order per submission (in-flight guard, kept after success)", /if \(inFlight\.current\) return;/.test(form) && /inFlight\.current = true;/.test(form) && (form.match(/inFlight\.current = false;/g) || []).length === 2);
  ok("form: every field carries the form direction inline (beats the site-wide [dir=rtl] input rule)",
    /const fieldStyle = \{ direction: dir, textAlign: "start" \};/.test(form) && (form.match(/style=\{fieldStyle\}/g) || []).length === 3 && /style=\{phoneStyle\}/.test(form)
    && /direction: phoneDir === "auto" \? \(form\.phone \? "ltr" : dir\) : \(phoneDir \|\| dir\)/.test(form));
  ok("form: product page defaults unchanged (Arabic, RTL, same submit fallback)", /dir = "rtl"/.test(form) && /submit: "اطلب الآن"/.test(form) && /cfg\.buttonText \|\| tx\.submit/.test(form));
  ok("form: order pipeline untouched (buildCodOrderPayload → /api/order, Purchase, affiliate record)", /buildCodOrderPayload\(\{/.test(form) && /fetch\("\/api\/order"/.test(form) && /trackPurchase\(\{/.test(form) && /\/api\/affiliate\/record-order/.test(form));

  const b = read("src/app/admin/landing-pages/[id]/builder/page.jsx");
  ok("builder: COD Form Language picker (العربية / Français) in the top bar AND in the Order Form settings", /\["ar", "العربية"\], \["fr", "Français"\]/.test(b)
    && /<CodFormLanguagePicker value=\{codFormLanguage\} onChange=\{setCodFormLanguage\} compact \/>/.test(b) && /<CodFormLanguagePicker value=\{codFormLanguage\} onChange=\{onCodFormLanguage\} showLabel=\{false\} \/>/.test(b));
  ok("builder: loaded from the page, saved with the page", /setCodFormLanguage\(lp\.codFormLanguage === "fr" \? "fr" : "ar"\)/.test(b) && /JSON\.stringify\(\{ _id: id, sections: blocks, templateType, codFormLanguage \}\)/.test(b));
  ok("builder: changing the language touches no block content (separate page state)", !/setBlocks\([^)]*codFormLanguage/.test(b));
  ok("builder: image uploads use the landing quality profile", /fd\.append\("profile", "landing"\)/.test(b));

  const ctl = read("src/lib/controllers/landingPageController.js");
  ok("server: codFormLanguage limited to ar / fr (400 otherwise)", /'codFormLanguage' in rest && !isCodFormLanguage\(rest\.codFormLanguage\)/.test(ctl) && /return badRequest\('codFormLanguage must be "ar" or "fr"'\)/.test(ctl));
  const schema = read("prisma/schema.prisma");
  ok("schema: LandingPage.codFormLanguage String @default(\"ar\")", /model LandingPage \{[\s\S]*?codFormLanguage String\s+@default\("ar"\)[\s\S]*?\n\}/.test(schema));
  const mig = read("prisma/migrations/20261203_landing_cod_form_language/migration.sql");
  const sql = mig.replace(/--.*$/gm, "");
  ok("migration: one additive column, NOT NULL DEFAULT 'ar', re-runnable", /ALTER TABLE "landing_pages" ADD COLUMN IF NOT EXISTS "codFormLanguage" TEXT NOT NULL DEFAULT 'ar';/.test(sql));
  ok("migration: CHECK ar / fr, idempotent", /CHECK \("codFormLanguage" IN \('ar', 'fr'\)\)/.test(sql) && /EXCEPTION WHEN duplicate_object THEN NULL;/.test(sql));
  ok("migration: nothing else (no DROP / UPDATE / DELETE / other table)", !/\b(DROP|UPDATE|DELETE|TRUNCATE|CREATE TABLE)\b/i.test(sql) && (sql.match(/ALTER TABLE "(\w+)"/g) || []).every((m) => m.includes("landing_pages")));
}

// ── 3. Sticky order button ─────────────────────────────────────────────────────
console.log("\n3. Sticky order button");
{
  const offer = strip(read("src/app/offer/[slug]/OfferClient.jsx"));
  const sticky = strip(read("src/components/Product/StickyCTA.jsx"));
  ok("shown on every page with an order path (form, CTA block or product) — not only with a CTA block", /const showSticky = !!\(hasOrderForm \|\| ctaBlock \|\| product\);/.test(offer) && /\{showSticky && \(/.test(offer));
  ok("visible from the first screen (alwaysVisible), whatever the page / image length", /<StickyCTA[\s\S]*?alwaysVisible[\s\S]*?\/>/.test(offer) && /const show = \(alwaysVisible \|\| visible\) && !formInView;/.test(sticky));
  ok("hidden while the COD form is on screen (never covers the form / its button)", /hideWhenInViewId=\{hasOrderForm \? "lp-order-form" : undefined\}/.test(offer) && /IntersectionObserver/.test(sticky));
  ok("safe-area inset respected", /env\(safe-area-inset-bottom, 0px\)/.test(sticky));
  ok("mobile only (desktop layout unchanged)", /md:hidden fixed bottom-0/.test(sticky));
  ok("button label in the page's COD form language; CTA block colours / heading reused", /buttonText: orderButtonLabel\(ctaBlock\?\.config\?\.buttonText, formLang\)/.test(offer) && /\.\.\.\(ctaBlock\?\.config \|\| \{\}\)/.test(offer));
  ok("click: with a form → smooth scroll + focus (no submit); else the CTA / Buy Now flow", /const handleStickyCTA = \(\) => \(hasOrderForm \? scrollToOrderForm\(\) : handleCta\(ctaBlock\?\.config\?\.buttonUrl\)\);/.test(offer)
    && /scrollIntoView\(\{ behavior: reduce \? "auto" : "smooth", block: "start" \}\)/.test(offer) && !/submit\(|requestSubmit|\/api\/order/.test(sticky));
  ok("off-screen bar is not focusable / announced", /aria-hidden=\{show \? undefined : true\}/.test(sticky) && /tabIndex=\{show \? undefined : -1\}/.test(sticky));
  ok("page keeps its bottom padding so the last content clears the bar", /<div className="min-h-screen bg-gray-50 pb-28"/.test(offer));
}

// ── 4. Image quality ────────────────────────────────────────────────────────────
console.log("\n4. Image quality (Builder upload profile)");
{
  const offer = strip(read("src/app/offer/[slug]/OfferClient.jsx"));
  ok("hero image no longer faded by opacity (gradient overlay kept)", !/style=\{\{ opacity: 1 - \(cfg\.overlayOpacity/.test(offer) && /linear-gradient\(to top, rgba\(0,0,0,\$\{cfg\.overlayOpacity \?\? 0\.55\}\)/.test(offer));
  ok("no CSS filter / blur on landing images", !/filter:\s*blur|blur-\w+|grayscale|brightness-/.test(offer.slice(offer.indexOf("function BlockRenderer"), offer.indexOf("function FAQBlock"))));
  const route = read("src/app/api/image/route.js");
  ok("upload route: profile 'landing' only on request; others unchanged", /formData\.get\('profile'\) === 'landing' \? 'landing' : 'default'/.test(route));

  const jpg = (w, h) => sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 60, b: 40 } } }).composite([{ input: Buffer.from(`<svg width="${w}" height="${h}"><text x="20" y="60" font-size="48" fill="#fff">Offre عرض</text><rect x="20" y="90" width="${w - 40}" height="${Math.max(10, h - 120)}" fill="#1a6"/></svg>`) }]).jpeg({ quality: 95 }).toBuffer();
  const tall = await jpg(1080, 6000);
  let out = await optimizeLandingImage(tall, "tall.jpg");
  ok("tall 1080×6000 JPEG (web-sized, no watermark) → the original, byte-for-byte", out.equals(tall));
  const old = await sharp(await optimizeImageBuffer(tall, "tall.jpg")).metadata();
  ok("(root cause) the storefront clamp shrinks it to 288×1600 — still used for non-Builder uploads", old.width === 288 && old.height === 1600, old);
  const wide = await jpg(3000, 2000);
  const wm = await sharp(await optimizeLandingImage(wide, "wide.jpg")).metadata();
  ok(`wide 3000×2000 → width ${LANDING_IMAGE.maxWidth}, height by ratio (width-only, aspect kept)`, wm.width === 1600 && wm.height === 1067, wm);
  const small = await jpg(500, 300);
  ok("small image never enlarged (kept as is)", (await optimizeLandingImage(small, "s.jpg")).equals(small));
  const png = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#3366cc" } }).png().toBuffer();
  const pm = await sharp(await optimizeLandingImage(png, "p.png")).metadata();
  ok("PNG resized losslessly, NOT palette-quantized", pm.format === "png" && pm.width === 1600 && !pm.paletteBitDepth && pm.channels >= 3, pm);
  const jm = await sharp(await optimizeLandingImage(wide, "wide.jpg")).metadata();
  ok("JPEG: full chroma (4:4:4) for crisp text", jm.chromaSubsampling === "4:4:4", jm.chromaSubsampling);
  let overlayCalls = 0;
  const overlay = async (b) => { overlayCalls++; const m = await sharp(b).metadata(); return sharp(b).composite([{ input: Buffer.from(`<svg width="${m.width}" height="${m.height}"><text x="10" y="40" font-size="30" fill="#fff">WM</text></svg>`) }]).png().toBuffer(); };
  out = await optimizeLandingImage(tall, "tall.jpg", { overlay });
  const om = await sharp(out).metadata();
  ok("watermark: applied once on a lossless intermediate, full size kept, single JPEG encode", overlayCalls === 1 && om.width === 1080 && om.height === 6000 && om.format === "jpeg" && !out.equals(tall));
  const gif = Buffer.from("47494638396101000100800000000000ffffff21f90401000000002c00000000010001000002024401003b", "hex");
  ok("GIF untouched (animation-safe, previous behaviour)", (await optimizeLandingImage(gif, "a.gif")).equals(gif));
  ok("never throws on a broken file (previous pipeline result)", Buffer.isBuffer(await optimizeLandingImage(Buffer.from("not an image"), "x.jpg")));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
