# Third-party notices

Discourse's own code is under the [PolyForm Noncommercial License](LICENSE.md). The software below belongs to other people
and stays under its own licence. Nothing in Discourse's licence limits the rights those licences give you.

## In the installed app

| Software | Licence | Text |
|---|---|---|
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Apache 2.0 | [licenses/sherpa-onnx.txt](licenses/sherpa-onnx.txt) |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | MIT | [licenses/onnxruntime.txt](licenses/onnxruntime.txt), [its own notices](licenses/onnxruntime-third-party.txt) |
| [uiohook-napi](https://github.com/SnosMe/uiohook-napi) | MIT | [licenses/uiohook-napi.txt](licenses/uiohook-napi.txt) |
| [libuiohook](https://github.com/kwhat/libuiohook), inside uiohook-napi | LGPL 3.0 or later | [LGPL](licenses/libuiohook-LGPL-3.0.txt), [GPL](licenses/libuiohook-GPL-3.0.txt) |
| [node-gyp-build](https://github.com/prebuild/node-gyp-build) | MIT | [licenses/node-gyp-build.txt](licenses/node-gyp-build.txt) |
| [React](https://github.com/facebook/react) | MIT | [licenses/react.txt](licenses/react.txt) |
| [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) | MIT | [licenses/tailwindcss.txt](licenses/tailwindcss.txt) |
| [Inter](https://github.com/rsms/inter) | SIL Open Font License 1.1 | [licenses/inter.txt](licenses/inter.txt) |
| [Electron](https://github.com/electron/electron) and Chromium | MIT and others | `LICENSE.electron.txt` and `LICENSES.chromium.html` in the install folder |

### libuiohook

libuiohook is Copyright (C) 2006-2023 Alexander Barker. It is compiled into `uiohook-napi.node`, and its source is in the
[uiohook-napi package](https://www.npmjs.com/package/uiohook-napi). You can change it and use your own build: replace
`resources\app.asar.unpacked\node_modules\uiohook-napi\prebuilds\win32-x64\uiohook-napi.node` in the install folder.
You may reverse engineer Discourse to debug such changes.

## Downloaded by the app

**Parakeet TDT 0.6B v2** by NVIDIA, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app downloads
[a version converted to ONNX and quantised to int8](https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8)
from [NVIDIA's original](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2). It isn't part of this repository or the
installer.
