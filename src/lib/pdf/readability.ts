
import nspell from "nspell";
import englishDictionary from "dictionary-en";
import type { ExtractedPage } from "./extract";

const spell = nspell(englishDictionary);

export type PdfReadabilityReport = {
  readable: boolean;
  totalCharacters: number;
  totalWords: number;
  commonWordCount: number;
  recognizedWordCount: number;
  alphabeticRatio: number;
  commonWordRatio: number;
  dictionaryWordRatio: number;
  reason: string | null;
};

const COMMON_ENGLISH_WORDS = new Set([
  "a", "about", "after", "all", "also", "an", "and", "are",
  "as", "at", "be", "because", "been", "before", "between",
  "by", "can", "could", "do", "does", "each", "for", "from",
  "has", "have", "he", "her", "his", "how", "if", "in",
  "into", "is", "it", "its", "may", "more", "most", "not",
  "of", "on", "or", "other", "our", "out", "over", "same",
  "she", "should", "so", "such", "than", "that", "the",
  "their", "them", "then", "there", "these", "they", "this",
  "those", "through", "to", "under", "up", "use", "used",
  "was", "we", "were", "what", "when", "which", "while",
  "who", "will", "with", "would", "you", "your"
]);

function normalizeForReadability(text: string): string {
  return text
    .replace(/\b(?:[A-Za-z]\s+){2,}[A-Za-z]\b/g, (match) =>
      match.replace(/\s+/g, "")
    )
    .replace(/\s+/g, " ")
    .trim();
}

export function assessPdfReadability(
  pages: ExtractedPage[]
): PdfReadabilityReport {
  const originalText = pages
    .map((page) => page.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  // Normalize only for assessment, not for stored PDF content.
  const text = normalizeForReadability(originalText);

  const totalCharacters = originalText.length;
  const nonWhitespaceCharacters = originalText.replace(/\s/g, "");

  const alphabeticCharacters =
    originalText.match(/[a-z]/gi)?.length ?? 0;

  const alphabeticRatio =
    nonWhitespaceCharacters.length > 0
      ? alphabeticCharacters / nonWhitespaceCharacters.length
      : 0;

  const words = text.match(/\b[a-z]+\b/gi) ?? [];

  const commonWordCount = words.filter((word) =>
    COMMON_ENGLISH_WORDS.has(word.toLowerCase())
  ).length;

  const wordsForDictionary = words.filter(
    (word) => word.length >= 3
  );

  const recognizedWordCount = wordsForDictionary.filter((word) =>
    spell.correct(word.toLowerCase())
  ).length;

  const commonWordRatio =
    words.length > 0 ? commonWordCount / words.length : 0;

  const dictionaryWordRatio =
    wordsForDictionary.length > 0
      ? recognizedWordCount / wordsForDictionary.length
      : 0;

  const readable =
    totalCharacters >= 150 &&
    alphabeticRatio >= 0.45 &&
    words.length >= 30 &&
    commonWordCount >= 3 &&
    dictionaryWordRatio >= 0.45 &&
    commonWordRatio >= 0.015;

  let reason: string | null = null;

  if (totalCharacters < 150) {
    reason = "Very little readable text was extracted from this PDF.";
  } else if (alphabeticRatio < 0.45) {
    reason = "The extracted content contains too many unusual characters.";
  } else if (words.length < 30 || commonWordCount < 3) {
    reason = "The PDF text could not be recognized reliably.";
  } else if (dictionaryWordRatio < 0.45) {
    reason = "Too many extracted words could not be recognized.";
  } else if (commonWordRatio < 0.015) {
    reason = "The extracted text does not appear to contain enough recognizable English words.";
  }

  return {
    readable,
    totalCharacters,
    totalWords: words.length,
    commonWordCount,
    recognizedWordCount,
    alphabeticRatio: Number(alphabeticRatio.toFixed(3)),
    commonWordRatio: Number(commonWordRatio.toFixed(3)),
    dictionaryWordRatio: Number(dictionaryWordRatio.toFixed(3)),
    reason,
  };
}
