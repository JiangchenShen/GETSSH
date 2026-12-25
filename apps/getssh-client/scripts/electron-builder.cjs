'use strict';

const pkg = require('../package.json');

const edition = process.env.GETSSH_EDITION?.toLowerCase() === 'lite' ? 'lite' : 'fusion';
const baseBuild = structuredClone(pkg.build);

if (edition === 'lite') {
  const isArm64 = process.argv.includes('--arm64') || (!process.argv.includes('--x64') && process.arch === 'arm64');
  baseBuild.dmg = {
    ...baseBuild.dmg,
    title: 'Install GETSSH Lite',
    artifactName: isArm64 ? 'GETSSH-Lite-${version}-arm64.${ext}' : 'GETSSH-Lite-${version}.${ext}',
  };
  baseBuild.nsis = {
    ...baseBuild.nsis,
    artifactName: 'GETSSH-Lite-Setup-${version}-${arch}.${ext}',
  };
}

module.exports = baseBuild;
