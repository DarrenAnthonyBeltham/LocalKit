import { getCurrencyMeta } from '../../lib/currencies';
import { formatCurrency, roundAmount } from './receiptParser';
import type { BillSession, CurrencyCode, PersonSettlement, SettlementResult } from './types';

function toMinorUnits(amount: number, currency: CurrencyCode): number {
  const { minorFactor } = getCurrencyMeta(currency);
  return Math.round(amount * minorFactor);
}

function fromMinorUnits(units: number, currency: CurrencyCode): number {
  const { minorFactor } = getCurrencyMeta(currency);
  return units / minorFactor;
}

function distributeMinorUnits(totalUnits: number, weights: number[]): number[] {
  const count = weights.length;
  if (count === 0) return [];
  const totalWeight = weights.reduce((sum, w) => sum + Math.max(0, w), 0);
  if (totalWeight <= 0) {
    const base = Math.trunc(totalUnits / count);
    let rem = totalUnits - base * count;
    return weights.map(() => {
      const add = rem > 0 ? 1 : rem < 0 ? -1 : 0;
      if (rem > 0) rem -= 1;
      if (rem < 0) rem += 1;
      return base + add;
    });
  }

  const rawShares = weights.map((w) => (totalUnits * Math.max(0, w)) / totalWeight);
  const floored = rawShares.map((s) => Math.trunc(s));
  let remainder = totalUnits - floored.reduce((sum, val) => sum + val, 0);

  const rankedIndices = rawShares
    .map((s, idx) => ({ idx, frac: Math.abs(s - floored[idx]) }))
    .sort((a, b) => b.frac - a.frac)
    .map((entry) => entry.idx);

  let cursor = 0;
  while (remainder !== 0 && rankedIndices.length > 0) {
    const targetIdx = rankedIndices[cursor % rankedIndices.length];
    if (remainder > 0) {
      floored[targetIdx] += 1;
      remainder -= 1;
    } else {
      floored[targetIdx] -= 1;
      remainder += 1;
    }
    cursor += 1;
  }

  return floored;
}

export function computeSettlements(session: BillSession): SettlementResult {
  const { currency, participants, items } = session;
  const participantIndex = new Map<string, number>();
  participants.forEach((p, idx) => participantIndex.set(p.id, idx));

  const itemUnitsByPerson = new Array<number>(participants.length).fill(0);
  const itemCountsByPerson = new Array<number>(participants.length).fill(0);
  let itemsUnitsTotal = 0;
  let unassignedItemsCount = 0;
  let unassignedUnits = 0;

  for (const item of items) {
    const units = toMinorUnits(Math.max(0, item.price), currency);
    itemsUnitsTotal += units;
    const validAssignees = item.assignedIds.filter((id) => participantIndex.has(id));
    if (validAssignees.length === 0) {
      unassignedItemsCount += 1;
      unassignedUnits += units;
      continue;
    }

    const perPersonUnits = distributeMinorUnits(
      units,
      validAssignees.map(() => 1)
    );
    validAssignees.forEach((assigneeId, idx) => {
      const pIdx = participantIndex.get(assigneeId);
      if (pIdx !== undefined) {
        itemUnitsByPerson[pIdx] += perPersonUnits[idx];
        itemCountsByPerson[pIdx] += 1;
      }
    });
  }

  const weights =
    session.extraSplitMode === 'equal' || itemUnitsByPerson.every((u) => u === 0)
      ? participants.map(() => 1)
      : itemUnitsByPerson;

  const taxUnits = toMinorUnits(Math.max(0, session.taxAmount), currency);
  const serviceUnits = toMinorUnits(Math.max(0, session.serviceAmount), currency);
  const tipUnits = toMinorUnits(Math.max(0, session.tipAmount), currency);
  const discountUnits = toMinorUnits(Math.max(0, session.discountAmount), currency);

  const taxShares = distributeMinorUnits(taxUnits, weights);
  const serviceShares = distributeMinorUnits(serviceUnits, weights);
  const tipShares = distributeMinorUnits(tipUnits, weights);
  const discountShares = distributeMinorUnits(discountUnits, weights);

  const settlements: PersonSettlement[] = participants.map((participant, idx) => {
    const netUnits = Math.max(
      0,
      itemUnitsByPerson[idx] +
        taxShares[idx] +
        serviceShares[idx] +
        tipShares[idx] -
        discountShares[idx]
    );
    const netTotal = fromMinorUnits(netUnits, currency);
    return {
      participant,
      itemsSubtotal: fromMinorUnits(itemUnitsByPerson[idx], currency),
      taxShare: fromMinorUnits(taxShares[idx], currency),
      serviceShare: fromMinorUnits(serviceShares[idx], currency),
      tipShare: fromMinorUnits(tipShares[idx], currency),
      discountShare: fromMinorUnits(discountShares[idx], currency),
      netTotal,
      owesToPayer: participant.id === session.payerId ? 0 : netTotal,
      itemCount: itemCountsByPerson[idx],
    };
  });

  const itemsTotal = fromMinorUnits(itemsUnitsTotal, currency);
  const extrasUnitsTotal = taxUnits + serviceUnits + tipUnits - discountUnits;
  const grandTotal = fromMinorUnits(Math.max(0, itemsUnitsTotal + extrasUnitsTotal), currency);

  return {
    settlements,
    itemsTotal,
    extrasTotal: fromMinorUnits(extrasUnitsTotal, currency),
    grandTotal,
    unassignedItemsCount,
    unassignedTotal: fromMinorUnits(unassignedUnits, currency),
    deltaFromScanned:
      session.scannedTotal !== null
        ? roundAmount(grandTotal - session.scannedTotal, currency)
        : null,
  };
}

