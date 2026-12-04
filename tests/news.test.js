import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUrl, dedupeCandidates, extractArticleText, entityId, extractOgImage } from '../n8n/lib/news.js';

test('normalizeUrl strips www, tracking params, hash and trailing slash', () => {
  assert.equal(normalizeUrl('https://www.Example.com/a/?utm_source=x&id=2#top'), 'https://example.com/a?id=2');
});

test('normalizeUrl strips ref and fbclid and keeps root path', () => {
  assert.equal(normalizeUrl('https://example.com/?ref=hn&fbclid=abc'), 'https://example.com/');
});

const item = (title, url) => ({ title, url, source: 's', published_at: '2026-11-18T06:00:00Z' });

test('dedupeCandidates drops a URL duplicate and a title duplicate, keeping the first', () => {
  const items = [
    item('OpenAI ships a new model', 'https://example.com/a'),
    item('Totally different headline', 'https://www.example.com/a/?utm_medium=rss'),
    item('openai ships a NEW model!', 'https://other.com/b'),
    item('Mistral raises a round', 'https://news.com/c'),
  ];
  const kept = dedupeCandidates(items);
  assert.deepEqual(kept.map((i) => i.url), ['https://example.com/a', 'https://news.com/c']);
});

test('dedupeCandidates treats diacritics as equal in titles', () => {
  const kept = dedupeCandidates([item('Łódź startuje', 'https://a.pl/1'), item('Lodz startuje', 'https://b.pl/2')]);
  assert.equal(kept.length, 1);
});

test('extractArticleText drops scripts and navigation and decodes entities', () => {
  assert.equal(
    extractArticleText('<html><script>x()</script><nav>menu</nav><p>Ala &amp; kot</p></html>'),
    'Ala & kot',
  );
});

test('extractArticleText drops style, header, footer, aside and collapses whitespace', () => {
  const html = '<style>p{}</style><header>H</header><p>One&nbsp;two\n\n  three &quot;q&quot; &#39;s&#39; &lt;b&gt;</p><aside>A</aside><footer>F</footer>';
  assert.equal(extractArticleText(html), 'One two three "q" \'s\' <b>');
});

test('extractArticleText truncates to maxChars', () => {
  const out = extractArticleText(`<p>${'a'.repeat(50)}</p>`, 10);
  assert.equal(out, 'a'.repeat(10));
});

test('extractArticleText prefers long paragraphs over page chrome when they hold enough text', () => {
  const para = (n) => `<p class="x">Paragraph ${n} says that the company&#x27;s shares rose after the report &mdash; a long sentence.</p>`;
  const html = `<div>Skip Navigation Markets Business Investing</div><p>Short teaser</p>${[1, 2, 3, 4, 5, 6, 7].map(para).join('<div>ad</div>')}`;
  const out = extractArticleText(html);
  assert.match(out, /^Paragraph 1 says that the company's shares rose after the report — a long sentence\./);
  assert.doesNotMatch(out, /Skip Navigation|Short teaser|ad/);
  assert.match(out, /sentence\.\n\nParagraph 2/);
});

test('extractArticleText falls back to the whole page when paragraphs are too short', () => {
  assert.equal(extractArticleText('<div>Only a div with text&hellip;</div><p>tiny</p>'), 'Only a div with text… tiny');
});

test('entityId simple', () => {
  assert.equal(entityId('Mistral AI'), 'mistral-ai');
});

test('entityId with Polish characters and dots', () => {
  assert.equal(entityId('Żabka Łódź 2.0'), 'zabka-lodz-2-0');
});

test('entityId trims separators', () => {
  assert.equal(entityId('  --GPT (5)--  '), 'gpt-5');
});

test('extractOgImage reads og:image in any attribute order and resolves it to https', () => {
  const page = 'https://www.cnbc.com/2026/11/18/a.html';
  assert.equal(extractOgImage('<meta content="https://img.cnbc.com/a.jpg?w=1&amp;h=2" property="og:image">', page), 'https://img.cnbc.com/a.jpg?w=1&h=2');
  assert.equal(extractOgImage("<meta property='og:image:url' content='//cdn.x.com/a.jpg'>", page), 'https://cdn.x.com/a.jpg');
  assert.equal(extractOgImage('<meta property="og:image" content="/img/a.jpg">', page), 'https://www.cnbc.com/img/a.jpg');
  assert.equal(extractOgImage('<meta property="og:image" content="http://x.com/a.jpg">', page), null);
  assert.equal(extractOgImage('<meta name="twitter:image" content="https://t.co/b.png">', page), 'https://t.co/b.png');
  assert.equal(extractOgImage('<meta property="og:image" content="https://a.com/og.jpg"><meta name="twitter:image" content="https://a.com/tw.jpg">', page), 'https://a.com/og.jpg');
  assert.equal(extractOgImage('<p>no meta</p>', page), null);
  assert.equal(extractOgImage('', page), null);
});

test('extractArticleText never cuts an emoji in half at maxChars', () => {
  const text = `${'a'.repeat(69)}😀 koniec`;
  const out = extractArticleText(`<p>${text}</p>`, 70);
  assert.doesNotMatch(out, /[\uD800-\uDBFF]$/);
  assert.equal(out, 'a'.repeat(69));
});
