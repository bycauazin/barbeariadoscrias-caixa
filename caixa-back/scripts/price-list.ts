/**
 * Reads a shop's own price file for `npm run shop:services` (load-services.ts):
 * "Nome;Preço" or "Nome;Preço;ícone" per line. Pure (no database), so it is
 * unit-tested in __tests__/unit/load-services.test.ts.
 */
import { SERVICE_NAME_MAX } from "../src/shared/constants.ts";
import { SERVICE_ICONS, type ServiceIcon, type ServicePreset } from "../src/shared/servicePresets.ts";

/** "35", "35,00", "R$ 1.234,50", "35.5" → cents. */
export function parsePrice(raw: string): number | null {
  let text = raw.replace(/r\$/i, "").replace(/\s/g, "");
  if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return cents > 0 ? cents : null;
}

export function parseList(content: string): ServicePreset[] {
  const list: ServicePreset[] = [];
  const seen = new Set<string>();
  const problems: string[] = [];
  content.split(/\r?\n/).forEach((line, index) => {
    const text = line.trim();
    if (!text || text.startsWith("#")) return;
    const [rawName = "", rawPrice = "", rawIcon = ""] = text.split(/[;\t]/).map((part) => part.trim());
    if (index === 0 && /^nome$/i.test(rawName)) return;
    const where = `linha ${index + 1}`;
    const name = rawName.replace(/\s+/g, " ");
    const priceCents = parsePrice(rawPrice);
    const icon = (rawIcon || "scissors") as ServiceIcon;
    if (!name || name.length > SERVICE_NAME_MAX) problems.push(`${where}: nome vazio ou com mais de ${SERVICE_NAME_MAX} caracteres.`);
    else if (priceCents === null) problems.push(`${where}: preço “${rawPrice}” inválido (use 35 ou 35,00).`);
    else if (!SERVICE_ICONS.includes(icon)) problems.push(`${where}: ícone “${rawIcon}” não existe.`);
    else if (seen.has(name.toLowerCase())) problems.push(`${where}: “${name}” repetido.`);
    else {
      seen.add(name.toLowerCase());
      list.push({ name, priceCents, icon });
    }
  });
  if (problems.length) throw new Error(`O arquivo tem problemas:\n  ${problems.join("\n  ")}`);
  if (list.length === 0) throw new Error("O arquivo não tem nenhum serviço.");
  return list;
}
