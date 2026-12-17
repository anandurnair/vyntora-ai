"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
import { record } from "./record";
import { detect } from "./languages.mjs";
import styles from "./Voice.module.css";

const locales = {
  en: "en-IN",
  ml: "ml-IN",
  hi: "hi-IN",
  ta: "ta-IN",
  manglish: "en-IN",
};
const played = new WeakSet();
const errors = {
  "not-allowed":
    "Allow microphone access in your browser settings, then retry.",
  "service-not-allowed": "Speech recognition is blocked in this browser.",
  "audio-capture": "No microphone available. Check your device settings.",
  "no-speech": "No speech detected. Try again.",
  network:
    "Speech recognition could not connect. Check your connection or type instead.",
  "language-not-supported": "This language is unavailable on this device.",
};

export default function Voice({
  onQuestion,
  pending,
  reply,
  turn,
  limit,
  workspace,
}) {
  const [lang, select] = useState("auto"),
    [mode, setMode] = useState(""),
    [status, say] = useState("");
  const mic = useRef(null),
    speech = useRef(null),
    timer = useRef(null);
  const latest = useRef(onQuestion);
  useEffect(() => {
    latest.current = onQuestion;
  }, [onQuestion]);
  function release() {
    clearTimeout(timer.current);
    const active = mic.current;
    mic.current = null;
    active?.abort();
    if (speech.current) {
      speech.current = null;
      window.speechSynthesis.cancel();
    }
  }
  function stop(message = "") {
    release();
    setMode("");
    say(message);
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) stop();
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      release();
    };
  }, []);
  useEffect(() => {
    if (pending && mode) stop();
  }, [pending]);
  function read(text) {
    stop();
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      say("Spoken replies are unavailable here. Read the answer below.");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(
      text.replace(/(\d),(?=\d)/g, "$1"),
    );
    utterance.lang = locales[detect(text)] || "en-IN";
    speech.current = utterance;
    setMode("Speaking");
    utterance.onend = () => {
      if (speech.current === utterance) stop();
    };
    utterance.onerror = () => {
      if (speech.current === utterance)
        stop("Could not play this language. Check your device voices.");
    };
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      stop("Playback unavailable.");
    }
  }
  useEffect(() => {
    if (!turn || !reply || played.has(turn)) return;
    played.add(turn);
    if (!document.hidden) read(reply);
  }, [turn, reply]);
  const automatic = !!workspace && lang === "auto";
  const [fallback, setFallback] = useState(false);
  function autoListen() {
    stop();
    setFallback(false);
    const failed = (message) => {
      stop(message + " Try browser voice or type instead.");
      setFallback(true);
    };
    if (
      !navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder ||
      !window.OfflineAudioContext
    ) {
      failed("Automatic recording is unavailable in this browser.");
      return;
    }
    setMode("Starting microphone");
    mic.current = record(
      setMode,
      (result) => {
        if (result.query.length > limit || result.transcript.length > limit) {
          failed("Try a shorter question.");
          return;
        }
        stop();
        latest.current(result.query, result);
      },
      failed,
    );
  }
  function listen() {
    stop();
    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!window.isSecureContext || !Recognition) {
      say(
        "Voice needs a supported browser such as Chrome on HTTPS or localhost. You can still type.",
      );
      return;
    }
    try {
      const recognizer = new Recognition();
      mic.current = recognizer;
      recognizer.lang = lang === "auto" ? navigator.language || "en-IN" : lang;
      recognizer.interimResults = true;
      recognizer.continuous = false;
      recognizer.onresult = (e) => {
        if (mic.current !== recognizer) return;
        const results = Array.from(e.results);
        const text = results
          .map((item) => item[0].transcript)
          .join(" ")
          .trim();
        if (!results.every((item) => item.isFinal)) {
          say(text);
          return;
        }
        if (!text || text.length > limit) {
          stop("Try a shorter question.");
          return;
        }
        stop("Heard “" + text + "”");
        latest.current(text, {});
      };
      recognizer.onerror = (e) => {
        if (mic.current === recognizer)
          stop(errors[e.error] || "Voice input stopped. Try again.");
      };
      recognizer.onend = () => {
        if (mic.current === recognizer) stop(errors["no-speech"]);
      };
      setMode("Listening");
      timer.current = setTimeout(() => stop("Listening timed out."), 30000);
      recognizer.start();
    } catch {
      stop("Microphone unavailable. Check browser permissions.");
    }
  }
  return (
    <div className={styles.voice}>
      <div>
        <button
          type="button"
          className="secondary"
          disabled={pending && !mode}
          aria-pressed={!!mode}
          onClick={() =>
            mode ? stop("Stopped.") : automatic ? autoListen() : listen()
          }
        >
          {mode ? (
            <>
              <Square />
              Stop
            </>
          ) : (
            <>
              <Mic />
              Speak
            </>
          )}
        </button>
        {mode === "Recording" && (
          <button type="button" onClick={() => mic.current?.finish()}>
            Send now
          </button>
        )}
        {fallback && automatic && !mode && (
          <button
            type="button"
            className="secondary"
            disabled={pending}
            onClick={listen}
          >
            Try browser voice
          </button>
        )}
        <details>
          <summary>Voice settings</summary>
          <select
            aria-label="Microphone language"
            disabled={!!mode || pending}
            value={lang}
            onChange={(e) => {
              select(e.target.value);
              setFallback(false);
            }}
          >
            <option value="auto">
              {workspace ? "Auto · Gemini Audio" : "Browser default"}
            </option>
            <option value="en-IN">English (India)</option>
            <option value="ml-IN">മലയാളം</option>
            <option value="hi-IN">हिन्दी</option>
            <option value="ta-IN">தமிழ்</option>
          </select>
        </details>
        {reply && !mode && (
          <button
            type="button"
            disabled={pending}
            className="secondary"
            onClick={() => read(reply)}
          >
            <Volume2 />
            Read aloud
          </button>
        )}
      </div>
      <small>
        {automatic
          ? "Auto · Speak sends one recording to Google Gemini after a pause or 28 seconds. Stop cancels capture. Replies play aloud."
          : "Browser voice · One question sends automatically. Your browser may process speech online. Replies play aloud."}
        {!workspace &&
          " Sign in and select a workspace for automatic language detection."}
      </small>
      {turn?.transcript && (
        <small>
          Heard “{turn.transcript}”{" "}
          {turn.query !== turn.transcript && (
            <> · Interpreted as “{turn.query}”</>
          )}
        </small>
      )}
      <div role="status">
        {mode}
        {mode && status ? " · " : ""}
        {status}
      </div>
    </div>
  );
}
