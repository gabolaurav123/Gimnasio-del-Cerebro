"use client";
import { useEffect } from "react";

const key = "celebration-origin";
const fields = ["utm_source", "utm_medium", "utm_campaign"];
export function useCampaignOrigin(active = true) {
  useEffect(() => {
    if (!active) return;
    const params = new URLSearchParams(location.search);
    const campaign = Object.fromEntries(fields.map((k) => [k, params.get(k)?.slice(0, 80) || ""]));
    try {
      if (Object.values(campaign).some(Boolean))
        sessionStorage.setItem(key, JSON.stringify({ campaign, expires: Date.now() + 30 * 60 * 1000 }));
    } catch {
      /* Campaign attribution is optional. */
    }
  }, [active]);
}
export function currentOrigin() {
  const params = new URLSearchParams(location.search);
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || "null");
    if (saved?.expires > Date.now() && !fields.some((k) => params.has(k))) {
      for (const k of fields) params.set(k, saved.campaign[k] || "");
    }
  } catch {
    /* Use the current URL if storage is disabled. */
  }
  return params;
}
export function clearOrigin() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* No local storage. */
  }
}
