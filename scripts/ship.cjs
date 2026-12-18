const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
process.chdir(join(__dirname, '..'));

function run(command, args, capture = false, extraEnv = {}) {
  const result = spawnSync(command, args, {
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
    env: { ...process.env, ...extraEnv },
  });
  if (result.error) console.error(result.error.message);
  if (result.error || result.status !== 0) process.exit(result.status || 1);
  return result.stdout?.trim();
}

const rawArgs = process.argv.slice(2);
const shouldDeploy = rawArgs.includes('--deploy');
const message = rawArgs.filter((arg) => arg !== '--deploy').join(' ').trim();
if (!message) {
  console.error('Usage: npm run ship -- "Describe your changes"');
  console.error('       npm run ship:deploy -- "Describe your changes"');
  process.exit(1);
}
const branch = run('git', ['branch', '--show-current'], true);
if (!branch) {
  console.error('Switch to a branch before shipping.');
  process.exit(1);
}
run('git', ['remote', 'get-url', 'origin'], true);
run('git', ['fetch', 'origin']);
// Refuse to push from a branch behind its remote; never merge automatically.
const remote = spawnSync('git', ['rev-parse', '--verify', `refs/remotes/origin/${branch}`], { stdio: 'ignore' });
if (remote.status === 0) {
  const behind = run('git', ['rev-list', '--count', `HEAD..origin/${branch}`], true);
  if (Number(behind) > 0) {
    console.error('Remote changes exist. Pull and resolve them before shipping.');
    process.exit(1);
  }
}
const npmCli = process.env.npm_execpath;
if (!npmCli) {
  console.error('Run this helper with npm run ship.');
  process.exit(1);
}
run(process.execPath, [npmCli, 'run', 'check'], false, {
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'https://api.operify.in',
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || 'https://new.operify.in',
});
run('git', ['add', '--all']);
if (run('git', ['diff', '--cached', '--name-only'], true)) {
  run('git', ['commit', '-m', message]);
}
run('git', ['push', '--set-upstream', 'origin', branch], false, {
  SKIP_PRE_PUSH_BUILD: '1',
});

if (shouldDeploy) {
  if (branch !== 'main') {
    console.warn(`Skipping server deploy: current branch is "${branch}", not "main".`);
  } else {
    console.log('Deploying pre-built bundle to server...');
    run(process.execPath, [join(__dirname, 'deploy-frontend-local.cjs'), '--skip-build']);
  }
} else {
  console.log(`Pushed ${branch}. Follow the automatic checks/deploy in GitHub Actions.`);
}
