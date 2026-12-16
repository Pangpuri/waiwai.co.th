import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import sharp from "sharp";

import {
  COMPRESSED_ATTACHMENT_MAX_BYTES,
  MAX_ATTACHMENT_BYTES,
  safeAttachmentName,
} from "@/lib/forms/attachment";

/**
 * บีบอัดไฟล์แนบของฟอร์มติดต่อ (2026-12-16)
 *
 * กติกาเจ้าของ:
 * - รูป JPG/PNG → แปลงเป็น **JPEG** (อีเมลไคลเอนต์รองรับครบทุกตัว) และบีบให้ ≤ 500KB
 * - PDF → บีบแบบ best-effort ด้วย Ghostscript; ถ้ายังเกิน 500KB แต่เล็กกว่าเดิม/ยังอ่านได้
 *   ให้เก็บเวอร์ชันที่เล็กที่สุด (ไม่เกิน 5MB) — ไม่บังคับจนตัวหนังสืออ่านไม่ออก
 * - ไฟล์เรซูเม่ (สมัครงาน) **ไม่ผ่านโมดูลนี้** — เก็บไบต์เดิมเพื่อรักษาความชัดของตัวหนังสือ
 */

export type CompressedFile = {
  readonly filename: string;
  readonly mime: string;
  readonly sizeBytes: number;
  readonly data: Uint8Array;
};

export type PdfCompressOptions = {
  /** รายชื่อคำสั่ง Ghostscript ที่จะลอง (ไว้เทสต์/ตั้งค่าผ่าน env) */
  readonly gsCandidates?: readonly string[];
  readonly maxBytes?: number;
  readonly timeoutMs?: number;
};

type ImageAttempt = { readonly maxEdge: number; readonly quality: number };

const IMAGE_ATTEMPTS: readonly ImageAttempt[] = [
  { maxEdge: 2000, quality: 85 },
  { maxEdge: 2000, quality: 78 },
  { maxEdge: 2000, quality: 70 },
  { maxEdge: 2000, quality: 60 },
  { maxEdge: 2000, quality: 50 },
  { maxEdge: 1600, quality: 80 },
  { maxEdge: 1280, quality: 75 },
  { maxEdge: 1024, quality: 70 },
  { maxEdge: 800, quality: 65 },
  { maxEdge: 640, quality: 60 },
];

const PDF_ATTEMPTS: readonly { readonly resolution: number; readonly quality: number }[] = [
  { resolution: 150, quality: 80 },
  { resolution: 130, quality: 72 },
  { resolution: 110, quality: 65 },
];

type ProcessResult = { readonly ok: boolean; readonly missing: boolean };

function runProcess(command: string, args: readonly string[], timeoutMs: number): Promise<ProcessResult> {
  return new Promise((resolve) => {
    let settled = false;
    const child = spawn(command, args, { stdio: "ignore", windowsHide: true });
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      resolve({ ok: false, missing: false });
    }, timeoutMs);

    const finish = (result: ProcessResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    child.on("error", (error: NodeJS.ErrnoException) => {
      finish({ ok: false, missing: error.code === "ENOENT" });
    });
    child.on("close", (code) => {
      finish({ ok: code === 0, missing: false });
    });
  });
}

/** ย่อ + แปลงเป็น JPEG โดยเลือกค่าที่ได้ไฟล์ ≤ maxBytes (คืนไบต์ JPEG) */
export async function compressImageToJpeg(bytes: Uint8Array, maxBytes = COMPRESSED_ATTACHMENT_MAX_BYTES): Promise<Uint8Array> {
  let smallest: Buffer | null = null;

  for (const attempt of IMAGE_ATTEMPTS) {
    const output = await sharp(Buffer.from(bytes), { failOn: "none" })
      .rotate()
      .flatten({ background: "white" })
      .resize({
        width: attempt.maxEdge,
        height: attempt.maxEdge,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: attempt.quality, mozjpeg: true })
      .toBuffer();

    if (smallest === null || output.length < smallest.length) smallest = output;
    if (output.length <= maxBytes) return new Uint8Array(output);
  }

  return new Uint8Array(smallest ?? Buffer.from(bytes));
}

function defaultGsCandidates(): readonly string[] {
  const configured = process.env["GHOSTSCRIPT_PATH"]?.trim();
  return configured !== undefined && configured !== ""
    ? [configured]
    : ["gs", "gswin64c", "gswin32c"];
}

