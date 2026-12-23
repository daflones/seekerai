// Baixa um reel e devolve uma versão leve pro site: um reel original tem ~9 MB,
// a cópia fica em torno de 2 MB.

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { UpstreamError } from "./instagram.mjs";

const MAX_BYTES = 70_000_000;
const MAX_SECONDS = 20;
const run = promisify(execFile);

async function download(url) {
  let res;
  try {
    // redirect: "error" impede que o endereço conferido leve a outro servidor.
    res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(30_000) });
  } catch (err) {
    throw new UpstreamError(`vídeo não baixou: ${err instanceof Error ? err.message : err}`);
  }
  if (!res.ok) throw new UpstreamError(`vídeo não baixou (HTTP ${res.status})`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new UpstreamError("vídeo grande demais");
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new UpstreamError("vídeo grande demais");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function compressVideo(input) {
  const dir = await mkdtemp(join(tmpdir(), "reel-"));
  try {
    const source = join(dir, "in.mp4");
    const target = join(dir, "out.mp4");
    await writeFile(source, input);
    await run("ffmpeg", [
      "-v", "error", "-y", "-protocol_whitelist", "file", "-f", "mov", "-i", source, "-t", String(MAX_SECONDS),
      "-map", "0:v:0", "-map", "0:a:0?", "-vf", "scale='trunc(min(480,iw)/2)*2':-2,format=yuv420p", "-r", "30",
      "-c:v", "libx264", "-preset", "superfast", "-crf", "28", "-threads", "2",
      "-c:a", "aac", "-b:a", "64k", "-ac", "1", "-movflags", "+faststart", target,
    ], { timeout: 60_000, killSignal: "SIGKILL" });
    return await readFile(target);
  } catch (err) {
    throw new UpstreamError(`vídeo não converteu: ${String(err?.stderr || err?.message || err).trim().slice(0, 200)}`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export const lightVideo = async ({ url }) => compressVideo(await download(url));
