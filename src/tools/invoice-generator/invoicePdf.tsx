import { Document, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import QRCode from 'qrcode';
import {
  calculateInvoiceTotals,
  formatCurrency,
  type InvoiceData,
  type InvoiceStatus,
} from './types';

function isSupportedPdfImage(dataUrl: string): boolean {
  return /^data:image\/(png|jpe?g);base64,/i.test(dataUrl);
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

function getStampColors(status: InvoiceStatus, inverted = false) {
  if (inverted) {
    if (status === 'PAID') {
      return { borderColor: '#34d399', backgroundColor: '#064e3b', color: '#a7f3d0' };
    }
    if (status === 'OVERDUE') {
      return { borderColor: '#f87171', backgroundColor: '#7f1d1d', color: '#fecaca' };
    }
    if (status === 'DRAFT') {
      return { borderColor: '#71717a', backgroundColor: '#27272a', color: '#d4d4d8' };
    }
    return { borderColor: '#ffffff', backgroundColor: '#18181b', color: '#ffffff' };
  }
  if (status === 'PAID') {
    return { borderColor: '#047857', backgroundColor: '#ecfdf5', color: '#065f46' };
  }
  if (status === 'OVERDUE') {
    return { borderColor: '#b91c1c', backgroundColor: '#fef2f2', color: '#991b1b' };
  }
  if (status === 'DRAFT') {
    return { borderColor: '#a1a1aa', backgroundColor: '#f4f4f5', color: '#52525b' };
  }
  return { borderColor: '#09090b', backgroundColor: '#ffffff', color: '#09090b' };
}

const sharedStyles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stampBox: {
    borderWidth: 1.5,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  stampText: {
    fontFamily: 'Courier-Bold',
    fontSize: 8.5,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
  stampBoxCompact: {
    borderWidth: 1.5,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  stampTextCompact: {
    fontFamily: 'Courier-Bold',
    fontSize: 7.5,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  qrBlock: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#e4e4e7',
    backgroundColor: '#fafafa',
    padding: 6,
    alignSelf: 'flex-start',
  },
  qrImageWrap: {
    borderWidth: 1,
    borderColor: '#e4e4e7',
    backgroundColor: '#ffffff',
    padding: 3,
  },
  qrImage: {
    width: 56,
    height: 56,
  },
  qrImageCompact: {
    width: 48,
    height: 48,
  },
  qrTextWrap: {
    maxWidth: 165,
  },
  qrTitle: {
    fontFamily: 'Courier-Bold',
    fontSize: 7.5,
    color: '#71717a',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  qrUrl: {
    marginTop: 2,
    fontFamily: 'Courier',
    fontSize: 7.5,
    color: '#18181b',
  },
});

const minimalStyles = StyleSheet.create({
  page: {
    padding: 42,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: '#09090b',
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 18,
    borderBottomWidth: 1.5,
    borderBottomColor: '#18181b',
  },
  logo: {
    height: 34,
    maxWidth: 130,
    objectFit: 'contain',
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    fontFamily: 'Helvetica-Bold',
    letterSpacing: 1.6,
    color: '#09090b',
  },
  invoiceNum: {
    marginTop: 3,
    fontFamily: 'Courier',
    fontSize: 10,
    color: '#71717a',
  },
  fromBlock: {
    alignItems: 'flex-end',
    maxWidth: 220,
  },
  senderName: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: '#09090b',
  },
  mutedRight: {
    marginTop: 3,
    fontSize: 8.5,
    color: '#52525b',
    textAlign: 'right',
    lineHeight: 1.4,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 24,
  },
  billToBlock: {
    maxWidth: 270,
  },
  sectionLabel: {
    fontSize: 7.5,
    fontFamily: 'Courier-Bold',
    color: '#a1a1aa',
    textTransform: 'uppercase',
    letterSpacing: 1.1,
  },
  clientName: {
    marginTop: 4,
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: '#09090b',
  },
  mutedText: {
    marginTop: 3,
    fontSize: 8.5,
    color: '#52525b',
    lineHeight: 1.4,
  },
  datesBlock: {
    alignItems: 'flex-end',
  },
  dateLine: {
    fontSize: 9,
    color: '#71717a',
    marginBottom: 4,
  },
  dateValue: {
    fontFamily: 'Courier-Bold',
    color: '#09090b',
  },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#d4d4d8',
    paddingBottom: 6,
    marginBottom: 2,
  },
  tableHeaderText: {
    fontSize: 7.5,
    fontFamily: 'Courier-Bold',
    color: '#71717a',
    textTransform: 'uppercase',
    letterSpacing: 0.9,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#f4f4f5',
    paddingVertical: 8,
  },
  colDesc: { width: '50%', paddingRight: 8 },
  colQty: { width: '12%', textAlign: 'right', fontFamily: 'Courier' },
  colRate: { width: '19%', textAlign: 'right', fontFamily: 'Courier' },
  colAmt: { width: '19%', textAlign: 'right', fontFamily: 'Courier' },
  cellBold: {
    fontFamily: 'Courier-Bold',
  },
  totalsWrapper: {
    marginTop: 18,
    alignItems: 'flex-end',
  },
  totalsBox: {
    width: 240,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
    fontSize: 9.5,
  },
  totalLabel: {
    color: '#71717a',
  },
  totalMono: {
    fontFamily: 'Courier',
    color: '#18181b',
  },
  subtotalDividerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#e4e4e7',
    paddingTop: 6,
    marginTop: 3,
    marginBottom: 5,
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1.5,
    borderTopColor: '#09090b',
    paddingTop: 8,
    marginTop: 4,
    fontSize: 11.5,
    fontFamily: 'Helvetica-Bold',
  },
  grandTotalMono: {
    fontFamily: 'Courier-Bold',
  },
  bottomRow: {
    marginTop: 26,
    borderTopWidth: 1,
    borderTopColor: '#e4e4e7',
    paddingTop: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 20,
  },
  notesBox: {
    flex: 1,
  },
  signatureBox: {
    width: 170,
    alignItems: 'flex-end',
  },
  signatureImage: {
    height: 44,
    maxWidth: 160,
    objectFit: 'contain',
    marginBottom: 4,
  },
  signatureRule: {
    width: 160,
    borderTopWidth: 1,
    borderTopColor: '#d4d4d8',
    paddingTop: 4,
    alignItems: 'flex-end',
  },
  signatureLabel: {
    fontSize: 8.5,
    color: '#52525b',
  },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 42,
    right: 42,
    borderTopWidth: 1,
    borderTopColor: '#f4f4f5',
    paddingTop: 8,
    textAlign: 'center',
    fontFamily: 'Courier',
    fontSize: 7.5,
    letterSpacing: 1,
    color: '#a1a1aa',
  },
});

