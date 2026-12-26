// spatial-sound-wrapper.js — Preload, Analyze & HRTF Spatial Wrapper
export class SpatialSoundWrapper {
      constructor(preset = null) {
        this.ctx = null;
        this.buffers = new Map();
        this.metadata = new Map();
        this.currentNormal = { x: 0, y: 0, z: 1 };
        this.preset = preset || this.getDefaultPreset();
      }

      getDefaultPreset() {
        return {
          version: '1.0.0',
          distance: 4.0,
          panningModel: 'HRTF',
          distanceModel: 'inverse',
          refDistance: 1.0,
          maxDistance: 25.0,
          rolloffFactor: 1.2,
          coneInnerAngle: 360,
          coneOuterAngle: 360,
          coneOuterGain: 0,
          soundOffsets: {
            sonar: { gain: 0.9, pitch: 1.0, distanceScale: 1.0 },
            click: { gain: 0.85, pitch: 1.0, distanceScale: 0.85 },
            pulse: { gain: 0.95, pitch: 1.0, distanceScale: 1.15 }
          }
        };
      }

      ensureContext() {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) throw new Error('Web Audio API not supported in this browser.');
          this.ctx = new AudioCtx();
        }
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return this.ctx;
      }

      /**
       * Preload an AudioBuffer from a URL or generator callback, analyze RMS, peak,
       * duration, and approximate spectral centroid, then cache it.
       */
      async preloadAndAnalyze(id, sourceOrSynthFn) {
        const ctx = this.ensureContext();
        let buffer;

        if (typeof sourceOrSynthFn === 'string') {
          const resp = await fetch(sourceOrSynthFn);
          const arr = await resp.arrayBuffer();
          buffer = await ctx.decodeAudioData(arr);
        } else if (typeof sourceOrSynthFn === 'function') {
          buffer = await sourceOrSynthFn(ctx);
        } else if (sourceOrSynthFn instanceof AudioBuffer) {
          buffer = sourceOrSynthFn;
        } else {
          throw new Error('Invalid source passed to preloadAndAnalyze');
        }

        const data = buffer.getChannelData(0);
        let sumSq = 0;
        let peak = 0;
        let zeroCrossings = 0;
        for (let i = 0; i < data.length; i++) {
          const s = data[i];
          sumSq += s * s;
          if (Math.abs(s) > peak) peak = Math.abs(s);
          if (i > 0 && ((data[i - 1] >= 0 && s < 0) || (data[i - 1] < 0 && s >= 0))) {
            zeroCrossings++;
          }
        }
        const rms = Math.sqrt(sumSq / Math.max(1, data.length));
        const duration = buffer.duration;
        // Zero-crossing frequency estimate as lightweight spectral centroid proxy
        const centroidHz = Math.round((zeroCrossings / Math.max(0.001, duration)) * 0.5);

        const meta = {
          id,
          duration: Number(duration.toFixed(3)),
          sampleRate: buffer.sampleRate,
          rms: Number(rms.toFixed(4)),
          peak: Number(peak.toFixed(4)),
          centroidHz
        };

        this.buffers.set(id, buffer);
        this.metadata.set(id, meta);
        return meta;
      }

      setNormal(normalVec, distanceOverride = null) {
        this.currentNormal = Haptic3D.normalizeVec(normalVec);
        if (distanceOverride !== null) {
          this.preset.distance = Number(distanceOverride);
        }
      }

      createPanner(distanceScale = 1.0) {
        const ctx = this.ensureContext();
        const panner = ctx.createPanner();
        panner.panningModel = this.preset.panningModel || 'HRTF';
        panner.distanceModel = this.preset.distanceModel || 'inverse';
        panner.refDistance = this.preset.refDistance ?? 1.0;
        panner.maxDistance = this.preset.maxDistance ?? 25.0;
        panner.rolloffFactor = this.preset.rolloffFactor ?? 1.2;
        panner.coneInnerAngle = this.preset.coneInnerAngle ?? 360;
        panner.coneOuterAngle = this.preset.coneOuterAngle ?? 360;
        panner.coneOuterGain = this.preset.coneOuterGain ?? 0;

        const d = (this.preset.distance || 4.0) * distanceScale;
        const x = this.currentNormal.x * d;
        const y = this.currentNormal.y * d;
        const z = this.currentNormal.z * d;

        if (panner.positionX) {
          panner.positionX.setValueAtTime(x, ctx.currentTime);
          panner.positionY.setValueAtTime(y, ctx.currentTime);
          panner.positionZ.setValueAtTime(z, ctx.currentTime);
        } else if (typeof panner.setPosition === 'function') {
          panner.setPosition(x, y, z);
        }
        return panner;
      }

      /**
       * Wrap any existing play callback `(ctx, destinationNode, opts) => void`
       * so it fires spatialized through an HRTF PannerNode along the active normal.
       */
      wrap(playFn, options = {}) {
        const soundId = options.id || 'default';
        return (overrideNormal = null, overrideDistance = null) => {
          const ctx = this.ensureContext();
          if (overrideNormal) this.setNormal(overrideNormal, overrideDistance);
          const offset = (this.preset.soundOffsets && this.preset.soundOffsets[soundId]) || {};
          const panner = this.createPanner(offset.distanceScale ?? 1.0);
          const gainNode = ctx.createGain();
          gainNode.gain.setValueAtTime(offset.gain ?? options.gain ?? 0.9, ctx.currentTime);

          gainNode.connect(panner);
          panner.connect(ctx.destination);

          return playFn(ctx, gainNode, {
            ...options,
            pitch: offset.pitch ?? options.pitch ?? 1.0,
            buffer: this.buffers.get(soundId) || null,
            meta: this.metadata.get(soundId) || null
          });
        };
      }

      loadPresetJSON(jsonOrObj) {
        const parsed = typeof jsonOrObj === 'string' ? JSON.parse(jsonOrObj) : jsonOrObj;
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Preset JSON must be a valid object.');
        }
        this.preset = {
          ...this.getDefaultPreset(),
          ...parsed,
          soundOffsets: {
            ...this.getDefaultPreset().soundOffsets,
            ...(parsed.soundOffsets || {})
          }
        };
        return this.preset;
      }

      exportPresetJSON() {
        return JSON.stringify(this.preset, null, 2);
      }
    }
