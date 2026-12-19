import { useState } from "react";
import { motion } from "framer-motion";
import { Send, Loader2, CheckCircle, AlertCircle, ImagePlus, X } from "lucide-react";
import { useLang } from "@/lib/i18n";

type Form = { name: string; email: string; phone: string; service: string; city: string; period: string; message: string };
type Errors = Partial<Form> & { photos?: string };
type Photo = { name: string; data: string };

const INITIAL: Form = { name: "", email: "", phone: "", service: "", city: "", period: "", message: "" };

const SERVICE_OPTIONS = [
  { nl: "Timmer- en maatwerk", ar: "أعمال النجارة والتفصيل حسب الطلب" },
  { nl: "Maatwerkkasten", ar: "خزائن حسب الطلب" },
  { nl: "Vloeren en trappen", ar: "الأرضيات والسلالم" },
  { nl: "Schilder- en afwerkingswerk", ar: "أعمال الدهان والتشطيب" },
  { nl: "Montagewerk", ar: "أعمال التركيب" },
  { nl: "Renovatie en onderhoud", ar: "التجديد والصيانة" },
  { nl: "Gipsplaten & Systeemwanden", ar: "ألواح الجبس والجدران الخفيفة" },
  { nl: "Stucwerk & Plamuurwerk", ar: "أعمال التلييس والبلمبر" },
  { nl: "Isolatie", ar: "العزل الحراري والصوتي" },
  { nl: "Behang Verwijderen & Nieuw Behang Plaatsen", ar: "إزالة الورق وتركيب ورق جديد" },
  { nl: "Schilderwerk van Deuren & Keukens", ar: "طلاء الأبواب والمطابخ" },
  { nl: "Maatwerk Timmerwerk", ar: "النجارة المخصصة" },
  { nl: "Anders", ar: "أخرى" },
];

const PERIOD_OPTIONS = [
  { nl: "Zo snel mogelijk", ar: "في أقرب وقت ممكن" },
  { nl: "Binnen 1 maand", ar: "خلال شهر" },
  { nl: "Binnen 1–3 maanden", ar: "خلال 1–3 أشهر" },
  { nl: "Later dan 3 maanden", ar: "بعد أكثر من 3 أشهر" },
  { nl: "Flexibel", ar: "مرن" },
];

const MAX_PHOTOS = 5;

// Resize + compress an image in the browser so the upload stays small.
function compressImage(file: File, maxSize = 1280, quality = 0.75): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(url); return reject(new Error("canvas")); }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("load")); };
    img.src = url;
  });
}

function validateAll(f: Form, isAr: boolean): Errors {
  const e: Errors = {};
  const r = (nl: string, ar: string) => (isAr ? ar : nl);

  if (!f.name.trim()) {
    e.name = r("Naam is verplicht", "الاسم مطلوب");
  }
  if (!f.email.trim()) {
    e.email = r("E-mail is verplicht", "البريد الإلكتروني مطلوب");
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) {
    e.email = r("Ongeldig e-mailadres", "البريد الإلكتروني غير صحيح");
  }
  if (!f.phone.trim()) {
    e.phone = r("Telefoonnummer is verplicht", "رقم الهاتف مطلوب");
  } else {
    const digits = f.phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 13) {
      e.phone = r("Ongeldig telefoonnummer (10–13 cijfers)", "رقم الهاتف غير صحيح (10–13 رقم)");
    }
  }
  if (!f.service) {
    e.service = r("Kies een dienst", "اختر الخدمة");
  }
  if (!f.city.trim()) {
    e.city = r("Plaats is verplicht", "المدينة مطلوبة");
  }
  if (!f.message.trim()) {
    e.message = r("Bericht is verplicht", "الرسالة مطلوبة");
  } else if (f.message.trim().split(/\s+/).length < 5) {
    e.message = r("Minimaal 5 woorden vereist", "يجب أن تحتوي الرسالة على 5 كلمات على الأقل");
  }

  return e;
}

