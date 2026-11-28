import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(request) {
  try {
    const { text, sourceLang, targetLang } = await request.json();

    if (!text || !targetLang) {
      return NextResponse.json(
        { error: "Missing text or target language." },
        { status: 400 }
      );
    }

    const prompt = `You are a professional, accurate travel translator.
Translate the following text from ${sourceLang} into natural, spoken ${targetLang}.

STRICT RULES:
1. Use ONLY the native script of ${targetLang}. NEVER mix characters from any other language or script (for example, never mix Bengali, Hindi, or English letters into Tamil).
2. Translate idioms naturally by meaning, not word-for-word.
3. Return ONLY the final translated sentence. No quotes, no explanations, no pronunciation guides.

Text: ${text}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        temperature: 0.1, // Low temperature = high accuracy, zero random character glitches
      },
    });

    return NextResponse.json({
      translatedText: response.text.trim(),
    });
  } catch (error) {
    console.error("Translation API Error:", error);
    return NextResponse.json(
      { error: "Translation failed. Check your terminal for details." },
      { status: 500 }
    );
  }
}