import { matchToolForFile } from './tools-registry';
import { stageTransferFiles, type TransferTarget } from './transfer';

interface FileSystemFileHandleLike {
  kind?: string;
  getFile: () => Promise<File>;
}

interface LaunchParamsLike {
  files?: readonly FileSystemFileHandleLike[];
  targetURL?: string;
}

interface LaunchQueueLike {
  setConsumer: (consumer: (launchParams: LaunchParamsLike) => void | Promise<void>) => void;
}

type WindowWithLaunchQueue = Window & {
  launchQueue?: LaunchQueueLike;
};

const LAUNCH_EVENT = 'localkit-launch-files';

let initialized = false;
let bufferedFiles: File[] = [];
let subscriberCount = 0;

function isTransferTarget(slug: string): slug is TransferTarget {
  return slug === 'image-compressor' || slug === 'pdf-merger';
}

export function initLaunchQueue(): void {
  if (initialized || typeof window === 'undefined') return;
  const win = window as WindowWithLaunchQueue;
  if (!('launchQueue' in win) || !win.launchQueue || typeof win.launchQueue.setConsumer !== 'function') {
    return;
  }

  initialized = true;
  win.launchQueue.setConsumer(async (launchParams) => {
    const handles = launchParams?.files;
    if (!handles || handles.length === 0) return;

    const files: File[] = [];
    for (const handle of handles) {
      if (typeof handle?.getFile === 'function') {
        try {
          const file = await handle.getFile();
          files.push(file);
        } catch {}
      }
    }

    if (files.length === 0) return;

    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    const matchedTool = matchToolForFile(files[0]);

    if (matchedTool && currentPath !== matchedTool.href && isTransferTarget(matchedTool.slug)) {
      await stageTransferFiles(matchedTool.slug, files, 'launch-queue', 'universal-drop');
      window.location.href = matchedTool.href;
      return;
    }

    if (subscriberCount === 0) {
      bufferedFiles = [...bufferedFiles, ...files];
    }
    window.dispatchEvent(new CustomEvent<File[]>(LAUNCH_EVENT, { detail: files }));
  });
}

export function subscribeLaunchFiles(onFiles: (files: File[]) => void): () => void {
  initLaunchQueue();

  subscriberCount += 1;

  if (bufferedFiles.length > 0) {
    const pending = bufferedFiles;
    bufferedFiles = [];
    onFiles(pending);
  }

  const handler = (event: Event) => {
    const detail = (event as CustomEvent<File[]>).detail;
    if (Array.isArray(detail) && detail.length > 0) {
      onFiles(detail);
    }
  };

  window.addEventListener(LAUNCH_EVENT, handler);
  return () => {
    subscriberCount = Math.max(0, subscriberCount - 1);
    window.removeEventListener(LAUNCH_EVENT, handler);
  };
}