export function buildTextSummary(session: BillSession, result: SettlementResult): string {
  const payer = session.participants.find((p) => p.id === session.payerId);
  const lines: string[] = [
    `${session.title || 'Bill Split'} (${session.date})`,
    `Total: ${formatCurrency(result.grandTotal, session.currency)}${payer ? ` • Paid by ${payer.name}` : ''}`,
    '',
  ];

  for (const s of result.settlements) {
    if (s.participant.id === session.payerId) {
      lines.push(`${s.participant.name} (Payer): ${formatCurrency(s.netTotal, session.currency)}`);
    } else {
      lines.push(
        `${s.participant.name} -> ${payer ? payer.name : 'Payer'}: ${formatCurrency(s.owesToPayer, session.currency)}`
      );
    }
  }

  if (result.unassignedItemsCount > 0) {
    lines.push(
      '',
      `Note: ${result.unassignedItemsCount} item(s) (${formatCurrency(result.unassignedTotal, session.currency)}) not assigned yet.`
    );
  }

  return lines.join('\n');
}

export async function exportSplitSummaryPng(
  session: BillSession,
  result: SettlementResult
): Promise<void> {
  const width = 920;
  const rowHeight = 46;
  const headerHeight = 148;
  const footerHeight = 76;
  const height = headerHeight + Math.max(1, result.settlements.length) * rowHeight + footerHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.fillStyle = '#FAFAFA';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  ctx.fillStyle = '#09090B';
  ctx.font = 'bold 28px Inter, system-ui, sans-serif';
  ctx.fillText(session.title || 'Bill Split Summary', 48, 68);

  const payer = session.participants.find((p) => p.id === session.payerId);
  ctx.fillStyle = '#52525B';
  ctx.font = '15px "JetBrains Mono", monospace';
  ctx.fillText(
    `${session.date}  |  Total: ${formatCurrency(result.grandTotal, session.currency)}  |  Paid by: ${payer?.name || '—'}`,
    48,
    102
  );

  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(48, 126);
  ctx.lineTo(width - 48, 126);
  ctx.stroke();

  result.settlements.forEach((s, idx) => {
    const y = headerHeight + idx * rowHeight + 24;
    const isPayer = s.participant.id === session.payerId;

    ctx.fillStyle = '#09090B';
    ctx.font = 'bold 17px Inter, system-ui, sans-serif';
    ctx.fillText(`${s.participant.name}${isPayer ? ' (Paid)' : ''}`, 48, y);

    ctx.fillStyle = '#71717A';
    ctx.font = '13px "JetBrains Mono", monospace';
    ctx.fillText(
      `Items ${formatCurrency(s.itemsSubtotal, session.currency)}`,
      340,
      y
    );

    ctx.fillStyle = isPayer ? '#18181B' : '#059669';
    ctx.font = 'bold 18px "JetBrains Mono", monospace';
    const rightText = isPayer
      ? formatCurrency(s.netTotal, session.currency)
      : `Owes ${formatCurrency(s.owesToPayer, session.currency)}`;
    const measured = ctx.measureText(rightText).width;
    ctx.fillText(rightText, width - 48 - measured, y);
  });

  ctx.fillStyle = '#71717A';
  ctx.font = '13px "JetBrains Mono", monospace';
  ctx.fillText('Generated locally by LocalKit Split Bills — zero uploads', 48, height - 38);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (res) => (res ? resolve(res) : reject(new Error('Failed to export PNG summary.'))),
      'image/png'
    );
  });
  canvas.width = 0;
  canvas.height = 0;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(session.title || 'bill-split').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  a.click();
  URL.revokeObjectURL(url);
}
