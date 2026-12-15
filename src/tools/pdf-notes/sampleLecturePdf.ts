import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

interface SampleBlock {
  kind: 'title' | 'heading' | 'body' | 'list';
  text: string;
}

const SAMPLE_PAGES: readonly SampleBlock[][] = [
  [
    {
      kind: 'title',
      text: 'CS 402: Distributed Systems — Lecture 04',
    },
    {
      kind: 'heading',
      text: '1. Foundations of Consensus and Fault Tolerance',
    },
    {
      kind: 'body',
      text: 'Distributed consensus is defined as the process by which independent nodes agree on a single data value or state transition despite network delays and partial failures. In modern cloud storage engines, consensus protocols coordinate log replication across geographically separated machines.',
    },
    {
      kind: 'body',
      text: 'Fault tolerance refers to the ability of a system to continue operating properly in the event of hardware crashes, packet loss, or stale clocks. Understanding the boundary between crash-stop failures and Byzantine faults determines which replication strategy an engineering team should deploy.',
    },
    {
      kind: 'heading',
      text: '2. The FLP Impossibility Result',
    },
    {
      kind: 'body',
      text: 'The Fischer-Lynch-Paterson theorem proves that no deterministic consensus protocol can guarantee both safety and liveness in an asynchronous network if even a single node may crash unannounced. Consequently, practical protocols weaken the timing model by assuming partial synchrony.',
    },
    {
      kind: 'list',
      text: '1. Safety means nothing bad ever happens: two non-faulty nodes never decide different values for the same log index.',
    },
    {
      kind: 'list',
      text: '2. Liveness means something good eventually happens: every client command submitted to a healthy majority is eventually committed.',
    },
    {
      kind: 'list',
      text: '3. Partial synchrony refers to networks that behave asynchronously during partitions but stabilize within bounded message delays afterward.',
    },
  ],
  [
    {
      kind: 'heading',
      text: '3. Leader Election and Heartbeats in Raft',
    },
    {
      kind: 'body',
      text: 'Raft is known as an understandable consensus algorithm because it decomposes state machine replication into three independent subproblems: leader election, log replication, and safety invariants. Time is divided into monotonically increasing logical integers called terms.',
    },
    {
      kind: 'body',
      text: 'A quorum is defined as a strict majority of cluster nodes, specifically floor(N / 2) + 1 replicas in an N-node cluster. Because any two majorities share at least one overlapping member, at most one leader can be elected during a given term.',
    },
    {
      kind: 'list',
      text: '1. Followers remain passive and reset their randomized election timers whenever a valid leader heartbeat arrives.',
    },
    {
      kind: 'list',
      text: '2. Candidates increment the current term, vote for themselves, and broadcast RequestVote RPCs to all peers.',
    },
    {
      kind: 'list',
      text: '3. Leaders broadcast periodic AppendEntries heartbeats to prevent split votes and maintain cluster authority.',
    },
    {
      kind: 'body',
      text: 'Randomized election timeouts, typically drawn between 150 ms and 300 ms, ensure that simultaneous candidacies resolve quickly without persistent livelock.',
    },
  ],
  [
    {
      kind: 'heading',
      text: '4. Log Replication and Commit Invariants',
    },
    {
      kind: 'body',
      text: 'Write-ahead log replication refers to appending every client mutation to durable storage before applying it to the local state machine. A log entry is considered committed once the leader confirms that a majority of followers have persisted that entry on disk.',
    },
    {
      kind: 'body',
      text: 'The Log Matching Property denotes two critical guarantees: if two entries in different logs share the same index and term, they store identical commands and have identical preceding logs. During AppendEntries checks, followers reject entries whose prevLogIndex and prevLogTerm fail to match.',
    },
    {
      kind: 'heading',
      text: '5. Handling Split-Brain and Stale Leaders',
    },
    {
      kind: 'body',
      text: 'Split-brain is defined as a failure mode in which a network partition isolates an old leader that continues serving stale reads while a newly elected leader commits newer writes on the majority side. Fencing tokens and ReadIndex heartbeats prevent stale leaders from returning outdated state.',
    },
    {
      kind: 'list',
      text: '1. A ReadIndex check requires the leader to confirm majority reachability before serving linearizable reads.',
    },
    {
      kind: 'list',
      text: '2. Leader leases rely on bounded clock drift to serve local reads without a round-trip quorum check.',
    },
  ],
  [
    {
      kind: 'heading',
      text: '6. Log Compaction and Snapshotting',
    },
    {
      kind: 'body',
      text: 'Log compaction refers to discarding obsolete prefix entries once their cumulative effect has been captured in an immutable point-in-time snapshot. Without periodic snapshots, append-only consensus logs would grow unboundedly and slow node recovery.',
    },
    {
      kind: 'body',
      text: 'Linearizability is defined as the strongest single-object consistency guarantee, ensuring every operation appears to take effect atomically at some point between its invocation and its response. Idempotent client sequence numbers prevent duplicate execution when retries occur after leader failover.',
    },
    {
      kind: 'heading',
      text: '7. Lecture Summary and Exam Checklist',
    },
    {
      kind: 'list',
      text: '1. Quorum intersection (floor(N / 2) + 1) guarantees uniqueness of leaders per term and durability of committed entries.',
    },
    {
      kind: 'list',
      text: '2. Safety never depends on wall-clock synchronization; timing assumptions affect only liveness and recovery latency.',
    },
    {
      kind: 'list',
      text: '3. Linearizable reads require either quorum confirmation (ReadIndex) or hardware-bounded lease clocks.',
    },
  ],
];

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawWrappedBlock(
  page: PDFPage,
  text: string,
  font: PDFFont,
  fontSize: number,
  lineHeight: number,
  x: number,
  startY: number,
  maxWidth: number,
  color: ReturnType<typeof rgb>
): number {
  const lines = wrapText(text, font, fontSize, maxWidth);
  let y = startY;
  for (const line of lines) {
    page.drawText(line, {
      x,
      y,
      size: fontSize,
      font,
      color,
    });
    y -= lineHeight;
  }
  return y;
}

