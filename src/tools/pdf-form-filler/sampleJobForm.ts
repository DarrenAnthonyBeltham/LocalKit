import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export async function createSampleJobApplicationPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const form = doc.getForm();

  const page1 = doc.addPage([612, 792]);
  const ink = rgb(0.08, 0.08, 0.1);
  const muted = rgb(0.38, 0.38, 0.42);
  const border = rgb(0.75, 0.75, 0.8);

  page1.drawText('EMPLOYMENT APPLICATION FORM', {
    x: 48,
    y: 736,
    size: 16,
    font: fontBold,
    color: ink,
  });
  page1.drawText('Interactive PDF Form • Fill fields directly and check applicable boxes', {
    x: 48,
    y: 718,
    size: 9.5,
    font: fontRegular,
    color: muted,
  });
  page1.drawLine({
    start: { x: 48, y: 706 },
    end: { x: 564, y: 706 },
    thickness: 1,
    color: border,
  });

  const addTextRow = (
    name: string,
    label: string,
    x: number,
    y: number,
    width: number,
    height = 22
  ) => {
    page1.drawText(label, { x, y: y + height + 5, size: 9, font: fontBold, color: ink });
    const field = form.createTextField(name);
    field.addToPage(page1, {
      x,
      y,
      width,
      height,
      borderWidth: 1,
      borderColor: border,
      backgroundColor: rgb(0.985, 0.985, 0.99),
      textColor: ink,
    });
  };

  addTextRow('full_name', 'Full Name', 48, 648, 250);
  addTextRow('email_address', 'Email Address', 314, 648, 250);
  addTextRow('phone_number', 'Phone Number', 48, 594, 250);
  addTextRow('location', 'City & Country', 314, 594, 250);
  addTextRow('position_applied', 'Position Applied For', 48, 540, 250);
  addTextRow('portfolio_url', 'Portfolio / LinkedIn URL', 314, 540, 250);
  addTextRow('available_start_date', 'Available Start Date (YYYY-MM-DD)', 48, 486, 250);

  page1.drawText('Experience Level', { x: 314, y: 513, size: 9, font: fontBold, color: ink });
  const expDropdown = form.createDropdown('experience_level');
  expDropdown.addOptions([
    'Entry Level (0-2 yrs)',
    'Mid-Level (3-5 yrs)',
    'Senior (6-9 yrs)',
    'Staff / Lead (10+ yrs)',
  ]);
  expDropdown.addToPage(page1, {
    x: 314,
    y: 486,
    width: 250,
    height: 22,
    borderWidth: 1,
    borderColor: border,
    backgroundColor: rgb(0.985, 0.985, 0.99),
    textColor: ink,
  });

  page1.drawText('Employment Preferences', { x: 48, y: 446, size: 10.5, font: fontBold, color: ink });
  const checkboxes: Array<{ name: string; label: string; x: number; y: number }> = [
    { name: 'type_full_time', label: 'Full-Time', x: 48, y: 420 },
    { name: 'type_part_time', label: 'Part-Time', x: 165, y: 420 },
    { name: 'type_contract', label: 'Contract / Freelance', x: 282, y: 420 },
    { name: 'work_remote', label: 'Open to Remote', x: 48, y: 392 },
    { name: 'willing_relocate', label: 'Willing to Relocate', x: 195, y: 392 },
  ];

  for (const box of checkboxes) {
    const cb = form.createCheckBox(box.name);
    cb.addToPage(page1, {
      x: box.x,
      y: box.y,
      width: 14,
      height: 14,
      borderWidth: 1,
      borderColor: ink,
      backgroundColor: rgb(1, 1, 1),
    });
    page1.drawText(box.label, {
      x: box.x + 22,
      y: box.y + 3,
      size: 9.5,
      font: fontRegular,
      color: ink,
    });
  }

  page1.drawText('Authorized to work in target country?', {
    x: 48,
    y: 350,
    size: 10.5,
    font: fontBold,
    color: ink,
  });
  const radioGroup = form.createRadioGroup('work_authorized');
  radioGroup.addOptionToPage('Yes', page1, {
    x: 48,
    y: 324,
    width: 14,
    height: 14,
    borderWidth: 1,
    borderColor: ink,
  });
  page1.drawText('Yes', { x: 68, y: 327, size: 9.5, font: fontRegular, color: ink });
  radioGroup.addOptionToPage('No', page1, {
    x: 130,
    y: 324,
    width: 14,
    height: 14,
    borderWidth: 1,
    borderColor: ink,
  });
  page1.drawText('No', { x: 150, y: 327, size: 9.5, font: fontRegular, color: ink });

  const page2 = doc.addPage([612, 792]);
  page2.drawText('EXPERIENCE & DECLARATION (PAGE 2)', {
    x: 48,
    y: 736,
    size: 13,
    font: fontBold,
    color: ink,
  });
  page2.drawLine({
    start: { x: 48, y: 722 },
    end: { x: 564, y: 722 },
    thickness: 1,
    color: border,
  });

  page2.drawText('Relevant Experience & Key Achievements', {
    x: 48,
    y: 696,
    size: 9.5,
    font: fontBold,
    color: ink,
  });
  const summaryField = form.createTextField('experience_summary');
  summaryField.enableMultiline();
  summaryField.addToPage(page2, {
    x: 48,
    y: 560,
    width: 516,
    height: 128,
    borderWidth: 1,
    borderColor: border,
    backgroundColor: rgb(0.985, 0.985, 0.99),
    textColor: ink,
  });

  page2.drawText('Reference Name', { x: 48, y: 530, size: 9, font: fontBold, color: ink });
  const refName = form.createTextField('reference_name');
  refName.addToPage(page2, {
    x: 48,
    y: 502,
    width: 250,
    height: 22,
    borderWidth: 1,
    borderColor: border,
    backgroundColor: rgb(0.985, 0.985, 0.99),
    textColor: ink,
  });

  page2.drawText('Reference Email / Phone', { x: 314, y: 530, size: 9, font: fontBold, color: ink });
  const refContact = form.createTextField('reference_contact');
  refContact.addToPage(page2, {
    x: 314,
    y: 502,
    width: 250,
    height: 22,
    borderWidth: 1,
    borderColor: border,
    backgroundColor: rgb(0.985, 0.985, 0.99),
    textColor: ink,
  });

  const certifyCb = form.createCheckBox('certify_accurate');
  certifyCb.addToPage(page2, {
    x: 48,
    y: 454,
    width: 14,
    height: 14,
    borderWidth: 1,
    borderColor: ink,
    backgroundColor: rgb(1, 1, 1),
  });
  page2.drawText(
    'I certify that all statements made in this application are true and complete.',
    { x: 70, y: 457, size: 9.5, font: fontRegular, color: ink }
  );

  page2.drawText('Applicant Signature', { x: 48, y: 404, size: 9, font: fontBold, color: ink });
  page2.drawRectangle({
    x: 48,
    y: 344,
    width: 260,
    height: 52,
    borderWidth: 1,
    borderColor: border,
  });

  page2.drawText('Date Signed', { x: 334, y: 404, size: 9, font: fontBold, color: ink });
  const sigDate = form.createTextField('applicant_signature_date');
  sigDate.addToPage(page2, {
    x: 334,
    y: 374,
    width: 230,
    height: 22,
    borderWidth: 1,
    borderColor: border,
    backgroundColor: rgb(0.985, 0.985, 0.99),
    textColor: ink,
  });

  form.updateFieldAppearances(fontRegular);
  const saved = await doc.save();
  return new Uint8Array(saved);
}

