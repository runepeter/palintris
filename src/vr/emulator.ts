import { metaQuest2, XRDevice } from 'iwer';

export const installEmulator = (): XRDevice => {
  const device = new XRDevice(metaQuest2, { stereoEnabled: true });
  // Chrome på Mac har egen navigator.xr uten headset; den må erstattes.
  device.installRuntime({ forceInstall: true });
  // Quest-nettleseren gir null for felt som mangler, mens emulatoren gir undefined.
  for (const field of ['hand', 'gripSpace'] as const) {
    const original = Object.getOwnPropertyDescriptor(XRInputSource.prototype, field);
    if (original === undefined) throw new Error(`Emulatoren mangler ${field}`);
    Object.defineProperty(XRInputSource.prototype, field, { configurable: true, get(this: XRInputSource): unknown { return original.get?.call(this) ?? null; } });
  }
  device.position.set(0, 1.2, 0);
  return device;
};
