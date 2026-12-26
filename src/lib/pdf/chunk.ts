
import type { ExtractedPage } from "./extract";

export type DocumentChunk = {
  chunkIndex: number;
  content: string;
  pageStart: number;
  pageEnd: number;
  tokenCount: number;
};

type WordWithPage = {
  word: string;
  pageNumber: number;
};

type ChunkOptions = {
  maxWords?: number;
  overlapWords?: number;
};

export function createDocumentChunks(
  pages: ExtractedPage[],
  options: ChunkOptions = {}
): DocumentChunk[] {
  const maxWords = options.maxWords ?? 700;
  const overlapWords = options.overlapWords ?? 100;

  if (maxWords <= 0) {
    throw new Error("maxWords must be greater than zero.");
  }

  if (overlapWords < 0 || overlapWords >= maxWords) {
    throw new Error(
      "overlapWords must be zero or greater and smaller than maxWords."
    );
  }

  // Arrange pages in their original order.
  const sortedPages = [...pages].sort(
    (a, b) => a.pageNumber - b.pageNumber
  );

  // Attach the original page number to every word.
  const words: WordWithPage[] = [];

  for (const page of sortedPages) {
    const pageWords = page.text.match(/\S+/g) ?? [];

    for (const word of pageWords) {
      words.push({
        word,
        pageNumber: page.pageNumber,
      });
    }
  }

  if (words.length === 0) {
    return [];
  }

  const chunks: DocumentChunk[] = [];

  let start = 0;
  let chunkIndex = 0;

  while (start < words.length) {
    const end = Math.min(start + maxWords, words.length);

    const currentWords = words.slice(start, end);

    const content = currentWords
      .map((item) => item.word)
      .join(" ")
      .trim();

    if (content) {
      const pageNumbers = currentWords.map(
        (item) => item.pageNumber
      );

      const wordCount = currentWords.length;

      chunks.push({
        chunkIndex,
        content,
        pageStart: Math.min(...pageNumbers),
        pageEnd: Math.max(...pageNumbers),

        // This is an approximate token estimate.
        // We'll use a proper tokenizer later.
        tokenCount: Math.ceil(wordCount * 1.3),
      });

      chunkIndex++;
    }

    if (end >= words.length) {
      break;
    }

    // Move forward while keeping some words from
    // the previous chunk for contextual overlap.
    start = end - overlapWords;
  }

  return chunks;
}
