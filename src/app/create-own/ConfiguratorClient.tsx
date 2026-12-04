"use client";

import { useState, useMemo, useRef } from "react";
import { brands } from "../data/brands";
import { useLanguage } from "../context/LanguageContext";
import { useCart } from "../context/CartContext";
import { formatPrice, numericCartTotal } from "@/lib/pricing";
import { Send, CheckCircle, Loader2, ShoppingCart, Check } from "lucide-react";
import {
  BODY_COLORS,
  BORDER_COLORS,
  CONFIG_BASE_PRICE_MKD,
  type BodyColor,
  type BorderColor,
  type Vehicle,
} from "./configData";
import MatPreview from "./MatPreview";
import MatSilhouette from "./MatSilhouette";
import ShowcaseSection from "./ShowcaseSection";

type Config = {
  vehicle: Vehicle | null;
  bodyColor: BodyColor;
  borderColor: BorderColor;
  withLogo: boolean;
};

type Step = "vehicle" | "body" | "border" | "logo";

function brandName(brandId: string) {
  return brands.find((b) => b.id === brandId)?.name ?? brandId;
}

function brandLogo(brandId: string) {
  return brands.find((b) => b.id === brandId)?.logo ?? "";
}

function StepDot({ n, active }: { n: number; active: boolean }) {
  return (
    <span
      className={`inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full text-xs sm:text-sm font-bold transition ${
        active ? "bg-red-600 text-white" : "bg-zinc-800 text-zinc-500"
      }`}
    >
      {n}
    </span>
  );
}

