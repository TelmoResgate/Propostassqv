import { RESEARCH_KEY } from "@/lib/research";

export interface OutscraperRow {
  tier?: string;
  nome?: string;
  cidade?: string;
  query?: string;
  telefone?: string;
  email?: string;
  email_classe?: string;
  emails_todos?: string;
  website?: string;
  website_dominio?: string;
  instagram?: string;
  facebook?: string;
  whatsapp?: string;
  rating?: string;
  reviews?: string;
  foto_google?: string;
  logo_google?: string;
  morada?: string;
  order_links?: string;
  reservation_links?: string;
  fonte_outscraper?: string;
  [key: string]: string | undefined;
}

export interface ExistingLeadRef {
  id: string;
  restaurant: string | null;
  phone: string | null;
  location: string | null;
}

export interface DryRunResult {
  totalRows: number;
  validRows: ParsedLeadPayload[];
  duplicates: { rowNumber: number; name: string; phone: string; reason: string }[];
  errors: { rowNumber: number; reason: string }[];
  emailHoldsCount: number;
}

export interface ParsedLeadPayload {
  restaurant: string;
  location: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logo_url: string | null;
  social: string | null;
  notes: string;
  status: "nova";
  owner_id: string;
  discovery_answers: Record<string, unknown>;
  email_in_hold?: string | null;
}

/** Normaliza telefone para comparação: apenas dígitos, remove +351 inicial */
export function normalizePhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("351") && digits.length > 9) {
    return digits.slice(3);
  }
  return digits;
}

