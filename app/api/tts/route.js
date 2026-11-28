import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

// Natural human-like Neural voices for each language
const NEURAL_VOICES = {
  "en-US": "en-US-AriaNeural",
  "ta-IN": "ta-IN-PallaviNeural",
  "hi-IN": "hi-IN-SwaraNeural",
  "th-TH": "th-TH-PremwadeeNeural",
  "ms-MY": "ms-MY-YasminNeural",
  "id-ID": "id-ID-GadisNeural",
  "zh-CN": "zh-CN-XiaoxiaoNeural",
  "fil-PH": "fil-PH-BlessicaNeural",
  "es-ES": "es-ES-ElviraNeural",
  "fr-FR": "fr-FR-DeniseNeural",
  "ja-JP": "ja-JP-NanamiNeural",
  "de-DE": "de-DE-KatjaNeural",
};

export async function POST(request) {
  try {
    const { text, langCode } = await request.json();

    if (!text || !langCode) {
      return NextResponse.json(
        { error: "Missing text or language code." },
        { status: 400 }
      );
    }

    const voice = NEURAL_VOICES[langCode] || "en-US-AriaNeural";

    try {
      const tts = new MsEdgeTTS();
      await tts.setMetadata(
        voice,
        OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
      );

      const { audioStream } = tts.toStream(text);

      // Collect audio chunks into a single MP3 buffer
      const chunks = [];
      for await (const chunk of audioStream) {
        chunks.push(chunk);
      }
      const audioBuffer = Buffer.concat(chunks);

      return new NextResponse(audioBuffer, {
        headers: {
          "Content-Type": "audio/mpeg",
        },
      });
    } catch (neuralError) {
      console.error("Neural TTS failed, falling back:", neuralError);

      // Automatic fallback so your uncle is never left without audio
      const shortLang = langCode.split("-")[0];
      const safeText = text.slice(0, 200);
      const fallbackUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${shortLang}&q=${encodeURIComponent(
        safeText
      )}`;

      const fallbackRes = await fetch(fallbackUrl, {
        headers: { "User-Agent": "Mozilla/5.0" },
      });

      if (!fallbackRes.ok) throw new Error("Fallback TTS also failed");

      const fallbackBuffer = await fallbackRes.arrayBuffer();
      return new NextResponse(fallbackBuffer, {
        headers: {
          "Content-Type": "audio/mpeg",
        },
      });
    }
  } catch (error) {
    console.error("TTS Error:", error);
    return NextResponse.json(
      { error: "Audio playback failed." },
      { status: 500 }
    );
  }
}