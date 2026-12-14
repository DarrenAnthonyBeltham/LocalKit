import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Search, Trash2, UserPlus, Users, X } from 'lucide-react';
import type { ClientProfile } from './types';

interface ClientDirectoryProps {
  clients: ClientProfile[];
  currentToName: string;
  currentToDetails: string;
  onSelectClient: (client: ClientProfile) => void;
  onSaveClient: (client: ClientProfile) => Promise<void>;
  onDeleteClient: (id: string) => Promise<void>;
}

interface DraftClient {
  id: string;
  name: string;
  email: string;
  address: string;
  taxId: string;
  notes: string;
}

const EMPTY_DRAFT: DraftClient = {
  id: '',
  name: '',
  email: '',
  address: '',
  taxId: '',
  notes: '',
};

function parseCurrentBillTo(name: string, details: string): DraftClient {
  const lines = details
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  let email = '';
  let taxId = '';
  const remaining: string[] = [];

  for (const line of lines) {
    if (!email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(line)) {
      email = line;
    } else if (!taxId && /^(tax\s*id|vat)\s*:/i.test(line)) {
      taxId = line.replace(/^(tax\s*id|vat)\s*:/i, '').trim();
    } else {
      remaining.push(line);
    }
  }

  return {
    id: '',
    name: name.trim(),
    email,
    address: remaining.join(', '),
    taxId,
    notes: '',
  };
}

export default function ClientDirectory({
  clients,
  currentToName,
  currentToDetails,
  onSelectClient,
  onSaveClient,
  onDeleteClient,
}: ClientDirectoryProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<DraftClient>(EMPTY_DRAFT);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [appliedId, setAppliedId] = useState('');

  const filteredClients = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return clients;
    return clients.filter((c) =>
      [c.name, c.email, c.address, c.taxId, c.notes].some((field) => field.toLowerCase().includes(term))
    );
  }, [clients, query]);

  function openNewForm() {
    setFormError('');
    setDraft(EMPTY_DRAFT);
    setShowForm(true);
    setIsOpen(true);
  }

  function openFromCurrentInvoice() {
    setFormError('');
    setDraft(parseCurrentBillTo(currentToName, currentToDetails));
    setShowForm(true);
    setIsOpen(true);
  }

  function openEditForm(client: ClientProfile) {
    setFormError('');
    setDraft({
      id: client.id,
      name: client.name,
      email: client.email,
      address: client.address,
      taxId: client.taxId,
      notes: client.notes,
    });
    setShowForm(true);
    setIsOpen(true);
  }

  async function handleSubmit() {
    if (!draft.name.trim()) {
      setFormError('Client name is required.');
      return;
    }
    setFormError('');
    setIsSaving(true);
    try {
      const profile: ClientProfile = {
        id: draft.id || crypto.randomUUID(),
        name: draft.name.trim(),
        email: draft.email.trim(),
        address: draft.address.trim(),
        taxId: draft.taxId.trim(),
        notes: draft.notes.trim(),
        updatedAt: new Date().toISOString(),
      };
      await onSaveClient(profile);
      setShowForm(false);
      setDraft(EMPTY_DRAFT);
    } finally {
      setIsSaving(false);
    }
  }

  function handleApply(client: ClientProfile) {
    onSelectClient(client);
    setAppliedId(client.id);
    window.setTimeout(() => {
      setAppliedId((prev) => (prev === client.id ? '' : prev));
    }, 1500);
  }

  return (
    <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-left text-xs font-medium text-zinc-800 hover:text-zinc-950 dark:text-zinc-200 dark:hover:text-white"
        >
          <Users className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
          <span>Saved Clients</span>
          <span className="rounded border border-zinc-200/80 dark:border-zinc-700/80 bg-white dark:bg-[#09090B] px-1.5 py-0.2 font-mono text-[10px] tabular-nums text-zinc-600 dark:text-zinc-400">
            {clients.length}
          </span>
          {isOpen ? (
            <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
          )}
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={openFromCurrentInvoice}
            className="h-6 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            Save Current
          </button>
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex h-6 items-center gap-1 rounded-md bg-zinc-950 px-2 text-[11px] font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <UserPlus className="h-3 w-3" /> New
          </button>
        </div>
      </div>

      {!isOpen && clients.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {clients.slice(0, 4).map((client) => (
            <button
              key={client.id}
              type="button"
              onClick={() => handleApply(client)}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-0.5 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
            >
              {appliedId === client.id && <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />}
              <span className="max-w-[130px] truncate">{client.name}</span>
            </button>
          ))}
          {clients.length > 4 && (
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="rounded-md px-1.5 py-0.5 font-mono text-[11px] text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              +{clients.length - 4} more
            </button>
          )}
        </div>
      )}

      {isOpen && (
        <div className="mt-3 space-y-2.5 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3">
          {showForm && (
            <div className="space-y-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#09090B] p-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  {draft.id ? 'Edit Client' : 'New Client'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setFormError('');
                  }}
                  aria-label="Close client form"
                  className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {formError && (
                <p className="rounded border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-2 py-1 text-[11px] text-red-700 dark:text-red-300">
                  {formError}
                </p>
              )}

              <div className="grid gap-1.5 sm:grid-cols-2">
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Client / Company Name *"
                  className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-transparent px-2 py-1 text-xs outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                />
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                  placeholder="Billing Email"
                  className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-transparent px-2 py-1 text-xs outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                />
              </div>

              <div className="grid gap-1.5 sm:grid-cols-2">
                <input
                  value={draft.address}
                  onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                  placeholder="Street Address, City"
                  className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-transparent px-2 py-1 text-xs outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                />
                <input
                  value={draft.taxId}
                  onChange={(e) => setDraft({ ...draft, taxId: e.target.value })}
                  placeholder="Tax ID / VAT Number"
                  className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-transparent px-2 py-1 text-xs font-mono outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                />
              </div>

              <input
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                placeholder="Additional notes (optional)"
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-transparent px-2 py-1 text-xs outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
              />

              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="h-7 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSubmit}
                  className="h-7 rounded-md bg-zinc-950 px-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  {isSaving ? 'Saving...' : 'Save Client'}
                </button>
              </div>
            </div>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search saved clients..."
              className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
            />
          </div>

          {filteredClients.length === 0 ? (
            <p className="py-2 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
              {clients.length === 0
                ? 'No saved clients yet. Save the current Bill To or create a new profile.'
                : 'No clients match your search.'}
            </p>
          ) : (
            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
              {filteredClients.map((client) => (
                <div
                  key={client.id}
                  className="flex items-start justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] p-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-zinc-950 dark:text-zinc-100">
                      {client.name}
                    </p>
                    <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                      {[client.email, client.address, client.taxId ? `Tax ID: ${client.taxId}` : '']
                        .filter(Boolean)
                        .join(' · ') || 'No extra details'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleApply(client)}
                      className="rounded-md bg-zinc-950 px-2 py-0.5 text-[11px] font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                    >
                      {appliedId === client.id ? 'Applied' : 'Use'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(client)}
                      className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteClient(client.id)}
                      aria-label={`Delete ${client.name}`}
                      className="rounded-md p-1 text-zinc-400 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
