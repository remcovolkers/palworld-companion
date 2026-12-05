import { useCallback } from 'react';
import { useAppStore } from '../store/useAppStore';
import type { ParseWorkerRequest, ParseWorkerResponse } from '../workers/saveParser.worker';

// Module-scoped singleton worker + generation token so tab switches never orphan/leak workers
// and overlapping uploads cleanly cancel previous runs.
let activeWorker: Worker | null = null;
let activeParseGeneration = 0;

function terminateActiveWorker(): void {
  if (activeWorker) {
    activeWorker.terminate();
    activeWorker = null;
  }
}

/**
 * Runs 100% client-side Palworld .sav/.zip/JSON parsing in a dedicated Web Worker
 * using Transferable ArrayBuffers so 30-50+ MB dedicated server saves never freeze the UI.
 */
export function useSaveParser() {
  const setParseProgress = useAppStore((s) => s.setParseProgress);
  const setParseError = useAppStore((s) => s.setParseError);
  const applyParsedSnapshot = useAppStore((s) => s.applyParsedSnapshot);
  const importPortableJson = useAppStore((s) => s.importPortableJson);

  const parseFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const myGeneration = ++activeParseGeneration;
      terminateActiveWorker();
      setParseError(null);

      // Fast path for portable .palcomp.json snapshots
      if (files.length === 1 && files[0]!.name.toLowerCase().endsWith('.palcomp.json')) {
        try {
          setParseProgress({ stage: 'reading', progressPct: 35, message: 'Portable snapshot laden...' });
          const text = await files[0]!.text();
          if (myGeneration !== activeParseGeneration) return;
          await importPortableJson(text);
          if (myGeneration === activeParseGeneration) {
            setParseProgress(null);
          }
          return;
        } catch (err) {
          if (myGeneration === activeParseGeneration) {
            setParseError(err instanceof Error ? err.message : 'Kon .palcomp.json niet laden.');
          }
          return;
        }
      }

      setParseProgress({ stage: 'reading', progressPct: 5, message: `${files.length} bestand(en) inlezen...` });

      try {
        const buffers: Array<{ name: string; buffer: ArrayBuffer }> = [];
        const transferables: ArrayBuffer[] = [];

        for (const f of files) {
          const buf = await f.arrayBuffer();
          if (myGeneration !== activeParseGeneration) return;
          const name = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
          buffers.push({ name, buffer: buf });
          transferables.push(buf);
        }

        const worker = new Worker(
          new URL('../workers/saveParser.worker.ts', import.meta.url),
          { type: 'module' },
        );
        activeWorker = worker;

        worker.onmessage = async (ev: MessageEvent<ParseWorkerResponse>) => {
          if (myGeneration !== activeParseGeneration) {
            worker.terminate();
            return;
          }
          const data = ev.data;
          if (data.type === 'progress') {
            setParseProgress(data.event);
          } else if (data.type === 'success') {
            terminateActiveWorker();
            await applyParsedSnapshot(data.snapshot, false);
          } else if (data.type === 'error') {
            terminateActiveWorker();
            setParseError(data.message);
          }
        };

        worker.onerror = (err) => {
          if (myGeneration !== activeParseGeneration) {
            worker.terminate();
            return;
          }
          terminateActiveWorker();
          setParseError(`Parser Worker fout: ${err.message || 'Onbekende fout'}`);
        };

        const req: ParseWorkerRequest = { files: buffers };
        worker.postMessage(req, transferables);
      } catch (err) {
        if (myGeneration === activeParseGeneration) {
          terminateActiveWorker();
          setParseError(err instanceof Error ? err.message : 'Fout bij lezen van bestand.');
        }
      }
    },
    [applyParsedSnapshot, importPortableJson, setParseError, setParseProgress],
  );

  return { parseFiles };
}
