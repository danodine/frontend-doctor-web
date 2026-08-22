import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { helpCategories } from "../../constants/helpCategories";

export default function HelpCategoryPage() {
  const navigate = useNavigate();
  const { slug } = useParams();

  const category = helpCategories.find((item) => item.slug === slug);

  if (!category) {
    return (
      <div className="w-full min-h-screen px-6 py-10">
        <div className="max-w-6xl mx-auto bg-white rounded-3xl shadow-xl p-10">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="mb-6 inline-flex items-center gap-2 text-blue-600 font-semibold hover:underline"
          >
            <span className="material-symbols-outlined">arrow_back</span>
            Volver
          </button>

          <h1 className="text-3xl font-bold mb-3">Contenido no encontrado</h1>
          <p className="text-slate-500">
            La categoría solicitada no existe o todavía no tiene contenido.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto bg-white/90 rounded-3xl shadow-xl p-10 md:p-14">
      <div className="max-w-6xl mx-auto">
        {/* Top bar */}
        <div className="mb-8 flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition"
          >
            <span className="material-symbols-outlined">arrow_back</span>
            Volver
          </button>

          <h1 className="text-2xl font-bold">{category.pageTitle}</h1>
        </div>

        {/* Hero */}
        <section
          className="rounded-3xl bg-gradient-to-r text-white p-8 md:p-10 shadow-lg mb-10"
          style={{
            background:
              "linear-gradient(135deg, rgba(81, 232, 239, 1), rgba(67, 144, 246, 0.7), rgba(108, 166, 244, 1))",
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_0.8fr] gap-6 items-center">
            <div>
              <h2 className="text-2xl font-bold mb-8">{category.heroTitle}</h2>
              <p className="text-lg leading-8 text-white/90 max-w-3xl">
                {category.heroDescription}
              </p>
            </div>

            <div className="rounded-2xl border border-white/20 bg-white/10 p-6 backdrop-blur-sm">
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined">lightbulb</span>
                <div>
                  <h3 className="font-bold text-xl mb-2">
                    {category.quickTipTitle}
                  </h3>
                  <p className="text-white/90">{category.quickTipText}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Dynamic sections */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {category.sections.map((section, index) => (
            <div
              key={index}
              className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm"
            >
              <h3 className="text-2xl font-bold mb-4">{section.title}</h3>

              {section.description && (
                <p className="text-slate-600 leading-7 mb-6">
                  {section.description}
                </p>
              )}

              {section.items?.length > 0 && (
                <div className="space-y-3">
                  {section.items.map((item, i) => (
                    <div
                      key={i}
                      className="rounded-2xl bg-slate-50 px-4 py-3 text-slate-700"
                    >
                      {item}
                    </div>
                  ))}
                </div>
              )}

              {section.bullets?.length > 0 && (
                <div className="space-y-4">
                  {section.bullets.map((bullet, i) => (
                    <div key={i} className="flex gap-3">
                      <span className="material-symbols-outlined text-indigo-600">
                        check_circle
                      </span>
                      <p className="text-slate-700">
                        <span className="font-semibold">{bullet.label}: </span>
                        {bullet.text}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {section.tags?.length > 0 && (
                <div className="flex flex-wrap gap-3">
                  {section.tags.map((tag, i) => (
                    <span
                      key={i}
                      className="px-4 py-3 rounded-2xl bg-[#f3efff] text-slate-700 font-medium"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Bottom action */}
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
    </div>
  );
}