const executiveStyles = StyleSheet.create({
  page: {
    padding: 0,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: '#09090b',
    backgroundColor: '#ffffff',
  },
  banner: {
    backgroundColor: '#09090b',
    borderBottomWidth: 4,
    borderBottomColor: '#3f3f46',
    paddingHorizontal: 36,
    paddingVertical: 26,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  logoWrap: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  logo: {
    height: 28,
    maxWidth: 120,
    objectFit: 'contain',
  },
  title: {
    fontSize: 22,
    fontFamily: 'Helvetica-Bold',
    color: '#ffffff',
    letterSpacing: 2,
  },
  invoiceNum: {
    marginTop: 5,
    fontSize: 10,
    color: '#d4d4d8',
    fontFamily: 'Courier',
  },
  bannerRight: {
    alignItems: 'flex-end',
    maxWidth: 230,
  },
  senderName: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: '#ffffff',
  },
  senderDetails: {
    marginTop: 3,
    fontSize: 8.5,
    color: '#d4d4d8',
    textAlign: 'right',
    lineHeight: 1.4,
  },
  amountPill: {
    marginTop: 12,
    backgroundColor: '#18181b',
    borderWidth: 1,
    borderColor: '#3f3f46',
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'flex-end',
  },
  amountPillLabel: {
    fontFamily: 'Courier-Bold',
    fontSize: 7,
    color: '#a1a1aa',
    textTransform: 'uppercase',
    letterSpacing: 1.1,
  },
  amountPillValue: {
    marginTop: 2,
    fontSize: 13,
    fontFamily: 'Courier-Bold',
    color: '#ffffff',
  },
  body: {
    paddingHorizontal: 36,
    paddingTop: 24,
    paddingBottom: 50,
  },
  cardsRow: {
    flexDirection: 'row',
    gap: 14,
    marginBottom: 22,
  },
  card: {
    flex: 1,
    backgroundColor: '#fafafa',
    borderWidth: 1,
    borderColor: '#e4e4e7',
    padding: 12,
  },
  cardLabel: {
    fontSize: 7.5,
    fontFamily: 'Courier-Bold',
    color: '#71717a',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 10.5,
    fontFamily: 'Helvetica-Bold',
    color: '#09090b',
  },
  cardText: {
    marginTop: 3,
    fontSize: 8.5,
    color: '#52525b',
    lineHeight: 1.4,
  },
  metaGridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
    fontSize: 9,
  },
  metaKey: {
    color: '#71717a',
  },
  metaVal: {
    fontFamily: 'Courier-Bold',
    color: '#09090b',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f4f4f5',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#18181b',
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 2,
  },
  tableHeaderText: {
    fontSize: 7.5,
    fontFamily: 'Courier-Bold',
    color: '#3f3f46',
    textTransform: 'uppercase',
    letterSpacing: 0.9,
  },
  tableRow: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e4e4e7',
  },
  colDesc: { width: '50%', paddingRight: 8 },
  colQty: { width: '12%', textAlign: 'right', fontFamily: 'Courier' },
  colRate: { width: '19%', textAlign: 'right', fontFamily: 'Courier' },
  colAmt: { width: '19%', textAlign: 'right', fontFamily: 'Courier' },
  cellBold: {
    fontFamily: 'Courier-Bold',
  },
  totalsWrapper: {
    marginTop: 18,
    alignItems: 'flex-end',
  },
  totalsBox: {
    width: 245,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
    paddingHorizontal: 8,
    fontSize: 9.5,
  },
  totalLabel: {
    color: '#71717a',
  },
  totalMono: {
    fontFamily: 'Courier',
    color: '#18181b',
  },
  subtotalDividerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#e4e4e7',
    paddingTop: 6,
    paddingHorizontal: 8,
    marginTop: 3,
    marginBottom: 5,
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
  },
  grandTotalBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#09090b',
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 4,
    fontSize: 10.5,
    fontFamily: 'Courier-Bold',
    color: '#ffffff',
  },
  bottomRow: {
    marginTop: 26,
    borderTopWidth: 1,
    borderTopColor: '#e4e4e7',
    paddingTop: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 20,
  },
  notesBox: {
    flex: 1,
  },
  notesInner: {
    borderLeftWidth: 2,
    borderLeftColor: '#09090b',
    paddingLeft: 10,
  },
  notesLabel: {
    fontSize: 7.5,
    fontFamily: 'Courier-Bold',
    color: '#52525b',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 3,
  },
  notesText: {
    fontSize: 8.5,
    color: '#52525b',
    lineHeight: 1.4,
  },
  signatureBox: {
    width: 170,
    alignItems: 'flex-end',
  },
  signatureImage: {
    height: 44,
    maxWidth: 160,
    objectFit: 'contain',
    marginBottom: 4,
  },
  signatureRule: {
    width: 160,
    borderTopWidth: 1,
    borderTopColor: '#a1a1aa',
    paddingTop: 4,
    alignItems: 'flex-end',
  },
  signatureLabel: {
    fontSize: 8.5,
    color: '#52525b',
  },
  footer: {
    position: 'absolute',
    bottom: 20,
    left: 36,
    right: 36,
    borderTopWidth: 1,
    borderTopColor: '#e4e4e7',
    paddingTop: 8,
    textAlign: 'center',
    fontFamily: 'Courier',
    fontSize: 7.5,
    letterSpacing: 1,
    color: '#a1a1aa',
  },
});

