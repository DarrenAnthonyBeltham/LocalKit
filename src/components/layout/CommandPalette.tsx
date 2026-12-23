import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  AlarmClock,
  ArrowLeftRight,
  BookOpen,
  Building2,
  Calculator,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Clock,
  FilePenLine,
  FileSpreadsheet,
  FileStack,
  FileText,
  Flame,
  FolderArchive,
  GraduationCap,
  Home,
  Image,
  KanbanSquare,
  KeyRound,
  Landmark,
  Layers,
  Mail,
  Moon,
  NotebookPen,
  Percent,
  QrCode,
  Receipt,
  Ruler,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Split,
  Sun,
  Timer,
  Type,
  Wallet,
  Wrench,
} from 'lucide-react';
import { TOOL_CATEGORIES, TOOLS_REGISTRY } from '../../lib/tools-registry';

const TOOL_ICON_MAP: Record<string, ComponentType<{ className?: string }>> = {
  'image-compressor': Image,
  'pdf-merger': FileStack,
  'pdf-form-filler': FilePenLine,
  'invoice-generator': FileSpreadsheet,
  'ats-resume': FileText,
  timesheet: Clock,
  'expense-pack': Receipt,
  'split-bills': Split,
  'cover-letter': Mail,
  'job-tracker': KanbanSquare,
  'pay-calculator': Calculator,
  'vcard-qr': QrCode,
  'contract-checklist': ShieldCheck,
  flashcards: Layers,
  citations: BookOpen,
  'gpa-calculator': GraduationCap,
  deadlines: CalendarClock,
  'pdf-notes': NotebookPen,
  'css-animator': Sparkles,
  'budget-tracker': Wallet,
  'rent-splitter': Building2,
  'loan-calculator': Landmark,
  'qr-generator': QrCode,
  'unit-converter': Ruler,
  'currency-converter': ArrowLeftRight,
  'percent-calculator': Percent,
  'date-calculator': CalendarDays,
  'text-toolbox': Type,
  'password-generator': Shield,
  'zip-tools': FolderArchive,
  'timetable-planner': CalendarRange,
  'habit-tracker': Flame,
  'pomodoro-timer': Timer,
  'countdown-reminders': AlarmClock,
  'receipt-warranty-vault': ShieldCheck,
};

interface PaletteItem {
  id: string;
  label: string;
  groupId: string;
  groupLabel: string;
  searchText: string;
  shortcut?: string;
  href?: string;
  icon: ComponentType<{ className?: string }>;
  onSelect?: () => void;
}

