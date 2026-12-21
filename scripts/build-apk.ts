/**
 * Build an installable Android APK of the game: production web build (Android mode, no service
 * worker), copy into the Capacitor project, then Gradle. The APK is signed with the debug key,
 * which is fine for installing by hand on your own phone but not for the Play Store.
 *
 *   npm run apk          → apk/cold-aisle-<version>-debug.apk
 *
 * Needs JDK 21 and the Android SDK (found through ANDROID_HOME, or the usual install folder).
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import pkg from '../package.json' with { type: 'json' };

const root = join(import.meta.dirname, '..');
const win = process.platform === 'win32';

function sdkDir(): string {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    win ? join(homedir(), 'AppData', 'Local', 'Android', 'Sdk') : undefined,
    join(homedir(), 'Library', 'Android', 'sdk'),
    join(homedir(), 'Android', 'Sdk'),
  ];
  const found = candidates.find((c): c is string => !!c && existsSync(c));
  if (!found) throw new Error('Android SDK not found: set ANDROID_HOME.');
  return found;
}

function run(cmd: string, args: string[], cwd = root, env: NodeJS.ProcessEnv = process.env): void {
  console.log(`> ${cmd} ${args.join(' ')}`);
  // Windows needs a shell to run .cmd and .bat files.
  execFileSync(cmd, args, { cwd, env, stdio: 'inherit', shell: win });
}

const sdk = sdkDir();
const env = { ...process.env, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk };

run('npm', ['run', 'content:check']);
run('npm', ['run', 'typecheck']);
run('npx', ['vite', 'build', '--mode', 'android']);
run('npx', ['cap', 'sync', 'android']);
// A full path: Windows doesn't always look in the working folder for commands.
run(
  join(root, 'android', win ? 'gradlew.bat' : 'gradlew'),
  ['assembleDebug', '--no-daemon'],
  join(root, 'android'),
  env,
);

const built = join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
mkdirSync(join(root, 'apk'), { recursive: true });
const out = join(root, 'apk', `cold-aisle-${pkg.version}-debug.apk`);
copyFileSync(built, out);
console.log(`\nAPK: ${out}`);
