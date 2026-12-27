export interface GuideSection {
  heading: string;
  paragraphs: readonly string[];
  bullets?: readonly string[];
}

export interface GuideArticle {
  slug: string;
  title: string;
  shortTitle: string;
  description: string;
  category: 'Money & Living' | 'Documents & Files' | 'Work & Freelance' | 'Study & Focus' | 'Privacy & Security';
  readingMinutes: number;
  publishedAt: string;
  updatedAt: string;
  relatedToolSlugs: readonly string[];
  keyTakeaways: readonly string[];
  sections: readonly GuideSection[];
}

export const GUIDE_ARTICLES: readonly GuideArticle[] = [
  {
    slug: 'split-restaurant-bill-fairly',
    title: 'How to Split a Restaurant Bill Fairly (Including Tax, Service Charge, and Tip)',
    shortTitle: 'Split Restaurant Bills Fairly',
    description:
      'A practical breakdown of proportional vs. equal splitting, exact penny rounding with the largest-remainder method, and multi-expense trip settlement.',
    category: 'Money & Living',
    readingMinutes: 5,
    publishedAt: '2026-12-27',
    updatedAt: '2026-12-27',
    relatedToolSlugs: ['split-bills', 'percent-calculator', 'rent-splitter'],
    keyTakeaways: [
      'Split tax, service charge, and tip proportionally to each diner’s item subtotal rather than dividing extras equally.',
      'Shared appetizers or pitchers should be split only across the people who ordered them before applying tax.',
      'Use integer minor-unit rounding with largest-remainder allocation so individual shares always sum to the exact receipt total.',
      'For multi-day group trips, combine expenses into a shared ledger to minimize the number of bank transfers.',
    ],
    sections: [
      {
        heading: 'Why Equal Splits Create Friction',
        paragraphs: [
          'Dividing a restaurant check evenly by headcount is quick when everyone orders roughly the same meal, but it breaks down immediately when one person orders a salad and water while another orders steak and cocktails. Even when groups agree to split dishes item by item, confusion usually returns at the bottom of the receipt where sales tax, service charges, discounts, and tips appear.',
          'Adding a flat fraction of the tax to every person penalizes the person with the smallest order. The fairest standard method is proportional allocation: each diner pays the exact percentage of tax, service charge, and tip that matches their share of the pre-tax food and drink subtotal.',
        ],
      },
      {
        heading: 'Step-by-Step Proportional Formula With a Worked Example',
        paragraphs: [
          'Suppose three friends—Alex, Sam, and Jordan—finish dinner with a pre-tax subtotal of $100.00. Alex ordered $50.00 of dishes (50%), Sam ordered $30.00 (30%), and Jordan ordered $20.00 (20%). The restaurant adds a 10% service charge ($10.00) and an 8% tax ($8.00), plus a $12.00 tip, bringing the grand total to $130.00.',
          'Because extra charges total $30.00 across a $100.00 subtotal, every dollar of food carries $0.30 of shared extras. Alex owes $50.00 + $15.00 = $65.00, Sam owes $30.00 + $9.00 = $39.00, and Jordan owes $20.00 + $6.00 = $26.00. The sum is $65.00 + $39.00 + $26.00 = $130.00 exactly.',
        ],
        bullets: [
          'Calculate each person’s item subtotal first, dividing shared dishes only among the diners who shared them.',
          'Divide each person’s subtotal by the bill subtotal to get their proportional weight.',
          'Apply discounts proportionally as negative extras unless a coupon explicitly applies to a single item.',
          'Multiply each weight by the net extras (tax + service + tip minus discounts) and add it back to their subtotal.',
        ],
      },
      {
        heading: 'Preventing Missing Pennies With Largest-Remainder Rounding',
        paragraphs: [
          'When three people split a $10.00 dish equally, naive rounding produces $3.33 × 3 = $9.99, leaving $0.01 unaccounted for. Financial and bill-splitting tools solve this using minor-unit integer arithmetic paired with the largest-remainder method.',
          'Every amount is converted to integer cents (or whole units for zero-decimal currencies such as IDR or JPY). Each person receives the floored integer share first, and any leftover cents are distributed one by one to the participants with the largest fractional remainders. The individual totals are guaranteed to add up to the exact grand total every time.',
        ],
      },
      {
        heading: 'Scanning Receipts vs. Tracking a Whole Trip Ledger',
        paragraphs: [
          'For a single restaurant receipt, running browser-side OCR lets you photograph the paper check, verify each detected line item and tax line, assign participants with one tap, and share a clear breakdown image or text summary. Because thermal paper fades and lighting varies, always compare the sum of scanned items against the printed grand total before sending numbers to your group.',
          'When a group splits several bills over a weekend trip—hotel, fuel, groceries, and dinners—settling after each purchase creates dozens of redundant transfers. Recording every purchase in a group expense ledger computes net balances first and matches the largest debtors with the largest creditors so everyone settles in the fewest possible payments.',
        ],
      },
    ],
  },
  {
    slug: 'compress-images-and-pdfs-under-upload-limits',
    title: 'How to Compress Images and PDFs Under 1 MB or 2 MB Without Losing Readability',
    shortTitle: 'Compress Images & PDFs Safely',
    description:
      'Learn why government portals, job boards, and university forms reject large files, and how binary-search target compression hits strict KB/MB caps locally.',
    category: 'Documents & Files',
    readingMinutes: 5,
    publishedAt: '2026-12-27',
    updatedAt: '2026-12-27',
    relatedToolSlugs: ['image-compressor', 'pdf-merger', 'zip-tools'],
    keyTakeaways: [
      'Phone camera photos often exceed 4–8 MB because of high pixel resolution, not because the content needs that many pixels.',
      'Resizing dimensions first (for example, 1600–2000 px on the longest edge) preserves sharper text than cranking JPEG quality down to 20%.',
      'Scanned PDFs bloat when phone photos are embedded uncompressed; rasterizing and re-encoding at controlled JPEG quality cuts size dramatically.',
      'Binary-search target compression converges in a handful of local passes to hit strict caps like 500 KB, 1 MB, or 2 MB automatically.',
    ],
    sections: [
      {
        heading: 'Why Online Portals Enforce Strict File Size Caps',
        paragraphs: [
          'Job application portals, visa websites, scholarship forms, and HR onboarding systems frequently enforce hard limits such as 500 KB for passport photos or 2 MB for multi-page PDF packets. Modern smartphones capture 12-megapixel to 48-megapixel images by default, meaning even a three-page scanned document easily balloons past 12 MB.',
          'Uploading sensitive identity documents, transcripts, or signed contracts to random online compression websites exposes private data to third-party servers. Modern browsers can decode, resize, quantize, and re-encode both images and PDFs entirely in local memory using Canvas, Web Workers, and client-side PDF libraries.',
        ],
      },
      {
        heading: 'Choose the Right Format and Dimensions Before Lowering Quality',
        paragraphs: [
          'File size is driven by two independent levers: pixel dimensions (width × height) and compression codec efficiency. Dropping a 4000×3000 photo down to 1600×1200 reduces the pixel count by 84% before compression even starts, leaving far more byte budget for crisp edges and legible text.',
          'Format selection matters just as much. Use JPEG or WebP for photographs and scanned paper documents, and use palette-quantized PNG (such as UPNG) for screenshots, UI mockups, logos, and flat diagrams where JPEG compression introduces fuzzy halos around letters.',
        ],
        bullets: [
          'Photographs & scanned forms: JPEG or WebP at 75%–85% quality after capping width around 1600–2000 px.',
          'Screenshots & flat graphics: Quantized PNG keeps sharp lines and transparent backgrounds cleanly.',
          'ID & passport photos: Match the required print dimensions (e.g., 600×600 px for 2×2 in at 300 DPI) rather than exporting a full portrait frame.',
          'Multi-file submissions: Bundle compressed outputs into a single local ZIP archive when portals allow only one attachment.',
        ],
      },
      {
        heading: 'How Binary-Search Target Size Compression Works',
        paragraphs: [
          'Manually guessing quality sliders—trying 80%, checking file size, retrying 65%, retrying 55%—wastes time. A deterministic binary search automates the process: the compressor starts with a quality interval (for instance, 0.15 to 0.95), encodes at the midpoint, measures the resulting byte length, and narrows the upper or lower bound accordingly.',
          'In at most seven local iterations, the algorithm converges on the highest visual quality that stays safely below your byte budget (such as 980 KB for a 1 MB portal cap). If a document still exceeds the target at the lowest acceptable quality, stepping down the pixel scale and repeating keeps text readable without exceeding the limit.',
        ],
      },
      {
        heading: 'Keeping Scanned PDFs Clean and Legible',
        paragraphs: [
          'Phone photos of paper forms often carry yellow desk lighting, uneven shadows, and tilted margins. Running a scan-cleanup pass—deskewing rotation, boosting contrast, and optionally converting monochrome text pages to grayscale or black-and-white—improves both visual clarity and compression ratio because uniform white backgrounds compress to almost zero bytes.',
          'Before submitting a compressed PDF, open the exported file and zoom to 100% on the smallest printed numbers (dates, ID numbers, and signatures) to confirm every character remains unambiguous.',
        ],
      },
    ],
  },
  {
    slug: 'reducing-balance-vs-flat-rate-loans',
    title: 'Reducing-Balance vs. Flat-Rate Loans: Why the Same Percentage Costs Very Different Amounts',
    shortTitle: 'Reducing-Balance vs. Flat-Rate Loans',
    description:
      'Understand the exact amortization math behind reducing-balance EMIs and flat-rate installment plans so you can compare financing offers accurately.',
    category: 'Money & Living',
    readingMinutes: 6,
    publishedAt: '2026-12-27',
    updatedAt: '2026-12-27',
    relatedToolSlugs: ['loan-calculator', 'percent-calculator', 'budget-tracker'],
    keyTakeaways: [
      'A 10% flat-rate loan costs nearly twice as much in total interest as a 10% reducing-balance loan over the same term.',
      'Reducing-balance loans recalculate interest each month on the remaining unpaid principal, so extra principal payments save compounding interest.',
      'Always compare offers by total repayment amount and total interest paid—not by the advertised headline percentage alone.',
      'Educational calculators provide deterministic math estimates; verify lender origination fees, insurance, and prepayment clauses separately.',
    ],
    sections: [
      {
        heading: 'Two Interest Methods That Look Identical in Ads',
        paragraphs: [
          'When comparing auto financing, personal loans, electronics installments, or buy-now-pay-later plans, two lenders might both advertise "10% per year for 3 years." Unless you check whether the rate is calculated on a reducing balance or as a flat rate, you can easily misjudge the true cost by thousands of dollars.',
          'Under a reducing-balance (amortizing) schedule—standard for mortgages and most bank loans—each monthly payment covers that month’s interest on the remaining balance plus a slice of principal. Because the principal shrinks every month, the interest portion shrinks every month too. Under a flat-rate schedule—common in consumer financing and certain vehicle loans—interest is calculated on the original full principal for the entire term, even when you have already repaid 90% of the loan.',
        ],
      },
      {
        heading: 'Worked Numerical Comparison ($10,000 at 10% for 36 Months)',
        paragraphs: [
          'Consider borrowing $10,000 for 36 months (3 years) at a stated 10% annual rate under both methods:',
          'In the reducing-balance calculation, the monthly interest rate is 10% ÷ 12 = 0.8333%. Using the standard EMI formula P × r × (1 + r)^n ÷ ((1 + r)^n − 1), the fixed monthly payment is $322.67. Across 36 months, total repayment is $11,616.19, meaning total interest paid is $1,616.19.',
          'In the flat-rate calculation, annual interest is fixed at $10,000 × 10% = $1,000 per year, or $3,000 over 3 years. Total repayment is $13,000.00 and the monthly payment is $13,000 ÷ 36 = $361.11. Even though both loans advertised "10%," the flat-rate loan charges $1,383.81 more in interest—equivalent to roughly an 18% effective reducing-balance APR.',
        ],
        bullets: [
          'Reducing-balance ($10,000, 10%, 36 mo): $322.67/month • $1,616.19 total interest • $11,616.19 total repaid.',
          'Flat-rate ($10,000, 10%, 36 mo): $361.11/month • $3,000.00 total interest • $13,000.00 total repaid.',
          '0% interest installment with $400 upfront fee: $288.89 effective monthly cost • $400 total financing cost.',
        ],
      },
      {
        heading: 'How Extra Monthly Payments Accelerate Amortizing Loans',
        paragraphs: [
          'On a reducing-balance loan with no prepayment penalty, paying even $50 extra per month directly reduces principal. Because future monthly interest is computed on that smaller balance, each extra dollar saves interest across every remaining month of the schedule.',
          'In the $10,000 reducing-balance example above, adding $50/month cuts the payoff period from 36 months down to 31 months and saves over $235 in interest. Reviewing the full month-by-month amortization table makes this compounding effect immediately visible.',
        ],
      },
      {
        heading: 'Checklist Before Signing Any Installment Agreement',
        paragraphs: [
          'Deterministic loan math captures principal and interest accurately, but real lender contracts often include non-rate charges. Always inspect the full disclosure document for origination fees, mandatory credit insurance, late-payment penalties, and early-repayment fees, then run all candidate offers side by side using total cash outflow as the deciding metric.',
        ],
      },
    ],
  },
  {
    slug: 'spaced-repetition-sm2-study-guide',
    title: 'Spaced Repetition and the SM-2 Algorithm: How to Retain More in Less Study Time',
    shortTitle: 'SM-2 Spaced Repetition Guide',
    description:
      'How active recall and the classic SM-2 spaced repetition algorithm schedule flashcard reviews right before you forget, paired with focused study blocks.',
    category: 'Study & Focus',
    readingMinutes: 5,
    publishedAt: '2026-12-27',
    updatedAt: '2026-12-27',
    relatedToolSlugs: ['flashcards', 'pdf-notes', 'pomodoro-timer', 'deadlines'],
    keyTakeaways: [
      'Passive re-reading creates familiarity without recall; testing yourself with flashcards forces active retrieval.',
      'The SM-2 algorithm adapts each card’s interval (1 day, 6 days, then multiplied by an ease factor) based on how easily you recalled it.',
      'Keep flashcards atomic—one concept or question per card—so ratings accurately reflect memory strength.',
      'Combine 25-minute Pomodoro review blocks with extracted lecture takeaways to convert reading into durable recall.',
    ],
    sections: [
      {
        heading: 'Why Cramming Fades and Spacing Works',
        paragraphs: [
          'Most students spend hours highlighting lecture PDFs and re-reading notes the night before an exam. While cramming can temporarily push facts into short-term memory, retention collapses rapidly within days because the brain rarely has to retrieve information from scratch.',
          'Spaced repetition flips the workflow: instead of reviewing everything every day, you review a fact right before you are likely to forget it. Each successful retrieval strengthens the memory trace and allows the next review interval to grow wider.',
        ],
      },
      {
        heading: 'How the SM-2 Algorithm Schedules Your Cards',
        paragraphs: [
          'Developed in the late 1980s and popularized across modern flashcard systems, the SM-2 algorithm tracks three numbers for every card: repetition count, current interval in days, and an ease factor (starting at 2.5 and never dropping below 1.3).',
          'When you reveal the back of a card and grade your recall as Again, Hard, Good, or Easy, SM-2 updates those values deterministically. A card answered Good moves from 1 day to 6 days, and then multiplies by its ease factor (roughly 15 days, 38 days, 95 days). A card marked Again resets its repetition count to zero so you re-learn it immediately without losing your overall deck progress.',
        ],
        bullets: [
          'Again: Resets the card to short-interval review so weak concepts get immediate practice.',
          'Hard: Slightly reduces the ease factor and schedules a shorter next interval.',
          'Good: Advances cleanly along the standard spacing curve (1d → 6d → interval × ease).',
          'Easy: Increases the ease factor and pushes the next review further out to save study time.',
        ],
      },
      {
        heading: 'Writing Flashcards That Actually Stick',
        paragraphs: [
          'Poorly written flashcards—such as pasting an entire paragraph onto the back of a card—make grading ambiguous because you might remember half the paragraph and forget the other half. Break complex topics into short, atomic question-and-answer pairs.',
          'A fast workflow is to extract key sentences from your lecture PDF first, prune the outline down to core definitions and equations, send those items directly into a flashcard deck, and refine each card into a crisp prompt.',
        ],
      },
      {
        heading: 'Building a Sustainable Daily Study Loop',
        paragraphs: [
          'Consistency beats marathon sessions. Schedule a single 25-minute Pomodoro block every morning to clear your due cards before adding new material, and track upcoming assignment and exam dates on a single deadline board so daily review stays aligned with real course milestones.',
        ],
      },
    ],
  },
  {
    slug: 'citation-styles-apa-mla-harvard-chicago',
    title: 'APA 7th vs. MLA 9th vs. Harvard vs. Chicago: Practical Citation Formatting Guide',
    shortTitle: 'APA, MLA, Harvard & Chicago Guide',
    description:
      'Compare the four most common academic citation formats side by side, including author order, dates, italics, DOIs, hanging indents, and in-text rules.',
    category: 'Study & Focus',
    readingMinutes: 5,
    publishedAt: '2026-12-27',
    updatedAt: '2026-12-27',
    relatedToolSlugs: ['citations', 'pdf-notes', 'gpa-calculator'],
    keyTakeaways: [
      'APA 7th and Harvard emphasize publication year early because scientific and business disciplines prioritize recency.',
      'MLA 9th puts the author and work title first and uses author-page in-text citations for humanities close reading.',
      'Italicize container titles (books and journal names), not standalone article titles.',
      'Store structured source metadata once so you can switch styles or export BibTeX and formatted DOCX references without retyping.',
    ],
    sections: [
      {
        heading: 'Why Different Disciplines Use Different Citation Styles',
        paragraphs: [
          'Students frequently lose avoidable rubric points by mixing punctuation, capitalization, or in-text rules across courses. Each major citation standard reflects what readers in that field care about most: science and social science readers check how recent a study is, while literature and history readers check exact page numbers and archival editions.',
        ],
      },
      {
        heading: 'Side-by-Side Comparison of the Four Major Styles',
        paragraphs: [
          'Using a sample journal article by Jane Doe and John Smith published in 2024 titled "Local browser architectures" in the Journal of Web Systems, volume 12, issue 3, pages 44–58, notice how the same metadata formats differently across styles:',
        ],
        bullets: [
          'APA 7th (Social sciences, psychology, education): Author initials, year in parentheses right after authors, sentence-case article title, italicized journal and volume, DOI URL. In-text: (Doe & Smith, 2024).',
          'MLA 9th (Literature, arts, humanities): Full first names, article title in quotation marks using title case, italicized journal, vol./no./year/pp. labels. In-text: (Doe and Smith 45).',
          'Harvard (UK/Commonwealth business and sciences): Author initials, year without parentheses or in parentheses depending on house guide, single quotes around article title, italicized journal. In-text: (Doe & Smith, 2024).',
          'Chicago Author-Date / Notes-Bibliography (History, publishing): Full author names, year placement depends on system, quotation marks around article title, italicized journal name.',
        ],
      },
      {
        heading: 'Common Bibliography Mistakes to Avoid',
        paragraphs: [
          'The most frequent formatting errors are subtle: forgetting hanging indents (first line flush left, wrapped lines indented 0.5 inches), sorting by first name instead of last name, leaving raw URLs without access context when citing changing web pages, or italicizing an article title instead of the journal or website container.',
          'Always verify whether your professor requires a specific house variant (for instance, Harvard varies slightly by university) and double-check DOIs so every cited link resolves cleanly.',
        ],
      },
      {
        heading: 'Workflow Tip: Enter Metadata Once, Export Anywhere',
        paragraphs: [
          'Keeping your bibliography as structured fields—separate author first/last names, year, title, journal, volume, issue, pages, and DOI—saves hours when submitting a paper to a new class or journal. You can switch between APA 7th, MLA 9th, Harvard, and Chicago instantly, export BibTeX for LaTeX manuscripts, or generate a double-spaced DOCX references page with hanging indents.',
        ],
      },
    ],
  },
  {
    slug: 'freelance-invoicing-timesheet-expense-workflow',
    title: 'The Freelancer Billing Workflow: From Time Tracking and Receipts to Paid Invoices',
    shortTitle: 'Freelancer Billing Workflow',
    description:
      'A practical end-to-end process for independent contractors: reviewing client contracts, logging billable hours, packaging receipt PDFs, and sending clean invoices.',
    category: 'Work & Freelance',
    readingMinutes: 6,
    publishedAt: '2026-12-27',
    updatedAt: '2026-12-27',
    relatedToolSlugs: ['timesheet', 'invoice-generator', 'expense-pack', 'contract-checklist'],
    keyTakeaways: [
      'Check payment terms (Net 15 vs. Net 60), IP ownership, and termination clauses before starting billable work.',
      'Track hours contemporaneously rather than reconstructing a week from memory on Friday afternoon.',
      'Attach a clean combined receipt PDF and CSV summary whenever billing reimbursable expenses.',
      'Put invoice due dates on your calendar (.ics) so overdue balances get polite follow-ups on time.',
    ],
    sections: [
      {
        heading: 'Step 1: Audit Payment Terms Before Day One',
        paragraphs: [
          'Late payments rarely start at invoice time—they start in the Master Services Agreement or freelance contract. Before signing, scan the agreement for extended payment windows (Net 45, Net 60, or Net 90), broad work-for-hire IP assignments that sweep in your pre-existing templates, unilateral termination without kill fees, and non-compete restrictions.',
          'An automated local keyword checklist helps highlight clauses worth questioning in minutes, though high-value or complex contracts should always be reviewed by a qualified attorney.',
        ],
      },
      {
        heading: 'Step 2: Capture Billable Hours Accurately',
        paragraphs: [
          'Reconstructing hours at the end of a sprint typically under-counts small review calls, debugging passes, and client revisions by 10%–20%. Using a live stopwatch or quick manual logger tagged by client, project, and hourly rate produces a transparent audit trail clients trust.',
          'Separating billable delivery hours from internal non-billable admin keeps your weekly utilization honest and lets you filter strictly billable work when preparing an invoice.',
        ],
      },
      {
        heading: 'Step 3: Bundle Reimbursable Receipts Into One Clean Pack',
        paragraphs: [
          'Nothing stalls accounts-payable approval faster than emailing seven loose smartphone photos of coffee and travel receipts. Group reimbursable receipts with date, merchant, category, and amount into a single PDF pack with a cover summary page alongside a CSV spreadsheet so the client’s finance team can approve reimbursement in one step.',
        ],
      },
      {
        heading: 'Step 4: Issue Clear Invoices and Calendar Follow-Ups',
        paragraphs: [
          'A professional invoice removes every excuse for delay: include a sequential invoice number, issue date, explicit due date, your business details, itemized or project-grouped line items, currency, tax rate, and exact bank or payment instructions. Exporting the due date directly as an .ics calendar event ensures you get an automatic reminder to send a courteous follow-up if payment has not arrived.',
        ],
      },
    ],
  },
  {
    slug: 'rent-and-utilities-splitting-methods',
    title: 'Four Fair Ways to Split Rent and Utilities With Roommates (Equal, Room Size, Income, and Proration)',
    shortTitle: 'Fair Rent & Utilities Splitting',
    description:
      'Compare equal splits, room-area weighting, income-proportional splits, and move-in/move-out proration so shared households stay transparent every month.',
    category: 'Money & Living',
    readingMinutes: 5,
    publishedAt: '2026-12-27',
    updatedAt: '2026-12-27',
    relatedToolSlugs: ['rent-splitter', 'split-bills', 'budget-tracker', 'contract-checklist'],
    keyTakeaways: [
      'Equal rent splits only feel fair when bedrooms, closets, light, and bathroom access are nearly identical.',
      'Room-area weighting splits shared common areas equally while weighting private bedroom square footage proportionally.',
      'Income-proportional splitting works well for couples or close households with wide earnings gaps.',
      'When someone moves in mid-month, prorate by exact active days in the billing period so nobody overpays.',
    ],
    sections: [
      {
        heading: 'Why One Rent Formula Does Not Fit Every Apartment',
        paragraphs: [
          'In most shared apartments, one bedroom has an en-suite bathroom and balcony while another is smaller or faces a noisy street. Splitting rent strictly 50/50 or 33/33/33 often leaves the roommate in the smaller room feeling overcharged month after month.',
          'Agreeing on an explicit, transparent mathematical formula before signing the lease eliminates guesswork and keeps recurring monthly bills predictable.',
        ],
      },
      {
        heading: 'Comparing the Four Most Common Methods',
        paragraphs: [
          'Each method fits a different household situation:',
        ],
        bullets: [
          'Equal split: Best when rooms are comparable and everyone values simplicity.',
          'By room area: Measures each bedroom (in sq ft or m²). Shared living space is implicitly shared equally or reflected via weights, while larger private rooms pay a proportionally larger share of total rent.',
          'By monthly income: Each person pays the same percentage of their take-home income toward rent. Popular with couples or long-term partners who want balanced financial breathing room.',
          'Custom exact amounts or amenity weights: Lets roommates bid or assign fixed adjustments (for example, +$120 for a private bathroom or parking spot) while ensuring shares reconcile to 100% of total rent.',
        ],
      },
      {
        heading: 'Handling Utilities and Mid-Month Proration',
        paragraphs: [
          'Utilities do not always follow the same rule as rent. Fiber internet and trash service are usually split equally because every resident benefits equally, whereas electricity or water may be assigned to a specific bill-holder or split by occupancy days when someone travels or moves in mid-cycle.',
          'For move-in or move-out proration, count each resident’s active days during the billing period (for example, 18 days out of a 30-day month), compute day-weighted shares using integer minor-unit rounding, and verify that the combined shares equal the exact total due to the landlord and utility providers.',
        ],
      },
      {
        heading: 'Review Your Lease Before Moving In',
        paragraphs: [
          'Before paying a security deposit, check the tenancy agreement for rent-escalation clauses, notice periods, repair responsibilities, subletting restrictions, and move-in condition inventory requirements. Setting a monthly calendar reminder (.ics) a few days before rent is due helps every roommate transfer on time.',
        ],
      },
    ],
  },
  {
    slug: 'local-first-browser-privacy-and-passwords',
    title: 'Local-First Browser Utilities: How Client-Side Processing Protects Sensitive Documents and Passwords',
    shortTitle: 'Local-First Browser Privacy',
    description:
      'What actually happens when a web tool runs 100% client-side using Web Workers, Web Crypto, and IndexedDB—and how to verify zero uploads in DevTools.',
    category: 'Privacy & Security',
    readingMinutes: 5,
    publishedAt: '2026-12-27',
    updatedAt: '2026-12-27',
    relatedToolSlugs: ['password-generator', 'pdf-form-filler', 'receipt-warranty-vault', 'qr-generator'],
    keyTakeaways: [
      'Client-side utilities process PDFs, images, receipts, and passwords inside your browser tab without uploading bytes to external servers.',
      'Cryptographically secure password generation requires window.crypto.getRandomValues with unbiased rejection sampling—never Math.random().',
      'You can verify any web app’s zero-upload claim yourself by opening your browser DevTools Network tab while running a tool.',
      'Because local data lives in IndexedDB and localStorage, export periodic JSON backups (optionally AES-GCM encrypted) to protect against browser resets.',
    ],
    sections: [
      {
        heading: 'The Hidden Risk of Server-Side Free Utility Websites',
        paragraphs: [
          'People routinely upload passport scans, signed employment contracts, bank statement CSVs, tax receipts, and resumes to ad-heavy online converter sites without knowing where those files are stored, how long they remain cached, or whether third parties inspect them.',
          'Modern web browsers are full application runtimes. With Canvas, WebAssembly, Web Workers, the Web Crypto API, and IndexedDB, tasks that once required backend servers—PDF editing, optical character recognition (OCR), ZIP archiving, image compression, and encryption—now run fast and privately directly on your laptop or phone.',
        ],
      },
      {
        heading: 'Why Password Generators Must Use Web Crypto',
        paragraphs: [
          'JavaScript’s Math.random() is a non-cryptographic pseudo-random number generator designed for animations and games, never for security secrets. A trustworthy local password generator uses crypto.getRandomValues() backed by the operating system’s entropy source.',
          'Even with cryptographic randomness, taking randomByte % charsetLength introduces slight modulo bias when 256 is not evenly divisible by the character pool size. Using rejection sampling discards out-of-range bytes so every character has an exact uniform probability. Entropy in bits—calculated as length × log₂(pool size)—gives an objective measure of brute-force resistance.',
        ],
      },
      {
        heading: 'How to Verify Zero-Upload Processing Yourself',
        paragraphs: [
          'Never take a privacy badge on faith—you can audit any browser tool in 30 seconds:',
        ],
        bullets: [
          'Open Chrome, Firefox, Edge, or Safari Developer Tools (F12) and switch to the Network tab.',
          'Clear the network log, then drop a sample image, PDF, or receipt into the tool and run the conversion or scan.',
          'Confirm that zero POST or PUT requests leave your browser containing file payloads.',
          'Remember that initial page loads, fonts, optional advertising scripts, or manual Pro license key verification are separate from file processing.',
        ],
      },
      {
        heading: 'Backing Up Local-First Data Safely',
        paragraphs: [
          'Keeping data on your device protects privacy, but it also means clearing site data or switching laptops will not sync records automatically from a cloud server. Exporting a versioned JSON backup from your Local Vault—and using passphrase-based AES-GCM-256 encryption with PBKDF2 key derivation when storing backups on shared drives—gives you full portability without sacrificing privacy.',
        ],
      },
    ],
  },
];

export function getGuideBySlug(slug: string): GuideArticle | undefined {
  return GUIDE_ARTICLES.find((article) => article.slug === slug);
}
