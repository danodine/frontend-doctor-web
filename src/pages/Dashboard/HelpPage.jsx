import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "../../hooks/useTranslation";
import { helpCategories } from "../../constants/helpCategories";

export default function HelpPage() {
  const { t } = useTranslation();
  const s = t.help || {};
  const navigate = useNavigate();

  const [openIndex, setOpenIndex] = useState(null);
  const [overlayData, setOverlayData] = useState(null);

  const faqItems = [
    {
      q: "¿Como cambio de contrato por mes a contrato indefinido?",
      a: "Debes contactarte con soporte, ellos estarán encantados de ayudarte.",
    },
    {
      q: "¿Qué tipo de bancos y métodos aceptan para realizar los pagos o débitos?",
      a: "Utilizamos PayPal, Stripe o cualquier tarjeta de crédito, además de transferencias bancarias. Todo esto está sujeto a disponibilidad según la región.",
    },
    {
      q: "¿Cuándo puedo cancelar mi suscripción?",
      a: "Sí, pero únicamente la suscripción de pago mensual y puedes cancelarla en cualquier momento, siempre antes del día 10 de cada mes. Una vez cancelada, el contrato terminará al final del mes.",
    },
    {
      q: "¿Puedo pagar mes a mes el plan anual?",
      a: "No, ya que este plan se realiza en un solo pago, dura 365 días y no puede pausarse ni cancelarse antes de tiempo.",
    },
    {
      q: "¿Puedo agregar un compañero a mi cuenta?",
      a: "No, no puedes agregar usuarios a tu cuenta, ya que la cuenta es personal e intransferible.",
    },
  ];

  const closeOverlay = () => {
    setOverlayData(null);
  };

  return (
    <div className="w-full min-h-screen px-2 sm:px-6">
      <div className="max-w-6xl mx-auto bg-white/90 rounded-3xl shadow-xl p-5 sm:p-10 md:p-14">
        {/* HEADER */}
        <section className="text-center mb-14">
          <h1 className="text-2xl  font-extrabold mb-4">
            {s.title || "Centro de Ayuda"}
          </h1>
          <p className="text-sm text-slate-500 mb-4">
            Encuentra respuestas rápidas y guías detalladas para gestionar tus
            citas, videollamadas, historias clínicas y más.
          </p>
        </section>

        {/* CATEGORIES */}
        <section className="mb-20">
          <h2 className="text-2xl font-bold mb-8">Explorar por categoría</h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {helpCategories.map((item, i) => (
              <div
                key={i}
                className="bg-slate-50 p-6 rounded-3xl border border-slate-100 flex flex-col justify-between hover:shadow-md transition"
              >
                <div>
                  <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mb-4 text-slate-600">
                    <span className="material-symbols-outlined">
                      {item.icon}
                    </span>
                  </div>

                  <h4 className="text-xl font-bold mb-2">{item.title}</h4>

                  <p className="text-sm text-slate-500 mb-4">{item.desc}</p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(`/ayuda/${item.slug}`)}
                  className="text-sm font-bold text-blue-600 self-start hover:underline"
                >
                  Ver artículos
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section className="mb-20">
          <h2 className="text-2xl font-bold mb-6">Preguntas frecuentes</h2>

          <div className="space-y-4">
            {faqItems.map((item, i) => {
              const isOpen = openIndex === i;

              return (
                <div
                  key={i}
                  className="border rounded-xl overflow-hidden transition"
                >
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : i)}
                    className="w-full p-5 flex justify-between items-center text-left hover:bg-slate-50 transition"
                  >
                    <span className="font-medium">{item.q}</span>
                    <span
                      className={`material-symbols-outlined text-slate-400 transition-transform duration-300 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    >
                      expand_more
                    </span>
                  </button>

                  <div
                    className={`px-5 overflow-hidden transition-all duration-300 ${
                      isOpen ? "max-h-40 py-4 opacity-100" : "max-h-0 opacity-0"
                    }`}
                  >
                    <p className="text-slate-500 text-sm">{item.a}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* SUPPORT */}
        <section className="bg-slate-50 rounded-2xl p-10 text-center">
          <h2 className="text-2xl font-bold mb-3">
            ¿No encuentras lo que buscas?
          </h2>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button className="bg-blue-600 text-white px-6 py-3 rounded-xl font-semibold hover:shadow-md transition">
              Contactar soporte
            </button>
          </div>
        </section>
      </div>

      {/* OVERLAY / MODAL */}
      {overlayData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-2xl bg-white/90 rounded-3xl shadow-2xl p-8 relative animate-[fadeIn_.2s_ease-out]">
            <button
              type="button"
              onClick={closeOverlay}
              className="absolute top-4 right-4 w-10 h-10 rounded-full hover:bg-slate-100 flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-slate-500">
                close
              </span>
            </button>

            <div className="w-14 h-14 rounded-2xl bg-violet-50 flex items-center justify-center mb-5">
              <span className="material-symbols-outlined text-indigo-500 text-[28px]">
                {overlayData.icon}
              </span>
            </div>

            <h3 className="text-3xl font-extrabold text-slate-800 mb-3">
              {overlayData.overlayTitle}
            </h3>

            <p className="text-slate-500 leading-7 mb-6">
              {overlayData.overlayContent}
            </p>

            <div className="flex flex-wrap gap-3">
              <button className="bg-indigo-600 text-white px-5 py-3 rounded-xl font-semibold hover:shadow-md transition">
                Continuar
              </button>
              <button
                type="button"
                onClick={closeOverlay}
                className="border border-slate-200 px-5 py-3 rounded-xl font-semibold hover:bg-slate-50 transition"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
