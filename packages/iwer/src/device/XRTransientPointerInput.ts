/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Gamepad,
  GamepadConfig,
  GamepadMappingType,
} from '../gamepad/Gamepad.js';
import {
  XRHandedness,
  XRInputSource,
  XRTargetRayMode,
} from '../input/XRInputSource.js';
import { GlobalSpace, XRSpace, XRSpaceUtils } from '../spaces/XRSpace.js';
import { mat4 } from 'gl-matrix';
import { P_GAMEPAD, P_TRACKED_INPUT } from '../private.js';
import { Quaternion, Vector3 } from '../utils/Math.js';
import { XRFrame } from '../frameloop/XRFrame.js';
import { XRTrackedInput } from './XRTrackedInput.js';
import { writePendingValue } from '../gamepad/button-edges.js';

/** The gamepad visionOS gives its pinch pointer: one button, which selects. */
export const XRTransientPointerGamepadConfig: GamepadConfig = {
  mapping: GamepadMappingType.None,
  buttons: [{ id: 'select', type: 'binary', eventTrigger: 'select' }],
  axes: [],
};

type Phase = 'idle' | 'adding' | 'added' | 'down';

/**
 * A pointer that exists only while it's pinched, as visionOS's gaze and pinch:
 * its ray starts at the eyes and points where they look, fixed for the whole
 * pinch. Across frames, as the headset does it:
 *
 * - begin(): the source is added (inputsourceschange);
 * - the next frame: selectstart;
 * - end(): select and selectend, and the source is removed on that frame.
 *
 * An end() asked before the selectstart frame waits for it, so a quick click
 * still makes a whole select.
 */
export class XRTransientPointerInput extends XRTrackedInput {
  private phase: Phase = 'idle';
  private endAsked = false;

  constructor(globalSpace: GlobalSpace) {
    const targetRaySpace = new XRSpace(globalSpace);
    const inputSource = new XRInputSource(
      XRHandedness.None,
      XRTargetRayMode.TransientPointer,
      ['generic-button'],
      targetRaySpace,
      new Gamepad(XRTransientPointerGamepadConfig),
      new XRSpace(targetRaySpace),
    );
    super(inputSource);
    this.connected = false;
  }

  /** Whether a pinch is in progress (from begin() to its select). */
  get active(): boolean {
    return this.phase !== 'idle';
  }

  /**
   * Starts a pinch with the ray from `origin` along `quaternion`'s -z, in the
   * global space (the emulator's world, before any reference space offset).
   * `pinchAt` places the grip space where the fingers pinch, as visionOS
   * does; without it the grip sits at the ray's origin.
   */
  begin(origin: Vector3, quaternion: Quaternion, pinchAt?: Vector3): void {
    if (this.phase !== 'idle') {
      return;
    }
    this.position.copy(origin);
    this.quaternion.copy(quaternion);
    const gripSpace = this[P_TRACKED_INPUT].inputSource.gripSpace!;
    if (pinchAt) {
      // The grip is a child of the ray: its offset is the pinch in the ray's frame.
      const ray = mat4.fromRotationTranslation(
        mat4.create(),
        quaternion.quat,
        origin.vec3,
      );
      const offset = mat4.create();
      mat4.invert(offset, ray);
      mat4.multiply(
        offset,
        offset,
        mat4.fromTranslation(mat4.create(), pinchAt.vec3),
      );
      XRSpaceUtils.updateOffsetMatrix(gripSpace, offset);
    } else {
      XRSpaceUtils.updateOffsetMatrix(gripSpace, mat4.create());
    }
    this.phase = 'adding';
    this.endAsked = false;
    this.connected = true;
  }

  /** Lets go of the pinch: select and selectend, then the source goes. */
  end(): void {
    if (this.phase !== 'idle') {
      this.endAsked = true;
    }
  }

  private get button() {
    return this[P_TRACKED_INPUT].inputSource.gamepad![P_GAMEPAD].buttonsMap
      .select!;
  }

  override onFrameStart(frame: XRFrame) {
    // The frame that adds the source fires nothing else.
    if (this.phase === 'adding') {
      this.phase = 'added';
      super.onFrameStart(frame);
      return;
    }
    if (this.phase === 'added') {
      writePendingValue(this.button, 1);
      this.phase = 'down';
      super.onFrameStart(frame);
      return;
    }
    if (this.phase === 'down' && this.endAsked) {
      writePendingValue(this.button, 0);
      super.onFrameStart(frame);
      this.phase = 'idle';
      this.endAsked = false;
      this.connected = false;
      return;
    }
    super.onFrameStart(frame);
  }
}