const compactStyles = StyleSheet.create({
  page: {
    padding: 26,
    fontFamily: 'Helvetica',
    fontSize: 9,
    color: '#09090b',
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: '#09090b',
    paddingBottom: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logo: {
    height: 26,
    maxWidth: 90,
    objectFit: 'contain',
  },
  title: {
    fontSize: 16,
    fontFamily: 'Helvetica-Bold',
    letterSpacing: 1.2,
  },
  senderBlock: {
    alignItems: 'flex-end',
    maxWidth: 240,
  },
  senderName: {
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
  },
  senderDetails: {
    fontSize: 8,
    color: '#52525b',
    textAlign: 'right',
    lineHeight: 1.3,
  },
  metaStrip: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#d4d4d8',
    backgroundColor: '#fafafa',
    marginTop: 10,
    marginBottom: 10,
  },
  metaCell: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRightWidth: 1,
    borderRightColor: '#d4d4d8',
  },
  metaCellLast: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  metaLabel: {
    fontSize: 7,
    fontFamily: 'Courier-Bold',
    color: '#71717a',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  metaValue: {
    marginTop: 2,
    fontSize: 8.5,
    fontFamily: 'Courier-Bold',
    color: '#09090b',
  },
  billToBox: {
    borderWidth: 1,
    borderColor: '#e4e4e7',
    padding: 8,
    marginBottom: 12,
  },
  billToName: {
    marginTop: 2,
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
  },
  billToDetails: {
    marginTop: 2,
    fontSize: 8.5,
    color: '#52525b',
    lineHeight: 1.3,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#09090b',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  tableHeaderText: {
    fontSize: 7.5,
    fontFamily: 'Courier-Bold',
    color: '#ffffff',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  tableRow: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#e4e4e7',
  },
  tableRowAlt: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#e4e4e7',
    backgroundColor: '#fafafa',
  },
  colDesc: { width: '52%', paddingRight: 6 },
  colQty: { width: '10%', textAlign: 'right', fontFamily: 'Courier' },
  colRate: { width: '19%', textAlign: 'right', fontFamily: 'Courier' },
  colAmt: { width: '19%', textAlign: 'right', fontFamily: 'Courier' },
  cellBold: {
    fontFamily: 'Courier-Bold',
  },
  summaryAndNotes: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
  },
  leftColumn: {
    flex: 1,
  },
  notesText: {
    marginTop: 2,
    fontSize: 8,
    color: '#52525b',
    lineHeight: 1.35,
  },
  signatureBlock: {
    marginTop: 12,
    width: 150,
  },
  signatureImage: {
    height: 36,
    maxWidth: 140,
    objectFit: 'contain',
    marginBottom: 3,
  },
  signatureRule: {
    borderTopWidth: 1,
    borderTopColor: '#a1a1aa',
    paddingTop: 3,
  },
  signatureLabel: {
    fontSize: 7.5,
    color: '#71717a',
  },
  totalsBox: {
    width: 215,
    borderWidth: 1,
    borderColor: '#d4d4d8',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#e4e4e7',
    fontSize: 8.5,
  },
  totalLabel: {
    color: '#71717a',
  },
  totalMono: {
    fontFamily: 'Courier',
    color: '#18181b',
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: '#09090b',
    color: '#ffffff',
    fontSize: 9.5,
    fontFamily: 'Courier-Bold',
  },
  footer: {
    position: 'absolute',
    bottom: 16,
    left: 26,
    right: 26,
    borderTopWidth: 1,
    borderTopColor: '#e4e4e7',
    paddingTop: 6,
    textAlign: 'center',
    fontFamily: 'Courier',
    fontSize: 7,
    letterSpacing: 1,
    color: '#a1a1aa',
  },
});

