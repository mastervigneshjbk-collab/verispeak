import { NextResponse } from "next/server";

export async function POST(request) {
  try {
    const { text, langCode } = await request.json();

    if (!text || !langCode) {
      return NextResponse.json(
        { error: "Missing text or language code." },
        { status: 400 }
      );
    }

    // Extract the 2-letter language code (e.g., "ta-IN" -> "ta")
    const shortLang = langCode.split("-")[0];
    const safeText = text.slice(0, 200); // Keep within TTS single-request limit

    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${shortLang}&q=${encodeURIComponent(
      safeText
    )}`;

    const audioRes = await fetch(ttsUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0",
      },
    });

    if (!audioRes.ok) {
      throw new Error("TTS audio fetch failed");
    }

    const audioBuffer = await audioRes.arrayBuffer();

    return new NextResponse(audioBuffer, {
      headers: {
        "Content-Type": "audio/mpeg",
      },
    });
  } catch (error) {
    console.error("TTS Error:", error);
    return NextResponse.json(
      { error: "Audio playback failed." },
      { status: 500 }
    );
  }
}