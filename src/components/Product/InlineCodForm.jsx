"use client";

/**
 * src/components/Product/InlineCodForm.jsx
 * ─────────────────────────────────────────────────────────────────────────────
 * The inline COD order form — the SAME UX used by landing pages, now shared so
 * the product page can embed it too (no duplicated form / order logic). It posts
 * to the existing /api/order pipeline via the pure buildCodOrderPayload, and
 * fires the existing affiliate-recording call. Optional props let the product
 * page pass the selected quantity / variants / price and mark orderSource.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { useState, useRef, useEffect } from "react";
import { Zap } from "lucide-react";
import { resolveClickId } from "@/lib/tracking/clickId";
import { buildCodOrderPayload, validateCodForm } from "@/lib/codOrder";
import { trackPurchase } from "@/lib/meta/purchase";
import { fieldDir } from "@/lib/marketLocale";

// The form's built-in texts (Arabic — the original wording). A caller may override any of them.
const DEFAULT_TEXT = Object.freeze({
  successTitle: "تم استلام طلبك بنجاح!",
  successSub: "سنتصل بك قريباً لتأكيد الطلب.",
  heading: "أكمل طلبك الآن",
  name: "الاسم الكامل *",
  phone: "رقم الهاتف *",
  city: "المدينة",
  address: "العنوان التفصيلي",
  error: "حدث خطأ، يرجى المحاولة مرة أخرى.",
  sending: "جارٍ الإرسال…",
  submit: "اطلب الآن",
  requiredName: "يرجى إدخال الاسم الكامل.",
  requiredPhone: "يرجى إدخال رقم الهاتف.",
});

function imgSrc(v) {
  if (!v) return "";
  if (typeof v === "string") return v;
  return v.url || v.src || "";
}

export default function InlineCodForm({
  product,
  cfg = {},
  landingPage = null,
  quantity = 1,
  variant = null,
  price = null,
  orderSource = "landing",
  // Bump this counter (from the product page's Buy Now) to focus the first field
  // and play a subtle highlight so the customer immediately notices the form.
  focusSignal = 0,
  // Optional texts / direction / language. The /offer landing page passes the page's own COD form
  // language (Builder setting: Arabic RTL or French LTR — never the site / browser language). Without
  // them the form renders as before (Arabic, RTL), so the product page is unchanged.
  text = null,
  dir = "rtl",
  lang = undefined,
  phoneDir = undefined,
}) {
  const tx = { ...DEFAULT_TEXT, ...(text || {}) };
  const [form,   setForm]   = useState({ name: "", phone: "", city: "", address: "" });
  const [status, setStatus] = useState("idle"); // idle | submitting | success | error
  // Required-field messages in the form's own language (the browser's native bubbles would use the
  // BROWSER language): { name?: true, phone?: true }.
  const [missing, setMissing] = useState({});
  const setF = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (missing[k] && String(v).trim()) setMissing((m) => ({ ...m, [k]: false }));
  };
  const nameRef = useRef(null);
  const phoneRef = useRef(null);
  const cardRef = useRef(null);
  // One order per submission: a second tap / Enter while a request is in flight (or after success) is ignored.
  const inFlight = useRef(false);
  // Field direction set INLINE: the site-wide `[dir="rtl"] input { direction: rtl }` rule (globals.css) matches any
  // input under an RTL <html>, so without this a French (LTR) form on the Arabic site had right-to-left inputs.
  // The product page (dir "rtl", no phoneDir) resolves to exactly what that rule already applied.
  const fieldStyle = { direction: dir, textAlign: "start" };
  const phoneStyle = { direction: phoneDir === "auto" ? (form.phone ? "ltr" : dir) : (phoneDir || dir), textAlign: "start" };

  useEffect(() => {
    if (!focusSignal) return; // landing usage never signals → no focus/animation
    nameRef.current?.focus({ preventScroll: true });
    const card = cardRef.current;
    if (card) {
      // Restart the CSS animation without remounting (which would reset inputs).
      card.style.animation = "none";
      void card.offsetWidth; // force reflow
      card.style.animation = "codAttn 1.3s ease-out";
    }
  }, [focusSignal]);

  const submit = async (e) => {
    e.preventDefault();
    if (inFlight.current) return;
    const check = validateCodForm(form);
    if (!check.valid) {
      setMissing(Object.fromEntries(check.errors.map((k) => [k, true])));
      (check.errors.includes("name") ? nameRef : phoneRef).current?.focus();
      return;
    }
    setMissing({});
    inFlight.current = true;
    setStatus("submitting");
    try {
      const prefix    = orderSource === "product" ? "pp" : "lp";
      const sessionId = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;

      // Reuse the same attribution/tracking the working checkout relies on.
      const affiliateId  = (() => { try { return localStorage.getItem("affiliateId")  || null; } catch { return null; } })();
      const affiliateRef = (() => { try { return localStorage.getItem("affiliateRef") || null; } catch { return null; } })();
      const images = (product?.images || []).map(imgSrc).filter(Boolean);

      const payload = buildCodOrderPayload({
        product, form, quantity, variant, price, orderSource, landingPage,
        sessionId, bemobClickId: resolveClickId(), affiliateId, images,
      });

      const res = await fetch("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        // Affiliate recording — identical fire-and-forget flow as landing/checkout.
        try {
          const created = await res.json();
          const orderId = created?._id || created?.id || null;

          // Meta Purchase. This form never reaches /checkout/success, which is
          // why inline-COD and landing/offer orders previously reported nothing
          // at all. It goes through the SAME shared pipeline as the success
          // page — never a copy — and only after the order really exists.
          if (orderId) {
            trackPurchase({
              _id:           orderId,
              status:        created?.status,
              paymentStatus: created?.paymentStatus,
              paymentMethod: payload?.paymentDetails?.paymentMethod,
              total:         payload?.paymentDetails?.total,
              items:         payload?.products?.items || [],
            });
          }

          if (affiliateRef || affiliateId) {
            fetch("/api/affiliate/record-order", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                username: affiliateRef, affiliateId, orderId,
                clientName: form.name.trim(), clientPhone: form.phone.trim() || "",
                productTitle: product?.title || "", total: payload.paymentDetails.total,
              }),
            }).catch(() => {});
          }
        } catch {}
        setStatus("success"); // the form is replaced by the confirmation: inFlight stays set (no second order)
      } else {
        inFlight.current = false;
        setStatus("error");
      }
    } catch {
      inFlight.current = false;
      setStatus("error");
    }
  };

  if (status === "success") {
    return (
      <div className="px-4 py-3" dir={dir} lang={lang} role="status">
        <div className="bg-green-50 border border-green-200 rounded-2xl p-6 text-center space-y-3">
          <div className="text-4xl">🎉</div>
          <p className="text-base font-black text-green-700">
            {cfg.successMessage || tx.successTitle}
          </p>
          <p className="text-sm text-green-600">{tx.successSub}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-3" dir={dir} lang={lang}>
      <style>{`@keyframes codAttn {
        0%   { box-shadow: 0 0 0 0 rgba(251,191,36,0); }
        20%  { box-shadow: 0 0 0 4px rgba(251,191,36,0.55); }
        100% { box-shadow: 0 0 0 0 rgba(251,191,36,0); }
      }`}</style>
      <div ref={cardRef} className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
        <p className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4">📦 {tx.heading}</p>
        <form onSubmit={submit} className="space-y-3" dir={dir} noValidate>
          <input ref={nameRef} required aria-required="true" value={form.name} onChange={(e) => setF("name", e.target.value)}
            placeholder={tx.name} aria-label={tx.name} aria-invalid={missing.name || undefined}
            aria-describedby={missing.name ? "cod-err-name" : undefined} style={fieldStyle}
            className={`w-full text-sm border rounded-xl px-4 py-3 text-start focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-200 bg-gray-50 ${missing.name ? "border-red-300" : "border-gray-200"}`} />
          {missing.name && <p id="cod-err-name" role="alert" className="-mt-1.5 text-xs text-red-500 text-start">{tx.requiredName}</p>}
          <input ref={phoneRef} required aria-required="true" type="tel" value={form.phone} onChange={(e) => setF("phone", e.target.value)}
            placeholder={tx.phone} aria-label={tx.phone} aria-invalid={missing.phone || undefined}
            aria-describedby={missing.phone ? "cod-err-phone" : undefined}
            dir={phoneDir === "auto" ? fieldDir(form.phone) : phoneDir} style={phoneStyle}
            className={`w-full text-sm border rounded-xl px-4 py-3 text-start focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-200 bg-gray-50 ${missing.phone ? "border-red-300" : "border-gray-200"}`} />
          {missing.phone && <p id="cod-err-phone" role="alert" className="-mt-1.5 text-xs text-red-500 text-start">{tx.requiredPhone}</p>}
          <input value={form.city} onChange={(e) => setF("city", e.target.value)}
            placeholder={tx.city} aria-label={tx.city} style={fieldStyle}
            className="w-full text-sm border border-gray-200 rounded-xl px-4 py-3 text-start focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-200 bg-gray-50" />
          {cfg.showAddress !== false && (
            <input value={form.address} onChange={(e) => setF("address", e.target.value)}
              placeholder={tx.address} aria-label={tx.address} style={fieldStyle}
              className="w-full text-sm border border-gray-200 rounded-xl px-4 py-3 text-start focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-200 bg-gray-50" />
          )}
          {status === "error" && (
            <p role="alert" className="text-xs text-red-500 text-center">{tx.error}</p>
          )}
          <button type="submit" disabled={status === "submitting"}
            className="w-full flex items-center justify-center gap-2 py-4 bg-amber-400 hover:bg-amber-500 active:scale-[0.98] text-white rounded-2xl font-black text-base transition-all shadow-lg shadow-amber-200 disabled:opacity-70">
            <Zap className="w-5 h-5" />
            {status === "submitting" ? tx.sending : (cfg.buttonText || tx.submit)}
          </button>
        </form>
      </div>
    </div>
  );
}
