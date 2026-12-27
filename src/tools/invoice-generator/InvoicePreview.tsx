import {
  calculateInvoiceTotals,
  formatCurrency,
  type InvoiceData,
  type InvoiceStatus,
} from './types';

interface InvoicePreviewProps {
  data: InvoiceData;
  isPro: boolean;
  qrDataUrl: string;
}

function formatPaymentHost(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const path = parsed.pathname === '/' ? '' : parsed.pathname;
    const combined = `${parsed.host}${path}`;
    return combined.length > 34 ? `${combined.slice(0, 31)}...` : combined;
  } catch {
    return trimmed.length > 34 ? `${trimmed.slice(0, 31)}...` : trimmed;
  }
}

function StatusStamp({
  status,
  inverted = false,
  compact = false,
}: {
  status: InvoiceStatus;
  inverted?: boolean;
  compact?: boolean;
}) {
  if (status === 'NONE') return null;

  const toneClass = inverted
    ? status === 'PAID'
      ? 'border-emerald-400 bg-emerald-950/60 text-emerald-300'
      : status === 'OVERDUE'
        ? 'border-red-400 bg-red-950/60 text-red-300'
        : status === 'DRAFT'
          ? 'border-zinc-500 bg-zinc-800/80 text-zinc-300'
          : 'border-white bg-zinc-900 text-white'
    : status === 'PAID'
      ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
      : status === 'OVERDUE'
        ? 'border-red-700 bg-red-50 text-red-800'
        : status === 'DRAFT'
          ? 'border-zinc-400 bg-zinc-100 text-zinc-600'
          : 'border-zinc-950 bg-white text-zinc-950';

  return (
    <span
      className={`inline-flex items-center border-2 font-mono font-bold uppercase tracking-[0.22em] select-none ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      } ${toneClass}`}
    >
      {status}
    </span>
  );
}

function PaymentQrBlock({
  qrDataUrl,
  paymentUrl,
  compact = false,
}: {
  qrDataUrl: string;
  paymentUrl: string;
  compact?: boolean;
}) {
  if (!qrDataUrl || !paymentUrl.trim()) return null;
  return (
    <div className="inline-flex items-center gap-3 border border-zinc-200 bg-zinc-50/70 p-2">
      <div className="shrink-0 border border-zinc-200 bg-white p-1">
        <img
          src={qrDataUrl}
          alt="Payment QR Code"
          className={compact ? 'h-14 w-14 block' : 'h-16 w-16 block'}
        />
      </div>
      <div className="min-w-0">
        <p className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-zinc-500">
          Scan to Pay
        </p>
        <p className="mt-0.5 max-w-[165px] break-all font-mono text-[10px] leading-snug text-zinc-800">
          {formatPaymentHost(paymentUrl)}
        </p>
      </div>
    </div>
  );
}

