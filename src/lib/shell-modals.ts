let paletteMounted = false;
let proModalMounted = false;
let paletteLoading = false;
let proModalLoading = false;

interface ShellWindow extends Window {
  __lkPendingPalette?: boolean;
  __lkPendingProModal?: boolean;
  __lkPaletteMounted?: boolean;
  __lkProModalMounted?: boolean;
}

async function mountCommandPalette() {
  if (paletteMounted || paletteLoading) return;
  paletteLoading = true;
  try {
    const [{ createElement }, { createRoot }, { default: CommandPalette }] = await Promise.all([
      import('react'),
      import('react-dom/client'),
      import('../components/layout/CommandPalette'),
    ]);
    const host = document.getElementById('lk-shell-modals');
    if (!host) return;
    const container = document.createElement('div');
    host.appendChild(container);
    createRoot(container).render(createElement(CommandPalette));
    paletteMounted = true;
  } finally {
    paletteLoading = false;
  }
}

async function mountProModal() {
  if (proModalMounted || proModalLoading) return;
  proModalLoading = true;
  try {
    const [{ createElement }, { createRoot }, { default: ProModal }] = await Promise.all([
      import('react'),
      import('react-dom/client'),
      import('../components/layout/ProModal'),
    ]);
    const host = document.getElementById('lk-shell-modals');
    if (!host) return;
    const container = document.createElement('div');
    host.appendChild(container);
    createRoot(container).render(createElement(ProModal));
    proModalMounted = true;
  } finally {
    proModalLoading = false;
  }
}

function scheduleLicenseRevalidation() {
  let hasStoredLicense = false;
  try {
    hasStoredLicense = Boolean(localStorage.getItem('localkit_pro_license'));
  } catch {}
  if (!hasStoredLicense) return;

  const run = () => {
    void import('./license')
      .then((mod) => mod.revalidateStoredLicenseIfDue())
      .catch(() => {});
  };

  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 5000 });
  } else {
    globalThis.setTimeout(run, 3000);
  }
}

export function initShellModals() {
  const win = window as ShellWindow;

  const triggerPalette = () => {
    if (paletteMounted) return;
    win.__lkPendingPalette = true;
    void mountCommandPalette();
  };

  const triggerProModal = () => {
    if (proModalMounted) return;
    win.__lkPendingProModal = true;
    void mountProModal();
  };

  window.addEventListener('open-command-palette', triggerPalette);
  window.addEventListener('open-pro-modal', triggerProModal);
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !paletteMounted) {
      e.preventDefault();
      triggerPalette();
    }
  });

  if (win.__lkPendingPalette) {
    void mountCommandPalette();
  }
  if (win.__lkPendingProModal) {
    void mountProModal();
  }

  scheduleLicenseRevalidation();
}
