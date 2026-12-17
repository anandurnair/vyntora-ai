import { encodeRecording } from "./audio.mjs";
import { db } from "./Workspace";

// Own the media tracks until capture ends. Cancellation also covers a late
// permission grant, decoding in progress and an outstanding transcription.
export function record(progress, complete, fail) {
  const controller = new AbortController();
  const signal = controller.signal;
  let stream, context, recorder, interval, timeout;
  function release() {
    clearInterval(interval);
    clearTimeout(timeout);
    stream?.getTracks().forEach((track) => track.stop());
    if (context && context.state !== "closed") context.close().catch(() => {});
  }
  function abort() {
    controller.abort();
    if (recorder?.state === "recording") recorder.stop();
    release();
  }
  function finish() {
    if (recorder?.state === "recording") {
      recorder.stop();
      release();
      progress("Transcribing");
    }
  }
  async function start() {
    const {
      data: { session },
    } = await db.auth.getSession();
    if (signal.aborted) return;
    if (!session) throw Error("Sign in for automatic language detection.");
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        channelCount: 1,
      },
    });
    if (signal.aborted) {
      release();
      return;
    }
    recorder = new MediaRecorder(stream);
    const parts = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data);
    };
    recorder.onerror = () => {
      if (!signal.aborted) fail("Microphone recording failed.");
    };
    recorder.onstop = async () => {
      release();
      if (signal.aborted) return;
      try {
        const body = await encodeRecording(
          new Blob(parts, { type: recorder.mimeType }),
        );
        if (signal.aborted) return;
        const response = await fetch("/planner", {
          method: "POST",
          signal,
          headers: {
            "Content-Type": "audio/wav",
            Authorization: "Bearer " + session.access_token,
          },
          body,
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.error);
        if (!signal.aborted) complete(result);
      } catch (e) {
        if (!signal.aborted) fail(e.message || "Transcription failed.");
      }
    };
    recorder.start();
    progress("Recording");
    timeout = setTimeout(finish, 28000);
    // Manual Send and the deadline still work without an active analyser.
    if (window.AudioContext) {
      context = new AudioContext();
      context.resume().catch(() => {});
      const analyser = context.createAnalyser();
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      let lastVoice = 0,
        voiced = 0;
      interval = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(
          samples.reduce((sum, x) => sum + x * x, 0) / samples.length,
        );
        if (rms > 0.017) {
          lastVoice = Date.now();
          voiced++;
        }
        if (voiced >= 3 && Date.now() - lastVoice > 1350) finish();
      }, 100);
    }
  }
  start().catch((e) => {
    if (!signal.aborted)
      fail(
        e.name === "NotAllowedError"
          ? "Allow microphone access in browser settings."
          : "Could not start automatic recording.",
      );
  });
  return { abort, finish };
}
