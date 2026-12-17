// Convert a browser recording to bounded, mono PCM so the server does not
// need to decode browser-specific containers.
export function wav(samples) {
  if (!samples.length || samples.length > 480000)
    throw Error("Try a shorter question.");
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
  function label(offset, text) {
    for (let i = 0; i < text.length; i++)
      data.setUint8(offset + i, text.charCodeAt(i));
  }
  label(0, "RIFF");
  label(8, "WAVEfmt ");
  label(36, "data");
  for (const [at, n] of [
    [4, data.byteLength - 8],
    [16, 16],
    [24, 16000],
    [28, 32000],
    [40, data.byteLength - 44],
  ])
    data.setUint32(at, n, true);
  for (const [at, n] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    data.setUint16(at, n, true);
  samples.forEach((v, i) =>
    data.setInt16(
      44 + 2 * i,
      Math.round(32767 * Math.max(-1, Math.min(1, v))),
      true,
    ),
  );
  return data.buffer;
}

export async function encodeRecording(blob) {
  const offline = new OfflineAudioContext(1, 1, 16000);
  const decoded = await offline.decodeAudioData(await blob.arrayBuffer());
  return wav(decoded.getChannelData(0));
}
