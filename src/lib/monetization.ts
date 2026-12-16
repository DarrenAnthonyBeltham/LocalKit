export interface MonetizationConfig {
  adsenseClient: string;
  adsenseFooterSlot: string;
  gptRewardedSlot: string;
  checkoutUrl: string;
  contactEmail: string;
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
    gptRewardedSlot: (import.meta.env.PUBLIC_GPT_REWARDED_SLOT ?? '').trim(),
    checkoutUrl: (
      import.meta.env.PUBLIC_CHECKOUT_URL ?? 'https://yourstore.gumroad.com/l/localkit-pro'
    ).trim(),
    contactEmail: (
      import.meta.env.PUBLIC_CONTACT_EMAIL ?? 'team.coredigital.id@gmail.com'
    ).trim(),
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

declare global {
  interface Window {
    googletag?: GoogleTagApi;
    adsbygoogle?: Array<Record<string, unknown>>;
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
