
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createCanvas } from "@napi-rs/canvas";

import {
  getDocument,
  GlobalWorkerOptions,
} from "pdfjs-dist/legacy/build/pdf.mjs";

import { recognizeImages } from "./ocr";

GlobalWorkerOptions.workerSrc = pathToFileURL(
  resolve(
    process.cwd(),
    "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
  )
).href;

export type ExtractedPage = {
  pageNumber: number;
  text: string;
};

type PdfTextItem = {
  str: string;
  transform: number[];
  width: number;
  height: number;
};

function reconstructPageText(items: unknown[]): string {
  const textItems = items.filter(
    (item): item is PdfTextItem =>
      typeof item === "object" &&
      item !== null &&
      "str" in item &&
      "transform" in item &&
      "width" in item &&
      "height" in item &&
      typeof item.str === "string" &&
      Array.isArray(item.transform)
  );

  const positionedItems = textItems
    .filter((item) => item.str.trim().length > 0)
    .map((item) => ({
      text: item.str,
      x: item.transform[4],
      y: item.transform[5],
      width: item.width,
      fontSize: Math.hypot(
        item.transform[2] ?? 0,
        item.transform[3] ?? 0
      ),
    }))
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const lines: {
    y: number;
    items: typeof positionedItems;
  }[] = [];

  for (const item of positionedItems) {
    const tolerance = Math.max(2, item.fontSize * 0.35);

    let line = lines.find(
      (existingLine) =>
        Math.abs(existingLine.y - item.y) <= tolerance
    );

    if (!line) {
      line = {
        y: item.y,
        items: [],
      };

      lines.push(line);
    }

    line.items.push(item);
  }

  return lines
    .sort((a, b) => b.y - a.y)
    .map((line) => {
      const sortedItems = line.items.sort(
        (a, b) => a.x - b.x
      );

      let lineText = "";
      let previousItem:
        | (typeof positionedItems)[number]
        | undefined;

      for (const item of sortedItems) {
        if (previousItem) {
          const gap =
            item.x - (previousItem.x + previousItem.width);

          const fontSize = Math.max(
            previousItem.fontSize,
            item.fontSize,
            1
          );

          // Add a space only when the horizontal gap
          // suggests a real word separation.
          if (gap > Math.max(1.5, fontSize * 0.2)) {
            lineText += " ";
          }
        }

        lineText += item.text;
        previousItem = item;
      }

      return lineText.trim();
    })
    .filter(Boolean)
    .join("\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}

export async function extractPdfText(
  fileBuffer: ArrayBuffer
): Promise<ExtractedPage[]> {
  const pdf = await getDocument({
    data: new Uint8Array(fileBuffer),
  }).promise;

  const pages: ExtractedPage[] = [];

  const pagesNeedingOCR: {
    pageIndex: number;
    image: Buffer;
  }[] = [];

  for (
    let pageNumber = 1;
    pageNumber <= pdf.numPages;
    pageNumber++
  ) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();

    const text = reconstructPageText(content.items);

    pages.push({
      pageNumber,
      text,
    });

    // Use OCR for pages with no selectable text.
    if (!text) {
      const viewport = page.getViewport({ scale: 2 });

      const canvas = createCanvas(
        Math.ceil(viewport.width),
        Math.ceil(viewport.height)
      );

      const context = canvas.getContext("2d");

      await page.render({
        canvas: canvas as unknown as HTMLCanvasElement,
        canvasContext:
          context as unknown as CanvasRenderingContext2D,
        viewport,
      }).promise;

      pagesNeedingOCR.push({
        pageIndex: pages.length - 1,
        image: canvas.toBuffer("image/png"),
      });
    }
  }

  // Recognize text from scanned pages.
  if (pagesNeedingOCR.length > 0) {
    const recognizedTexts = await recognizeImages(
      pagesNeedingOCR.map((item) => item.image)
    );

    pagesNeedingOCR.forEach((item, index) => {
      pages[item.pageIndex].text = recognizedTexts[index];
    });
  }

  return pages;
}
