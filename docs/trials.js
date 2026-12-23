// A point marks a sample, never an interpolated or inferred frame.
const slider = document.getElementById('instant');
const chart = document.getElementById('chart');
const lanes = document.getElementById('lanes');
const play = document.getElementById('startPlay');
const output = document.getElementById('time');
const finding = document.getElementById('finding');
const minimum = Number(slider.min);
const maximum = Number(slider.max);
const position = t => (t - minimum) / (maximum - minimum) * 100 + '%';
let nextFrame, rows;
const choice = { round: 'second', delivery: 'variant' };

function stop() {
  cancelAnimationFrame(nextFrame);
  nextFrame = null;
  play.textContent = 'Replay';
}

function seek(t) {
  slider.value = Math.min(maximum, Math.round(t));
  const at = Number(slider.value);
  chart.style.setProperty('--read', position(at));
  output.textContent = (at < 0 ? '−' : '+') + (Math.abs(at) / 1000).toFixed(2) + 's';
  slider.setAttribute('aria-valuetext', Math.abs(at) + ' milliseconds ' + (at < 0 ? 'before' : 'after') + ' close');
  for (const row of rows) {
    const [ms, home, ...clips] = row.samples.findLast(s => s[0] <= at);
    const failed = at >= row.error;
    row.value.classList.toggle('warn', failed);
    row.value.textContent = failed ? 'Error page' : home === null ? 'No player' : 'Home ' + (home / 1000).toFixed(2) + 's';
    const details = document.createElement('span');
    details.textContent = clips.filter(v => v !== null).length + ' clips · ' + (ms > 0 ? '+' : '') + ms + 'ms';
    row.value.append(details);
  }
}

function reset() {
  stop();
  lanes.replaceChildren();
  const first = choice.round === 'first';
  const edit = choice.delivery === 'variant';
  // First captured error-page frame after the return to the homepage.
  const error = edit ? 733 : 1089;
  rows = [
    ['Reference', 'Live site', recordings.live.original, Infinity],
    ['Without skill', 'GPT-5.6 sol', recordings[first ? 'without' : 'rerunWithout'][choice.delivery], first ? Infinity : error],
    ['With skill', first ? 'Older build' : 'Updated build', recordings[first ? 'with' : 'rerunWith'][choice.delivery], Infinity]
  ].map(([title, label, samples, failure]) => {
    const lane = document.createElement('div');
    lane.className = 'lane';
    lane.innerHTML = '<div class="title"><b></b><small></small></div><div class="tracks" aria-hidden="true"><i class="line"></i></div><div class="value"></div>';
    lane.querySelector('b').textContent = title;
    lane.querySelector('small').textContent = label;
    const tracks = lane.querySelector('.tracks');
    for (const [t, ...values] of samples) {
      if (t < minimum || t > maximum) continue;
      values.forEach((v, i) => {
        if (v === null) return;
        const tick = document.createElement('i');
        tick.className = i ? 'tick panel' : 'tick';
        tick.style.left = position(t);
        if (i) tick.style.top = (11 + i * 11) + 'px';
        tracks.append(tick);
      });
    }
    if (Number.isFinite(failure)) {
      const lost = document.createElement('i');
      lost.className = 'lost';
      lost.style.left = position(failure);
      tracks.append(lost);
    }
    lanes.append(lane);
    return { value: lane.querySelector('.value'), samples, error: failure };
  });
  finding.textContent = first
    ? 'The first task favored the unaided copy. Its three clips played and the homepage returned. The older skill never started playback or opened the panel.'
    : 'In the follow-up, both agents were asked to check all three clips. The unaided ' +
      (edit ? 'redesign' : 'clone') + ' showed an error by the +' + error + ' ms sample. The updated skill kept the homepage video running.';
  seek(Number(slider.value));
}

