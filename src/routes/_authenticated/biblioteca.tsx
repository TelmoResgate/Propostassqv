// Dentro do componente Editor em src/routes/_authenticated/biblioteca.tsx:
const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
const [previewWithLeadData, setPreviewWithLeadData] = useState<boolean>(false);

const mockCalc = normalizeCalc({});
const sampleData: DeckData = {
  restaurant: "Restaurante Exemplo",
  needs: f.needs,
  modules: [],
  calc: previewWithLeadData ? { ...mockCalc, lossCommission: 33 } : mockCalc,
  numbersOrigin: previewWithLeadData ? "lead" : "default",
  plan: null,
  planReason: null,
  extras: [],
  registerUrl: "#",
  demoUrl: null,
};

// Abaixo do formulário do Editor:
<div className="mt-8 border-t border-border pt-6">
  <div className="flex flex-wrap items-center justify-between gap-4">
    <h3 className="font-display text-lg font-bold">Pré-visualização do Slide</h3>
    <div className="flex items-center gap-2">
      {/* Alternador com dados do lead / sem dados */}
      <button
        type="button"
        onClick={() => setPreviewWithLeadData(!previewWithLeadData)}
        className={`rounded-lg border px-3 py-1 text-xs font-medium transition ${
          previewWithLeadData ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
        }`}
      >
        {previewWithLeadData ? "Com dados do lead (33%)" : "Sem dados (Defeito SQV)"}
      </button>

      {/* Alternador Desktop / Telemóvel com container queries */}
      <div className="flex rounded-lg border border-border p-1">
        <button
          type="button"
          onClick={() => setPreviewDevice("desktop")}
          className={`rounded px-2 py-0.5 text-xs font-medium ${previewDevice === "desktop" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
        >
          Desktop
        </button>
        <button
          type="button"
          onClick={() => setPreviewDevice("mobile")}
          className={`rounded px-2 py-0.5 text-xs font-medium ${previewDevice === "mobile" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
        >
          Telemóvel
        </button>
      </div>
    </div>
  </div>

  <div className="mt-4 flex justify-center rounded-2xl border border-border bg-muted/20 p-4">
    <div
      className={`@container w-full transition-all duration-300 rounded-2xl border border-border bg-card p-6 shadow-sm ${
        previewDevice === "mobile" ? "max-w-[390px]" : "max-w-full"
      }`}
    >
      <ModuleSlide
        m={{
          ...f,
          media,
          links,
        }}
        name="Restaurante Exemplo"
        demoUrl={null}
        data={sampleData}
      />
    </div>
  </div>
</div>;
