// haptic3d.js — Zero-dependency 3D Vibration & Quaternion Library
export class Haptic3D {
      constructor(options = {}) {
        this.enableMobile = options.enableMobile !== undefined ? options.enableMobile : true;
        this.enableJoystick = options.enableJoystick !== undefined ? options.enableJoystick : true;
        this.lastReport = 'Ready';
      }

      static normalizeVec(v) {
        const len = Math.hypot(v.x, v.y, v.z) || 1;
        return { x: v.x / len, y: v.y / len, z: v.z / len };
      }

      static toNormal(q) {
        const x = 2 * (q.x * q.z + q.w * q.y);
        const y = 2 * (q.y * q.z - q.w * q.x);
        const z = 1 - 2 * (q.x * q.x + q.y * q.y);
        return Haptic3D.normalizeVec({ x, y, z });
      }

      static qIdentity() {
        return { w: 1, x: 0, y: 0, z: 0 };
      }

      static qNormalize(q) {
        const len = Math.hypot(q.w, q.x, q.y, q.z) || 1;
        return { w: q.w / len, x: q.x / len, y: q.y / len, z: q.z / len };
      }

      static qMultiply(a, b) {
        return {
          w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
          x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
          y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
          z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w
        };
      }

      static qFromAxisAngle(axis, angle) {
        const half = angle * 0.5;
        const s = Math.sin(half);
        const n = Haptic3D.normalizeVec(axis);
        return { w: Math.cos(half), x: n.x * s, y: n.y * s, z: n.z * s };
      }

      static rotateVecByQuat(v, q) {
        const qv = { w: 0, x: v.x, y: v.y, z: v.z };
        const qConj = { w: q.w, x: -q.x, y: -q.y, z: -q.z };
        const res = Haptic3D.qMultiply(Haptic3D.qMultiply(q, qv), qConj);
        return { x: res.x, y: res.y, z: res.z };
      }

      /** Mobile vibration via navigator.vibrate(pattern). */
      pulseMobile(direction, options = {}) {
        const n = Haptic3D.normalizeVec(direction);
        const intensity = options.intensity !== undefined ? options.intensity : 1.0;
        const durationMs = options.durationMs !== undefined ? options.durationMs : 130;
        const base = Math.max(20, Math.round(durationMs * Math.max(0.1, Math.min(1, intensity))));
        const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);

        let pattern;
        if (ax >= ay && ax >= az) {
          const gap = n.x >= 0 ? 35 : 70;
          pattern = [Math.round(base * 0.45), gap, Math.round(base * 0.65)];
        } else if (ay >= ax && ay >= az) {
          pattern = n.y >= 0
            ? [Math.round(base * 0.3), 30, Math.round(base * 0.8)]
            : [Math.round(base * 0.8), 30, Math.round(base * 0.3)];
        } else {
          pattern = n.z >= 0
            ? [base]
            : [Math.round(base * 0.3), 30, Math.round(base * 0.3), 30, Math.round(base * 0.3)];
        }

        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(pattern);
            this.lastReport = `Mobile vibrate [${pattern.join(',')}]ms`;
            return { ok: true, api: 'navigator.vibrate', pattern };
          } catch (err) {
            this.lastReport = `Mobile vibrate error: ${err.message}`;
            return { ok: false, api: 'navigator.vibrate', pattern };
          }
        }
        this.lastReport = `Mobile vibrate simulated [${pattern.join(',')}]ms`;
        return { ok: false, api: 'unsupported', pattern };
      }

      /** Gamepad/Joystick dual-rumble vibration via vibrationActuator.playEffect(). */
      pulseJoystick(direction, options = {}) {
        const n = Haptic3D.normalizeVec(direction);
        const amp = Math.max(0.05, Math.min(1, options.intensity !== undefined ? options.intensity : 1.0));
        const durationMs = options.durationMs !== undefined ? options.durationMs : 180;
        const gamepadIndex = options.gamepadIndex !== undefined ? options.gamepadIndex : null;

        const strongMagnitude = Math.max(0, Math.min(1, amp * (0.5 + 0.5 * (-n.x * 0.6 - n.z * 0.4 + 0.25))));
        const weakMagnitude = Math.max(0, Math.min(1, amp * (0.5 + 0.5 * (n.x * 0.6 + n.y * 0.4 + 0.25))));

        const pads = (typeof navigator !== 'undefined' && navigator.getGamepads) ? navigator.getGamepads() : [];
        const pad = gamepadIndex !== null
          ? pads[gamepadIndex]
          : Array.from(pads).find(p => p && p.connected && p.vibrationActuator);

        if (pad && pad.vibrationActuator && typeof pad.vibrationActuator.playEffect === 'function') {
          try {
            pad.vibrationActuator.playEffect('dual-rumble', {
              startDelay: 0,
              duration: Math.round(durationMs),
              strongMagnitude,
              weakMagnitude
            });
            this.lastReport = `Joystick rumble strong:${strongMagnitude.toFixed(2)} weak:${weakMagnitude.toFixed(2)}`;
            return { ok: true, api: 'dual-rumble', strongMagnitude, weakMagnitude, id: pad.id };
          } catch (err) {
            this.lastReport = `Joystick rumble error: ${err.message}`;
            return { ok: false, api: 'dual-rumble', error: err.message };
          }
        }
        this.lastReport = `No rumble gamepad (strong:${strongMagnitude.toFixed(2)} weak:${weakMagnitude.toFixed(2)})`;
        return { ok: false, api: 'no-gamepad', strongMagnitude, weakMagnitude };
      }

      /** Unified entry point dispatching to enabled outputs. */
      pulse(direction, options = {}) {
        const results = {};
        if (this.enableMobile) results.mobile = this.pulseMobile(direction, options);
        if (this.enableJoystick) results.joystick = this.pulseJoystick(direction, options);
        return results;
      }
    }
