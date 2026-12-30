export const LIVE_RECORDING_MAX_BYTES = 40 * 1024 * 1024;

export function pickRecorderMime() {
  if (typeof MediaRecorder === "undefined") return "";
  const choices = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return choices.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export function recordingFileName(mime: string) {
  return mime.includes("mp4") ? "stage.mp4" : "stage.webm";
}
