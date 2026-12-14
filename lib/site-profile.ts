export const contentFields = ["heroEyebrow", "heroTitle", "heroDescription", "ctaTitle", "ctaDescription"];
export const networks = {
  instagram: ["Instagram", "instagram.com"],
  tiktok: ["TikTok", "tiktok.com"],
  telegram: ["Telegram", "t.me"],
  facebook: ["Facebook", "facebook.com"],
  youtube: ["YouTube", "youtube.com"],
} as const;
export type Network = keyof typeof networks;
export type SocialProfiles = Partial<Record<Network | "siteName" | "contactEmail",string>>;
export const generalFields = ["siteName", "contactEmail", "whatsapp", ...Object.keys(networks)];
export function visibleSettings(settings: Record<string,string>, fields: string[]) {
  return Object.fromEntries(fields.map(key => [key, settings[key] || ""]));
}
export function socialLink(network: Network, input?: string) {
  const value = input?.trim();
  if (!value) return "";
  const domain = networks[network][1];
  const username = value.replace(/^@/, "");
  const prefix = ["tiktok", "youtube"].includes(network) ? "@" : "";
  try {
    const url = new URL(/^[\w.-]+$/.test(username) ? "https://" + domain + "/" + prefix + username : value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.pathname === "/") return "";
    if (url.hostname === domain || url.hostname.endsWith("." + domain)) return url.href;
  } catch { return ""; }
  return "";
}
