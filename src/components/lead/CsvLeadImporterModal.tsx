import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, FileUp, Loader2, Upload, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useMe, type Lead } from "@/lib/queries";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  executeDryRun,
  parseCsv,
  type DryRunResult,
  type ParsedLeadPayload,
} from "@/lib/csv-lead-importer";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingLeads: Lead[];
}

export function CsvLeadImporterModal({ open, onOpenChange, existingLeads }: Props) {
  const qc = useQueryClient();
  const me = useMe().data;

  const [file, setFile] = useState<File | null>(null);
  const [dryRun, setDryRun] = useState<DryRunResult | null>(null);
  const [targetOwnerId, setTargetOwnerId] = useState<string>("");
  const [isImporting, setIsImporting] = useState(false);
  const [importReport, setImportReport] = useState<{
    createdCount: number;
    duplicatesCount: number;
    errorsCount: number;
  } | null>(null);

  // Lista de comerciais para atribuição
  const consultantsQ = useQuery({
    queryKey: ["consultants_active"],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .order("full_name");
      return data ?? [];
    },
    enabled: open,
  });

  const activeOwner = targetOwnerId || me?.user.id || "";

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setImportReport(null);

    try {
      const text = await selected.text();
      const rawRows = parseCsv(text);
      if (rawRows.length === 0) {
        toast.error("O ficheiro CSV está vazio ou tem formato inválido.");
        return;
      }

      const result = executeDryRun(rawRows, existingLeads, activeOwner);
      setDryRun(result);
    } catch {
      toast.error("Erro ao ler o ficheiro CSV.");
    }
  };

  const handleConfirmImport = async () => {
    if (!dryRun || dryRun.validRows.length === 0) return;
    setIsImporting(true);

    try {
      const batchSize = 25;
      const rowsToInsert = dryRun.validRows.map((r) => ({
        restaurant: r.restaurant,
        location: r.location,
        phone: r.phone,
        email: r.email,
        website: r.website,
        logo_url: r.logo_url,
        social: r.social,
        notes: r.notes,
        status: r.status,
        owner_id: activeOwner || r.owner_id,
        discovery_answers: r.discovery_answers as never,
      }));

      let successCount = 0;
      for (let i = 0; i < rowsToInsert.length; i += batchSize) {
        const batch = rowsToInsert.slice(i, i + batchSize);
        const { error } = await supabase.from("leads").insert(batch);
        if (error) throw error;
        successCount += batch.length;
      }

      setImportReport({
        createdCount: successCount,
        duplicatesCount: dryRun.duplicates.length,
        errorsCount: dryRun.errors.length,
      });

      await qc.invalidateQueries({ queryKey: ["leads"] });
      toast.success(`${successCount} leads importadas com sucesso!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro na importação";
      toast.error(`Falha ao gravar leads: ${msg}`);
    } finally {
      setIsImporting(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setDryRun(null);
    setImportReport(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-primary" />
            Importar Leads de CSV (Outscraper)
          </DialogTitle>
          <DialogDescription>
            Importação segura com deduplicação de números e nomes, validação prévia e sem envios automáticos.
          </DialogDescription>
        </DialogHeader>

        {/* 1. SELETOR DE FICHEIRO */}
        {!importReport && (
          <div className="space-y-4 py-2">
            <div className="border-2 border-dashed border-border hover:border-primary/50 rounded-xl p-6 text-center transition-colors">
              <input
                type="file"
                accept=".csv,text/csv"
                id="csv-file-input"
                className="hidden"
                onChange={handleFileSelected}
              />
              <label
                htmlFor="csv-file-input"
                className="flex flex-col items-center justify-center cursor-pointer gap-2"
              >
                <FileUp className="h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">
                  {file ? file.name : "Clique para selecionar o ficheiro CSV do Outscraper"}
                </p>
                <p className="text-xs text-muted-foreground">Formato CSV delimitado por vírgulas ou ponto-e-vírgula</p>
              </label>
            </div>

            {/* SELETOR DO CONSULTOR RESPONSÁVEL */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-muted/40 rounded-lg">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" /> Responsável pelas novas leads:
              </label>
              <select
                className="text-xs rounded-md border border-border bg-background px-2.5 py-1.5 font-medium"
                value={activeOwner}
                onChange={(e) => {
                  setTargetOwnerId(e.target.value);
                  if (dryRun && file) {
                    // Re-executa dry run com o novo owner
                    file.text().then((t) => {
                      const rows = parseCsv(t);
                      setDryRun(executeDryRun(rows, existingLeads, e.target.value));
                    });
                  }
                }}
              >
                {consultantsQ.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name || c.email} {c.id === me?.user.id ? "(Tu)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* 2. RESULTADO DO DRY-RUN */}
        {dryRun && !importReport && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs text-muted-foreground">Total lidas</p>
                <p className="text-xl font-bold">{dryRun.totalRows}</p>
              </div>
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-emerald-700 dark:text-emerald-400">
                <p className="text-xs font-medium">A criar (Novas)</p>
                <p className="text-xl font-bold">{dryRun.validRows.length}</p>
              </div>
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-amber-700 dark:text-amber-400">
                <p className="text-xs font-medium">Duplicados saltados</p>
                <p className="text-xl font-bold">{dryRun.duplicates.length}</p>
              </div>
              <div className="rounded-lg border bg-card p-3">
                <p className="text-xs text-muted-foreground">Emails em hold</p>
                <p className="text-xl font-bold">{dryRun.emailHoldsCount}</p>
              </div>
            </div>

            {/* DUPLICADOS DETETADOS */}
            {dryRun.duplicates.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs space-y-1 max-h-36 overflow-y-auto">
                <p className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5" /> {dryRun.duplicates.length} duplicados detetados (não serão criados):
                </p>
                {dryRun.duplicates.map((d, i) => (
                  <p key={i} className="text-muted-foreground">
                    Linha {d.rowNumber}: <strong className="text-foreground">{d.name}</strong> — {d.reason}
                  </p>
                ))}
              </div>
            )}

            {/* PRÉ-VISUALIZAÇÃO DE AMOSTRA */}
            {dryRun.validRows.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Amostra das primeiras leads a criar:</p>
                <div className="rounded-lg border bg-card divide-y text-xs max-h-40 overflow-y-auto">
                  {dryRun.validRows.slice(0, 5).map((r, i) => (
                    <div key={i} className="p-2 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-foreground">{r.restaurant}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {r.location || "Sem localização"} · {r.phone || "Sem telefone"} · {r.email || "Sem email"}
                        </p>
                      </div>
                      <span className="rounded bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                        Novas
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. RELATÓRIO FINAL DE IMPORTAÇÃO */}
        {importReport && (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
            <div>
              <h3 className="text-lg font-bold">Importação Concluída com Sucesso</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Foram adicionadas <strong>{importReport.createdCount}</strong> novas leads à fase «Novas/Descoberta».
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {importReport.duplicatesCount} duplicados foram ignorados sem alteração das leads originais.
              </p>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={handleClose}>
            {importReport ? "Fechar" : "Cancelar"}
          </Button>
          {!importReport && dryRun && dryRun.validRows.length > 0 && (
            <Button disabled={isImporting} onClick={handleConfirmImport}>
              {isImporting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> A importar...
                </>
              ) : (
                `Confirmar e Importar (${dryRun.validRows.length} leads)`
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
