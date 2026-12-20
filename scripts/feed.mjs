// Counts open "Feed the panda" issues. `collect` adds them to the total, `close` tidies
// them up after the new banner is published. Counting every open one means no snack is
// lost when several arrive at once. Nothing a visitor types is ever read or shown.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

const repo = process.env.GITHUB_REPOSITORY;
const api = async (path, method = 'GET', body) => {
  const res = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
    method,
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'profile-panda' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status}`);
  return res.json();
};

mkdirSync('dist', { recursive: true });
if (process.argv[2] === 'collect') {
  const issues = await api('issues?state=open&per_page=100');
  const snacks = issues.filter((i) => !i.pull_request && i.title === 'Feed the panda').map((i) => i.number);
  const state = existsSync('dist/state.json') ? JSON.parse(readFileSync('dist/state.json')) : { fed: 0 };
  state.fed += snacks.length;
  writeFileSync('dist/state.json', JSON.stringify(state));
  writeFileSync('snacks.json', JSON.stringify(snacks));
  console.log(`${snacks.length} new snacks, ${state.fed} in total`);
} else {
  for (const n of JSON.parse(readFileSync('snacks.json'))) {
    await api(`issues/${n}/comments`, 'POST', { body: 'Munch munch. 🐼 The panda thanks you. The banner will show the new count in a few minutes.' });
    await api(`issues/${n}`, 'PATCH', { state: 'closed', state_reason: 'completed' });
  }
}