export async function createSampleFlatJobFormPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([612, 792]);

  const ink = rgb(0.08, 0.08, 0.1);
  const line = rgb(0.35, 0.35, 0.4);

  page.drawText('CANDIDATE INTAKE FORM (FLAT PDF)', {
    x: 48,
    y: 736,
    size: 15,
    font: fontBold,
    color: ink,
  });
  page.drawText('No embedded AcroForm fields — LocalKit auto-detects boxes and input lines.', {
    x: 48,
    y: 718,
    size: 9.5,
    font: fontRegular,
    color: line,
  });

  const rows: Array<{ label: string; y: number }> = [
    { label: 'Full Name:', y: 660 },
    { label: 'Email Address:', y: 620 },
    { label: 'Phone:', y: 580 },
    { label: 'Location:', y: 540 },
    { label: 'Position Applied For:', y: 500 },
    { label: 'Portfolio URL:', y: 460 },
    { label: 'Start Date:', y: 420 },
  ];

  for (const row of rows) {
    page.drawText(row.label, { x: 48, y: row.y, size: 10.5, font: fontBold, color: ink });
    page.drawLine({
      start: { x: 185, y: row.y - 2 },
      end: { x: 564, y: row.y - 2 },
      thickness: 0.9,
      color: line,
    });
  }

  page.drawText('Work Type & Eligibility:', { x: 48, y: 368, size: 10.5, font: fontBold, color: ink });
  const boxes: Array<{ label: string; x: number; y: number }> = [
    { label: 'Full-Time', x: 48, y: 336 },
    { label: 'Remote', x: 170, y: 336 },
    { label: 'Willing to Relocate', x: 280, y: 336 },
    { label: 'I certify this information is accurate', x: 48, y: 296 },
  ];

  for (const box of boxes) {
    page.drawRectangle({
      x: box.x,
      y: box.y,
      width: 13,
      height: 13,
      borderWidth: 1.2,
      borderColor: ink,
      color: rgb(1, 1, 1),
    });
    page.drawText(box.label, { x: box.x + 22, y: box.y + 2, size: 10, font: fontRegular, color: ink });
  }

  page.drawText('FAMILY DETAILS (AUTO-DETECTED TABLE CELLS)', {
    x: 48,
    y: 256,
    size: 10,
    font: fontBold,
    color: ink,
  });

  const colEdges = [48, 148, 288, 344, 564];
  const rowEdges = [244, 218, 178, 138, 98];
  const colHeaders = ['Relationship', 'Name', 'Age', 'Address'];
  const rowPrefixes = ['Father', 'Mother', ''];

  for (const ry of rowEdges) {
    page.drawLine({
      start: { x: colEdges[0], y: ry },
      end: { x: colEdges[colEdges.length - 1], y: ry },
      thickness: 0.9,
      color: ink,
    });
  }
  for (const cx of colEdges) {
    page.drawLine({
      start: { x: cx, y: rowEdges[rowEdges.length - 1] },
      end: { x: cx, y: rowEdges[0] },
      thickness: 0.9,
      color: ink,
    });
  }
  for (let c = 0; c < colHeaders.length; c += 1) {
    page.drawText(colHeaders[c], {
      x: colEdges[c] + 6,
      y: rowEdges[0] - 16,
      size: 9.5,
      font: fontBold,
      color: ink,
    });
  }
  for (let r = 0; r < rowPrefixes.length; r += 1) {
    if (!rowPrefixes[r]) continue;
    page.drawText(rowPrefixes[r], {
      x: colEdges[0] + 6,
      y: rowEdges[r + 1] - 18,
      size: 9.5,
      font: fontBold,
      color: ink,
    });
  }

  const saved = await doc.save();
  return new Uint8Array(saved);
}
