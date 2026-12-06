/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  XREnvironmentBlendMode,
  XRInteractionMode,
} from '../../../session/XRSession.js';
import { XRHandInputConfig, oculusHandConfig } from '../../XRHandInput.js';

import type { XRDeviceConfig } from '../../XRDeviceBase.js';

/** visionOS's hands: tracked, drawn by the page, never selecting. */
export const visionHandConfig: XRHandInputConfig = {
  ...oculusHandConfig,
  profileId: 'generic-hand',
  fallbackProfileIds: [],
  pinchSelects: false,
};

/**
 * Apple Vision Pro in Safari, as measured on visionOS 27 (Safari 27.2):
 * immersive-vr only, no controllers, the hands as tracked-pointer sources
 * that send no select, and gaze and pinch as a transient-pointer that exists
 * only for the pinch. Its user agent is the same as Safari on a Mac.
 */
export const appleVisionPro: XRDeviceConfig = {
  name: 'Apple Vision Pro',
  controllerConfig: undefined,
  supportedSessionModes: ['inline', 'immersive-vr'],
  supportedFeatures: ['viewer', 'local', 'local-floor', 'hand-tracking'],
  supportedFrameRates: [90],
  isSystemKeyboardSupported: false,
  internalNominalFrameRate: 90,
  environmentBlendModes: {
    ['immersive-vr']: XREnvironmentBlendMode.Opaque,
  },
  interactionMode: XRInteractionMode.WorldSpace,
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15',
  handInputConfig: visionHandConfig,
  defaultInputMode: 'hand',
  transientPointer: true,
};
