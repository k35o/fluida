import {
  BufferTarget,
  canEncodeVideo,
  Mp4OutputFormat,
  Output,
  Quality,
  VideoSample,
  VideoSampleSource,
} from 'mediabunny';

import { FRAME_RATE, VIDEO_FRAMES } from './video';

const HIGH_QUALITY = new Quality('high');

type EncodeOptions = {
  width: number;
  height: number;
  /** frame 番目のコマの画素 */
  renderFrame: (frame: number) => Promise<ImageData>;
  onProgress: (ratio: number) => void;
  signal: AbortSignal;
};

/** VIDEO_FRAMES 枚のコマを H.264 の MP4 にする */
export async function encodeMp4({
  width,
  height,
  renderFrame,
  onProgress,
  signal,
}: EncodeOptions): Promise<Blob> {
  const supported = await canEncodeVideo('avc', {
    width,
    height,
    quality: HIGH_QUALITY,
    frameRate: FRAME_RATE,
  });
  if (!supported) throw new Error('この端末では H.264 の動画を作れない');

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const source = new VideoSampleSource({ codec: 'avc', quality: HIGH_QUALITY });
  output.addVideoTrack(source, { frameRate: FRAME_RATE });
  await output.start();
  try {
    for (let frame = 0; frame < VIDEO_FRAMES; frame++) {
      signal.throwIfAborted();
      const image = await renderFrame(frame);
      const sample = new VideoSample(image.data, {
        format: 'RGBA',
        codedWidth: width,
        codedHeight: height,
        timestamp: frame / FRAME_RATE,
        duration: 1 / FRAME_RATE,
      });
      try {
        await source.add(sample);
      } finally {
        sample.close();
      }
      onProgress((frame + 1) / VIDEO_FRAMES);
    }
    await output.finalize();
  } catch (error) {
    await output.cancel();
    throw error;
  }
  if (!target.buffer) throw new Error('動画ができなかった');
  return new Blob([target.buffer], { type: 'video/mp4' });
}
