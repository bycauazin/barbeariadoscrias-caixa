import type { ClientList } from "@/types/api";

export type ClientIdentity = Pick<ClientList[number], "id" | "name" | "number">;

export const clientCode = (number: number) => `#${String(number).padStart(4, "0")}`;

const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function matchesClient(client: ClientIdentity, search: string) {
  const query = search.trim();
  if (/^#?\d+$/.test(query)) return client.number === Number(query.replace(/^#/, "")) || fold(client.name).includes(query);
  return fold(client.name).includes(fold(query));
}
