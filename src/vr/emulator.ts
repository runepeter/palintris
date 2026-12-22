import { metaQuest2, XRDevice } from 'iwer';

export const installEmulator = (): XRDevice => {
  const device = new XRDevice(metaQuest2, { stereoEnabled: true });
  // Chrome på Mac har egen navigator.xr uten headset; den må erstattes.
  device.installRuntime({ forceInstall: true });
  device.position.set(0, 1.2, 0);
  return device;
};
