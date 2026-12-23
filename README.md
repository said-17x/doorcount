# doorcount

**Count the people who walk into your shop, with any webcam.**

[**Open doorcount**](https://said-17x.github.io/doorcount/), point a camera at the door, and drag the line to where people cross. There is nothing to install and no account, and the video never leaves your computer.

[![A shop door with a line across it. Three people are marked as they walk, beside the numbers for came in, went out and inside now](docs/preview.png)](https://said-17x.github.io/doorcount/)

- See who came in, who went out, and how many are inside now
- Compare hours and days, and save it all as a spreadsheet
- Use a webcam, a USB camera or a recording
- Works without internet once you've used the camera the first time
- English and Portuguese

## Your customers' privacy

The people finder runs inside your browser. Nothing is uploaded, recorded or recognised. All that is kept is a number for each hour, on your own computer.

You don't have to take that on trust. The page tells the browser to refuse every outside connection, which also blocks the usage reports built into the Google library it uses. You can watch the Network tab stay quiet.

Your country may still have rules about cameras in shops, such as putting up a sign. Check before you start.

## How well does it count?

It depends on the camera more than anything. High up, a few metres back, with people walking across the picture works best.

It was compared with YOLO11n, a popular detection model, on 80 seconds of [a public street recording](https://github.com/opencv/opencv/blob/4.x/samples/data/vtest.avi) with small, overlapping people. Both counted 29 crossings. In the first half they disagreed about the direction of one. That is one clip, so count by hand for ten minutes at your own door and compare.

It will miss people when a group walks in shoulder to shoulder, when the room is dark, or when the window is hidden, because browsers pause hidden pages. It is made for knowing your busy hours, not for safety limits or legal headcounts.

It needs a recent Chrome or Edge on a computer that stays on. It hasn't been tested in Safari or Firefox yet.

## Run your own copy

The page is the `docs` folder. Put it on any web host with https, or run it here:

```sh
git clone https://github.com/said-17x/doorcount
cd doorcount
npm start
```

## How it works

[MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/object_detector) finds people in the picture several times a second. [`counter.js`](docs/counter.js) follows each person between looks and counts them once they are clearly past the line, so someone standing in the doorway isn't counted twice. It is about 200 lines with no dependencies, and you can use it with any other detector.

## Contributing

Translations and miscounts are the most useful. See [CONTRIBUTING.md](CONTRIBUTING.md).

MIT licensed, except Google's files in [`docs/vendor`](docs/vendor), which are Apache 2.0. Made by [Mohamad Said Sazid](https://github.com/said-17x).