export default function InvoicePreview({ data, isPro, qrDataUrl }: InvoicePreviewProps) {
  const totals = calculateInvoiceTotals(data);
  const showLogo = isPro && Boolean(data.logoDataUrl);
  const showSignature = isPro && Boolean(data.signatureDataUrl);
  const showBranding = !data.hideBranding || !isPro;
  const showQr = Boolean(qrDataUrl && data.paymentUrl.trim());

  if (data.template === 'executive') {
    return (
      <div className="print-only-container flex flex-1 flex-col justify-between bg-white text-zinc-950">
        <div>
          <div className="border-b-4 border-zinc-700 bg-zinc-950 px-10 py-8 text-white">
            <div className="flex items-start justify-between gap-6">
              <div>
                {showLogo && (
                  <div className="mb-3 inline-block border border-zinc-700 bg-white px-2.5 py-1.5">
                    <img src={data.logoDataUrl} alt="Logo" className="h-8 max-w-[150px] object-contain" />
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <h2 className="text-2xl font-bold tracking-[0.14em]">INVOICE</h2>
                  <StatusStamp status={data.status} inverted />
                </div>
                <p className="mt-1 font-mono text-sm tabular-nums text-zinc-300">
                  #{data.invoiceNumber}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold text-white">{data.fromName}</p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-300">
                  {data.fromDetails}
                </p>
                <div className="mt-4 inline-block border border-zinc-700 bg-zinc-900 px-4 py-2 text-right">
                  <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                    Balance Due
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-white">
                    {formatCurrency(totals.balanceDue, data.currency)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="px-10 py-8">
            <div className="grid grid-cols-2 gap-5">
              <div className="border border-zinc-200 bg-zinc-50/80 p-4">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">
                  Bill To
                </p>
                <p className="mt-1.5 text-sm font-semibold text-zinc-950">{data.toName}</p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-600">
                  {data.toDetails}
                </p>
              </div>
              <div className="border border-zinc-200 bg-zinc-50/80 p-4">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">
                  Statement Metadata
                </p>
                <div className="mt-2 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Issue Date</span>
                    <span className="font-mono font-semibold tabular-nums text-zinc-950">{data.date}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Due Date</span>
                    <span className="font-mono font-semibold tabular-nums text-zinc-950">{data.dueDate}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Currency</span>
                    <span className="font-mono font-semibold tabular-nums text-zinc-950">{data.currency}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-7 overflow-x-auto print:overflow-visible">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-y border-zinc-900 bg-zinc-100 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-700">
                    <th className="px-3 py-2.5 font-semibold">Description</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Qty</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Rate</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id} className="border-b border-zinc-200/80">
                      <td className="px-3 py-2.5 text-zinc-900">{item.description || 'Item'}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-700">
                        {item.qty}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-700">
                        {formatCurrency(item.rate, data.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-zinc-950">
                        {formatCurrency(item.qty * item.rate, data.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-6 ml-auto w-full max-w-[290px] space-y-1.5 text-sm">
              <div className="flex justify-between px-3 py-0.5">
                <span className="text-zinc-500">Subtotal</span>
                <span className="font-mono tabular-nums text-zinc-900">
                  {formatCurrency(totals.subtotal, data.currency)}
                </span>
              </div>
              {data.discountPercent > 0 && (
                <div className="flex justify-between px-3 py-0.5">
                  <span className="text-zinc-500">Discount ({data.discountPercent}%)</span>
                  <span className="font-mono tabular-nums text-zinc-900">
                    -{formatCurrency(totals.discountAmount, data.currency)}
                  </span>
                </div>
              )}
              {data.taxPercent > 0 && (
                <div className="flex justify-between px-3 py-0.5">
                  <span className="text-zinc-500">Tax ({data.taxPercent}%)</span>
                  <span className="font-mono tabular-nums text-zinc-900">
                    {formatCurrency(totals.taxAmount, data.currency)}
                  </span>
                </div>
              )}
              {totals.amountPaid > 0 && (
                <>
                  <div className="flex justify-between border-t border-zinc-200 px-3 pt-2 pb-0.5 font-medium">
                    <span className="text-zinc-700">Total</span>
                    <span className="font-mono tabular-nums text-zinc-950">
                      {formatCurrency(totals.total, data.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-0.5 text-zinc-600">
                    <span>Deposit / Paid</span>
                    <span className="font-mono tabular-nums">
                      -{formatCurrency(totals.amountPaid, data.currency)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between bg-zinc-950 px-3 py-2.5 text-sm font-bold text-white">
                <span className="font-mono text-xs uppercase tracking-[0.14em]">Balance Due</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.balanceDue, data.currency)}
                </span>
              </div>
            </div>

            {(data.notes || showSignature || showQr) && (
              <div className="mt-9 flex items-end justify-between gap-6 border-t border-zinc-200 pt-6">
                <div className="min-w-0 flex-1 space-y-4">
                  {data.notes && (
                    <div className="border-l-2 border-zinc-950 pl-3">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-600">
                        Notes & Payment Terms
                      </p>
                      <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-600">
                        {data.notes}
                      </p>
                    </div>
                  )}
                  {showQr && <PaymentQrBlock qrDataUrl={qrDataUrl} paymentUrl={data.paymentUrl} />}
                </div>
                {showSignature && (
                  <div className="w-44 shrink-0 text-right">
                    <img
                      src={data.signatureDataUrl}
                      alt="Signature"
                      className="ml-auto mb-1 h-12 max-w-[160px] object-contain"
                    />
                    <div className="border-t border-zinc-400 pt-1 text-xs text-zinc-600">
                      {data.signatureName || data.fromName || 'Authorized Signature'}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {showBranding && (
          <p className="mx-10 mb-6 border-t border-zinc-200 pt-4 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
            Created with LocalKit
          </p>
        )}
      </div>
    );
  }

  if (data.template === 'compact') {
    return (
      <div className="print-only-container flex flex-1 flex-col justify-between bg-white p-7 text-xs text-zinc-950">
        <div>
          <div className="flex items-start justify-between gap-4 border-b-2 border-zinc-950 pb-3.5">
            <div className="flex items-center gap-3">
              {showLogo && (
                <img src={data.logoDataUrl} alt="Logo" className="h-7 max-w-[110px] object-contain" />
              )}
              <h2 className="text-lg font-bold tracking-[0.12em]">INVOICE</h2>
              <StatusStamp status={data.status} compact />
            </div>
            <div className="text-right">
              <p className="font-bold text-zinc-950">{data.fromName}</p>
              <p className="whitespace-pre-line text-[11px] leading-snug text-zinc-600">
                {data.fromDetails}
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 border border-zinc-300 bg-zinc-50">
            <div className="border-b border-r border-zinc-300 px-3 py-2 sm:border-b-0 print:border-b-0">
              <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                Invoice #
              </p>
              <p className="mt-0.5 font-mono font-bold tabular-nums">{data.invoiceNumber}</p>
            </div>
            <div className="border-b border-zinc-300 px-3 py-2 sm:border-b-0 sm:border-r print:border-b-0 print:border-r">
              <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                Issue Date
              </p>
              <p className="mt-0.5 font-mono font-bold tabular-nums">{data.date}</p>
            </div>
            <div className="border-r border-zinc-300 px-3 py-2">
              <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                Due Date
              </p>
              <p className="mt-0.5 font-mono font-bold tabular-nums">{data.dueDate}</p>
            </div>
            <div className="px-3 py-2">
              <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                Currency
              </p>
              <p className="mt-0.5 font-mono font-bold tabular-nums">{data.currency}</p>
            </div>
          </div>

          <div className="mt-3 border border-zinc-200 p-3">
            <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-zinc-500">
              Bill To
            </p>
            <p className="mt-0.5 font-bold text-zinc-950">{data.toName}</p>
            <p className="mt-0.5 whitespace-pre-line text-[11px] leading-snug text-zinc-600">
              {data.toDetails}
            </p>
          </div>

          <div className="mt-4 overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-zinc-950 text-left font-mono text-[10px] uppercase tracking-wider text-white">
                  <th className="px-2.5 py-2 font-semibold">Description</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Qty</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Rate</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item, idx) => (
                  <tr
                    key={item.id}
                    className={
                      idx % 2 === 1
                        ? 'border-b border-zinc-200 bg-zinc-50/90'
                        : 'border-b border-zinc-200'
                    }
                  >
                    <td className="px-2.5 py-1.5 text-zinc-900">{item.description || 'Item'}</td>
                    <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-zinc-700">
                      {item.qty}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-zinc-700">
                      {formatCurrency(item.rate, data.currency)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-mono font-bold tabular-nums text-zinc-950">
                      {formatCurrency(item.qty * item.rate, data.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex items-start justify-between gap-5">
            <div className="min-w-0 flex-1 space-y-3">
              {data.notes && (
                <div>
                  <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                    Notes
                  </p>
                  <p className="mt-0.5 whitespace-pre-line text-[11px] leading-snug text-zinc-600">
                    {data.notes}
                  </p>
                </div>
              )}
              {showQr && (
                <PaymentQrBlock qrDataUrl={qrDataUrl} paymentUrl={data.paymentUrl} compact />
              )}
              {showSignature && (
                <div className="w-40 pt-1">
                  <img
                    src={data.signatureDataUrl}
                    alt="Signature"
                    className="mb-1 h-10 max-w-[140px] object-contain"
                  />
                  <div className="border-t border-zinc-400 pt-1 text-[10px] text-zinc-600">
                    {data.signatureName || data.fromName || 'Authorized Signature'}
                  </div>
                </div>
              )}
            </div>

            <div className="w-[240px] shrink-0 border border-zinc-300 text-xs">
              <div className="flex justify-between border-b border-zinc-200 px-3 py-1.5">
                <span className="text-zinc-500">Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.subtotal, data.currency)}
                </span>
              </div>
              {data.discountPercent > 0 && (
                <div className="flex justify-between border-b border-zinc-200 px-3 py-1.5">
                  <span className="text-zinc-500">Discount ({data.discountPercent}%)</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(totals.discountAmount, data.currency)}
                  </span>
                </div>
              )}
              {data.taxPercent > 0 && (
                <div className="flex justify-between border-b border-zinc-200 px-3 py-1.5">
                  <span className="text-zinc-500">Tax ({data.taxPercent}%)</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(totals.taxAmount, data.currency)}
                  </span>
                </div>
              )}
              {totals.amountPaid > 0 && (
                <>
                  <div className="flex justify-between border-b border-zinc-200 px-3 py-1.5 font-medium">
                    <span className="text-zinc-700">Total</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(totals.total, data.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-zinc-200 px-3 py-1.5 text-zinc-600">
                    <span>Deposit / Paid</span>
                    <span className="font-mono tabular-nums">
                      -{formatCurrency(totals.amountPaid, data.currency)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between bg-zinc-950 px-3 py-2 text-xs font-bold text-white">
                <span className="font-mono uppercase tracking-wider">Balance Due</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.balanceDue, data.currency)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {showBranding && (
          <p className="mt-8 border-t border-zinc-200 pt-3 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-400">
            Created with LocalKit
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="print-only-container flex flex-1 flex-col justify-between bg-white p-11 text-zinc-950">
      <div>
        <div className="flex items-start justify-between gap-6 border-b border-zinc-900 pb-7">
          <div>
            {showLogo && (
              <img src={data.logoDataUrl} alt="Logo" className="mb-3 h-10 max-w-[160px] object-contain" />
            )}
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold tracking-[0.12em]">INVOICE</h2>
              <StatusStamp status={data.status} />
            </div>
            <p className="mt-1 font-mono text-sm tabular-nums text-zinc-500">#{data.invoiceNumber}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold text-zinc-950">{data.fromName}</p>
            <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-600">
              {data.fromDetails}
            </p>
          </div>
        </div>

        <div className="mt-7 flex items-start justify-between gap-6 text-sm">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
              Bill To
            </p>
            <p className="mt-1.5 font-semibold text-zinc-950">{data.toName}</p>
            <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-600">
              {data.toDetails}
            </p>
          </div>
          <div className="space-y-1.5 text-right text-xs">
            <p>
              <span className="text-zinc-500">Issue Date</span>{' '}
              <span className="ml-2 font-mono font-semibold tabular-nums text-zinc-950">{data.date}</span>
            </p>
            <p>
              <span className="text-zinc-500">Due Date</span>{' '}
              <span className="ml-2 font-mono font-semibold tabular-nums text-zinc-950">
                {data.dueDate}
              </span>
            </p>
            <p>
              <span className="text-zinc-500">Currency</span>{' '}
              <span className="ml-2 font-mono font-semibold tabular-nums text-zinc-950">
                {data.currency}
              </span>
            </p>
          </div>
        </div>

        <div className="mt-8 overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-300 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                <th className="py-2.5 pr-3 font-semibold">Description</th>
                <th className="py-2.5 text-right font-semibold">Qty</th>
                <th className="py-2.5 text-right font-semibold">Rate</th>
                <th className="py-2.5 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((item) => (
                <tr key={item.id} className="border-b border-zinc-100">
                  <td className="py-3 pr-3 text-zinc-900">{item.description || 'Item'}</td>
                  <td className="py-3 text-right font-mono tabular-nums text-zinc-700">{item.qty}</td>
                  <td className="py-3 text-right font-mono tabular-nums text-zinc-700">
                    {formatCurrency(item.rate, data.currency)}
                  </td>
                  <td className="py-3 text-right font-mono font-semibold tabular-nums text-zinc-950">
                    {formatCurrency(item.qty * item.rate, data.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-7 ml-auto w-full max-w-[270px] space-y-1.5 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-500">Subtotal</span>
            <span className="font-mono tabular-nums text-zinc-900">
              {formatCurrency(totals.subtotal, data.currency)}
            </span>
          </div>
          {data.discountPercent > 0 && (
            <div className="flex justify-between">
              <span className="text-zinc-500">Discount ({data.discountPercent}%)</span>
              <span className="font-mono tabular-nums text-zinc-900">
                -{formatCurrency(totals.discountAmount, data.currency)}
              </span>
            </div>
          )}
          {data.taxPercent > 0 && (
            <div className="flex justify-between">
              <span className="text-zinc-500">Tax ({data.taxPercent}%)</span>
              <span className="font-mono tabular-nums text-zinc-900">
                {formatCurrency(totals.taxAmount, data.currency)}
              </span>
            </div>
          )}
          {totals.amountPaid > 0 && (
            <>
              <div className="flex justify-between border-t border-zinc-200 pt-2 font-medium">
                <span className="text-zinc-700">Total</span>
                <span className="font-mono tabular-nums text-zinc-950">
                  {formatCurrency(totals.total, data.currency)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Deposit / Paid</span>
                <span className="font-mono tabular-nums">
                  -{formatCurrency(totals.amountPaid, data.currency)}
                </span>
              </div>
            </>
          )}
          <div className="flex justify-between border-t-2 border-zinc-950 pt-2.5 text-base font-bold text-zinc-950">
            <span>Balance Due</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(totals.balanceDue, data.currency)}
            </span>
          </div>
        </div>

        {(data.notes || showSignature || showQr) && (
          <div className="mt-10 flex items-end justify-between gap-6 border-t border-zinc-200 pt-6">
            <div className="min-w-0 flex-1 space-y-4">
              {data.notes && (
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                    Notes & Payment Terms
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-600">
                    {data.notes}
                  </p>
                </div>
              )}
              {showQr && <PaymentQrBlock qrDataUrl={qrDataUrl} paymentUrl={data.paymentUrl} />}
            </div>
            {showSignature && (
              <div className="w-44 shrink-0 text-right">
                <img
                  src={data.signatureDataUrl}
                  alt="Signature"
                  className="ml-auto mb-1 h-12 max-w-[160px] object-contain"
                />
                <div className="border-t border-zinc-300 pt-1 text-xs text-zinc-600">
                  {data.signatureName || data.fromName || 'Authorized Signature'}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {showBranding && (
        <p className="mt-10 border-t border-zinc-100 pt-4 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
          Created with LocalKit
        </p>
      )}
    </div>
  );
}