function pdfCompressArgs(inputPath: string, outputPath: string, resolution: number, quality: number): readonly string[] {
  return [
    "-sDEVICE=pdfwrite",
    "-dCompatibilityLevel=1.7",
    "-dNOPAUSE",
    "-dBATCH",
    "-dQUIET",
    "-dDetectDuplicateImages=true",
    "-dCompressFonts=true",
    "-dSubsetFonts=true",
    "-dDownsampleColorImages=true",
    "-dDownsampleGrayImages=true",
    "-dDownsampleMonoImages=true",
    `-dColorImageResolution=${resolution}`,
    `-dGrayImageResolution=${resolution}`,
    "-dMonoImageResolution=300",
    `-dJPEGQ=${quality}`,
    `-sOutputFile=${outputPath}`,
    inputPath,
  ];
}

/**
 * บีบ PDF แบบ best-effort:
 * 1) ลอง Ghostscript หลายระดับความละเอียด — ใช้ไฟล์แรกที่ ≤ maxBytes
 * 2) ถ้าไม่มีระดับไหนถึง maxBytes แต่ได้ไฟล์เล็กลงจากเดิม ⇒ ใช้ไฟล์ที่เล็กที่สุด
 * 3) ถ้าไม่มี Ghostscript / ล้มทุกครั้ง ⇒ คืนไบต์เดิม (ยังไม่เกิน 5MB เพราะตรวจก่อนแล้ว)
 */
export async function compressPdf(bytes: Uint8Array, options: PdfCompressOptions = {}): Promise<Uint8Array> {
  const maxBytes = options.maxBytes ?? COMPRESSED_ATTACHMENT_MAX_BYTES;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const candidates = options.gsCandidates ?? defaultGsCandidates();
  if (candidates.length === 0) return bytes;

  let workDir: string | null = null;
  try {
    workDir = await mkdtemp(path.join(tmpdir(), "waiwai-pdf-"));
    const inputPath = path.join(workDir, "input.pdf");
    await writeFile(inputPath, Buffer.from(bytes));

    let smallestSmaller: Uint8Array | null = null;
    let availableCommand: string | null = null;

    for (let attemptIndex = 0; attemptIndex < PDF_ATTEMPTS.length; attemptIndex += 1) {
      const attempt = PDF_ATTEMPTS[attemptIndex];
      if (attempt === undefined) continue;

      let produced: Uint8Array | null = null;
      const commands: readonly string[] = availableCommand === null ? candidates : [availableCommand];

      for (const command of commands) {
        const outputPath = path.join(workDir, `out-${attemptIndex}.pdf`);
        const result = await runProcess(
          command,
          pdfCompressArgs(inputPath, outputPath, attempt.resolution, attempt.quality),
          timeoutMs,
        );
        if (result.missing) continue;
        availableCommand = command;
        if (!result.ok) break;

        try {
          const output = new Uint8Array(await readFile(outputPath));
          if (output.length > 0 && output.length <= MAX_ATTACHMENT_BYTES) produced = output;
        } catch {
          produced = null;
        }
        break;
      }

      if (availableCommand === null) return bytes;
      if (produced === null) continue;
      if (produced.length <= maxBytes) return produced;
      if (produced.length < bytes.length && (smallestSmaller === null || produced.length < smallestSmaller.length)) {
        smallestSmaller = produced;
      }
    }

    return smallestSmaller ?? bytes;
  } catch {
    return bytes;
  } finally {
    if (workDir !== null) {
      await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

/** บีบอัดไฟล์แนบฟอร์มติดต่อตามชนิด (รูป → JPEG, PDF → Ghostscript) */
export async function compressContactAttachment(input: {
  readonly filename: string;
  readonly mime: string;
  readonly data: Uint8Array;
}): Promise<CompressedFile> {
  if (input.mime === "image/jpeg" || input.mime === "image/png") {
    const output = await compressImageToJpeg(input.data);
    return {
      filename: safeAttachmentName(input.filename, "jpg"),
      mime: "image/jpeg",
      sizeBytes: output.length,
      data: output,
    };
  }

  if (input.mime === "application/pdf") {
    const output = await compressPdf(input.data);
    return {
      filename: safeAttachmentName(input.filename, "pdf"),
      mime: "application/pdf",
      sizeBytes: output.length,
      data: output,
    };
  }

  return {
    filename: safeAttachmentName(input.filename, input.filename.split(".").pop() ?? "dat"),
    mime: input.mime,
    sizeBytes: input.data.length,
    data: input.data,
  };
}
