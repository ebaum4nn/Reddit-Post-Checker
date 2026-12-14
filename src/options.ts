import { DEFAULT_SETTINGS, type Request, type Response, type Settings } from "./types";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $("status");

async function load() {
  const s = (await chrome.storage.local.get(DEFAULT_SETTINGS as unknown as Record<string, unknown>)) as unknown as Settings;
  $<HTMLInputElement>("apiKey").value = s.apiKey;
  $<HTMLInputElement>("model").value = s.model;
  $<HTMLSelectElement>("strictness").value = s.strictness;
}

async function save() {
  const s: Settings = {
    apiKey: $<HTMLInputElement>("apiKey").value.trim(),
    model: $<HTMLInputElement>("model").value.trim() || DEFAULT_SETTINGS.model,
    strictness: $<HTMLSelectElement>("strictness").value as Settings["strictness"],
  };
  await chrome.storage.local.set({ ...s });
  status.textContent = "Saved.";
}

$("save").addEventListener("click", save);
$("test").addEventListener("click", async () => {
  await save();
  status.textContent = "Testing…";
  const res: Response = await chrome.runtime.sendMessage({ type: "testKey" } satisfies Request);
  status.textContent = res.ok ? "Key works." : `Failed: ${res.error}`;
});

load();
