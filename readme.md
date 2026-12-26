# Haptic3D & SpatialSoundWrapper

## Zero-dependency JavaScript libraries for directional 3D haptic pulsing (mobile navigator.vibrate() + gamepad/joystick haptics) and spatial 3D audio wrapping over existing sound functions, paired with a centered Shoemake arcball quaternion virtual trackball demo.

[Demo](https://linkowski.itch.io/spatiallibs)

![haptic vib and 3d sound library](https://github.com/willWallace-RIT/spatialLibs/blob/main/3dsound.png)

### Architecture Overview

The codebase is split into two standalone ES modules and a JSON spatial preset schema, plus a self-contained browser demo (index.html):

 * haptic3d.js (Haptic3D): Computes 3D direction vectors from a unit quaternion or surface normal vector and dispatches pulses via dedicated pulseMobile() and pulseJoystick() methods (plus a unified pulse() entry point).
 * spatial-sound-wrapper.js (SpatialSoundWrapper): Preloads and analyzes audio assets (preloadAndAnalyze()), wraps existing play() functions from external or custom sound players (wrap()), and applies spatial HRTF/panner + gain/filter configurations loaded from or exported as a JSON preset (spatial-preset.json).
 * Virtual Trackball Demo (index.html): Centered dark-canvas arcball with quaternion rotation, inertia, rest detection, gamepad/joystick polling, and simultaneous directional vibration + 3D spatial sound pulse on rest.

## Haptic3D API
### Initialization & Configuration
```import { Haptic3D } from "./haptic3d.js";```

```const haptics = new Haptic3D({
  baseDurationMs: 45,
  maxDurationMs: 140,
  joystickIndex: 0,
  defaultStrongMagnitude: 0.85,
  defaultWeakMagnitude: 0.45,
});
```
## Methods

 * `pulseMobile(direction, options?)`: Maps a 3D vector ({ x, y, z }) relative to the listener/device axes into a vibration pattern and calls navigator.vibrate(...) when supported.
 * `pulseJoystick(direction, options?)`: Targets connected navigator.getGamepads() controllers using vibrationActuator (dual-rumble / hapticActuators), scaling left/right or strong/weak rumble magnitudes from the 3D direction vector.
 * `pulse(direction, options?)`: Dispatches to pulseMobile() and/or pulseJoystick() depending on available hardware and options.

## SpatialSoundWrapper API
### Preloading, Analysis & JSON Presets
`import { SpatialSoundWrapper } from "./spatial-sound-wrapper.js";`

```
const soundSpatial = new SpatialSoundWrapper({
  distance: 4.0,
  panningModel: "HRTF",
  distanceModel: "inverse",
});
```
```
// Load preset JSON (optional external URL or object)
await soundSpatial.loadPreset("./spatial-preset.json");
```

```
// Preload audio URLs/buffers and compute peak/RMS/spectral metadata
await soundSpatial.preloadAndAnalyze({
  ping: "./assets/ping.wav",
});
```
```
// Wrap an existing sound player's play method
const playSpatialPing = soundSpatial.wrap("ping", (opts) => existingSoundLib.play("ping", opts));
```


### Preset JSON Format (spatial-preset.json)
```
{
  "version": 1,
  "distance": 4.0,
  "panningModel": "HRTF",
  "distanceModel": "inverse",
  "refDistance": 1.0,
  "maxDistance": 50.0,
  "rolloffFactor": 1.2,
  "directionMode": "normal",
  "hapticScale": 1.0
}
```

## Presets can be imported at runtime, modified programmatically, and exported back to JSON for version control or per-scene tuning.
### Virtual Trackball Demo Behavior

 * Arcball & Quaternion Control: Dragging on the centered sphere updates a unit quaternion q via arcball projection; releasing applies angular velocity damping until a rest threshold is reached.
 * Rest Trigger: Once the trackball comes to rest, the active 3D direction (surface normal or quaternion-derived axis) is computed.
 * Simultaneous Haptic + 3D Sound Pulse:
   * Fires `Haptic3D.pulseMobile()` and/or `Haptic3D.pulseJoystick()` along the direction vector.
   * Positions the wrapped sound emitter at direction * distance and triggers the pre-analyzed spatial sound pulse.
Browser & Hardware Notes
 * Audio Autoplay: Browsers require a user gesture (click, tap, or keypress) to resume or initialize AudioContext.
 * Mobile Vibration: `navigator.vibrate()` is supported on many mobile browsers (primarily Android Chrome) and may be no-op or restricted on iOS Safari or desktop browsers.
 * Gamepad / Joystick: Requires a connected controller recognized by the Gamepad API (navigator.getGamepads()) and a button press or axis movement in some browsers to expose the device.
Exporting the Standalone Modules
Use the Export Libraries controls in the demo UI to inspect, copy, or download:
 * `haptic3d.js`
 * `spatial-sound-wrapper.js`
 * `spatial-preset.json`
