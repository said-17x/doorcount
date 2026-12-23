// Finds people in a picture with MediaPipe, on this computer. Everything it needs is in the vendor folder.
let finder = null;

export async function loadFinder() {
  if (finder) return finder;
  const { FilesetResolver, ObjectDetector } = await import('./vendor/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', import.meta.url).href);
  const model = new URL('./vendor/efficientdet_lite0.tflite', import.meta.url).href;
  const start = (delegate) => ObjectDetector.createFromOptions(files, {
    baseOptions: { modelAssetPath: model, delegate }, runningMode: 'VIDEO', categoryAllowlist: ['person'], scoreThreshold: 0.35, maxResults: 25,
  });
  let detector;
  try {
    detector = await start('GPU');
  } catch {
    detector = await start('CPU');
  }
  let clock = 0;
  finder = (video) => {
    clock = Math.max(clock + 1, performance.now()); // the detector insists that time moves forward
    const { videoWidth: width } = video;
    return detector.detectForVideo(video, clock).detections.map((d) => ({
      x: d.boundingBox.originX / width, y: d.boundingBox.originY / width, w: d.boundingBox.width / width, h: d.boundingBox.height / width, score: d.categories[0].score,
    }));
  };
  return finder;
}