function PdfStatusStamp({
  status,
  inverted = false,
  compact = false,
}: {
  status: InvoiceStatus;
  inverted?: boolean;
  compact?: boolean;
}) {
  if (status === 'NONE') return null;
  const colors = getStampColors(status, inverted);
  return (
    <View
      style={[
        compact ? sharedStyles.stampBoxCompact : sharedStyles.stampBox,
        {
          borderColor: colors.borderColor,
          backgroundColor: colors.backgroundColor,
        },
      ]}
    >
      <Text
        style={[
          compact ? sharedStyles.stampTextCompact : sharedStyles.stampText,
          { color: colors.color },
        ]}
      >
        {status}
      </Text>
    </View>
  );
}

function PdfQrBlock({
  qrDataUrl,
  paymentUrl,
  compact = false,
}: {
  qrDataUrl: string;
  paymentUrl: string;
  compact?: boolean;
}) {
  if (!isSupportedPdfImage(qrDataUrl) || !paymentUrl.trim()) return null;
  return (
    <View style={sharedStyles.qrBlock} wrap={false}>
      <View style={sharedStyles.qrImageWrap}>
        <Image
          src={qrDataUrl}
          style={compact ? sharedStyles.qrImageCompact : sharedStyles.qrImage}
        />
      </View>
      <View style={sharedStyles.qrTextWrap}>
        <Text style={sharedStyles.qrTitle}>Scan to Pay</Text>
        <Text style={sharedStyles.qrUrl}>{formatPaymentHost(paymentUrl)}</Text>
      </View>
    </View>
  );
}