// ─── props ────────────────────────────────────────────────
// embedded=true  → renders only the form card (no section wrapper, no heading)
// embedded=false → renders the full standalone section with heading (default)
export function ContactSection({ embedded = false }: { embedded?: boolean }) {
  const { t, lang } = useLang();
  const isAr = lang === "ar";

  const [form, setForm] = useState<Form>(INITIAL);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof Form, boolean>>>({});
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [photoError, setPhotoError] = useState<string>("");

  const onPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    setPhotoError("");
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) {
      setPhotoError(isAr ? `الحد الأقصى ${MAX_PHOTOS} صور` : `Maximaal ${MAX_PHOTOS} foto's`);
    }
    const added: Photo[] = [];
    for (const file of files.slice(0, Math.max(0, room))) {
      if (!file.type.startsWith("image/")) continue;
      try {
        added.push({ name: file.name.replace(/\.[^.]+$/, "") + ".jpg", data: await compressImage(file) });
      } catch {
        setPhotoError(isAr ? "تعذّر قراءة إحدى الصور" : "Een foto kon niet worden gelezen");
      }
    }
    setPhotos((prev) => [...prev, ...added].slice(0, MAX_PHOTOS));
  };

  const removePhoto = (i: number) => setPhotos((prev) => prev.filter((_, k) => k !== i));

  const updateField = (field: keyof Form, value: string) => {
    const newForm = { ...form, [field]: value };
    setForm(newForm);
    if (touched[field]) {
      const allErrs = validateAll(newForm, isAr);
      setErrors((prev) => ({ ...prev, [field]: allErrs[field] }));
    }
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateField("name", e.target.value.replace(/[\d!@#$%^&*()+={}\[\]|\\<>,.?/:;"~`_]/g, ""));
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateField("phone", e.target.value.replace(/[^0-9+\s\-()]/g, ""));
  };

  const set = (field: keyof Form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      updateField(field, e.target.value);

  const blur = (field: keyof Form) => () => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const allErrs = validateAll(form, isAr);
    setErrors((prev) => ({ ...prev, [field]: allErrs[field] }));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, email: true, phone: true, service: true, city: true, period: true, message: true });
    const errs = validateAll(form, isAr);
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setStatus("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, photos }),
      });
      if (!res.ok) throw new Error();
      setStatus("sent");
      setForm(INITIAL);
      setPhotos([]);
      setPhotoError("");
      setTouched({});
      setErrors({});
    } catch {
      setStatus("error");
    }
  };

  const fieldCls = (field: keyof Form) => {
    const hasError = touched[field] && errors[field];
    return [
      "w-full border rounded-2xl px-4 py-3 text-sm outline-none transition-all duration-200 focus:ring-2",
      hasError
        ? "border-red-400 bg-red-50 focus:ring-red-300 focus:border-red-400"
        : "border-slate-200 bg-white focus:ring-orange focus:border-orange",
    ].join(" ");
  };

  // ── shared form JSX ──────────────────────────────────────
  const formJSX = (
    <motion.form
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      onSubmit={onSubmit}
      noValidate
      className="bg-white rounded-[32px] shadow-elegant border border-slate-100 p-6 sm:p-8 space-y-4"
    >
      {/* Name */}
      <div>
        <input
          placeholder={t("contact.name")}
          value={form.name}
          onChange={handleNameChange}
          onBlur={blur("name")}
          className={fieldCls("name")}
        />
        {touched.name && errors.name && (
          <p className="mt-1.5 text-xs text-red-500 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.name}
          </p>
        )}
      </div>

      {/* Email */}
      <div>
        <input
          type="email"
          placeholder={t("contact.email")}
          value={form.email}
          onChange={set("email")}
          onBlur={blur("email")}
          className={fieldCls("email")}
        />
        {touched.email && errors.email && (
          <p className="mt-1.5 text-xs text-red-500 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.email}
          </p>
        )}
      </div>

      {/* Phone */}
      <div>
        <input
          type="tel"
          inputMode="numeric"
          placeholder={t("contact.phone")}
          value={form.phone}
          onChange={handlePhoneChange}
          onBlur={blur("phone")}
          className={fieldCls("phone")}
        />
        {touched.phone && errors.phone && (
          <p className="mt-1.5 text-xs text-red-500 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.phone}
          </p>
        )}
      </div>

      {/* Service */}
      <div>
        <select
          value={form.service}
          onChange={set("service")}
          onBlur={blur("service")}
          className={`${fieldCls("service")} ${form.service ? "" : "text-slate-400"}`}
        >
          <option value="" disabled>{isAr ? "الخدمة" : "Dienst"}</option>
          {SERVICE_OPTIONS.map((o) => (
            <option key={o.nl} value={o.nl} className="text-slate-900">{isAr ? o.ar : o.nl}</option>
          ))}
        </select>
        {touched.service && errors.service && (
          <p className="mt-1.5 text-xs text-red-500 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.service}
          </p>
        )}
      </div>

      {/* City + Period */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <input
            placeholder={isAr ? "المدينة" : "Plaats"}
            value={form.city}
            onChange={set("city")}
            onBlur={blur("city")}
            className={fieldCls("city")}
          />
          {touched.city && errors.city && (
            <p className="mt-1.5 text-xs text-red-500 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.city}
            </p>
          )}
        </div>
        <div>
          <select
            value={form.period}
            onChange={set("period")}
            className={`${fieldCls("period")} ${form.period ? "" : "text-slate-400"}`}
          >
            <option value="" disabled>{isAr ? "الفترة المطلوبة" : "Gewenste periode"}</option>
            {PERIOD_OPTIONS.map((o) => (
              <option key={o.nl} value={o.nl} className="text-slate-900">{isAr ? o.ar : o.nl}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Message */}
      <div>
        <textarea
          rows={4}
          placeholder={t("contact.message")}
          value={form.message}
          onChange={set("message")}
          onBlur={blur("message")}
          className={`${fieldCls("message")} resize-none`}
        />
        {touched.message && errors.message && (
          <p className="mt-1.5 text-xs text-red-500 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.message}
          </p>
        )}
      </div>

      {/* Photos */}
      <div>
        <label className="flex items-center justify-center gap-2 w-full border border-dashed border-slate-300 rounded-2xl px-4 py-4 text-sm text-slate-500 bg-white cursor-pointer hover:border-orange hover:text-orange transition-colors">
          <ImagePlus className="w-4 h-4" />
          {isAr ? `ارفع صوراً (اختياري، حتى ${MAX_PHOTOS})` : `Foto's uploaden (optioneel, max. ${MAX_PHOTOS})`}
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={onPhotos}
            disabled={photos.length >= MAX_PHOTOS}
            className="hidden"
          />
        </label>
        {photos.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {photos.map((p, i) => (
              <div key={i} className="relative h-16 w-16 rounded-xl overflow-hidden border border-slate-200">
                <img src={p.data} alt={p.name} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => removePhoto(i)}
                  aria-label={isAr ? "حذف الصورة" : "Foto verwijderen"}
                  className="absolute top-0.5 end-0.5 h-5 w-5 rounded-full bg-slate-950/70 text-white flex items-center justify-center"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        {photoError && (
          <p className="mt-1.5 text-xs text-red-500 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {photoError}
          </p>
        )}
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={status === "sending"}
        className="btn-primary w-full gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {status === "sending" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        {status === "sending" ? (isAr ? "جاري الإرسال…" : "Verzenden…") : t("contact.send")}
      </button>

      {status === "sent" && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2 text-emerald-600 text-sm bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3"
        >
          <CheckCircle className="w-4 h-4 shrink-0" />
          {t("footer.formSent")}
        </motion.div>
      )}

      {status === "error" && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2 text-red-600 text-sm bg-red-50 border border-red-200 rounded-xl px-4 py-3"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          {isAr ? "حدث خطأ أثناء الإرسال. يرجى المحاولة مجدداً." : "Er is iets misgegaan. Probeer het opnieuw."}
        </motion.div>
      )}
    </motion.form>
  );

  // ── embedded mode: just the form card (contact page uses this) ──
  if (embedded) return formJSX;

  // ── standalone mode: full section with heading (home page) ──
  return (
    <section className="py-12 px-6 lg:px-10 bg-slate-50">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-8"
        >
          <p className="text-orange text-xs font-bold uppercase tracking-[0.25em] mb-3">
            {isAr ? "تواصل معنا" : "Contact"}
          </p>
          <h2 className="text-3xl md:text-4xl font-display font-bold text-slate-950">
            {t("contact.pageTitle")}
          </h2>
          <p className="text-slate-500 mt-3 max-w-xl mx-auto text-sm">
            {t("contact.formLead")}
          </p>
        </motion.div>

        <div className="max-w-lg mx-auto">{formJSX}</div>
      </div>
    </section>
  );
}
