import type { BusinessSettings, ConnectedSheetConfig } from '../types';

const SHEET_CONFIG_KEY = 'flash3050_eod_sheet_config';
const BUSINESS_SETTINGS_KEY = 'flash3050_eod_business_settings';

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  businessName: 'K-Electronics',
  businessSubtitle: 'End of Day Payment Receipt',
  currency: 'EGP',
  receiptFooter: 'Thank you for your business. Please keep this receipt for warranty reference.',
  reps: [],
  defaultBranch: '',
};

export function loadSheetConfig(): ConnectedSheetConfig | null {
  try {
    const raw = window.localStorage.getItem(SHEET_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConnectedSheetConfig>;
    if (!parsed.spreadsheetId || !parsed.sheetName) return null;
    return {
      spreadsheetId: parsed.spreadsheetId,
      spreadsheetTitle: parsed.spreadsheetTitle || 'Google Sheet',
      spreadsheetUrl:
        parsed.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/edit`,
      sheetName: parsed.sheetName,
      sheetId: typeof parsed.sheetId === 'number' ? parsed.sheetId : 0,
    };
  } catch {
    return null;
  }
}

export function saveSheetConfig(config: ConnectedSheetConfig | null): void {
  try {
    if (!config) {
      window.localStorage.removeItem(SHEET_CONFIG_KEY);
    } else {
      window.localStorage.setItem(SHEET_CONFIG_KEY, JSON.stringify(config));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadBusinessSettings(): BusinessSettings {
  try {
    const raw = window.localStorage.getItem(BUSINESS_SETTINGS_KEY);
    if (!raw) return DEFAULT_BUSINESS_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<BusinessSettings>;
    const rawName = parsed.businessName?.trim();
    const businessName =
      !rawName || rawName === 'Flash3050 Service Center'
        ? DEFAULT_BUSINESS_SETTINGS.businessName
        : rawName;
    return {
      businessName,
      businessSubtitle: parsed.businessSubtitle ?? DEFAULT_BUSINESS_SETTINGS.businessSubtitle,
      currency: parsed.currency?.trim() || DEFAULT_BUSINESS_SETTINGS.currency,
      receiptFooter: parsed.receiptFooter ?? DEFAULT_BUSINESS_SETTINGS.receiptFooter,
      reps: Array.isArray(parsed.reps) ? parsed.reps.filter((r) => typeof r === 'string' && r.trim()) : [],
      defaultBranch: typeof parsed.defaultBranch === 'string' ? parsed.defaultBranch : '',
    };
  } catch {
    return DEFAULT_BUSINESS_SETTINGS;
  }
}

export function saveBusinessSettings(settings: BusinessSettings): void {
  try {
    window.localStorage.setItem(BUSINESS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
