import { randomUUID } from "crypto";
import { mkdir, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { spawn } from "child_process";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const formatConfig = {
  MP4: {
    extension: "mp4",
    mime: "video/mp4",
    args: ["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart"]
  },
  MOV: {
    extension: "mov",
    mime: "video/quicktime",
    args: ["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac"]
  }
} as const;

type OutputFormat = keyof typeof formatConfig;

function runFfmpeg(args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const process = spawn("ffmpeg", args);
    let stderr = "";

    process.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    process.on("error", (error) => reject(error));
    process.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr || `ffmpeg exited with code ${code}`));
    });
  });
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file");
  const requestedFormat = formData.get("format");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing video file." }, { status: 400 });
  }

  if (requestedFormat !== "MP4" && requestedFormat !== "MOV") {
    return NextResponse.json({ error: "Unsupported transcode format." }, { status: 400 });
  }

  const config = formatConfig[requestedFormat as OutputFormat];
  const jobDir = path.join(tmpdir(), `fretflow-${randomUUID()}`);
  const inputPath = path.join(jobDir, "input.webm");
  const outputPath = path.join(jobDir, `output.${config.extension}`);

  try {
    await mkdir(jobDir, { recursive: true });
    await writeFile(inputPath, Buffer.from(await file.arrayBuffer()));
    await runFfmpeg(["-y", "-i", inputPath, ...config.args, outputPath]);
    const output = await readFile(outputPath);

    return new Response(output, {
      headers: {
        "Content-Type": config.mime,
        "Content-Disposition": `attachment; filename="fretflow-preview.${config.extension}"`
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown transcode error.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    await rm(jobDir, { recursive: true, force: true });
  }
}
