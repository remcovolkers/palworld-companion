/// <reference lib="webworker" />
import { parseSaveFiles, type SaveInputFile } from '../parser/snapshotBuilder';
import type { ParserProgressEvent, SaveSnapshot } from '../types/palworld';

export interface ParseWorkerRequest {
  files: Array<{ name: string; buffer: ArrayBuffer }>;
}

export type ParseWorkerResponse =
  | { type: 'progress'; event: ParserProgressEvent }
  | { type: 'success'; snapshot: SaveSnapshot }
  | { type: 'error'; message: string; code?: string };

self.onmessage = async (ev: MessageEvent<ParseWorkerRequest>) => {
  try {
    const inputs: SaveInputFile[] = ev.data.files.map((f) => ({
      name: f.name,
      data: new Uint8Array(f.buffer),
    }));

    const snapshot = await parseSaveFiles(inputs, (progressPct, message) => {
      const stage: ParserProgressEvent['stage'] =
        progressPct < 20
          ? 'decompressing'
          : progressPct < 83
            ? 'scanning_gvas'
            : progressPct < 100
              ? 'linking_containers'
              : 'done';
      const msg: ParseWorkerResponse = {
        type: 'progress',
        event: { stage, progressPct, message },
      };
      self.postMessage(msg);
    });

    const done: ParseWorkerResponse = { type: 'success', snapshot };
    self.postMessage(done);
  } catch (err) {
    const errorCode =
      err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : undefined;
    const fail: ParseWorkerResponse = {
      type: 'error',
      message: err instanceof Error ? err.message : 'Onbekende fout bij het parsen van de save.',
      code: errorCode,
    };
    self.postMessage(fail);
  }
};
