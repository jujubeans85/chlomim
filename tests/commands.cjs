const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const api = require('../studio/command-builder.js');
const attacks = [
 'https://example.test/?q=$(printf%20INJECTED)',
 'https://example.test/?q=`printf%20INJECTED`',
 "https://example.test/?q=';echo%20INJECTED;'",
 'https://example.test/watch?v=abc&list=xyz&t=90',
 'https://example.test/path?x=%22&y=%5C'
];
for (const format of ['MP3','WAV','VIDEO','VIDAUD']) {
 for (const input of attacks) {
  const command=api.build(input,format);
  const result=spawnSync('bash',['-c',"yt-dlp() { printf '%s\\0' \"$@\"; }; "+command],{encoding:'utf8'});
  assert.equal(result.status,0);assert.equal(result.stderr,'');
  const args=result.stdout.split('\0').filter(Boolean);
  assert.equal(args.at(-1),api.cleanUrl(input));
  assert.equal(args.at(-2),'--');
  assert(args.includes('--no-overwrites'));assert(args.includes('--no-playlist'));
 }
}
for(const input of ['file:///etc/passwd','javascript:alert(1)','--exec=oops','https://user:pass@example.test','https://example.test/\necho nope']) assert.throws(()=>api.build(input));
assert.equal(api.urls('https://example.test\nhttps://example.test').length,1);
assert.equal(api.cleanUrl('https://youtube.com/watch?v=abc&list=xyz&si=tracking'),'https://youtube.com/watch?v=abc&list=xyz');
assert.deepEqual(api.csv('name,url\r\n"Song, title","https://example.test/?a=1,2"'),['https://example.test/?a=1,2']);
assert.throws(()=>api.csv('"unfinished'));
assert.throws(()=>api.build('https://example.test','BAD'));

const fixtureHome = '/test/iPad Documents';
function captureArguments(command) {
  const stub = "yt-dlp() { printf '%s\\0' \"$@\"; }\n";
  const result = spawnSync('bash', ['-c', stub + command], {
    encoding: 'utf8', env: { ...process.env, HOME: fixtureHome }
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.split('\0').slice(0, -1);
}

const youtube = 'https://youtu.be/BaW_jenozKc';
const other = 'https://example.test/?source=youtube.com';
const batches = [
  { input: youtube, paced: true, youtubeOnly: true },
  { input: 'https://youtube.com/watch?v=abc\nhttps://music.youtube.com/watch?v=def', paced: true, youtubeOnly: true },
  { input: 'https://www.youtube-nocookie.com/embed/abc', paced: true, youtubeOnly: true },
  { input: youtube + '\n' + other, paced: true, youtubeOnly: false },
  { input: other + '\n' + youtube, paced: true, youtubeOnly: false },
  { input: 'https://notyoutube.com/watch\nhttps://youtube.com.example.test/watch\nhttps://youtu.be.example.test/watch\n' + other, paced: false, youtubeOnly: false }
];
for (const { input, paced, youtubeOnly } of batches) {
  for (const useCookies of [undefined, true]) {
    const command = api.build(input, 'WAV', false, useCookies);
    const args = captureArguments(command);
    for (const [option, value] of [['--sleep-requests', '1'], ['--sleep-interval', '5']]) {
      assert.equal(args.includes(option), paced, input);
      if (paced) assert.equal(args[args.indexOf(option) + 1], value);
    }
    assert.equal(args.includes('--cookies'), Boolean(useCookies && youtubeOnly), input);
    if (args.includes('--cookies')) {
      assert.equal(args[args.indexOf('--cookies') + 1], fixtureHome + '/Documents/youtube-cookies.txt');
    }
    assert.deepEqual(args.slice(args.indexOf('--') + 1), api.urls(input));
    assert.deepEqual(captureArguments(api.script(input, 'WAV', false, useCookies)), args);
  }
}
console.log('PASS: shell argument isolation, URL validation, formats, YouTube pacing and optional local cookie file.');