function buildMinimalPage(data: InvoiceData, isPro: boolean, qrDataUrl: string) {
  const totals = calculateInvoiceTotals(data);
  const showLogo = isPro && isSupportedPdfImage(data.logoDataUrl);
  const showSignature = isPro && isSupportedPdfImage(data.signatureDataUrl);
  const showBranding = !data.hideBranding || !isPro;
  const showQr = isSupportedPdfImage(qrDataUrl) && Boolean(data.paymentUrl.trim());
  const pageSize = data.paperSize === 'LETTER' ? 'LETTER' : 'A4';

  return (
    <Page size={pageSize} style={minimalStyles.page}>
      <View style={minimalStyles.header}>
        <View>
          {showLogo && <Image src={data.logoDataUrl} style={minimalStyles.logo} />}
          <View style={sharedStyles.titleRow}>
            <Text style={minimalStyles.title}>INVOICE</Text>
            <PdfStatusStamp status={data.status} />
          </View>
          <Text style={minimalStyles.invoiceNum}>#{data.invoiceNumber}</Text>
        </View>
        <View style={minimalStyles.fromBlock}>
          <Text style={minimalStyles.senderName}>{data.fromName}</Text>
          {data.fromDetails ? <Text style={minimalStyles.mutedRight}>{data.fromDetails}</Text> : null}
        </View>
      </View>

      <View style={minimalStyles.metaRow}>
        <View style={minimalStyles.billToBlock}>
          <Text style={minimalStyles.sectionLabel}>Bill To</Text>
          <Text style={minimalStyles.clientName}>{data.toName}</Text>
          {data.toDetails ? <Text style={minimalStyles.mutedText}>{data.toDetails}</Text> : null}
        </View>
        <View style={minimalStyles.datesBlock}>
          <Text style={minimalStyles.dateLine}>
            Issue Date: <Text style={minimalStyles.dateValue}>{data.date}</Text>
          </Text>
          <Text style={minimalStyles.dateLine}>
            Due Date: <Text style={minimalStyles.dateValue}>{data.dueDate}</Text>
          </Text>
          <Text style={minimalStyles.dateLine}>
            Currency: <Text style={minimalStyles.dateValue}>{data.currency}</Text>
          </Text>
        </View>
      </View>

      <View style={minimalStyles.tableHeader}>
        <Text style={[minimalStyles.tableHeaderText, minimalStyles.colDesc]}>Description</Text>
        <Text style={[minimalStyles.tableHeaderText, minimalStyles.colQty]}>Qty</Text>
        <Text style={[minimalStyles.tableHeaderText, minimalStyles.colRate]}>Rate</Text>
        <Text style={[minimalStyles.tableHeaderText, minimalStyles.colAmt]}>Amount</Text>
      </View>

      {data.items.map((item) => (
        <View key={item.id} style={minimalStyles.tableRow} wrap={false}>
          <Text style={minimalStyles.colDesc}>{item.description || 'Item'}</Text>
          <Text style={minimalStyles.colQty}>{item.qty}</Text>
          <Text style={minimalStyles.colRate}>{formatCurrency(item.rate, data.currency)}</Text>
          <Text style={[minimalStyles.colAmt, minimalStyles.cellBold]}>
            {formatCurrency(item.qty * item.rate, data.currency)}
          </Text>
        </View>
      ))}

      <View style={minimalStyles.totalsWrapper}>
        <View style={minimalStyles.totalsBox}>
          <View style={minimalStyles.totalRow}>
            <Text style={minimalStyles.totalLabel}>Subtotal</Text>
            <Text style={minimalStyles.totalMono}>{formatCurrency(totals.subtotal, data.currency)}</Text>
          </View>
          {data.discountPercent > 0 && (
            <View style={minimalStyles.totalRow}>
              <Text style={minimalStyles.totalLabel}>Discount ({data.discountPercent}%)</Text>
              <Text style={minimalStyles.totalMono}>
                -{formatCurrency(totals.discountAmount, data.currency)}
              </Text>
            </View>
          )}
          {data.taxPercent > 0 && (
            <View style={minimalStyles.totalRow}>
              <Text style={minimalStyles.totalLabel}>Tax ({data.taxPercent}%)</Text>
              <Text style={minimalStyles.totalMono}>
                {formatCurrency(totals.taxAmount, data.currency)}
              </Text>
            </View>
          )}
          {totals.amountPaid > 0 && (
            <>
              <View style={minimalStyles.subtotalDividerRow}>
                <Text>Total</Text>
                <Text style={minimalStyles.grandTotalMono}>
                  {formatCurrency(totals.total, data.currency)}
                </Text>
              </View>
              <View style={minimalStyles.totalRow}>
                <Text style={minimalStyles.totalLabel}>Deposit / Paid</Text>
                <Text style={minimalStyles.totalMono}>
                  -{formatCurrency(totals.amountPaid, data.currency)}
                </Text>
              </View>
            </>
          )}
          <View style={minimalStyles.grandTotalRow}>
            <Text>Balance Due</Text>
            <Text style={minimalStyles.grandTotalMono}>
              {formatCurrency(totals.balanceDue, data.currency)}
            </Text>
          </View>
        </View>
      </View>

      {(data.notes || showSignature || showQr) && (
        <View style={minimalStyles.bottomRow} wrap={false}>
          <View style={minimalStyles.notesBox}>
            {data.notes ? (
              <>
                <Text style={minimalStyles.sectionLabel}>Notes & Payment Terms</Text>
                <Text style={minimalStyles.mutedText}>{data.notes}</Text>
              </>
            ) : null}
            {showQr && <PdfQrBlock qrDataUrl={qrDataUrl} paymentUrl={data.paymentUrl} />}
          </View>
          {showSignature && (
            <View style={minimalStyles.signatureBox}>
              <Image src={data.signatureDataUrl} style={minimalStyles.signatureImage} />
              <View style={minimalStyles.signatureRule}>
                <Text style={minimalStyles.signatureLabel}>
                  {data.signatureName || data.fromName || 'Authorized Signature'}
                </Text>
              </View>
            </View>
          )}
        </View>
      )}

      {showBranding && (
        <Text style={minimalStyles.footer} fixed>
          CREATED WITH LOCALKIT
        </Text>
      )}
    </Page>
  );
}

