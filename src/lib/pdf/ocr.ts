
import { resolve } from "node:path";
import { createWorker } from "tesseract.js";

const workerPath = resolve(
  process.cwd(),
  "node_modules",
  "tesseract.js",
  "src",
  "worker-script",
  "node",
  "index.js"
);

export async function recognizeImages(
  images: Buffer[]
): Promise<string[]> {
  if (images.length === 0) {
    return [];
  }

  const worker = await createWorker("eng", undefined, {
    workerPath,
  });

  try {
    const extractedTexts: string[] = [];

    for (const image of images) {
      const result = await worker.recognize(image);

      extractedTexts.push(
        result.data.text.replace(/\s+/g, " ").trim()
      );
    }

    return extractedTexts;
  } finally {
    await worker.terminate();
  }
}
