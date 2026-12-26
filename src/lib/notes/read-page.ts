
import "server-only";

import { getGroqClient } from "@/lib/ai/groq";

const VISION_MODEL = "qwen/qwen3.8-27b";

const MAX_IMAGE_SIZE = 20 * 1024 * 1024;

export type NoteReadingResult = {
  transcription: string;
  structuredNotes: string;
  keyConcepts: string[];
  uncertainParts: string[];
  readability: "good" | "fair" | "poor";
  needsClearerImage: boolean;
  qualityReason: string;
};

type ReadNotePageInput = {
  image: Buffer;
  mimeType: string;
  pageNumber: number;
};

export async function readNotePage({
  image,
  mimeType,
  pageNumber,
}: ReadNotePageInput): Promise<NoteReadingResult> {
  const supportedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
  ];

  if (!supportedTypes.includes(mimeType)) {
    throw new Error("Unsupported image format.");
  }

  if (image.length === 0 || image.length > MAX_IMAGE_SIZE) {
    throw new Error("Image is empty or exceeds the 20 MB limit.");
  }

  const base64Image = image.toString("base64");
  const imageUrl = `data:${mimeType};base64,${base64Image}`;

  const groq = getGroqClient();

  const completion = await groq.chat.completions.create({
    model: VISION_MODEL,
    temperature: 0.1,
    max_tokens: 3000,
    response_format: {
      type: "json_object",
    },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `
You are BRINLO's academic handwritten-notes reader.

Read page ${pageNumber} of a student's uploaded notes.

ACCURACY RULES:
- Transcribe only words and symbols you can actually see.
- Never invent missing words or silently correct the student's writing.
- Mark unreadable words as [unclear].
- Preserve formulas, numbers, headings and examples carefully.
- Do not confuse your interpretation with the original transcription.
- If a mathematical expression is uncertain, identify it as uncertain.

Return a valid JSON object with exactly these fields:

{
  "transcription": "The closest accurate transcription of the original page.",
  "structuredNotes": "The recognised content organised into headings and paragraphs without changing its meaning.",
  "keyConcepts": ["Important concepts actually present on the page."],
  "uncertainParts": ["Specific words, formulas or sentences that could not be confidently read."],
  "readability": "good, fair, or poor",
  "needsClearerImage": false,
  "qualityReason": "A short explanation of the reading quality."
}

Set readability to:
- good: nearly all important content is readable.
- fair: some words or sections are uncertain.
- poor: much of the important content cannot be recognised.

Set needsClearerImage to true when the image is too difficult to read reliably.

Return JSON only. Do not add Markdown fences or commentary.
`,
          },
          {
            type: "image_url",
            image_url: {
              url: imageUrl,
            },
          },
        ],
      },
    ],
  });

  const content = completion.choices[0]?.message?.content;

  if (typeof content !== "string" || !content.trim()) {
    throw new Error("The AI did not return a reading result.");
  }

  let result: unknown;

  try {
    result = JSON.parse(content);
  } catch {
    throw new Error("The AI returned an invalid reading format.");
  }

  if (
    typeof result !== "object" ||
    result === null ||
    !("transcription" in result) ||
    !("structuredNotes" in result) ||
    !("keyConcepts" in result) ||
    !("uncertainParts" in result) ||
    !("readability" in result) ||
    !("needsClearerImage" in result) ||
    !("qualityReason" in result)
  ) {
    throw new Error("The AI reading result is incomplete.");
  }

  const data = result as Record<string, unknown>;

  if (
    typeof data.transcription !== "string" ||
    typeof data.structuredNotes !== "string" ||
    !Array.isArray(data.keyConcepts) ||
    !Array.isArray(data.uncertainParts) ||
    typeof data.needsClearerImage !== "boolean" ||
    typeof data.qualityReason !== "string" ||
    !["good", "fair", "poor"].includes(
      String(data.readability)
    )
  ) {
    throw new Error("The AI reading result has invalid fields.");
  }

  return {
    transcription: data.transcription,
    structuredNotes: data.structuredNotes,
    keyConcepts: data.keyConcepts.filter(
      (item): item is string => typeof item === "string"
    ),
    uncertainParts: data.uncertainParts.filter(
      (item): item is string => typeof item === "string"
    ),
    readability: data.readability as "good" | "fair" | "poor",
    needsClearerImage: data.needsClearerImage,
    qualityReason: data.qualityReason,
  };
}
