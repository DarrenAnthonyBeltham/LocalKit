export interface MonetizationConfig {
  adsenseClient: string;
  adsenseFooterSlot: string;
  adsenseInContentSlot: string;
  gptRewardedSlot: string;
  cmpScriptUrl: string;
  plausibleDomain: string;
  plausibleSrc: string;
  umamiWebsiteId: string;
  umamiSrc: string;
  checkoutUrl: string;
  proPriceLabel: string;
  proAnnualCheckoutUrl: string;
  proAnnualPriceLabel: string;
  b2bCheckoutUrl: string;
  b2bPriceLabel: string;
  contactEmail: string;
  siteUrl: string;
  isDev: boolean;
}

export function getMonetizationConfig(): MonetizationConfig {
  return {
    adsenseClient: (
      import.meta.env.PUBLIC_ADSENSE_CLIENT ?? 'ca-pub-9116451577448688'
    ).trim(),
    adsenseFooterSlot: (
      import.meta.env.PUBLIC_ADSENSE_FOOTER_SLOT ?? '6439263600'
    ).trim(),
    adsenseInContentSlot: (
      import.meta.env.PUBLIC_ADSENSE_INCONTENT_SLOT ?? '3772604212'
    ).trim(),
    gptRewardedSlot: (import.meta.env.PUBLIC_GPT_REWARDED_SLOT ?? '').trim(),
    cmpScriptUrl: (import.meta.env.PUBLIC_CMP_SCRIPT_URL ?? '').trim(),
    plausibleDomain: (import.meta.env.PUBLIC_PLAUSIBLE_DOMAIN ?? '').trim(),
    plausibleSrc: (
      import.meta.env.PUBLIC_PLAUSIBLE_SRC ?? 'https://plausible.io/js/script.js'
    ).trim(),
    umamiWebsiteId: (import.meta.env.PUBLIC_UMAMI_WEBSITE_ID ?? '').trim(),
    umamiSrc: (
      import.meta.env.PUBLIC_UMAMI_SRC ?? 'https://cloud.umami.is/script.js'
    ).trim(),
    checkoutUrl: (
      import.meta.env.PUBLIC_CHECKOUT_URL ??
      'https://coredigital.gumroad.com/l/localkit-pro-lifetime'
    ).trim(),
    proPriceLabel: (import.meta.env.PUBLIC_PRO_PRICE ?? '$10').trim() || '$10',
    proAnnualCheckoutUrl: (
      import.meta.env.PUBLIC_ANNUAL_CHECKOUT_URL ??
      'https://coredigital.gumroad.com/l/localkit-pro-annual'
    ).trim(),
    proAnnualPriceLabel: (
      import.meta.env.PUBLIC_PRO_ANNUAL_PRICE ?? '$5/yr'
    ).trim() || '$5/yr',
    b2bCheckoutUrl: (import.meta.env.PUBLIC_B2B_CHECKOUT_URL ?? '').trim(),
    b2bPriceLabel: (import.meta.env.PUBLIC_B2B_PRICE ?? '$99/yr').trim() || '$99/yr',
    contactEmail: (
      import.meta.env.PUBLIC_CONTACT_EMAIL ?? 'team.coredigital.id@gmail.com'
    ).trim(),
    siteUrl: (
      import.meta.env.SITE ?? 'https://localkit-seven.vercel.app'
    ).replace(/\/+$/, ''),
    isDev: Boolean(import.meta.env.DEV),
  };
}

interface GptSlot {
  addService: (service: unknown) => GptSlot;
}

interface GptRewardedReadyEvent {
  makeRewardedVisible: () => void;
}

interface GptPubAdsService {
  addEventListener: (eventName: string, handler: (event: unknown) => void) => void;
  removeEventListener?: (eventName: string, handler: (event: unknown) => void) => void;
}

interface GoogleTagApi {
  cmd: Array<() => void>;
  enums?: {
    OutOfPageFormat?: {
      REWARDED?: unknown;
    };
  };
  defineOutOfPageSlot?: (adUnitPath: string, format: unknown) => GptSlot | null;
  pubads?: () => GptPubAdsService;
  enableServices?: () => void;
  display?: (slot: GptSlot) => void;
  destroySlots?: (slots?: GptSlot[]) => boolean;
}

interface GoogleFundingChoicesApi {
  callbackQueue?: Array<() => void>;
  showRevocationMessage?: () => void;
}

declare global {
  interface Window {
    googletag?: GoogleTagApi;
    googlefc?: GoogleFundingChoicesApi;
    adsbygoogle?: Array<Record<string, unknown>>;
    plausible?: (eventName: string, options?: { props?: Record<string, string | number> }) => void;
    umami?: { track: (eventName: string, data?: Record<string, string | number>) => void };
  }
}

export interface RewardedAdOutcome {
  granted: boolean;
  reason: 'granted' | 'dismissed' | 'unavailable' | 'unconfigured';
}

export function requestGoogleRewardedAd(adUnitPath: string): Promise<RewardedAdOutcome> {
  if (typeof window === 'undefined') {
    return Promise.resolve({ granted: false, reason: 'unavailable' });
  }
  if (!adUnitPath) {
    return Promise.resolve({ granted: false, reason: 'unconfigured' });
  }

  return new Promise((resolve) => {
    window.googletag = window.googletag || { cmd: [] };
    let settled = false;
    let activeSlot: GptSlot | null = null;
    let granted = false;

    const finish = (outcome: RewardedAdOutcome) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      if (activeSlot && window.googletag?.destroySlots) {
        try {
          window.googletag.destroySlots([activeSlot]);
        } catch {}
      }
      resolve(outcome);
    };

    const timeoutId = window.setTimeout(() => {
      finish({ granted: false, reason: 'unavailable' });
    }, 15000);

    window.googletag.cmd.push(() => {
      const gt = window.googletag;
      const rewardedFormat = gt?.enums?.OutOfPageFormat?.REWARDED;
      if (!gt?.defineOutOfPageSlot || !gt.pubads || !gt.enableServices || !gt.display || !rewardedFormat) {
        finish({ granted: false, reason: 'unavailable' });
        return;
      }

      activeSlot = gt.defineOutOfPageSlot(adUnitPath, rewardedFormat);
      if (!activeSlot) {
        finish({ granted: false, reason: 'unavailable' });
        return;
      }

      const pubads = gt.pubads();
      activeSlot.addService(pubads);

      const onReady = (evt: unknown) => {
        const readyEvt = evt as GptRewardedReadyEvent;
        if (typeof readyEvt.makeRewardedVisible === 'function') {
          readyEvt.makeRewardedVisible();
        }
      };

      const onGranted = () => {
        granted = true;
      };

      const onClosed = () => {
        if (pubads.removeEventListener) {
          pubads.removeEventListener('rewardedSlotReady', onReady);
          pubads.removeEventListener('rewardedSlotGranted', onGranted);
          pubads.removeEventListener('rewardedSlotClosed', onClosed);
        }
        finish({ granted, reason: granted ? 'granted' : 'dismissed' });
      };

      pubads.addEventListener('rewardedSlotReady', onReady);
      pubads.addEventListener('rewardedSlotGranted', onGranted);
      pubads.addEventListener('rewardedSlotClosed', onClosed);

      gt.enableServices();
      gt.display(activeSlot);
    });
  });
}