for (const id of Object.keys(choice)) {
  const buttons = document.querySelectorAll('#' + id + ' button');
  for (const button of buttons) {
    button.addEventListener('click', () => {
      choice[id] = button.dataset.group;
      for (const b of buttons) b.setAttribute('aria-pressed', String(button === b));
      reset();
    });
  }
}
slider.addEventListener('input', () => { stop(); seek(Number(slider.value)); });
play.addEventListener('click', () => {
  if (nextFrame) return stop();
  play.textContent = 'Pause';
  const start = performance.now() - (Number(slider.value) === maximum ? minimum : Number(slider.value));
  function advance(now) {
    seek(now - start);
    if (now - start >= maximum) return stop();
    nextFrame = requestAnimationFrame(advance);
  }
  nextFrame = requestAnimationFrame(advance);
});
reset();
chart.hidden = false;

// Values from examples/motion-trial/observations.csv. Columns are the
// reference, the unaided redesign and the assisted redesign respectively.
const series = {
  desktop: { peaks: [[0, 0, 0], [27.64, 27.64, 27.64], [0, 0, 0], [54.97, 67.78, 65.96]], yellow: 75893 },
  mobile: { peaks: [[0, 0, 0], [38.65, 35.79, 37.34], [0, 0, 0], [53.01, 27.5, 28.21]], yellow: 31026 }
};
const widths = document.getElementById('size');
const bars = document.getElementById('bars');
function drawPulse(screen) {
  const { peaks, yellow } = series[screen];
  const labels = ['Pause for 2s', screen === 'mobile' ? 'Tap' : 'Click', 'Wait', 'Play'];
  const arms = ['Reference', 'Without skill', 'With skill'];
  for (const button of widths.children) button.setAttribute('aria-pressed', String(button.dataset.size === screen));
  bars.replaceChildren(...peaks.map((values, i) => {
    const group = document.createElement('div');
    group.className = 'phase';
    const title = document.createElement('h3');
    title.textContent = labels[i];
    group.append(title);
    values.forEach((value, j) => {
      const read = document.createElement('div');
      read.className = 'read';
      read.style.setProperty('--ratio', value + '%');
      read.setAttribute('role', 'img');
      read.setAttribute('aria-label', arms[j] + ' ' + value + '%');
      read.title = arms[j];
      read.append(document.createElement('i'), value + '%');
      group.append(read);
    });
    return group;
  }));
  document.getElementById('count').textContent = yellow.toLocaleString('en-US');
}
for (const button of widths.children) button.addEventListener('click', () => drawPulse(button.dataset.size));
drawPulse(matchMedia('(max-width:720px)').matches ? 'mobile' : 'desktop');
document.getElementById('peaks').hidden = widths.hidden = false;

// Use the two sampled color pairs on the repository's own editable demo.
const papers = {
  light: { hex: '#ffffff', contrast: '1.37' },
  dark: { hex: '#19191a', contrast: '12.86' }
};
const palette = document.getElementById('palette');
const artist = document.getElementById('artist-name');
const preview = document.getElementById('artist-preview');
const file = document.getElementById('artist-file');
let paper = 'dark';
function renderLabel() {
  const text = artist.value.trim();
  const { hex, contrast } = papers[paper];
  const style = { color: '#ffd966', 'background-color': hex };
  for (const option of palette.children) {
    option.setAttribute('aria-pressed', String(option.dataset.paper === paper));
  }
  preview.textContent = text;
  preview.style.backgroundColor = hex;
  document.getElementById('contrast').textContent = 'Estimated contrast ' + contrast + ' ∶ 1';
  file.setAttribute('aria-disabled', String(!text));
  if (!text) {
    file.removeAttribute('href');
    return;
  }
  const edits = [{ selector: '#artist', text, style, after: [0, 2] }];
  file.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(edits, null, 2) + '\n');
}
for (const option of palette.children) option.addEventListener('click', () => {
  paper = option.dataset.paper;
  renderLabel();
});
artist.addEventListener('input', renderLabel);
renderLabel();
document.getElementById('handoff').hidden = false;
