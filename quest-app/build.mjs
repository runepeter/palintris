// Bygger den usignerte appen. Signeringen gjøres for hånd, så passordet aldri er innom et skript.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const jdkRoot = join(homedir(), '.bubblewrap/jdk/jdk-17.0.11+9');
const javaHome = process.env.JAVA17_HOME ?? join(jdkRoot, process.platform === 'darwin' ? 'Contents/Home' : '');
const sdk = process.env.ANDROID_HOME ?? join(homedir(), 'Library/Android/sdk');
const here = import.meta.dirname;
const out = resolve(here, 'build');

const edit = (file, changes) => {
  let text = readFileSync(join(out, file), 'utf8');
  for (const [from, to] of changes) {
    if (!text.includes(from)) throw new Error(`${file} mangler «${from}». Er Bubblewrap-malen endret?`);
    text = text.replaceAll(from, to);
  }
  writeFileSync(join(out, file), text);
};

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
copyFileSync(join(here, 'twa-manifest.json'), join(out, 'twa-manifest.json'));
writeFileSync(join(out, 'config.json'), JSON.stringify({ jdkPath: jdkRoot, androidSdkPath: sdk }));
execFileSync('npx', ['--yes', '--ignore-scripts', '@meta-quest/bubblewrap-cli@1.24.1', 'update', '--skipVersionUpgrade', '--config', join(out, 'config.json')], { cwd: out, stdio: 'inherit' });

// Meta krever nivå 34, og jcenter er lagt ned.
edit('build.gradle', [['jcenter()', 'mavenCentral()']]);
edit('app/build.gradle', [['compileSdkVersion 32', 'compileSdkVersion 34'], ['targetSdkVersion 32', '//noinspection ExpiredTargetSdkVersion\n            targetSdkVersion 34']]);
// Metas pakkekrav for immersive apper, også i testkanalene.
edit('app/src/main/AndroidManifest.xml', [
  ['package="no.runepeter.palintris">', 'package="no.runepeter.palintris"\n    android:installLocation="auto">'],
  ['android:name="android.hardware.vr.headtracking"\n        android:required="false"', 'android:name="android.hardware.vr.headtracking"\n        android:required="true"'],
]);
edit('app/src/main/AndroidManifest.xml', [['android:name="twa_generator"', 'android:name="com.oculus.supportedDevices"\n            android:value="quest2|quest3|quest3s" />\n\n        <meta-data\n            android:name="twa_generator"']]);

execFileSync('./gradlew', ['assembleRelease', '--console=plain', '--no-daemon'], { cwd: out, stdio: 'inherit', env: { ...process.env, JAVA_HOME: javaHome, ANDROID_HOME: sdk } });
copyFileSync(join(out, 'app/build/outputs/apk/release/app-release-unsigned.apk'), join(out, 'palintris-usignert.apk'));
