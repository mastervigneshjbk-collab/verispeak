"use client";

import { useState, useRef, useEffect } from "react";

const LANGUAGES = [
  { name: "English", code: "en-US" },
  { name: "Tamil", code: "ta-IN" },
  { name: "Hindi", code: "hi-IN" },
  { name: "Thai", code: "th-TH" },
  { name: "Malaysian Malay", code: "ms-MY" },
  { name: "Indonesian Malay", code: "id-ID" },
  { name: "Chinese (Mandarin)", code: "zh-CN" },
  { name: "Filipino (Philippines)", code: "fil-PH" },
  { name: "Spanish", code: "es-ES" },
  { name: "French", code: "fr-FR" },
  { name: "Japanese", code: "ja-JP" },
  { name: "German", code: "de-DE" },
];

const TRAVELER_LANGUAGES = [
  { name: "Tamil", code: "ta-IN" },
  { name: "English", code: "en-US" },
];

export default function Home() {
  const [personALang, setPersonALang] = useState("Tamil");
  const [personBLang, setPersonBLang] = useState("English");
  const [activeSpeaker, setActiveSpeaker] = useState("A");

  const [step, setStep] = useState("speak"); // "speak" | "recheck" | "translated"
  const [capturedText, setCapturedText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [history, setHistory] = useState([]);

  // Mic states: "idle" | "listening" | "paused"
  const [micState, setMicState] = useState("idle");
  const [isTranslating, setIsTranslating] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Refs hold live objects (like the mic) without resetting when the screen updates
  const recognitionRef = useRef(null);
  const savedBeforePauseRef = useRef("");
  const currentSessionTextRef = useRef("");
  const micStateRef = useRef("idle");

  const isPersonA = activeSpeaker === "A";
  const sourceLang = isPersonA ? personALang : personBLang;
  const targetLang = isPersonA ? personBLang : personALang;
  const speakerName = isPersonA ? "Person A" : "Person B";
  const listenerName = isPersonA ? "Person B" : "Person A";

  const getLangCode = (langName) =>
    LANGUAGES.find((l) => l.name === langName)?.code || "en-US";

  // Pre-load browser voices so Text-to-Speech is ready immediately
  useEffect(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  // Lock in the current session's text so Pause/Resume never loses or duplicates words
  const commitSessionText = () => {
    if (currentSessionTextRef.current) {
      savedBeforePauseRef.current = (
        savedBeforePauseRef.current +
        " " +
        currentSessionTextRef.current
      ).trim();
      currentSessionTextRef.current = "";
    }
  };

  // Stop mic safely if user switches speaker or resets
  const stopMicInstance = () => {
    micStateRef.current = "idle";
    setMicState("idle");
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
  };

  const handleSelectSpeaker = (speaker) => {
    stopMicInstance();
    savedBeforePauseRef.current = "";
    currentSessionTextRef.current = "";
    setActiveSpeaker(speaker);
    setCapturedText("");
    setTranslatedText("");
    setErrorMsg("");
    setStep("speak");
  };

  // 1. START OR RESUME CONTINUOUS MIC (Android + Desktop Deduplication Fix)
  const handleStartOrResumeMic = () => {
    setErrorMsg("");
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setErrorMsg("Your browser does not support voice capture. Use Chrome or Edge.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = getLangCode(sourceLang);
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
      micStateRef.current = "listening";
      setMicState("listening");
    };

    recognition.onresult = (event) => {
      let sessionText = "";

      for (let i = 0; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript.trim();
        if (!chunk) continue;

        // Android Chrome bug fix: if the new chunk already contains everything so far, replace instead of appending
        if (
          sessionText &&
          chunk.toLowerCase().startsWith(sessionText.toLowerCase())
        ) {
          sessionText = chunk;
        } else if (
          !sessionText.toLowerCase().endsWith(chunk.toLowerCase())
        ) {
          sessionText = (sessionText + " " + chunk).trim();
        }
      }

      currentSessionTextRef.current = sessionText;
      setCapturedText(
        (savedBeforePauseRef.current + " " + sessionText).trim()
      );
    };

    recognition.onerror = (event) => {
      if (event.error !== "no-speech" && event.error !== "aborted") {
        setErrorMsg(`Mic error: ${event.error}. Please try again.`);
      }
    };

    // If Chrome auto-stops during a long silence while still listening, save text and restart cleanly
    recognition.onend = () => {
      commitSessionText();
      if (micStateRef.current === "listening") {
        try {
          recognition.start();
        } catch {
          // Ignore if already restarting
        }
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  // 2. PAUSE MIC (Keeps everything spoken so far)
  const handlePauseMic = () => {
    micStateRef.current = "paused";
    setMicState("paused");
    commitSessionText();
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
  };

  // 3. STOP MIC & MOVE TO VERIFY STEP
  const handleStopAndVerify = () => {
    commitSessionText();
    stopMicInstance();
    const finalWords = savedBeforePauseRef.current.trim();
    if (!finalWords) {
      setErrorMsg("No speech was captured. Tap Mic On and try again.");
      return;
    }
    setCapturedText(finalWords);
    setStep("recheck");
  };

  // 4. UNIVERSAL VOICE PLAYBACK (Works for Tamil/Hindi/All languages on Windows)
  const speakText = async (text, langName) => {
    const langCode = getLangCode(langName);

    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, langCode }),
      });

      if (!res.ok) throw new Error("Backend TTS failed");

      const audioBlob = await res.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      audio.play();
    } catch {
      // Fallback to browser voice if offline
      if (typeof window !== "undefined" && window.speechSynthesis) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = langCode;
        window.speechSynthesis.speak(utterance);
      }
    }
  };

  // 5. CALL GEMINI API AFTER APPROVAL
  const handleApproveAndTranslate = async () => {
    if (!capturedText.trim()) return;
    setIsTranslating(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: capturedText,
          sourceLang,
          targetLang,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Translation failed");
      }

      setTranslatedText(data.translatedText);

      setHistory((prev) => [
        {
          id: Date.now(),
          speaker: activeSpeaker,
          sourceLang,
          targetLang,
          original: capturedText,
          translated: data.translatedText,
        },
        ...prev,
      ]);

      setStep("translated");
      speakText(data.translatedText, targetLang);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setIsTranslating(false);
    }
  };

  return (
    <main className="min-h-screen bg-amber-50 text-slate-900 flex flex-col items-center p-4 sm:p-6">
      {/* Header */}
      <header className="w-full max-w-md text-center mb-5">
        <h1 className="text-4xl font-extrabold text-blue-700 tracking-tight">
          VeriSpeak
        </h1>
        <p className="text-base font-medium text-slate-700 mt-1">
          Speak. Verify. Connect without barriers.
        </p>
      </header>

      {/* Language Selector Card */}
      <section className="w-full max-w-md bg-white rounded-3xl shadow-md border-2 border-amber-200 p-4 mb-5">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-bold text-blue-800 mb-1">
              Person A (Traveler)
            </label>
            <select
              value={personALang}
              onChange={(e) => setPersonALang(e.target.value)}
              className="w-full p-2.5 text-base font-semibold bg-blue-50 border-2 border-blue-300 rounded-xl focus:outline-none focus:border-blue-600"
            >
              {TRAVELER_LANGUAGES.map((lang) => (
                <option key={lang.name} value={lang.name}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-bold text-emerald-800 mb-1">
              Person B (Local)
            </label>
            <select
              value={personBLang}
              onChange={(e) => setPersonBLang(e.target.value)}
              className="w-full p-2.5 text-base font-semibold bg-emerald-50 border-2 border-emerald-300 rounded-xl focus:outline-none focus:border-emerald-600"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.name} value={lang.name}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Two-Way Speaker Toggle Buttons */}
      <section className="w-full max-w-md grid grid-cols-2 gap-3 mb-5">
        <button
          onClick={() => handleSelectSpeaker("A")}
          className={`py-3.5 px-4 rounded-2xl text-lg font-extrabold border-2 transition cursor-pointer ${
            isPersonA
              ? "bg-blue-600 text-white border-blue-700 shadow-lg scale-[1.02]"
              : "bg-white text-blue-800 border-blue-200 hover:bg-blue-50"
          }`}
        >
          👤 Person A
          <span className="block text-xs font-semibold opacity-90">
            Speaks {personALang}
          </span>
        </button>

        <button
          onClick={() => handleSelectSpeaker("B")}
          className={`py-3.5 px-4 rounded-2xl text-lg font-extrabold border-2 transition cursor-pointer ${
            !isPersonA
              ? "bg-emerald-600 text-white border-emerald-700 shadow-lg scale-[1.02]"
              : "bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50"
          }`}
        >
          👤 Person B
          <span className="block text-xs font-semibold opacity-90">
            Speaks {personBLang}
          </span>
        </button>
      </section>

      {/* Error Banner */}
      {errorMsg && (
        <div className="w-full max-w-md mb-4 p-3 rounded-2xl bg-red-100 border-2 border-red-300 text-red-800 font-semibold text-sm text-center">
          ⚠️ {errorMsg}
        </div>
      )}

      {/* Main Interactive Card */}
      <section
        className={`w-full max-w-md bg-white rounded-3xl shadow-lg border-4 p-6 mb-6 ${
          isPersonA ? "border-blue-400" : "border-emerald-400"
        }`}
      >
        {/* STEP 1: SPEAK (WITH ON / PAUSE / STOP) */}
        {step === "speak" && (
          <div className="text-center space-y-5">
            <p className="text-xl font-bold text-slate-800">
              {micState === "idle" &&
                `${speakerName}, tap to speak in ${sourceLang}`}
              {micState === "listening" &&
                `🔴 Listening in ${sourceLang}...`}
              {micState === "paused" &&
                `⏸️ Paused — tap Resume or Stop`}
            </p>

            {/* Live Preview Box while speaking or paused */}
            {(micState !== "idle" || capturedText) && (
              <div className="p-4 bg-slate-50 border-2 border-slate-200 rounded-2xl text-lg font-semibold text-slate-800 min-h-[80px] text-left">
                {capturedText || "Listening... start speaking now."}
              </div>
            )}

            {/* Controls based on micState */}
            {micState === "idle" ? (
              <button
                onClick={handleStartOrResumeMic}
                className={`w-36 h-36 mx-auto rounded-full text-white text-xl font-extrabold shadow-xl flex flex-col items-center justify-center active:scale-95 transition cursor-pointer ${
                  isPersonA
                    ? "bg-blue-600 hover:bg-blue-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                <span className="text-5xl mb-1">🎤</span>
                <span>MIC ON</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {micState === "listening" ? (
                  <button
                    onClick={handlePauseMic}
                    className="py-4 px-3 rounded-2xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-lg font-extrabold shadow-md cursor-pointer"
                  >
                    ⏸️ Pause
                  </button>
                ) : (
                  <button
                    onClick={handleStartOrResumeMic}
                    className="py-4 px-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-lg font-extrabold shadow-md cursor-pointer"
                  >
                    ▶️ Resume
                  </button>
                )}

                <button
                  onClick={handleStopAndVerify}
                  className="py-4 px-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-lg font-extrabold shadow-md cursor-pointer"
                >
                  ⏹️ Stop & Verify
                </button>
              </div>
            )}

            <p className="text-sm text-slate-600">
              Take breaks with Pause anytime. Tap Stop when finished.
            </p>
          </div>
        )}

        {/* STEP 2: RECHECK */}
        {step === "recheck" && (
          <div className="space-y-4">
            <div className="bg-amber-100 border-2 border-amber-400 rounded-2xl p-3 text-center">
              <p className="text-base font-extrabold text-amber-900">
                ✋ {speakerName}: Verify Your Words ({sourceLang})
              </p>
            </div>

            <textarea
              value={capturedText}
              onChange={(e) => setCapturedText(e.target.value)}
              rows={3}
              className="w-full p-4 text-xl font-semibold text-slate-900 bg-slate-50 border-2 border-slate-300 rounded-2xl focus:outline-none focus:border-blue-600"
            />

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => handleSelectSpeaker(activeSpeaker)}
                disabled={isTranslating}
                className="py-3.5 px-3 rounded-2xl bg-red-100 hover:bg-red-200 text-red-800 text-lg font-extrabold border-2 border-red-300 cursor-pointer"
              >
                🔄 Re-speak
              </button>
              <button
                onClick={handleApproveAndTranslate}
                disabled={isTranslating}
                className="py-3.5 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-lg font-extrabold shadow-md cursor-pointer disabled:opacity-60"
              >
                {isTranslating ? "⏳ Translating..." : "✅ Approve"}
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: TRANSLATED OUTPUT */}
        {step === "translated" && (
          <div className="space-y-5 text-center">
            <div className="bg-amber-100 border-2 border-amber-400 rounded-2xl p-3">
              <p className="text-base font-extrabold text-amber-900">
                🗣️ Show or Play to {listenerName} ({targetLang})
              </p>
            </div>

            <div className="p-5 bg-slate-50 border-2 border-slate-200 rounded-2xl text-2xl font-bold text-slate-900">
              {translatedText}
            </div>

            <button
              onClick={() => speakText(translatedText, targetLang)}
              className="w-full py-3 rounded-2xl bg-amber-200 hover:bg-amber-300 text-amber-950 text-lg font-extrabold border-2 border-amber-400 cursor-pointer"
            >
              🔊 Play Audio Again
            </button>

            <button
              onClick={() => handleSelectSpeaker(isPersonA ? "B" : "A")}
              className={`w-full py-4 rounded-2xl text-white text-xl font-extrabold shadow-md cursor-pointer ${
                isPersonA
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-blue-600 hover:bg-blue-700"
              }`}
            >
              🔄 Now {listenerName}&apos;s Turn to Speak
            </button>
          </div>
        )}
      </section>

      {/* Conversation History */}
      {history.length > 0 && (
        <section className="w-full max-w-md space-y-3 pb-10">
          <h2 className="text-lg font-extrabold text-slate-700 px-1">
            💬 Conversation History
          </h2>
          {history.map((item) => (
            <div
              key={item.id}
              className={`p-4 rounded-2xl border-2 shadow-sm ${
                item.speaker === "A"
                  ? "bg-blue-50 border-blue-200"
                  : "bg-emerald-50 border-emerald-200"
              }`}
            >
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">
                Person {item.speaker} ({item.sourceLang} → {item.targetLang})
              </p>
              <p className="text-sm text-slate-700">
                <strong>Verified:</strong> {item.original}
              </p>
              <p className="text-lg font-bold text-slate-900 mt-1">
                {item.translated}
              </p>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}