/** Normaliza texto para deduplicação: minúsculas, sem acentos nem pontuação */
export function normalizeText(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Parser simples e seguro de CSV (suporta vírgula e ponto-e-vírgula e aspas) */
export function parseCsv(text: string): Record<string, string>[] {
  const lines = text.split(/\r\n|\n|\r/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const firstLine = lines[0] ?? "";
  const separator = firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";

  const parseLine = (line: string): string[] => {
    const result: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === separator && !inQuotes) {
        result.push(cur.trim());
        cur = "";
      } else {
        cur += char;
      }
    }
    result.push(cur.trim());
    return result;
  };

  const headers = parseLine(firstLine).map((h) =>
    h.toLowerCase().trim().replace(/^["']|["']$/g, "")
  );

  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !line.trim()) continue;
    const values = parseLine(line);
    const row: Record<string, string> = {};
    headers.forEach((header, idx) => {
      row[header] = values[idx]?.replace(/^["']|["']$/g, "").trim() ?? "";
    });
    rows.push(row);
  }
  return rows;
}

/** Executa o Dry-run com deduplicação estrita e regras de email/foto */
export function executeDryRun(
  rawRows: Record<string, string>[],
  existingLeads: ExistingLeadRef[],
  targetOwnerId: string
): DryRunResult {
  const validRows: ParsedLeadPayload[] = [];
  const duplicates: DryRunResult["duplicates"] = [];
  const errors: DryRunResult["errors"] = [];
  let emailHoldsCount = 0;

  // Índices para deduplicação rápida
  const existingPhones = new Set<string>();
  const existingNameCities = new Set<string>();

  for (const l of existingLeads) {
    const p = normalizePhone(l.phone);
    if (p) existingPhones.add(p);
    const nc = `${normalizeText(l.restaurant)}__${normalizeText(l.location)}`;
    if (l.restaurant) existingNameCities.add(nc);
  }

  // Índices para deduplicação dentro do próprio ficheiro CSV
  const filePhones = new Set<string>();
  const fileNameCities = new Set<string>();

  const today = new Date().toISOString().split("T")[0];

  rawRows.forEach((row, idx) => {
    const rowNumber = idx + 2; // Linha 1 é cabeçalho
    const name = row["nome"] || row["restaurant"] || row["name"] || "";
    if (!name.trim()) {
      errors.push({ rowNumber, reason: "Nome do restaurante em branco" });
      return;
    }

    const phoneRaw = row["telefone"] || row["phone"] || row["whatsapp"] || "";
    const phoneNorm = normalizePhone(phoneRaw);
    const city = row["cidade"] || row["city"] || row["morada"] || "";
    const nameCityKey = `${normalizeText(name)}__${normalizeText(city)}`;

    // 1. Verificação de Duplicado por Telefone
    if (phoneNorm) {
      if (existingPhones.has(phoneNorm) || filePhones.has(phoneNorm)) {
        duplicates.push({
          rowNumber,
          name,
          phone: phoneRaw,
          reason: `Telefone já existente na base de dados ou repetido no CSV (${phoneRaw})`,
        });
        return;
      }
      filePhones.add(phoneNorm);
    }

    // 2. Verificação de Duplicado por Nome + Cidade (quando não houve telefone ou telefone diferente)
    if (existingNameCities.has(nameCityKey) || fileNameCities.has(nameCityKey)) {
      duplicates.push({
        rowNumber,
        name,
        phone: phoneRaw,
        reason: `Restaurante já registado na mesma cidade (${name}, ${city})`,
      });
      return;
    }
    fileNameCities.add(nameCityKey);

    // 3. Regra de Email (Aceita Gmail/Hotmail/domínios normais; apenas classe C ou inválido fica em hold)
    const rawEmail = (row["email"] || "").trim();
    const emailClass = (row["email_classe"] || "").trim();
    let finalEmail: string | null = null;
    let holdNote = "";

    if (rawEmail && rawEmail.includes("@")) {
      if (emailClass === "C_outro_domínio_validar") {
        holdNote = `\nEmail em hold — validar fonte oficial antes de enviar: ${rawEmail}`;
        emailHoldsCount++;
      } else {
        finalEmail = rawEmail;
      }
    }

    // 4. Morada e Localização
    const address = row["morada"] || "";
    const location = [address, city].filter(Boolean).join(", ") || city || null;

    // 5. Imagens (Foto Google e Logótipo)
    const logoGoogle = row["logo_google"]?.trim() || null;
    const fotoGoogle = row["foto_google"]?.trim() || null;
    const logoUrl = logoGoogle || (fotoGoogle && !logoGoogle ? fotoGoogle : null);

    // 6. Redes Sociais
    const socials = [
      row["instagram"] ? `Instagram: ${row["instagram"]}` : null,
      row["facebook"] ? `Facebook: ${row["facebook"]}` : null,
    ]
      .filter(Boolean)
      .join(" | ");

    // 7. Notas Estruturadas
    const noteLines: string[] = [
      `Importado de CSV Outscraper em ${today}.`,
      row["rating"] ? `Google: ${row["rating"]}★ (${row["reviews"] || 0} reviews)` : null,
      row["tier"] ? `Tier: ${row["tier"]}` : null,
      row["query"] ? `Pesquisa: ${row["query"]}` : null,
      row["order_links"] ? `Pedidos: ${row["order_links"]}` : null,
      row["reservation_links"] ? `Reservas: ${row["reservation_links"]}` : null,
      fotoGoogle ? "Imagem Google por validar no preview" : null,
      holdNote ? holdNote.trim() : null,
    ].filter((line): line is string => Boolean(line));

    // 8. discovery_answers preparado para o Raio-X e Foto
    const discoveryAnswers: Record<string, unknown> = {
      [RESEARCH_KEY]: {
        photo_url: fotoGoogle,
      },
      outscraper: {
        tier: row["tier"] || null,
        rating: row["rating"] || null,
        reviews: row["reviews"] || null,
        query: row["query"] || null,
        order_links: row["order_links"] || null,
        reservation_links: row["reservation_links"] || null,
        email_classe: emailClass || null,
        emails_todos: row["emails_todos"] || null,
      },
    };

    validRows.push({
      restaurant: name.trim(),
      location,
      phone: phoneRaw.trim() || null,
      email: finalEmail,
      website: row["website"]?.trim() || null,
      logo_url: logoUrl,
      social: socials || null,
      notes: noteLines.join("\n"),
      status: "nova",
      owner_id: targetOwnerId,
      discovery_answers: discoveryAnswers,
      email_in_hold: holdNote ? rawEmail : null,
    });
  });

  return {
    totalRows: rawRows.length,
    validRows,
    duplicates,
    errors,
    emailHoldsCount,
  };
}