function applyThemeToDocument(override: 'light' | 'dark' | null) {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = override === 'dark' || (!override && prefersDark);
  document.documentElement.classList.toggle('dark', isDark);

  const schemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (schemeMeta) {
    schemeMeta.setAttribute('content', override ?? 'light dark');
  }
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', isDark ? '#09090b' : '#fafafa');
  }
  return isDark;
}

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isDark, setIsDark] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));

    const toggleTheme = () => {
      const currentlyDark = document.documentElement.classList.contains('dark');
      const target: 'light' | 'dark' = currentlyDark ? 'light' : 'dark';
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const systemTheme: 'light' | 'dark' = prefersDark ? 'dark' : 'light';
      const nextOverride: 'light' | 'dark' | null = target === systemTheme ? null : target;

      try {
        if (nextOverride === null) {
          localStorage.removeItem('localkit_theme');
        } else {
          localStorage.setItem('localkit_theme', nextOverride);
        }
      } catch {}

      const appliedDark = applyThemeToDocument(nextOverride);
      setIsDark(appliedDark);
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key !== 'localkit_theme') return;
      const stored = e.newValue === 'dark' || e.newValue === 'light' ? e.newValue : null;
      setIsDark(applyThemeToDocument(stored));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };

    const onOpen = () => setOpen(true);

    const win = window as unknown as {
      __lkPendingPalette?: boolean;
      __lkClearShellBuffers?: (kind: 'palette' | 'pro') => void;
    };
    win.__lkClearShellBuffers?.('palette');
    if (win.__lkPendingPalette) {
      win.__lkPendingPalette = false;
      setOpen(true);
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('open-command-palette', onOpen);
    window.addEventListener('toggle-theme', toggleTheme);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('open-command-palette', onOpen);
      window.removeEventListener('toggle-theme', toggleTheme);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setQuery('');
      setActiveIndex(0);
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of TOOL_CATEGORIES) {
      map.set(cat.id, cat.label);
    }
    return map;
  }, []);

  const allItems = useMemo<PaletteItem[]>(() => {
    const toolItems: PaletteItem[] = TOOLS_REGISTRY.map((tool) => {
      const groupLabel = categoryLabelMap.get(tool.category) ?? tool.category;
      return {
        id: tool.slug,
        label: tool.name,
        groupId: tool.category,
        groupLabel,
        searchText: [
          tool.name,
          tool.shortName,
          tool.description,
          groupLabel,
          tool.category,
          tool.shortcut ?? '',
          ...tool.keywords,
        ]
          .join(' ')
          .toLowerCase(),
        shortcut: tool.shortcut,
        href: tool.href,
        icon: TOOL_ICON_MAP[tool.slug] ?? Wrench,
      };
    });

    const actionItems: PaletteItem[] = [
      {
        id: 'launchpad',
        label: 'Launchpad Home',
        groupId: 'actions',
        groupLabel: 'Actions',
        searchText: 'launchpad home index workspaces',
        href: '/',
        icon: Home,
      },
      {
        id: 'toggle-theme',
        label: isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        groupId: 'actions',
        groupLabel: 'Actions',
        searchText: 'theme dark light appearance mode toggle',
        icon: isDark ? Sun : Moon,
        onSelect: () => {
          window.dispatchEvent(new CustomEvent('toggle-theme'));
        },
      },
      {
        id: 'pro-license',
        label: 'LocalKit Pro / License Key',
        groupId: 'actions',
        groupLabel: 'Actions',
        searchText: 'pro license key unlock billing activate',
        icon: KeyRound,
        onSelect: () => {
          window.dispatchEvent(new CustomEvent('open-pro-modal'));
        },
      },
    ];

    return [...toolItems, ...actionItems];
  }, [categoryLabelMap, isDark]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter((item) => item.searchText.includes(q));
  }, [allItems, query]);

  const grouped = useMemo(() => {
    const groups: Array<{ id: string; label: string; items: Array<{ item: PaletteItem; flatIndex: number }> }> = [];
    const groupLookup = new Map<string, number>();

    filtered.forEach((item, flatIndex) => {
      const existingIdx = groupLookup.get(item.groupId);
      if (existingIdx === undefined) {
        groupLookup.set(item.groupId, groups.length);
        groups.push({
          id: item.groupId,
          label: item.groupLabel,
          items: [{ item, flatIndex }],
        });
      } else {
        groups[existingIdx].items.push({ item, flatIndex });
      }
    });

    return groups;
  }, [filtered]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const node = itemRefs.current[activeIndex];
    node?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  function executeItem(item: PaletteItem) {
    setOpen(false);
    if (item.href) {
      window.location.href = item.href;
      return;
    }
    item.onSelect?.();
  }

  function isPointerOutside(e: React.PointerEvent<HTMLDialogElement>): boolean {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label="Command palette"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => setOpen(false)}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isPointerOutside(e);
      }}
      onPointerUp={(e) => {
        if (pressedOutsideRef.current && isPointerOutside(e)) {
          setOpen(false);
        }
      }}
      className="no-print mx-auto mt-20 mb-auto w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-0 text-zinc-950 dark:text-zinc-100 shadow-2xl backdrop:bg-black/55 backdrop:backdrop-blur-xs"
    >
      <div className="flex items-center gap-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80 px-3.5 py-2.5">
        <Search className="h-4 w-4 shrink-0 text-zinc-400" />
        <input
          ref={inputRef}
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (filtered.length === 0) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((prev) => (prev + 1) % filtered.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const target = filtered[activeIndex];
              if (target) executeItem(target);
            }
          }}
          placeholder="Jump to workspace or command..."
          aria-label="Search workspaces and commands"
          className="w-full bg-transparent text-sm text-zinc-950 dark:text-white outline-none placeholder:text-zinc-400"
        />
        <kbd className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
          ESC
        </kbd>
      </div>

      <div className="max-h-80 overflow-y-auto p-1.5" role="listbox" aria-label="Commands">
        {grouped.map((group) => (
          <div key={group.id} className="mb-1.5 last:mb-0">
            <div className="px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map(({ item, flatIndex }) => {
                const Icon = item.icon;
                const isActive = flatIndex === activeIndex;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      itemRefs.current[flatIndex] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(flatIndex)}
                    onClick={() => executeItem(item)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      isActive
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                        : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isActive
                            ? 'text-white dark:text-zinc-950'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      />
                      <span className="truncate font-medium">{item.label}</span>
                    </span>

                    {item.shortcut && (
                      <kbd
                        className={`inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded border px-1 font-mono text-[10px] tabular-readout ${
                          isActive
                            ? 'border-zinc-700 bg-zinc-900 text-zinc-200 dark:border-zinc-300 dark:bg-zinc-100 dark:text-zinc-800'
                            : 'border-zinc-200/80 bg-zinc-50 text-zinc-500 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400'
                        }`}
                      >
                        {item.shortcut}
                      </kbd>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <p className="px-3 py-6 text-center font-mono text-xs text-zinc-500">
            No matching commands.
          </p>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]/70 px-3.5 py-2 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
        <span>↑↓ Navigate • ↵ Launch</span>
        <span>ESC Close</span>
      </div>
    </dialog>
  );
}
