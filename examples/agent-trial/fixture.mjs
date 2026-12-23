// A synthetic source for the independent editing task. No dependencies or external calls.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const id = randomUUID().slice(0, 8);
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Assembly | Workshops</title>
<link rel="stylesheet" href="/assets/type.css">
<script src="/assets/calendar.js" defer></script>
</head>
<body>
<header><b>✳ assembly</b> <span>OPEN STUDIO / Nº 04</span></header>
<main>
<div class="print" aria-hidden="true"></div>
<article>
<p>RIVER HOUSE &nbsp; · &nbsp; WORKSHOP</p>
<h1>Print<br class="spacer"> club</h1>
<h2>Saturday edition</h2>
<button type="button" aria-expanded="false" aria-controls="intro-${id}">About the workshop</button>
<section role="region" id="intro-${id}" hidden>Learn to layer two inks on recycled paper.</section>
<button type="button" aria-expanded="false" aria-controls="times-${id}" data-list>Session times</button>
<section role="region" id="times-${id}" hidden></section>
</article>
</main>
</body></html>`;
const css = `*{box-sizing:border-box}
body{margin:auto;width:90%;max-width:1350px;background:#f6f4e9;color:#191817;font:16px Helvetica,Arial,sans-serif}
header{display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid;padding:22px 0}
b{font-size:27px;letter-spacing:-.06em}
span,p{font:600 13px Menlo,monospace;letter-spacing:.015em}
main{display:grid;grid-template-columns:1fr 1fr;gap:7vw;align-items:center;padding:5vw 0}
.print{background:repeating-radial-gradient(ellipse at 28% 0%,#191817 0 3%,#f27848 3.1% 6%);aspect-ratio:1}
h1{margin:.1em 0;font:bold clamp(74px,9vw,142px)/.85 Helvetica,Arial;letter-spacing:-.08em}
h2{color:#b54e30;font-size:clamp(24px,2.4vw,38px);letter-spacing:-.05em}
button{display:flex;justify-content:space-between;border:none;border-top:1px solid;background:transparent;color:inherit;width:100%;padding:14px 0;cursor:pointer;font:600 18px Helvetica,Arial}
button:after{content:'+'}button[aria-expanded=true]:after{content:'−'}
section{padding-bottom:17px;line-height:1.55}
@media(max-width:720px){main{display:block}.print{aspect-ratio:2.2}span,p{font-size:10px}h1{font-size:17vw}.spacer{display:none}}
`;
const js = `for (const btn of document.querySelectorAll('button')) {
  btn.onclick = async () => {
    const panel = document.getElementById(btn.getAttribute('aria-controls'));
    panel.hidden = !panel.hidden;
    btn.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden && btn.hasAttribute('data-list') && !panel.textContent) {
      const response = await fetch('./sessions.json');
      const times = await response.json();
      panel.textContent = times.join(' / ');
    }
  };
}`;
const files = new Map([
  ['/studio/', ['text/html', html]],
  ['/assets/type.css', ['text/css', css]],
  ['/assets/calendar.js', ['text/javascript', js]],
  ['/studio/sessions.json', ['application/json', JSON.stringify(['10:15 Letterpress', '15:40 Risograph'])]]
]);
const server = createServer((req, res) => {
  const file = files.get(req.url);
  if (!file || req.method !== 'GET') return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': file[0] + '; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(file[1]);
});
server.listen(0, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port + '/studio/'));
process.on('SIGTERM', () => server.close());
