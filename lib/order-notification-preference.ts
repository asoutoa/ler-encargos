export type NotificationPreference = "email" | "whatsapp" | "both";
export function isNotificationPreference(value: unknown): value is NotificationPreference {
  return value === "email" || value === "whatsapp" || value === "both";
}
export function usesEmail(value: NotificationPreference) {
  return value === "email" || value === "both";
}
export function usesWhatsApp(value: NotificationPreference) {
  return value === "whatsapp" || value === "both";
}
export function plausibleWhatsAppNumber(value: string) {
  const compact = value.replace(/[\s().-]/g, "");
  if (compact.startsWith("+")) return /^\+[1-9]\d{7,14}$/.test(compact);
  if (compact.startsWith("00")) return /^00[1-9]\d{7,14}$/.test(compact);
  return /^[6-9]\d{8}$/.test(compact);
}