function buildExecutivePage(data: InvoiceData, isPro: boolean, qrDataUrl: string) {
  const totals = calculateInvoiceTotals(data);
  const showLogo = isPro && isSupportedPdfImage(data.logoDataUrl);
  const showSignature = isPro && isSupportedPdfImage(data.signatureDataUrl);
  const showBranding = !data.hideBranding || !isPro;
  const showQr = isSupportedPdfImage(qrDataUrl) && Boolean(data.paymentUrl.trim());
  const pageSize = data.paperSize === 'LETTER' ? 'LETTER' : 'A4';

  return (
    <Page size={pageSize} style={executiveStyles.page}>
      <View style={executiveStyles.banner}>
        <View>
          {showLogo && (
            <View style={executiveStyles.logoWrap}>
              <Image src={data.logoDataUrl} style={executiveStyles.logo} />
            </View>
          )}
          <View style={sharedStyles.titleRow}>
            <Text style={executiveStyles.title}>INVOICE</Text>
            <PdfStatusStamp status={data.status} inverted />
          </View>
          <Text style={executiveStyles.invoiceNum}>#{data.invoiceNumber}</Text>
        </View>
        <View style={executiveStyles.bannerRight}>
          <Text style={executiveStyles.senderName}>{data.fromName}</Text>
          {data.fromDetails ? (
            <Text style={executiveStyles.senderDetails}>{data.fromDetails}</Text>
          ) : null}
          <View style={executiveStyles.amountPill}>
            <Text style={executiveStyles.amountPillLabel}>Balance Due</Text>
            <Text style={executiveStyles.amountPillValue}>
              {formatCurrency(totals.balanceDue, data.currency)}
            </Text>
          </View>
        </View>
      </View>

      <View style={executiveStyles.body}>
        <View style={executiveStyles.cardsRow}>
          <View style={executiveStyles.card}>
            <Text style={executiveStyles.cardLabel}>Bill To</Text>
            <Text style={executiveStyles.cardTitle}>{data.toName}</Text>
            {data.toDetails ? <Text style={executiveStyles.cardText}>{data.toDetails}</Text> : null}
          </View>
          <View style={executiveStyles.card}>
            <Text style={executiveStyles.cardLabel}>Statement Metadata</Text>
            <View style={executiveStyles.metaGridRow}>
              <Text style={executiveStyles.metaKey}>Issue Date</Text>
              <Text style={executiveStyles.metaVal}>{data.date}</Text>
            </View>
            <View style={executiveStyles.metaGridRow}>
              <Text style={executiveStyles.metaKey}>Due Date</Text>
              <Text style={executiveStyles.metaVal}>{data.dueDate}</Text>
            </View>
            <View style={executiveStyles.metaGridRow}>
              <Text style={executiveStyles.metaKey}>Currency</Text>
              <Text style={executiveStyles.metaVal}>{data.currency}</Text>
            </View>
          </View>
        </View>

        <View style={executiveStyles.tableHeader}>
          <Text style={[executiveStyles.tableHeaderText, executiveStyles.colDesc]}>Description</Text>
          <Text style={[executiveStyles.tableHeaderText, executiveStyles.colQty]}>Qty</Text>
          <Text style={[executiveStyles.tableHeaderText, executiveStyles.colRate]}>Rate</Text>
          <Text style={[executiveStyles.tableHeaderText, executiveStyles.colAmt]}>Amount</Text>
        </View>

        {data.items.map((item) => (
          <View key={item.id} style={executiveStyles.tableRow} wrap={false}>
            <Text style={executiveStyles.colDesc}>{item.description || 'Item'}</Text>
            <Text style={executiveStyles.colQty}>{item.qty}</Text>
            <Text style={executiveStyles.colRate}>{formatCurrency(item.rate, data.currency)}</Text>
            <Text style={[executiveStyles.colAmt, executiveStyles.cellBold]}>
              {formatCurrency(item.qty * item.rate, data.currency)}
            </Text>
          </View>
        ))}

        <View style={executiveStyles.totalsWrapper}>
          <View style={executiveStyles.totalsBox}>
            <View style={executiveStyles.totalRow}>
              <Text style={executiveStyles.totalLabel}>Subtotal</Text>
              <Text style={executiveStyles.totalMono}>
                {formatCurrency(totals.subtotal, data.currency)}
              </Text>
            </View>
            {data.discountPercent > 0 && (
              <View style={executiveStyles.totalRow}>
                <Text style={executiveStyles.totalLabel}>Discount ({data.discountPercent}%)</Text>
                <Text style={executiveStyles.totalMono}>
                  -{formatCurrency(totals.discountAmount, data.currency)}
                </Text>
              </View>
            )}
            {data.taxPercent > 0 && (
              <View style={executiveStyles.totalRow}>
                <Text style={executiveStyles.totalLabel}>Tax ({data.taxPercent}%)</Text>
                <Text style={executiveStyles.totalMono}>
                  {formatCurrency(totals.taxAmount, data.currency)}
                </Text>
              </View>
            )}
            {totals.amountPaid > 0 && (
              <>
                <View style={executiveStyles.subtotalDividerRow}>
                  <Text>Total</Text>
                  <Text style={executiveStyles.cellBold}>
                    {formatCurrency(totals.total, data.currency)}
                  </Text>
                </View>
                <View style={executiveStyles.totalRow}>
                  <Text style={executiveStyles.totalLabel}>Deposit / Paid</Text>
                  <Text style={executiveStyles.totalMono}>
                    -{formatCurrency(totals.amountPaid, data.currency)}
                  </Text>
                </View>
              </>
            )}
            <View style={executiveStyles.grandTotalBar}>
              <Text>BALANCE DUE</Text>
              <Text>{formatCurrency(totals.balanceDue, data.currency)}</Text>
            </View>
          </View>
        </View>

        {(data.notes || showSignature || showQr) && (
          <View style={executiveStyles.bottomRow} wrap={false}>
            <View style={executiveStyles.notesBox}>
              {data.notes ? (
                <View style={executiveStyles.notesInner}>
                  <Text style={executiveStyles.notesLabel}>Notes & Payment Terms</Text>
                  <Text style={executiveStyles.notesText}>{data.notes}</Text>
                </View>
              ) : null}
              {showQr && <PdfQrBlock qrDataUrl={qrDataUrl} paymentUrl={data.paymentUrl} />}
            </View>
            {showSignature && (
              <View style={executiveStyles.signatureBox}>
                <Image src={data.signatureDataUrl} style={executiveStyles.signatureImage} />
                <View style={executiveStyles.signatureRule}>
                  <Text style={executiveStyles.signatureLabel}>
                    {data.signatureName || data.fromName || 'Authorized Signature'}
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}
      </View>

      {showBranding && (
        <Text style={executiveStyles.footer} fixed>
          CREATED WITH LOCALKIT
        </Text>
      )}
    </Page>
  );
}

function buildCompactPage(data: InvoiceData, isPro: boolean, qrDataUrl: string) {
  const totals = calculateInvoiceTotals(data);
  const showLogo = isPro && isSupportedPdfImage(data.logoDataUrl);
  const showSignature = isPro && isSupportedPdfImage(data.signatureDataUrl);
  const showBranding = !data.hideBranding || !isPro;
  const showQr = isSupportedPdfImage(qrDataUrl) && Boolean(data.paymentUrl.trim());
  const pageSize = data.paperSize === 'LETTER' ? 'LETTER' : 'A4';

  return (
    <Page size={pageSize} style={compactStyles.page}>
      <View style={compactStyles.header}>
        <View style={compactStyles.headerLeft}>
          {showLogo && <Image src={data.logoDataUrl} style={compactStyles.logo} />}
          <Text style={compactStyles.title}>INVOICE</Text>
          <PdfStatusStamp status={data.status} compact />
        </View>
        <View style={compactStyles.senderBlock}>
          <Text style={compactStyles.senderName}>{data.fromName}</Text>
          {data.fromDetails ? (
            <Text style={compactStyles.senderDetails}>{data.fromDetails}</Text>
          ) : null}
        </View>
      </View>

      <View style={compactStyles.metaStrip}>
        <View style={compactStyles.metaCell}>
          <Text style={compactStyles.metaLabel}>Invoice #</Text>
          <Text style={compactStyles.metaValue}>{data.invoiceNumber}</Text>
        </View>
        <View style={compactStyles.metaCell}>
          <Text style={compactStyles.metaLabel}>Issue Date</Text>
          <Text style={compactStyles.metaValue}>{data.date}</Text>
        </View>
        <View style={compactStyles.metaCell}>
          <Text style={compactStyles.metaLabel}>Due Date</Text>
          <Text style={compactStyles.metaValue}>{data.dueDate}</Text>
        </View>
        <View style={compactStyles.metaCellLast}>
          <Text style={compactStyles.metaLabel}>Currency</Text>
          <Text style={compactStyles.metaValue}>{data.currency}</Text>
        </View>
      </View>

      <View style={compactStyles.billToBox}>
        <Text style={compactStyles.metaLabel}>Bill To</Text>
        <Text style={compactStyles.billToName}>{data.toName}</Text>
        {data.toDetails ? <Text style={compactStyles.billToDetails}>{data.toDetails}</Text> : null}
      </View>

      <View style={compactStyles.tableHeader}>
        <Text style={[compactStyles.tableHeaderText, compactStyles.colDesc]}>Description</Text>
        <Text style={[compactStyles.tableHeaderText, compactStyles.colQty]}>Qty</Text>
        <Text style={[compactStyles.tableHeaderText, compactStyles.colRate]}>Rate</Text>
        <Text style={[compactStyles.tableHeaderText, compactStyles.colAmt]}>Amount</Text>
      </View>

      {data.items.map((item, idx) => (
        <View
          key={item.id}
          style={idx % 2 === 1 ? compactStyles.tableRowAlt : compactStyles.tableRow}
          wrap={false}
        >
          <Text style={compactStyles.colDesc}>{item.description || 'Item'}</Text>
          <Text style={compactStyles.colQty}>{item.qty}</Text>
          <Text style={compactStyles.colRate}>{formatCurrency(item.rate, data.currency)}</Text>
          <Text style={[compactStyles.colAmt, compactStyles.cellBold]}>
            {formatCurrency(item.qty * item.rate, data.currency)}
          </Text>
        </View>
      ))}

      <View style={compactStyles.summaryAndNotes} wrap={false}>
        <View style={compactStyles.leftColumn}>
          {data.notes ? (
            <>
              <Text style={compactStyles.metaLabel}>Notes</Text>
              <Text style={compactStyles.notesText}>{data.notes}</Text>
            </>
          ) : null}
          {showQr && <PdfQrBlock qrDataUrl={qrDataUrl} paymentUrl={data.paymentUrl} compact />}
          {showSignature && (
            <View style={compactStyles.signatureBlock}>
              <Image src={data.signatureDataUrl} style={compactStyles.signatureImage} />
              <View style={compactStyles.signatureRule}>
                <Text style={compactStyles.signatureLabel}>
                  {data.signatureName || data.fromName || 'Authorized Signature'}
                </Text>
              </View>
            </View>
          )}
        </View>

        <View style={compactStyles.totalsBox}>
          <View style={compactStyles.totalRow}>
            <Text style={compactStyles.totalLabel}>Subtotal</Text>
            <Text style={compactStyles.totalMono}>
              {formatCurrency(totals.subtotal, data.currency)}
            </Text>
          </View>
          {data.discountPercent > 0 && (
            <View style={compactStyles.totalRow}>
              <Text style={compactStyles.totalLabel}>Discount ({data.discountPercent}%)</Text>
              <Text style={compactStyles.totalMono}>
                -{formatCurrency(totals.discountAmount, data.currency)}
              </Text>
            </View>
          )}
          {data.taxPercent > 0 && (
            <View style={compactStyles.totalRow}>
              <Text style={compactStyles.totalLabel}>Tax ({data.taxPercent}%)</Text>
              <Text style={compactStyles.totalMono}>
                {formatCurrency(totals.taxAmount, data.currency)}
              </Text>
            </View>
          )}
          {totals.amountPaid > 0 && (
            <>
              <View style={compactStyles.totalRow}>
                <Text style={compactStyles.cellBold}>Total</Text>
                <Text style={compactStyles.cellBold}>
                  {formatCurrency(totals.total, data.currency)}
                </Text>
              </View>
              <View style={compactStyles.totalRow}>
                <Text style={compactStyles.totalLabel}>Deposit / Paid</Text>
                <Text style={compactStyles.totalMono}>
                  -{formatCurrency(totals.amountPaid, data.currency)}
                </Text>
              </View>
            </>
          )}
          <View style={compactStyles.grandTotalRow}>
            <Text>BALANCE DUE</Text>
            <Text>{formatCurrency(totals.balanceDue, data.currency)}</Text>
          </View>
        </View>
      </View>

      {showBranding && (
        <Text style={compactStyles.footer} fixed>
          CREATED WITH LOCALKIT
        </Text>
      )}
    </Page>
  );
}

export function createInvoicePdfDocument(data: InvoiceData, isPro: boolean, qrDataUrl = '') {
  return (
    <Document
      title={`Invoice ${data.invoiceNumber || 'Document'}`}
      author={data.fromName || 'LocalKit'}
      subject="Invoice"
      creator="LocalKit Invoice Generator"
    >
      {data.template === 'executive'
        ? buildExecutivePage(data, isPro, qrDataUrl)
        : data.template === 'compact'
          ? buildCompactPage(data, isPro, qrDataUrl)
          : buildMinimalPage(data, isPro, qrDataUrl)}
    </Document>
  );
}

export async function generateInvoicePdfBlob(
  data: InvoiceData,
  isPro: boolean,
  qrDataUrl?: string
): Promise<Blob> {
  let resolvedQr = qrDataUrl || '';
  if (!resolvedQr && data.paymentUrl.trim()) {
    resolvedQr = await QRCode.toDataURL(data.paymentUrl.trim(), {
      margin: 1,
      width: 160,
      color: { dark: '#09090b', light: '#ffffff' },
    });
  }
  const doc = createInvoicePdfDocument(data, isPro, resolvedQr);
  return pdf(doc).toBlob();
}
