import type { EmailDadBox } from "../types";
import { cloneDadBox } from "./emailDadLayout";

export type DadBoxTemplate = {
  id: string;
  name: string;
  createdAt: string;
  box: EmailDadBox;
};

const KEY = "asset-builder:dad-box-templates";

export function loadDadBoxTemplates(): DadBoxTemplate[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as DadBoxTemplate[]) : [];
  } catch {
    return [];
  }
}

function writeDadBoxTemplates(list: DadBoxTemplate[]) {
  window.localStorage.setItem(KEY, JSON.stringify(list));
}

export function saveDadBoxTemplate(name: string, box: EmailDadBox): DadBoxTemplate[] {
  const next: DadBoxTemplate = {
    id: `dbt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || "Untitled box",
    createdAt: new Date().toISOString(),
    box: cloneDadBox(box),
  };
  const list = [next, ...loadDadBoxTemplates()];
  writeDadBoxTemplates(list);
  return list;
}

export function deleteDadBoxTemplate(id: string): DadBoxTemplate[] {
  const list = loadDadBoxTemplates().filter((item) => item.id !== id);
  writeDadBoxTemplates(list);
  return list;
}
