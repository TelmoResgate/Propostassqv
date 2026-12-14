import { useEffect, useState } from "react";
import { Globe } from "lucide-react";

const LANGUAGES = [
  { code: "pt", label: "PT" },
  { code: "en", label: "EN" },
  { code: "es", label: "ES" },
  { code: "fr", label: "FR" },
] as const;

export function LanguageSwitcher() {
  const [currentLang, setCurrentLang] = useState<string>("pt");

  useEffect(() => {
    if (typeof document === "undefined") return;

    // Deteta o idioma atualmente ativo no cookie
    const match = document.cookie.match(/(?:^|;\s*)googtrans=\/pt\/([a-z]{2})/i);
    const lang = match ? match[1].toLowerCase() : "pt";
    setCurrentLang(lang);

    // Inicializa o serviço do Google Translate silenciosamente
    const win = window as unknown as {
      googleTranslateElementInit?: () => void;
      google?: { translate?: { TranslateElement?: new (opts: object, id: string) => void } };
    };

    if (!win.googleTranslateElementInit) {
      win.googleTranslateElementInit = () => {
        if (win.google?.translate?.TranslateElement) {
          new win.google.translate.TranslateElement(
            {
              pageLanguage: "pt",
              includedLanguages: "en,es,fr,pt",
              autoDisplay: false,
            },
            "google_translate_element",
          );
        }
      };

      const existingScript = document.getElementById("google-translate-script");
      if (!existingScript) {
        const script = document.createElement("script");
        script.id = "google-translate-script";
        script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
        script.async = true;
        document.body.appendChild(script);
      }
    }
  }, []);

  const handleSelect = (code: string) => {
    if (code === currentLang) return;

    const hostname = window.location.hostname;
    if (code === "pt") {
      document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
      document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; domain=${hostname}; path=/;`;
    } else {
      document.cookie = `googtrans=/pt/${code}; path=/;`;
      document.cookie = `googtrans=/pt/${code}; domain=${hostname}; path=/;`;
    }

    // Recarrega a página preservando exatamente o slide atual
    window.location.reload();
  };

  return (
    <div className="notranslate inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground backdrop-blur-xs">
      <Globe className="h-3 w-3 text-primary shrink-0" />
      <div className="flex items-center gap-1 font-semibold text-[11px]">
        {LANGUAGES.map((lang, idx) => (
          <span key={lang.code} className="inline-flex items-center">
            <button
              type="button"
              onClick={() => handleSelect(lang.code)}
              className={`rounded px-1 py-0.5 transition-colors ${
                currentLang === lang.code
                  ? "bg-primary/20 text-primary font-bold"
                  : "hover:text-foreground text-muted-foreground"
              }`}
              title={`Traduzir proposta para ${lang.label}`}
            >
              {lang.label}
            </button>
            {idx < LANGUAGES.length - 1 && <span className="text-border mx-0.5">|</span>}
          </span>
        ))}
      </div>
      <div id="google_translate_element" className="hidden" aria-hidden="true" />
    </div>
  );
}