export default function ConfiguratorClient({ initialVehicles }: { initialVehicles: Vehicle[] }) {
  const { t, lang, currency } = useLanguage();
  const { addItem } = useCart();

  const [step, setStep] = useState<Step>("vehicle");
  const [config, setConfig] = useState<Config>({
    vehicle: null,
    bodyColor: BODY_COLORS[0],
    borderColor: BORDER_COLORS[0],
    withLogo: false,
  });

  const [form, setForm] = useState({ name: "", surname: "", address: "", city: "", phone: "", email: "", note: "" });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [cartAdded, setCartAdded] = useState(false);

  // Meta Pixel — prevent duplicate events on re-render / double-submit
  const initiateCheckoutFiredRef = useRef(false);
  const purchaseFiredRef = useRef(false);

  const updateField = (field: string, value: string) => setForm((p) => ({ ...p, [field]: value }));

  const uniqueBrands = useMemo(() => {
    const ids = [...new Set(initialVehicles.map((v) => v.brandId))];
    return ids.map((id) => ({ id, name: brandName(id), logo: brandLogo(id) }));
  }, [initialVehicles]);

  const [selectedBrandId, setSelectedBrandId] = useState<string | null>(null);
  const modelsForBrand = useMemo(() => {
    if (!selectedBrandId) return [];
    const ids = [...new Set(initialVehicles.filter((v) => v.brandId === selectedBrandId).map((v) => v.model))];
    return ids;
  }, [selectedBrandId, initialVehicles]);

  const [selectedModel, setSelectedModel] = useState<string | null>(null);

  const generationsForModel = useMemo(() => {
    if (!selectedBrandId || !selectedModel) return [];
    return initialVehicles.filter((v) => v.brandId === selectedBrandId && v.model === selectedModel);
  }, [selectedBrandId, selectedModel, initialVehicles]);

  const selectVehicle = (v: Vehicle) => { setConfig((p) => ({ ...p, vehicle: v, withLogo: false })); setStep("body"); };
  const selectBody = (c: BodyColor) => { setConfig((p) => ({ ...p, bodyColor: c })); setStep("border"); };
  const selectBorder = (c: BorderColor) => { setConfig((p) => ({ ...p, borderColor: c })); setStep("logo"); };
  const toggleLogo = (on: boolean) => setConfig((p) => ({ ...p, withLogo: on }));
  const resetBrand = () => { setSelectedBrandId(null); setSelectedModel(null); setConfig((p) => ({ ...p, vehicle: null })); };
  const resetModel = () => setSelectedModel(null);

  const priceMkd = CONFIG_BASE_PRICE_MKD;
  const baseMkdPrice = `${priceMkd.toLocaleString("mk-MK")} ден`;
  // Market-aware: MKD on /, EUR on /ks, ALL (Lekë) on /al
  const priceDisplay = formatPrice(baseMkdPrice, currency);
  const configSummary = config.vehicle
    ? `${config.vehicle.generation} | ${config.bodyColor.label_mk} | ${config.borderColor.label_mk} | ${config.withLogo ? "Со лого" : "Без лого"}`
    : "";
  const productTitle = `Платнени патосници — Изработи сам (${config.vehicle ? `${config.vehicle.generation}` : ""})`;

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError("");

    // ── Meta Pixel: InitiateCheckout ──
    if (!initiateCheckoutFiredRef.current) {
      initiateCheckoutFiredRef.current = true;
      const win = window as Window & { fbq?: (...args: unknown[]) => void };
      if (typeof win.fbq === "function") {
        win.fbq("track", "InitiateCheckout", {
          content_ids: ["99999"],
          content_name: productTitle,
          content_type: "product",
          value: numericCartTotal([{ price: baseMkdPrice, quantity: 1 }], currency),
          currency,
        });
      }
    }

    try {
      const res = await fetch("/api/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, productTitle, productPrice: baseMkdPrice, productSku: "", note: form.note && form.note.trim() ? `${form.note}\n\nКонфигурација: ${configSummary}` : configSummary, currency, source: "create_own" }) });
      if (res.ok) {
        // ── Meta Pixel: Purchase ──
        if (!purchaseFiredRef.current) {
          purchaseFiredRef.current = true;
          const win = window as Window & { fbq?: (...args: unknown[]) => void };
          if (typeof win.fbq === "function") {
            win.fbq("track", "Purchase", {
              content_ids: ["99999"],
              content_name: productTitle,
              content_type: "product",
              value: numericCartTotal([{ price: baseMkdPrice, quantity: 1 }], currency),
              currency,
            });
          }
        }
        setSent(true);
      } else { setError(t("order_error")); }
    } catch { setError(t("order_no_net")); }
    finally { setLoading(false); }
  };

  const handleAddToCart = () => {
    addItem({ id: 99999, slug: "platneni-patosnici-create-own", title: `${productTitle} — ${configSummary}`, price: `${priceMkd.toLocaleString("mk-MK")} ден`, image: "/images/logo.webp", brand: config.vehicle?.brandId ?? "" });
    setCartAdded(true); setTimeout(() => setCartAdded(false), 2500);

    // ── Meta Pixel: AddToCart ──
    const win = window as Window & { fbq?: (...args: unknown[]) => void };
    if (typeof win.fbq === "function") {
      win.fbq("track", "AddToCart", {
        content_ids: ["99999"],
        content_name: productTitle,
        content_type: "product",
        value: numericCartTotal([{ price: baseMkdPrice, quantity: 1 }], currency),
        currency,
      });
    }
  };

  const inputClass = "w-full rounded-xl border border-zinc-700 bg-[#1a1a1a] px-5 py-3 text-sm text-white outline-none transition focus:border-red-600";
  const labelClass = "mb-2 block text-xs font-bold uppercase tracking-wide text-zinc-400";
  const steps: Step[] = ["vehicle", "body", "border", "logo"];
  const stepLabels: Record<Step, string> = {
    vehicle: lang === "sq" ? "Zgjidh automjetin" : "Избери возило",
    body: lang === "sq" ? "Ngjyra e trupit" : "Боја на патосниците",
    border: lang === "sq" ? "Ngjyra e bordurës" : "Боја на раб",
    logo: lang === "sq" ? "Logo" : "Лого",
  };

  return (
    <main className="min-h-screen bg-[#0b0b0b] pt-28">
      <section className="py-8 sm:py-14 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-red-600">{lang === "sq" ? "Krijo Vetë" : "Изработи сам"}</p>
        <h1 className="mt-3 text-3xl sm:text-5xl font-black uppercase leading-tight text-white">{lang === "sq" ? "Tapetet e tua. Zgjedhja jote." : "Твоите патосници. Твој избор."}</h1>
        <p className="mt-4 text-zinc-400">{lang === "sq" ? "Zgjidh automjetin, ngjyrën, bordurën dhe logon." : "Избери возило, боја, раб и лого."}</p>
      </section>

      <div className="mx-auto mb-8 sm:mb-12 flex max-w-xl items-center justify-center gap-1 sm:gap-2 px-4 sm:px-6">
        {steps.map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const curIdx = steps.indexOf(step);
                if (i <= curIdx && s !== "vehicle") {
                  setStep(s);
                  if (typeof window !== "undefined") {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                }
              }}
              disabled={i > steps.indexOf(step) || s === "vehicle"}
              aria-label={stepLabels[s]}
              className={`transition ${i <= steps.indexOf(step) && s !== "vehicle" ? "hover:scale-110" : ""} ${i > steps.indexOf(step) ? "opacity-40" : ""}`}
            >
              <StepDot n={i + 1} active={steps.indexOf(step) >= i} />
            </button>
            {i < 3 && <div className="h-px w-5 sm:w-8 bg-zinc-800" />}
          </div>
        ))}
      </div>

      <div className="mx-auto max-w-6xl px-3 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-2">

          {/* LEFT: Steps */}
          <div className="space-y-4 sm:space-y-6">
            {/* Vehicle */}
            <div className={`rounded-2xl border p-4 sm:p-6 ${step === "vehicle" ? "border-red-600/40 bg-[#111]" : "border-zinc-800 bg-[#0d0d0d]"}`}>
              <h2 className="mb-4 sm:mb-5 flex items-center gap-2 sm:gap-3 text-base sm:text-lg font-black uppercase text-white"><StepDot n={1} active={step === "vehicle"} />{stepLabels.vehicle}</h2>
              {config.vehicle ? (
                <div className="flex items-center justify-between rounded-xl border border-red-600/30 bg-[#1a1a1a] p-4">
                  <div><p className="font-bold text-white">{config.vehicle.generation}</p></div>
                  <button type="button" onClick={resetBrand} className="text-xs text-zinc-500 hover:text-red-500">{lang === "sq" ? "Ndrysho" : "Промени"}</button>
                </div>
              ) : (
                <>
                  {!selectedBrandId && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                      {uniqueBrands.map((b) => (
                        <button type="button" key={b.id} onClick={() => { setSelectedBrandId(b.id); setSelectedModel(null); }} className="rounded-xl border border-zinc-700 bg-[#1a1a1a] px-3 py-3 text-center text-sm font-semibold text-white transition hover:border-red-600 hover:bg-black">{b.name}</button>
                      ))}
                    </div>
                  )}
                  {selectedBrandId && !selectedModel && (
                    <>
                      <button type="button" onClick={resetBrand} className="mb-3 text-xs text-zinc-500 hover:text-white">&larr; {lang === "sq" ? "MODEL" : "МОДЕЛ"}</button>
                      <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                        {modelsForBrand.map((m) => (
                          <button type="button" key={m} onClick={() => setSelectedModel(m)} className="rounded-xl border border-zinc-700 bg-[#1a1a1a] px-4 py-3 text-center text-sm font-semibold text-white transition hover:border-red-600 hover:bg-black">{brandName(selectedBrandId!)} {m}</button>
                        ))}
                      </div>
                    </>
                  )}
                  {selectedModel && (
                    <>
                      <button type="button" onClick={resetModel} className="mb-3 text-xs text-zinc-500 hover:text-white">&larr; {lang === "sq" ? "VITI" : "Година"}</button>
                      <div className="space-y-2">
                        {generationsForModel.map((v) => (
                          <button type="button" key={v.generation} onClick={() => selectVehicle(v)} className="w-full rounded-xl border border-zinc-700 bg-[#1a1a1a] p-4 text-left text-white transition hover:border-red-600 hover:bg-black"><p className="font-semibold">{v.generation}</p></button>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>

            {/* Body color */}
            <div className={`rounded-2xl border p-4 sm:p-6 ${step === "body" ? "border-red-600/40 bg-[#111]" : "border-zinc-800 bg-[#0d0d0d]"}`}>
              <h2 className="mb-4 sm:mb-5 flex items-center gap-2 sm:gap-3 text-base sm:text-lg font-black uppercase text-white"><StepDot n={2} active={step === "body"} />{stepLabels.body}</h2>
              <div className="grid grid-cols-3 gap-3 sm:gap-4">
                {BODY_COLORS.map((c) => (
                  <button type="button" key={c.id} onClick={() => selectBody(c)} className={`rounded-xl border p-4 text-center transition ${config.bodyColor.id === c.id ? "border-red-600 bg-black ring-1 ring-red-600/30" : "border-zinc-700 bg-[#1a1a1a] hover:border-red-600/50"}`}>
                    <div className="mx-auto mb-2 sm:mb-3 h-16 sm:h-20 w-full rounded-lg border border-zinc-600" style={{ backgroundColor: c.hex }} />
                    <span className="text-xs sm:text-sm font-semibold text-white">{lang === "sq" ? c.label_sq : c.label_mk}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Border color */}
            <div className={`rounded-2xl border p-4 sm:p-6 ${step === "border" ? "border-red-600/40 bg-[#111]" : "border-zinc-800 bg-[#0d0d0d]"}`}>
              <h2 className="mb-4 sm:mb-5 flex items-center gap-2 sm:gap-3 text-base sm:text-lg font-black uppercase text-white"><StepDot n={3} active={step === "border"} />{stepLabels.border}</h2>
              {/* Five options now: three across on a phone leaves two even rows instead
                  of a lonely tile, and five across on wider screens fills the row. */}
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-3">
                {BORDER_COLORS.map((c) => (
                  <button type="button" key={c.id} onClick={() => selectBorder(c)} className={`rounded-xl border p-2.5 sm:p-4 text-center transition ${config.borderColor.id === c.id ? "border-red-600 bg-black ring-1 ring-red-600/30" : "border-zinc-700 bg-[#1a1a1a] hover:border-red-600/50"}`}>
                    <div className="mx-auto mb-2 h-9 sm:h-14 w-full rounded-lg border border-zinc-600" style={{ backgroundColor: c.hex }} />
                    <span className="block truncate text-[11px] sm:text-sm font-semibold text-white">{lang === "sq" ? c.label_sq : c.label_mk}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Logo */}
            <div className={`rounded-2xl border p-4 sm:p-6 ${step === "logo" ? "border-red-600/40 bg-[#111]" : "border-zinc-800 bg-[#0d0d0d]"}`}>
              <h2 className="mb-4 sm:mb-5 flex items-center gap-2 sm:gap-3 text-base sm:text-lg font-black uppercase text-white"><StepDot n={4} active={step === "logo"} />{stepLabels.logo}</h2>
              <div className="flex gap-4">
                <button type="button" onClick={() => toggleLogo(false)} className={`flex-1 rounded-xl border p-4 text-center transition ${!config.withLogo ? "border-red-600 bg-black ring-1 ring-red-600/30" : "border-zinc-700 bg-[#1a1a1a] hover:border-red-600/50"}`}><span className="text-xs sm:text-sm font-semibold text-white">{lang === "sq" ? "Pa logo" : "Без лого"}</span></button>
                <button type="button" onClick={() => toggleLogo(true)} className={`flex-1 rounded-xl border p-4 text-center transition ${config.withLogo ? "border-red-600 bg-black ring-1 ring-red-600/30" : "border-zinc-700 bg-[#1a1a1a] hover:border-red-600/50"}`}><span className="text-xs sm:text-sm font-semibold text-white">{lang === "sq" ? "Me logo" : "Со лого"}</span>{config.vehicle && <p className="mt-1 text-xs text-zinc-500">{brandName(config.vehicle.brandId)}</p>}</button>
              </div>
            </div>
          </div>

          {/* RIGHT: Preview */}
          <div className="lg:sticky lg:top-28 lg:self-start">
            <div className="rounded-2xl border border-zinc-800 bg-[#111] p-4 sm:p-6">
              <h3 className="mb-3 text-sm font-bold uppercase tracking-widest text-zinc-500">{lang === "sq" ? "Pamja paraprake" : "Преглед"}</h3>
              <p className="mb-4 inline-block rounded-lg border border-red-600/20 bg-red-600/10 px-3 py-2 text-[11px] sm:text-xs leading-relaxed text-red-300/90">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1.5 inline-block align-[-1px]"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                {lang === "sq" ? "Paraqitje ilustruese — shërben vetëm për zgjedhjen e ngjyrës, modelit, bordurës dhe logos." : "Илустративен приказ — служи само за избор на боја, модел, раб и лого."}
              </p>
              <button
                type="button"
                onClick={() => document.getElementById("izraboteni")?.scrollIntoView({ behavior: "smooth" })}
                className="mb-4 flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold uppercase tracking-wide text-red-500/90 transition hover:text-red-400"
              >
                {lang === "sq" ? "Shiko produktet e realizuara" : "Види ги изработените продукти"}
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg>
              </button>
              <MatPreview bodyColorHex={config.bodyColor.hex} borderColorHex={config.borderColor.hex} withLogo={config.withLogo} brandId={config.vehicle?.brandId ?? null} />
              {config.vehicle && (
                <div className="mt-6 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-[0.25em] text-red-600">{lang === "sq" ? "Konfigurimi yt" : "Твојата конфигурација"}</p>
                  <div className="space-y-2 rounded-xl border border-zinc-800 bg-[#1a1a1a] p-4">
                    <div className="flex justify-between text-sm"><span className="text-zinc-400">{lang === "sq" ? "Automjeti" : "Возило"}</span><span className="font-semibold text-white">{config.vehicle.generation}</span></div>
                    <div className="flex items-center justify-between text-sm"><span className="text-zinc-400">{lang === "sq" ? "Ngjyra" : "Боја"}</span><span className="flex items-center gap-2 font-semibold text-white"><span className="inline-block h-4 w-4 rounded border border-zinc-600" style={{ backgroundColor: config.bodyColor.hex }} />{lang === "sq" ? config.bodyColor.label_sq : config.bodyColor.label_mk}</span></div>
                    <div className="flex items-center justify-between text-sm"><span className="text-zinc-400">{lang === "sq" ? "Bordurë" : "Раб"}</span><span className="flex items-center gap-2 font-semibold text-white"><span className="inline-block h-4 w-4 rounded border border-zinc-600" style={{ backgroundColor: config.borderColor.hex }} />{lang === "sq" ? config.borderColor.label_sq : config.borderColor.label_mk}</span></div>
                    <div className="flex justify-between text-sm"><span className="text-zinc-400">Лого</span><span className="font-semibold text-white">{config.withLogo ? `${lang === "sq" ? "Me logo" : "Со лого"} — ${brandName(config.vehicle.brandId)}` : lang === "sq" ? "Pa logo" : "Без лого"}</span></div>
                    <div className="mt-3 flex items-center justify-between border-t border-zinc-700 pt-3"><span className="text-sm font-semibold text-zinc-300">{lang === "sq" ? "Çmimi" : "Цена"}</span><span className="text-2xl font-extrabold text-red-500">{priceDisplay}</span></div>
                  </div>
                  <button type="button" onClick={handleAddToCart} disabled={cartAdded} className={`w-full rounded-xl py-4 text-sm font-bold uppercase text-white transition ${cartAdded ? "bg-green-600" : "bg-red-600 hover:bg-red-700"}`}><span className="flex items-center justify-center gap-2">{cartAdded ? <CheckCircle size={18} /> : <ShoppingCart size={18} />}{cartAdded ? lang === "sq" ? "U shtua ✓" : "Додадено ✓" : lang === "sq" ? "Shto në shportë" : "Додај во корпа"}</span></button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Order form */}
        {config.vehicle && (
          <div id="naracaj" className="mt-20 mb-16">
            <div className="mb-8 text-center"><p className="text-xs font-bold uppercase tracking-[0.25em] text-red-600">{lang === "sq" ? "Porosia" : "Нарачка"}</p><h2 className="mt-2 text-3xl font-black uppercase text-white">{lang === "sq" ? "Plotëso të dhënat" : "Пополни ги деталите"}</h2><p className="mt-3 text-zinc-400">{lang === "sq" ? "Po porosisni:" : "Нарачувате:"} <span className="font-semibold text-white">{productTitle}</span> — <span className="font-bold text-red-500">{priceDisplay}</span></p></div>
            <div className="mx-auto max-w-2xl">
              {sent ? (
                <div className="rounded-2xl border border-green-800 bg-green-950/20 p-12 text-center"><CheckCircle size={52} className="mx-auto text-green-500" /><h3 className="mt-5 text-2xl font-black uppercase text-white">{lang === "sq" ? "Porosia u pranua!" : "Нарачката е примена!"}</h3>{form.email && <p className="mt-2 text-sm text-zinc-500">Email: {form.email}</p>}</div>
              ) : (
                <form onSubmit={handleOrder} className="rounded-2xl border border-zinc-800 bg-[#111111] p-8">
                  <div className="grid gap-5 grid-cols-1 sm:grid-cols-2">
                    <div><label className={labelClass}>{t("form_name")} *</label><input type="text" required value={form.name} onChange={(e) => updateField("name", e.target.value)} placeholder={t("form_name_ph")} className={inputClass} /></div>
                    <div><label className={labelClass}>{t("form_surname")} *</label><input type="text" required value={form.surname} onChange={(e) => updateField("surname", e.target.value)} placeholder={t("form_surname_ph")} className={inputClass} /></div>
                    <div><label className={labelClass}>{t("form_address")} *</label><input type="text" required value={form.address} onChange={(e) => updateField("address", e.target.value)} placeholder={t("form_address_ph")} className={inputClass} /></div>
                    <div><label className={labelClass}>{t("form_city")} *</label><input type="text" required value={form.city} onChange={(e) => updateField("city", e.target.value)} placeholder={t("form_city_ph")} className={inputClass} /></div>
                    <div className="sm:col-span-2"><label className={labelClass}>{t("form_phone")} *</label><input type="tel" required value={form.phone} onChange={(e) => updateField("phone", e.target.value)} placeholder={t("form_phone_ph")} className={inputClass} /></div>
                    <div className="sm:col-span-2"><label className={labelClass}>{t("form_email")} <span className="font-normal normal-case text-zinc-600">({t("order_email_opt")})</span></label><input type="email" value={form.email} onChange={(e) => updateField("email", e.target.value)} placeholder="email@email.com" className={inputClass} /></div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>{t("form_note")} <span className="font-normal normal-case text-zinc-600">({t("form_note_opt")})</span></label>
                      <textarea value={form.note} onChange={(e) => updateField("note", e.target.value)} placeholder={t("form_note_ph")} maxLength={300} rows={3} className="w-full resize-none rounded-xl border border-zinc-700 bg-[#1a1a1a] px-5 py-3 text-sm text-white outline-none transition focus:border-red-600" />
                    </div>
                  </div>
                  {error && <p className="mt-4 rounded-xl border border-red-800 bg-red-950/30 px-4 py-3 text-sm text-red-400">{error}</p>}
                  <div className="mt-5 rounded-xl border border-amber-800/40 bg-amber-950/20 p-4"><p className="mb-1 text-xs font-bold uppercase tracking-wider text-amber-600/80">{lang === "sq" ? "Konfigurimi" : "Конфигурација"}</p><p className="text-sm text-amber-200">{configSummary}</p></div>
                  <div className="mt-6"><p className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">{t("payment_method")}</p><div className="flex items-center gap-3 rounded-xl border border-zinc-700 bg-[#1a1a1a] px-4 py-3.5"><div className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 border-red-600 bg-red-600"><div className="h-2 w-2 rounded-full bg-white" /></div><span className="text-xs sm:text-sm font-semibold text-white">{t("payment_cod")}</span><span className="ml-auto text-xs text-zinc-500">{t("payment_delivery")}</span></div></div>
                  <button type="submit" disabled={loading} className="mt-8 flex w-full items-center justify-center gap-3 rounded-xl bg-red-600 py-4 text-base font-bold uppercase tracking-widest text-white transition hover:bg-red-700 active:scale-[0.98] disabled:opacity-60">{loading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}{loading ? t("order_sending") : t("order_submit")}</button>

                  <a
                    href="https://m.me/patosnici"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#0084FF]/40 bg-[#0084FF]/10 py-3.5 text-sm font-bold uppercase tracking-widest text-[#4aa8ff] transition hover:bg-[#0084FF]/20"
                  >
                    {/* Messenger icon */}
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 0C5.373 0 0 4.975 0 11.111c0 3.497 1.744 6.616 4.469 8.654V24l4.083-2.24c1.085.3 2.24.462 3.448.462 6.627 0 12-4.975 12-11.111S18.627 0 12 0zm1.155 14.965l-3.06-3.265-5.964 3.265 6.558-6.965 3.133 3.265 5.89-3.265-6.557 6.965z"/>
                    </svg>
                    {lang === "sq" ? "Na pyet në Messenger" : "Прашај нè на Messenger"}
                  </a>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Showcase gallery — real completed mats */}
      <ShowcaseSection />
    </main>
  );
}

