/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appleVisionPro } from '../../src/device/configs/headset/apple.js';
import { XRDevice } from '../../src/device/XRDevice.js';
import { XRTransientPointerInput } from '../../src/device/XRTransientPointerInput.js';
import { XRFrame } from '../../src/frameloop/XRFrame.js';
import {
  XRHandedness,
  XRTargetRayMode,
} from '../../src/input/XRInputSource.js';
import { P_GAMEPAD } from '../../src/private.js';
import { GlobalSpace, XRSpaceUtils } from '../../src/spaces/XRSpace.js';
import { Quaternion, Vector3 } from '../../src/utils/Math.js';

describe('XRTransientPointerInput', () => {
  const setup = () => {
    const pointer = new XRTransientPointerInput(new GlobalSpace());
    const events: string[] = [];
    const frame = {
      session: { dispatchEvent: (e: Event) => events.push(e.type) },
    } as unknown as XRFrame;
    // What the device does each frame: only a connected source gets the frame.
    const step = () => {
      if (pointer.connected) {
        pointer.onFrameStart(frame);
      }
      events.push(pointer.connected ? '|' : '|gone');
    };
    return { pointer, events, step };
  };

  test('is a select-only transient pointer, absent until pinched', () => {
    const { pointer } = setup();
    expect(pointer.inputSource.targetRayMode).toBe(
      XRTargetRayMode.TransientPointer,
    );
    expect(pointer.inputSource.handedness).toBe(XRHandedness.None);
    expect(pointer.inputSource.profiles).toEqual(['generic-button']);
    expect(pointer.connected).toBe(false);
  });

  test('adds, then selectstart, then select and selectend as it goes', () => {
    const { pointer, events, step } = setup();
    pointer.begin(new Vector3(0, 1.6, 0), new Quaternion());
    step();
    step();
    step();
    pointer.end();
    step();
    step();
    expect(events).toEqual([
      '|',
      'selectstart',
      '|',
      '|',
      'select',
      'selectend',
      '|gone',
      '|gone',
    ]);
  });

  test('a quick click still makes a whole select', () => {
    const { pointer, events, step } = setup();
    pointer.begin(new Vector3(0, 1.6, 0), new Quaternion());
    pointer.end();
    step();
    step();
    step();
    expect(events).toEqual([
      '|',
      'selectstart',
      '|',
      'select',
      'selectend',
      '|gone',
    ]);
    expect(pointer.active).toBe(false);
  });

  test('keeps the ray it began with', () => {
    const { pointer, step } = setup();
    const q = new Quaternion(0, 0.7071068, 0, 0.7071068);
    pointer.begin(new Vector3(0.1, 1.5, -0.2), q);
    step();
    expect(pointer.position.vec3[1]).toBeCloseTo(1.5);
    expect(pointer.quaternion.quat[1]).toBeCloseTo(0.7071068);
  });
});

describe('appleVisionPro', () => {
  test('has hands that never select and a pinch pointer, no controllers', () => {
    const device = new XRDevice(appleVisionPro);
    expect(device.primaryInputMode).toBe('hand');
    expect(Object.keys(device.controllers)).toEqual([]);
    const pinch =
      device.hands.left!.inputSource.gamepad![P_GAMEPAD].buttonsMap.pinch!;
    expect(pinch[P_GAMEPAD].eventTrigger).toBeNull();
    expect(device.hands.left!.inputSource.profiles).toEqual(['generic-hand']);
    expect(device.transientPointer).toBeInstanceOf(XRTransientPointerInput);
    expect(device.inputSources.map((s) => s.targetRayMode)).toEqual([
      'tracked-pointer',
      'tracked-pointer',
    ]);
    device.transientPointer!.begin(new Vector3(0, 1.6, 0), new Quaternion());
    expect(device.inputSources.map((s) => s.targetRayMode)).toContain(
      'transient-pointer',
    );
    expect(device.supportedSessionModes).not.toContain('immersive-ar');
  });

  test('has two pinch pointers, so both hands can pinch at once', () => {
    const device = new XRDevice(appleVisionPro);
    expect(device.transientPointers).toHaveLength(2);
    expect(device.transientPointer).toBe(device.transientPointers[0]);
    const [first, second] = device.transientPointers;
    first.begin(
      new Vector3(0, 1.6, 0),
      new Quaternion(),
      new Vector3(0.2, 1.2, -0.3),
    );
    second.begin(
      new Vector3(0, 1.6, 0),
      new Quaternion(),
      new Vector3(-0.2, 1.2, -0.3),
    );
    expect(
      device.inputSources.filter(
        (s) => s.targetRayMode === 'transient-pointer',
      ),
    ).toHaveLength(2);
  });

  test('places the grip space where the fingers pinch', () => {
    const device = new XRDevice(appleVisionPro);
    const pointer = device.transientPointer!;
    const origin = new Vector3(0, 1.6, 0);
    pointer.begin(origin, new Quaternion(), new Vector3(0.2, 1.2, -0.3));
    pointer.updateTargetRaySpace();
    const grip = XRSpaceUtils.calculateGlobalOffsetMatrix(
      pointer.inputSource.gripSpace!,
    );
    expect([grip[12], grip[13], grip[14]].map((v) => +v.toFixed(5))).toEqual([
      0.2, 1.2, -0.3,
    ]);
  });
});