export async function generateSampleLecturePdfBytes(): Promise<{
  fileName: string;
  bytes: Uint8Array;
}> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('CS 402 Lecture 04 — Distributed Systems & Consensus');
  pdfDoc.setAuthor('LocalKit Sample Generator');

  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612;
  const pageHeight = 792;
  const marginX = 56;
  const maxWidth = pageWidth - marginX * 2;

  SAMPLE_PAGES.forEach((blocks, pageIdx) => {
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    let cursorY = pageHeight - 62;

    for (const block of blocks) {
      if (block.kind === 'title') {
        cursorY = drawWrappedBlock(
          page,
          block.text,
          boldFont,
          17,
          23,
          marginX,
          cursorY,
          maxWidth,
          rgb(0.06, 0.06, 0.08)
        );
        cursorY -= 12;
      } else if (block.kind === 'heading') {
        cursorY -= 4;
        cursorY = drawWrappedBlock(
          page,
          block.text,
          boldFont,
          13,
          18,
          marginX,
          cursorY,
          maxWidth,
          rgb(0.12, 0.14, 0.2)
        );
        cursorY -= 6;
      } else if (block.kind === 'list') {
        cursorY = drawWrappedBlock(
          page,
          block.text,
          regularFont,
          10.5,
          15.5,
          marginX + 10,
          cursorY,
          maxWidth - 10,
          rgb(0.16, 0.16, 0.19)
        );
        cursorY -= 7;
      } else {
        cursorY = drawWrappedBlock(
          page,
          block.text,
          regularFont,
          10.5,
          15.5,
          marginX,
          cursorY,
          maxWidth,
          rgb(0.16, 0.16, 0.19)
        );
        cursorY -= 9;
      }
    }

    page.drawText(`Page ${pageIdx + 1} of ${SAMPLE_PAGES.length}`, {
      x: marginX,
      y: 34,
      size: 9,
      font: regularFont,
      color: rgb(0.45, 0.45, 0.5),
    });
  });

  const saved = await pdfDoc.save();
  return {
    fileName: 'cs402-distributed-consensus-lecture04.pdf',
    bytes: new Uint8Array(saved),
  };
}
