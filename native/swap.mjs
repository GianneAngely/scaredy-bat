// Desktop apps without downloading Electron: puts a fresh app.asar (main.cjs, package.json, icon.png, the staged www/)
// into the existing packages in ../dist and rewrites them in place, same names:
//   dist/mac/ScaredyBat-mac-universal.zip   dist/win/ScaredyBat-win-x64.zip   dist/linux/ScaredyBat-linux-x86_64.AppImage
// Usage: npm run swap   (= sh build-all.sh --swap: stages www/, then runs this)
// Needs macOS (ditto, codesign, PlistBuddy), zip, and unsquashfs + mksquashfs (brew install squashfs).
import asar from '@electron/asar';
import * as ResEdit from 'resedit';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(path.dirname(HERE), 'dist');
const MAC = path.join(DIST, 'mac', 'ScaredyBat-mac-universal.zip');
const WIN = path.join(DIST, 'win', 'ScaredyBat-win-x64.zip');
const LINUX = path.join(DIST, 'linux', 'ScaredyBat-linux-x86_64.AppImage');
const run = (cmd, args, opts) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], ...opts }).toString();

for (const f of [path.join(HERE, 'www', 'index.html'), MAC, WIN, LINUX]) if (!fs.existsSync(f)) throw new Error(`missing ${f}`);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scaredybat-'));   // (~1 GB of unpacked apps, removed on exit)
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

// ---- app.asar ----
const app = path.join(tmp, 'app');
fs.mkdirSync(app);
for (const f of ['main.cjs', 'package.json', 'icon.png']) fs.copyFileSync(path.join(HERE, f), path.join(app, f));
fs.cpSync(path.join(HERE, 'www'), path.join(app, 'www'), { recursive: true, filter: (f) => path.basename(f) !== '.DS_Store' });
const ASAR = path.join(tmp, 'app.asar');
await asar.createPackage(app, ASAR);
const hash = createHash('sha256').update(asar.getRawHeader(ASAR).headerString).digest('hex');   // (Electron's asar integrity)
console.log(`app.asar ${(fs.statSync(ASAR).size / 1e6).toFixed(1)} MB, sha256 header ${hash}`);

// ---- macOS: new asar + its integrity hash in Info.plist, ad-hoc signature again ----
{
  const dir = path.join(tmp, 'mac');
  run('ditto', ['-x', '-k', MAC, dir]);
  const appDir = path.join(dir, fs.readdirSync(dir).find((f) => f.endsWith('.app')));
  const C = path.join(appDir, 'Contents');
  run('/usr/libexec/PlistBuddy', ['-c', `Set :ElectronAsarIntegrity:Resources/app.asar:hash ${hash}`, path.join(C, 'Info.plist')]);
  fs.copyFileSync(ASAR, path.join(C, 'Resources', 'app.asar'));
  run('codesign', ['--force', '--deep', '--sign', '-', appDir]);
  run('codesign', ['--verify', '--deep', '--strict', appDir]);
  fs.rmSync(`${MAC}.new`, { force: true });
  run('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', appDir, `${MAC}.new`]);
  fs.renameSync(`${MAC}.new`, MAC);
}

// ---- Windows: new asar + its integrity hash in the exe (resedit, no Wine); icon and version info stay ----
{
  const dir = path.join(tmp, 'win');
  run('unzip', ['-q', WIN, '-d', dir]);
  const exe = path.join(dir, fs.readdirSync(dir).find((f) => f.endsWith('.exe')));
  const R = ResEdit.default ?? ResEdit;
  const nt = R.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true });
  const res = R.NtExecutableResource.from(nt);
  const integrity = res.entries.find((e) => e.type === 'INTEGRITY' && e.id === 'ELECTRONASAR');
  if (integrity) {
    integrity.bin = new TextEncoder().encode(JSON.stringify([{ file: 'resources\\app.asar', alg: 'SHA256', value: hash }])).buffer;
    res.outputResource(nt);
    fs.writeFileSync(exe, Buffer.from(nt.generate()));
  }
  fs.copyFileSync(ASAR, path.join(dir, 'resources', 'app.asar'));
  fs.rmSync(`${WIN}.new`, { force: true });
  run('zip', ['-r', '-9', '-X', '-q', `${WIN}.new`, '.'], { cwd: dir });
  fs.renameSync(`${WIN}.new`, WIN);
}

// ---- Linux: AppImage = the existing runtime + a new squashfs with the new asar ----
{
  const head = Buffer.alloc(64), magic = Buffer.alloc(4);
  const fd = fs.openSync(LINUX, 'r'); fs.readSync(fd, head, 0, 64, 0);
  const size = Number(head.readBigUInt64LE(0x28)) + head.readUInt16LE(0x3A) * head.readUInt16LE(0x3C);   // the runtime ELF's end
  fs.readSync(fd, magic, 0, 4, size);
  if (magic.toString('latin1') !== 'hsqs') throw new Error(`AppImage: no squashfs at offset ${size}`);
  const runtime = Buffer.alloc(size); fs.readSync(fd, runtime, 0, size, 0); fs.closeSync(fd);
  const dir = path.join(tmp, 'linux');
  run('unsquashfs', ['-q', '-o', String(size), '-d', dir, LINUX]);
  fs.copyFileSync(ASAR, path.join(dir, 'resources', 'app.asar'));
  const sq = path.join(tmp, 'app.squashfs');
  run('mksquashfs', [dir, sq, '-all-root', '-noappend', '-comp', 'gzip', '-b', '131072', '-no-fragments', '-no-xattrs', '-quiet']);
  fs.writeFileSync(`${LINUX}.new`, runtime);
  fs.appendFileSync(`${LINUX}.new`, fs.readFileSync(sq));
  fs.chmodSync(`${LINUX}.new`, 0o755);
  fs.renameSync(`${LINUX}.new`, LINUX);
}

for (const f of [MAC, WIN, LINUX]) console.log(`${(fs.statSync(f).size / 1e6).toFixed(1)} MB  ${path.relative(path.dirname(DIST), f)}`);
