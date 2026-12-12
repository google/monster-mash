'use strict';
// Downloads the Triangle mesh generator (J. R. Shewchuk) into third_party/triangle.
//
// Triangle is not part of the Monster Mash repository because of its license:
// it is free for private, research and educational use, but may not be sold or
// included in a commercial product without a license from its author.
//
// Usage:
//   npm run setup:triangle                 download from netlib.org
//   npm run setup:triangle -- --yes        same, without the license question
//   npm run setup:triangle -- --from f.zip use a zip you already downloaded

const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const readline = require('readline');
const { paths, hasTriangle } = require('./lib');

const URL_TRIANGLE = 'https://www.netlib.org/voronoi/triangle.zip';

function download(url, dest, redirects) {
  return new Promise(function(resolve, reject) {
    https.get(url, function(res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && (redirects || 0) < 5) {
        res.resume();
        return resolve(download(new URL(res.headers.location, url).toString(), dest, (redirects || 0) + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('HTTP ' + res.statusCode + ' for ' + url));
      }
      const out = fs.createWriteStream(dest);
      res.pipe(out);
      out.on('finish', function() { out.close(resolve); });
      out.on('error', reject);
    }).on('error', reject);
  });
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(function(resolve) {
    rl.question(question, function(answer) { rl.close(); resolve(answer.trim().toLowerCase()); });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const fromIdx = args.indexOf('--from');
  const localZip = fromIdx >= 0 ? args[fromIdx + 1] : null;

  if (hasTriangle()) {
    console.log('Triangle is already present in ' + paths.triangleDir);
    return;
  }

  if (!args.includes('--yes')) {
    console.log([
      '',
      'Triangle (c) 1993, 2005 Jonathan Richard Shewchuk.',
      'It may be used freely for private, research and educational purposes. It may',
      'NOT be sold or included in a commercial product without a license from the',
      'author. Read the README inside the archive before distributing anything.',
      '',
    ].join('\n'));
    const answer = await ask('Download and use Triangle under these terms? [y/N] ');
    if (answer !== 'y' && answer !== 'yes') {
      console.log('Aborted.');
      process.exit(1);
    }
  }

  let zipPath = localZip;
  if (!zipPath) {
    zipPath = path.join(os.tmpdir(), 'triangle-' + process.pid + '.zip');
    console.log('Downloading ' + URL_TRIANGLE + ' ...');
    try {
      await download(URL_TRIANGLE, zipPath);
    } catch (err) {
      console.error('Download failed: ' + err.message);
      console.error('Download triangle.zip manually from ' + URL_TRIANGLE +
                    ' and run: npm run setup:triangle -- --from path/to/triangle.zip');
      process.exit(1);
    }
  }

  const AdmZip = require('adm-zip'); // installed with "npm install"
  fs.mkdirSync(paths.triangleDir, { recursive: true });
  new AdmZip(zipPath).extractAllTo(paths.triangleDir, true);
  if (!localZip) fs.unlinkSync(zipPath);

  if (!hasTriangle()) {
    console.error('triangle.c / triangle.h were not found after extraction in ' + paths.triangleDir);
    process.exit(1);
  }
  console.log('Triangle installed in ' + paths.triangleDir);
}

main().catch(function(err) { console.error(err); process.exit(1); });
