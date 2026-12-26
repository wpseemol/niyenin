import type { Locale } from "./config";

/** Footer / chrome CTA — kept outside Dictionary so the label type cannot drift. */
export const COMMUNITY_CTA_LABEL: Record<Locale, string> = {
    en: "Go to Community",
    bn: "কমিউনিটিতে যান",
};

export function communityCtaLabel(locale: Locale): string {
    return COMMUNITY_CTA_LABEL[locale];
}
