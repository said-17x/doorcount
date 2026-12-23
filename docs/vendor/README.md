These files are by Google and are used unchanged under the Apache License 2.0 (see LICENSE):

- `vision_bundle.mjs` and `wasm/`: MediaPipe Tasks Vision 1.2.3, from the npm package `@mediapipe/tasks-vision`
- `efficientdet_lite0.tflite`: EfficientDet-Lite0 (float16, version 1), from the MediaPipe model page

The library tries to send usage reports to Google. The page's Content-Security-Policy in `../index.html` blocks that, and `test/page.spec.js` checks the block.
