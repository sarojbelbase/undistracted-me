/**
 * Curated list of world currencies, shared by every widget that handles money.
 *
 * Each entry includes the ISO 4217 code, symbol, display name and
 * locale used for Intl.NumberFormat formatting.
 */

export const CURRENCIES = [
  // Top global / most-used
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE' },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP' },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', locale: 'zh-CN' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
  { code: 'CAD', symbol: '$', name: 'Canadian Dollar', locale: 'en-CA' },
  { code: 'AUD', symbol: '$', name: 'Australian Dollar', locale: 'en-AU' },
  { code: 'CHF', symbol: 'Fr', name: 'Swiss Franc', locale: 'de-CH' },
  { code: 'SGD', symbol: '$', name: 'Singapore Dollar', locale: 'en-SG' },
  { code: 'HKD', symbol: '$', name: 'Hong Kong Dollar', locale: 'zh-HK' },
  { code: 'NZD', symbol: '$', name: 'New Zealand Dollar', locale: 'en-NZ' },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won', locale: 'ko-KR' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', locale: 'pt-BR' },
  { code: 'MXN', symbol: '$', name: 'Mexican Peso', locale: 'es-MX' },

  // South Asia
  { code: 'NPR', symbol: 'रू', name: 'Nepalese Rupee', locale: 'ne-NP' },
  { code: 'PKR', symbol: 'Rs', name: 'Pakistani Rupee', locale: 'ur-PK' },
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', locale: 'bn-BD' },
  { code: 'LKR', symbol: 'Rs', name: 'Sri Lankan Rupee', locale: 'si-LK' },

  // Southeast Asia
  { code: 'THB', symbol: '฿', name: 'Thai Baht', locale: 'th-TH' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', locale: 'ms-MY' },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso', locale: 'en-PH' },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', locale: 'id-ID' },
  { code: 'VND', symbol: '₫', name: 'Vietnamese Đồng', locale: 'vi-VN' },

  // East Asia
  { code: 'TWD', symbol: 'NT$', name: 'New Taiwan Dollar', locale: 'zh-TW' },

  // Europe
  { code: 'SEK', symbol: 'kr', name: 'Swedish Krona', locale: 'sv-SE' },
  { code: 'NOK', symbol: 'kr', name: 'Norwegian Krone', locale: 'nb-NO' },
  { code: 'DKK', symbol: 'kr', name: 'Danish Krone', locale: 'da-DK' },
  { code: 'PLN', symbol: 'zł', name: 'Polish Złoty', locale: 'pl-PL' },
  { code: 'CZK', symbol: 'Kč', name: 'Czech Koruna', locale: 'cs-CZ' },
  { code: 'HUF', symbol: 'Ft', name: 'Hungarian Forint', locale: 'hu-HU' },
  { code: 'RON', symbol: 'lei', name: 'Romanian Leu', locale: 'ro-RO' },
  { code: 'UAH', symbol: '₴', name: 'Ukrainian Hryvnia', locale: 'uk-UA' },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira', locale: 'tr-TR' },
  { code: 'RUB', symbol: '₽', name: 'Russian Ruble', locale: 'ru-RU' },
  { code: 'ILS', symbol: '₪', name: 'Israeli Shekel', locale: 'he-IL' },

  // Middle East
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', locale: 'ar-AE' },
  { code: 'SAR', symbol: 'SR', name: 'Saudi Riyal', locale: 'ar-SA' },
  { code: 'QAR', symbol: 'QR', name: 'Qatari Riyal', locale: 'ar-QA' },

  // Latin America
  { code: 'ARS', symbol: '$', name: 'Argentine Peso', locale: 'es-AR' },
  { code: 'CLP', symbol: '$', name: 'Chilean Peso', locale: 'es-CL' },
  { code: 'COP', symbol: '$', name: 'Colombian Peso', locale: 'es-CO' },
  { code: 'PEN', symbol: 'S/', name: 'Peruvian Sol', locale: 'es-PE' },

  // Africa
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', locale: 'en-ZA' },
  { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', locale: 'en-NG' },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling', locale: 'en-KE' },
  { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian Cedi', locale: 'en-GH' },
  { code: 'EGP', symbol: 'E£', name: 'Egyptian Pound', locale: 'ar-EG' },
  { code: 'MAD', symbol: 'د.م.', name: 'Moroccan Dirham', locale: 'ar-MA' },
];

let _amountFormat;

/**
 * Format an amount in the given currency using Intl.NumberFormat.
 * Handles zero-decimal currencies (JPY, KRW, etc.) automatically.
 *
 * @param {number} amount
 * @param {string} currencyCode - ISO 4217 code
 * @param {string} [locale] - Optional locale override
 * @returns {string} Formatted currency string
 */
export function formatAmount(amount, currencyCode, locale) {
  const currency = CURRENCIES.find((c) => c.code === currencyCode);
  const symbol = currency?.symbol ?? currencyCode;

  // Always use en-US number formatting: only the symbol changes per currency.
  // One shared formatter: building an Intl.NumberFormat costs ~1ms each time.
  _amountFormat ??= new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const numberPart = _amountFormat.format(amount);

  return `${symbol}\u00A0${numberPart}`;
}

/**
 * Get the symbol for a currency code (e.g. 'USD' → '$').
 * Returns the code itself if not found.
 */
export function getCurrencySymbol(code) {
  return CURRENCIES.find((c) => c.code === code)?.symbol ?? code;
}

const COMMON = ['USD', 'NPR', 'INR', 'EUR', 'GBP'];

/** How many currencies a list shows before "Show all". */
export const CURRENCY_LIMIT = 5;

/**
 * The currencies as Select options: `first` on top, then the ones people here
 * use most, then the rest. Pass them with `limit={CURRENCY_LIMIT}`.
 */
export function currencyOptions(first = []) {
  const known = new Map(CURRENCIES.map((c) => [c.code, c]));
  const codes = new Set([...first.filter(Boolean), ...COMMON, ...known.keys()]);
  return [...codes].map((code) => {
    const c = known.get(code);
    return { value: code, label: c ? `${c.code} · ${c.name}` : code, short: code };
  });
}

const _moneyFormats = new Map();

/**
 * Money with its own symbol: "$27.15", "Rs 2,500". Whole amounts have no
 * decimals unless `digits` asks for them.
 */
export function formatMoney(amount, currency = 'USD', digits) {
  const min = digits ?? (Number.isInteger(amount) ? 0 : 2);
  const max = digits ?? 2;
  try {
    const key = `${currency}|${min}|${max}`;
    let fmt = _moneyFormats.get(key);
    if (!fmt) {
      fmt = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: min,
        maximumFractionDigits: max,
      });
      _moneyFormats.set(key, fmt);
    }
    return fmt.format(amount);
  } catch {
    return `${currency} ${amount.toFixed(min)}`;
  }
}

/** The sign formatMoney puts in front: "$", "Rs". */
export const moneySign = (currency) => formatMoney(0, currency, 0).replace(/[\d\s\u00A0]/g, '');
