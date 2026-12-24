// Observe the transition itself, including motion between identical endpoints.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { PNG } from 'pngjs';
import { chromium } from 'playwright';
import { baseView, profiles } from './profiles.mjs';

// Full Chrome may expose GPU adapters and codecs that the headless shell
// does not. Pin the engine for every replay, including offline verification.
export async function launch(plan, headless = true) {
  if (plan.browser && !['chrome', 'chromium'].includes(plan.browser)) throw new Error('Use chrome or chromium');
  return chromium.launch({ headless, channel: plan.browser === 'chrome' ? 'chrome' : undefined });
}

const actions = ['wheel', 'swipe', 'drag', 'move', 'hold', 'click', 'hover', 'scroll'];
const stepFields = new Set([...actions, 'view', 'name', 'label', 'waitMs', 'expect', 'exposed', 'gone', 'dismissed',
  'motion', 'video', 'videoSelector', 'textureVideo', 'region', 'minY', 'maxY', 'kind', 'panel', 'at', 'travel', 'repeat',
  'startOn', 'whileHeld', 'during', 'still', 'caption']);
export const actionOf = step => actions.find(k => step[k] !== undefined) || 'wait';

function coordinates(value, n) {
  return Array.isArray(value) && value.length === n && value.every(v => Number.isFinite(v) && v >= 0 && v <= 1);
}

export function validRegion(r) {
  return coordinates(r, 4) && r[2] > 0 && r[3] > 0 && r[0] + r[2] <= 1 && r[1] + r[3] <= 1;
}

export function validateSteps(plan) {
  profiles(plan);
  if (!Array.isArray(plan.steps)) throw new Error('Expected an array of steps');
  for (const key of ['experience', 'declaredMedia', 'recoverMedia', 'preservePaths', 'motion']) {
    if (plan[key] !== undefined && typeof plan[key] !== 'boolean') throw new Error(key + ' must be boolean');
  }
  if (plan.entranceMs !== undefined) {
    if (!Number.isSafeInteger(plan.entranceMs) || plan.entranceMs < 300 || plan.entranceMs > 30000) {
      throw new Error('entranceMs must be between 300 and 30000');
    }
    plan.experience = true;
  }
  for (const step of plan.steps) {
    if (!step || typeof step !== 'object' || Array.isArray(step)) throw new Error('Each step must be an object');
    for (const key of Object.keys(step)) if (!stepFields.has(key)) throw new Error('Unknown step field ' + key);
    for (const key of ['expect', 'exposed', 'gone', 'dismissed', 'click', 'hover', 'startOn', 'whileHeld', 'during']) {
      if (step[key] !== undefined && (typeof step[key] !== 'string' || !step[key].trim())) {
        throw new Error(key + ' needs a nonempty selector');
      }
    }
    if (step.dismissed || step.during || step.still) plan.experience = true;
    if (step.caption !== undefined) {
      const { selector, when } = step.caption || {};
      if (typeof selector !== 'string' || !selector.trim() ||
          (when !== undefined && !['end', 'during'].includes(when)) ||
          Object.keys(step.caption).some(k => !['selector', 'when'].includes(k))) {
        throw new Error('caption needs a CSS selector and an optional when of end or during');
      }
      plan.experience = true;
    }
    if (step.still !== undefined && (step.still !== true || actionOf(step) !== 'wait' || step.motion ||
        step.video || step.textureVideo || (step.waitMs ?? 750) < 400)) {
      throw new Error('Use still:true for a separate observation of at least 400 ms after motion settles');
    }
    if (step.whileHeld && !step.hold) throw new Error('Use whileHeld with a hold gesture');
    if (step.startOn && !(step.hold || step.swipe || step.drag || step.move || step.wheel)) {
      throw new Error('Use startOn with a coordinate gesture or wheel');
    }
    for (const key of ['waitMs', 'minY', 'maxY', 'scroll']) {
      if (step[key] !== undefined && (!Number.isFinite(step[key]) || step[key] < 0)) throw new Error('Invalid ' + key);
    }
    if (step.motion !== undefined && typeof step.motion !== 'boolean') throw new Error('motion must be boolean');
    if (step.video !== undefined && typeof step.video !== 'boolean' &&
        !(Number.isSafeInteger(step.video) && step.video > 0)) throw new Error('video needs a boolean or positive count');
    if (step.videoSelector !== undefined && (!step.video || typeof step.videoSelector !== 'string' ||
        !step.videoSelector.trim())) throw new Error('Use a video count and a CSS selector for the video elements');
    if (step.textureVideo !== undefined) {
      if (step.textureVideo !== true && !(Number.isSafeInteger(step.textureVideo) && step.textureVideo > 0)) {
        throw new Error('textureVideo needs true or a positive count');
      }
      plan.experience = true;
    }
    if (step.hold !== undefined) {
      if (!Array.isArray(step.hold) || step.hold.length !== 3 || !coordinates(step.hold.slice(0, 2), 2) ||
          !Number.isSafeInteger(step.hold[2]) || step.hold[2] < 200 || step.hold[2] > 10000) {
        throw new Error('Use hold [x,y,milliseconds] with a duration of 200 to 10000 ms');
      }
      plan.experience = true;
    }
    if (step.at !== undefined && (!step.click || !coordinates(step.at, 2))) {
      throw new Error('Use at [x,y] within a confirmed click target');
    }
    if (step.travel !== undefined) {
      const { selector, x, y, center } = step.travel || {};
      const delta = x ?? y;
      if (typeof selector !== 'string' || !selector.trim() || (x !== undefined && y !== undefined) ||
          (center !== undefined && typeof center !== 'boolean') ||
          Object.keys(step.travel).some(k => !['selector', 'x', 'y', 'center'].includes(k)) ||
          !Number.isFinite(delta) || !delta) throw new Error('travel needs a selector and a signed x or y distance');
      plan.experience = true;
    }
    if (actions.filter(k => step[k] !== undefined).length > 1) throw new Error('Use one action per step');
    if (step.view !== undefined && !['desktop', 'mobile'].includes(step.view)) throw new Error('Unknown viewport');
    for (const key of ['move', 'swipe', 'drag']) {
      if (step[key] !== undefined && !coordinates(step[key], key === 'move' ? 2 : 4)) {
        throw new Error('Use normalized ' + key + ' coordinates from 0 to 1');
      }
    }
    if (step.swipe && step.view !== 'mobile') throw new Error('Use view mobile for a touch swipe');
    if (step.wheel !== undefined && (!Number.isFinite(step.wheel) || !step.wheel)) throw new Error('Invalid wheel delta');
    if (step.repeat !== undefined && ((!step.wheel && !step.swipe) ||
        !Number.isSafeInteger(step.repeat) || step.repeat < 1 || step.repeat > 24 ||
        (!step.exposed && step.maxY === undefined && step.minY === undefined))) {
      throw new Error('Use repeat (1–24) with wheel or swipe and an exposed target or scroll bound');
    }
    if (step.region !== undefined && !validRegion(step.region)) {
      throw new Error('Expected region [x,y,width,height] within the viewport');
    }
    if (step.swipe || step.wheel || step.drag || step.move || step.motion || step.video || step.region || step.at) plan.experience = true;
  }
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Use browser input, including touch events for native and JS-driven gestures.
export async function gesture(page, cdp, step, mobile) {
  const { width, height } = page.viewportSize();
  const xy = ([x, y]) => [Math.round(x * (width - 1)), Math.round(y * (height - 1))];
  const checkStart = async (x, y) => {
    if (step.startOn && !await page.evaluate(({ x, y, selector }) =>
      !!document.elementFromPoint(x, y)?.closest(selector), { x, y, selector: step.startOn })) {
      throw new Error('startOn target missed or covered. Gesture skipped.');
    }
  };
  if (step.wheel) {
    await page.mouse.move(...xy([.5, .55]));
    await checkStart(...xy([.5, .55]));
    return page.mouse.wheel(0, step.wheel);
  }
  if (step.move) {
    await checkStart(...xy(step.move));
    return page.mouse.move(...xy(step.move), { steps: 15 });
  }
  if (step.hold) {
    const [x, y] = xy(step.hold);
    if (!mobile) await page.mouse.move(x, y);
    await checkStart(x, y);
    if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    else await page.mouse.down();
    try { await wait(step.hold[2]); }
    finally {
      if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else await page.mouse.up();
    }
    return;
  }
  if (step.drag) {
    await page.mouse.move(...xy(step.drag));
    await checkStart(...xy(step.drag));
    await page.mouse.down();
    try { await page.mouse.move(...xy(step.drag.slice(2)), { steps: 20 }); }
    finally { await page.mouse.up(); }
  }
  if (step.swipe) {
    const start = xy(step.swipe), end = xy(step.swipe.slice(2));
    await checkStart(...start);
    for (let i = 0; i <= 16; i++) {
      const [x, y] = start.map((p, j) => Math.round(p + (end[j] - p) * (1 - Math.cos(i * Math.PI / 16)) / 2));
      await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] });
      await wait(26);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}

// Keep the timeline small without changing the full-resolution PNG audit.
function sample(png, region) {
  const { data, width, height } = PNG.sync.read(png);
  const stride = Math.max(1, Math.round(width / 500));
  const image = new PNG({ width: Math.floor(width / stride), height: Math.floor(height / stride) });
  const [x, y, w, h] = region;
  const colors = [];
  for (let row = 0; row < image.height; row++) {
    for (let col = 0; col < image.width; col++) {
      const i = 4 * (col + row * image.width);
      const j = 4 * stride * (col + row * width);
      image.data[i] = data[j];
      image.data[i + 1] = data[j + 1];
      image.data[i + 2] = data[j + 2];
      image.data[i + 3] = 255;
      if (!(col % 3 || row % 3) && col >= x * image.width && col < (x + w) * image.width &&
          row >= y * image.height && row < (y + h) * image.height) colors.push(data[j], data[j + 1], data[j + 2]);
    }
  }
  if (!colors.length) throw new Error('Motion region has no sampled pixels');
  return { colors: Uint8Array.from(colors), png: PNG.sync.write(image, { deflateLevel: 2, filterType: 0 }) };
}

function changed(a, b) {
  if (a.length !== b.length) throw new Error('Viewport changed during sampling');
  let count = 0;
  for (let i = 0; i < a.length; i += 3) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 72) count++;
  }
  return count * 3 / a.length;
}

// During a full-screen replacement the first and last pictures can differ
// almost everywhere. A moving frame still differs from BOTH endpoints.
export function motionSummary(samples, baseline) {
  const start = samples[baseline], finish = samples.at(-1);
  let peak = 0, middle = 0;
  for (const sample of samples.slice(baseline + 1)) {
    const fromStart = changed(start, sample);
    peak = Math.max(peak, fromStart);
    middle = Math.max(middle, Math.min(fromStart, changed(finish, sample)));
  }
  return { idle: changed(samples[0], start), peak, end: changed(start, finish), middle };
}

function beginSample(interactive) {
  const tracks = { ids: new WeakMap(), next: 0, controller: new AbortController() };
  if (interactive) {
    // Keep only the last trusted input in this viewport. Never collect text,
    // key events, target selectors, or synthetic events dispatched by a site.
    const record = event => {
      if (!event.isTrusted) return;
      const point = event.changedTouches?.[0] || event;
      const x = point.clientX / innerWidth, y = point.clientY / innerHeight;
      if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return;
      const down = /touch(start|move)/.test(event.type) || !!(event.buttons & 1);
      tracks.pointer = { x: +x.toFixed(4), y: +y.toFixed(4), down, at: performance.now() };
    };
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel',
      'touchstart', 'touchmove', 'touchend', 'touchcancel', 'wheel', 'click']) {
      window.addEventListener(type, record, { capture: true, passive: true, signal: tracks.controller.signal });
    }
  }
  return tracks;
}

function media({ region, tracks, selector, whileHeld, during }) {
  const [x, y, w, h] = region;
  const times = [];
  for (const v of document.querySelectorAll('video')) {
    if (selector && !v.matches(selector)) continue;
    const r = v.getBoundingClientRect();
    if (r.right <= innerWidth * x || r.bottom <= innerHeight * y || r.left >= innerWidth * (x + w) ||
        r.top >= innerHeight * (y + h) || !v.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ||
        !r.width || !r.height || v.paused || v.readyState < 2 || v.error) continue;
    // A replacement or reordering of nodes is not progress on a video clock.
    const old = tracks.ids.get(v);
    const src = v.srcObject || v.currentSrc;
    if (!old || old.src !== src) tracks.ids.set(v, { src, id: tracks.next++ });
    times[tracks.ids.get(v).id] = Math.round(v.currentTime * 1000);
  }
  const p = tracks.pointer;
  const pointer = p && (p.down || performance.now() - p.at < 500) ? { x: p.x, y: p.y, down: p.down } : undefined;
  const shown = (css, hit) => css && [...document.querySelectorAll(css)].some(el => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.left >= innerWidth || r.top >= innerHeight || r.right <= 0 || r.bottom <= 0 ||
        !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
    const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
    return !hit || el.contains(document.elementFromPoint(x, y));
  });
  return { videos: times, pointer, heldState: shown(whileHeld, false), observed: shown(during, true) };
}

// A player can advance briefly, then disappear as the page fails. A short
// final sampling interval can also fit between two legitimate video frames.
export function videoActivity(frames, baseline) {
  const advanced = new Map();
  for (let i = baseline + 1; i < frames.length; i++) {
    const prev = frames[i - 1], frame = frames[i];
    frame.videos.forEach((clock, id) => {
      if (clock != null && prev.videos[id] != null && clock - prev.videos[id] >= 25) advanced.set(id, frame.ms);
    });
  }
  const last = frames.at(-1);
  let playingAtEnd = 0;
  for (const [id, time] of advanced) {
    if (last.videos[id] != null && last.ms - time <= 500) playingAtEnd++;
  }
  return { playing: advanced.size, playingAtEnd };
}

// Opt-in observation for videos used as texture sources. A video element
// need never enter the DOM. Do not retain players, frame data or URLs.
// Successful API calls alone cannot prove the result is visible onscreen.
export function observeTextures() {
  let seen, advancing, calls;
  function record(v, method) {
    if (!seen || !(v instanceof HTMLVideoElement) || v.paused || v.readyState < 2 ||
        !v.videoWidth || v.error) return;
    calls[method] = (calls[method] || 0) + 1;
    const source = v.srcObject || v.currentSrc;
    if (!source) return;
    if (!seen.has(v)) seen.set(v, new Map());
    const history = seen.get(v);
    const previous = history.get(source);
    if (previous?.counted) return;
    // MediaStream frame counters can stay at zero. For file playback also
    // require a new frame when Chromium exposes its playback-quality API.
    const frames = v.srcObject ? undefined : v.getVideoPlaybackQuality?.().totalVideoFrames;
    if (!previous) {
      history.set(source, { start: v.currentTime, frames, counted: false });
    } else if (v.currentTime - previous.start >= .025 &&
        (previous.frames === undefined || frames > previous.frames)) {
      previous.counted = true;
      advancing++;
    }
  }
  function watch(proto, name, source) {
    const method = proto && Object.getOwnPropertyDescriptor(proto, name);
    if (!method?.writable || typeof method.value !== 'function') return;
    const original = method.value;
    proto[name] = function (...args) {
      const result = Reflect.apply(original, this, args);
      record(source(args), name);
      return result;
    };
  }
  watch(globalThis.CanvasRenderingContext2D?.prototype, 'drawImage', args => args[0]);
  for (const gl of [globalThis.WebGLRenderingContext, globalThis.WebGL2RenderingContext]) {
    watch(gl?.prototype, 'texImage2D', args => args.at(-1));
    watch(gl?.prototype, 'texSubImage2D', args => args.at(-1));
  }
  watch(globalThis.GPUQueue?.prototype, 'copyExternalImageToTexture', args => args[0]?.source);
  watch(globalThis.GPUDevice?.prototype, 'importExternalTexture', args => args[0]?.source);
  Object.defineProperty(window, '__twcTextureSample', { value(start) {
    if (start) {
      seen = new WeakMap();
      calls = {};
      advancing = 0;
    } else {
      seen = null;
      return { advancing, calls };
    }
  } });
}

function sampleTimes(ms) {
  if (ms > 2000) return [45, 220, 520, 950, ...[.35, .55, .75, .94].map(r => ms * r)]
    .sort((a, b) => a - b).filter((t, i, times) => !i || t - times[i - 1] >= 120);
  const interval = Math.max(130, Math.round(ms / 5));
  return Array.from({ length: 6 }, (_, i) => 45 + i * interval);
}

async function position(page, travel) {
  return page.locator(travel.selector).evaluateAll((nodes, { axis, center }) => {
    if (nodes.length !== 1 || !nodes[0].getClientRects().length) return null;
    const rect = nodes[0].getBoundingClientRect();
    return rect[axis] + (center ? rect[axis === 'x' ? 'width' : 'height'] / 2 : 0);
  }, { axis: travel.x === undefined ? 'y' : 'x', center: travel.center });
}

// A closed panel can still have a viewport-size box and an opaque fill.
// Resolve rectangular inset() clips in their own reference boxes.
function outsideInset(clip, [left, top, width, height], x, y) {
  if (!clip?.startsWith('inset(')) return false;
  const values = clip.slice(6, -1).trim().split(/\s+/);
  if (values.length > 4 || !values.every(v => /^-?(?:\d+|\d*\.\d+)(?:px|%)$/.test(v))) return false;
  const [t, r = t, b = t, l = r] = values;
  const length = (value, size) => parseFloat(value) * (value.endsWith('%') ? size / 100 : 1);
  return x < left + length(l, width) || x >= left + width - length(r, width) ||
    y < top + length(t, height) || y >= top + height - length(b, height);
}

// A faded section or the empty wrapper around the next animated word can
// still be topmost in hit testing. Use the paint order and overflow clips
// for non-interactive text. Discard the in-memory layout after each probe.
async function frontText(cdp, points) {
  const { documents: [doc], strings } = await cdp.send('DOMSnapshot.captureSnapshot', {
    includePaintOrder: true,
    computedStyles: ['opacity', 'visibility', 'overflow-x', 'overflow-y', 'background-color', 'background-image',
      'color', 'clip-path', 'pointer-events', 'backdrop-filter']
  });
  const { layout, nodes } = doc;
  const byNode = new Map(layout.nodeIndex.map((node, i) => [node, i]));
  const css = (i, key) => strings[layout.styles[i][key]];
  const inside = (v, a, w) => v >= a && v < a + w;
  function clipped(node, x, y) {
    for (let n = node; n >= 0; n = nodes.parentIndex[n]) {
      const i = byNode.get(n);
      if (i === undefined || !layout.styles[i].length) continue;
      if (css(i, 0) === '0' || outsideInset(css(i, 7), layout.bounds[i], x, y)) return true;
      if (n === node) continue;
      const [left, top, width, height] = layout.bounds[i];
      if (css(i, 2) !== 'visible' && !inside(x, left, width)) return true;
      if (css(i, 3) !== 'visible' && !inside(y, top, height)) return true;
    }
    return false;
  }
  return points.map(point => {
    const x = point.x + doc.scrollOffsetX, y = point.y + doc.scrollOffsetY;
    let order = -1, textId, decoration = 0;
    for (const [i, node] of layout.nodeIndex.entries()) {
      const [left, top, width, height] = layout.bounds[i];
      if (layout.paintOrders[i] < order || !inside(x, left, width) || !inside(y, top, height) ||
          css(i, 1) !== 'visible' || clipped(node, x, y)) continue;
      const name = strings[nodes.nodeName[node]];
      const text = name === '#text';
      if (text) {
        if (!strings[layout.text[i]]?.trim() || css(i, 6) === 'rgba(0, 0, 0, 0)') continue;
      } else {
        if (css(i, 4) === 'rgba(0, 0, 0, 0)' && css(i, 5) === 'none' && css(i, 9) === 'none' &&
            !/^(CANVAS|IMG|VIDEO|IFRAME|OBJECT|EMBED|SVG)$/i.test(name)) continue;
        // Allow a faint, non-interactive texture above the text. Keep a
        // conservative total cap for stacked layers and reject backdrop blur.
        const opacity = Number(css(i, 0));
        if (css(i, 8) === 'none' && css(i, 9) === 'none' && opacity <= .1 && decoration + opacity <= .1) {
          decoration += opacity;
          continue;
        }
      }
      order = layout.paintOrders[i];
      textId = text ? nodes.backendNodeId[node] : undefined;
    }
    return textId;
  });
}

// Sample up to three distinct text rectangles in one snapshot. Preserve
// strict hit testing for controls, gestures, exposed and dismissed.
export async function captionVisible(page, cdp, selector, ordinal) {
  const points = await page.evaluate(({ selector, ordinal }) => {
    const controls = 'button,a,input,select,textarea,summary,[role=button],[role=link],[tabindex],[contenteditable]';
    const nodes = document.querySelectorAll(selector);
    if (ordinal === undefined && nodes.length !== 1) return null;
    const node = nodes[ordinal ?? 0];
    if (!node || node.closest(controls) || node.querySelector(controls)) return null;
    const tree = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const points = [];
    while (tree.nextNode()) {
      const text = tree.currentNode;
      if (!text.data.trim() || !text.parentElement.checkVisibility({
        visibilityProperty: true, opacityProperty: true
      })) continue;
      range.selectNodeContents(text);
      for (const r of range.getClientRects()) {
        const left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
        const top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
        if (right - left >= 1 && bottom - top >= 1) {
          const x = Math.floor((left + right) / 2), y = Math.floor((top + bottom) / 2);
          if (!points.some(p => p.x === x && p.y === y)) points.push({ x, y });
          if (points.length === 3) return points;
        }
      }
    }
    return points;
  }, { selector, ordinal });
  if (!points?.length) return false;
  let hits = 0;
  for (const backendNodeId of await frontText(cdp, points)) {
    if (!backendNodeId) continue;
    // A rotating label can disappear between the snapshot and this lookup.
    const resolved = await cdp.send('DOM.resolveNode', { backendNodeId }).catch(() => null);
    const objectId = resolved?.object?.objectId;
    if (!objectId) continue;
    try {
      const { result } = await cdp.send('Runtime.callFunctionOn', {
        objectId, returnByValue: true,
        functionDeclaration: 'function(css, i) { return window === top && document.querySelectorAll(css)[i]?.contains(this) }',
        arguments: [{ value: selector }, { value: ordinal ?? 0 }]
      });
      if (result.value === true && ++hits * 2 >= points.length) return true;
    } finally {
      await cdp.send('Runtime.releaseObject', { objectId });
    }
  }
  return false;
}

export async function traceInput(page, cdp, dir, name, step, run, entrance = false) {
  const region = step.region || [0, 0, 1, 1];
  const frames = [], raw = [];
  const tracks = await page.evaluateHandle(beginSample, !entrance && actionOf(step) !== 'wait');
  let start = performance.now();
  async function snap(last = false) {
    const now = performance.now();
    const [shot, info, caption] = await Promise.all([
      cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, optimizeForSpeed: true }),
      page.evaluate(media, { region, tracks, selector: step.videoSelector, whileHeld: step.whileHeld, during: step.during }),
      step.caption && (last || step.caption.when === 'during')
        ? captionVisible(page, cdp, step.caption.selector) : undefined
    ]);
    const ms = Math.round(now - start);
    const latency = Math.round(performance.now() - now);
    raw.push(Buffer.from(shot.data, 'base64'));
    frames.push({ file: 'evidence/' + name + '-t' + frames.length + '.png', ms, latency, ...info, caption });
  }
  await snap();
  let travel;
  if (!entrance) {
    await wait(140);
    await snap();
    if (step.travel) {
      const axis = step.travel.x === undefined ? 'y' : 'x';
      travel = { axis, minimum: step.travel[axis], from: await position(page, step.travel) };
    }
    const elapsed = Math.round(performance.now() - start);
    for (const f of frames) f.ms -= elapsed;
    start = performance.now();
  }
  const baseline = frames.length - 1;
  // Sampling runs during the gesture. Wait for the actual postcondition as well.
  if (step.textureVideo) await page.evaluate(() => window.__twcTextureSample(true));
  let finished = false;
  const done = run().then(gap => ({ gap }), error => ({ error })).finally(() => { finished = true; });
  for (const time of sampleTimes((step.waitMs ?? 750) + (step.hold?.[2] ?? 0))) {
    await wait(Math.max(0, time - (performance.now() - start)));
    await snap();
  }
  // A long journey may outlast the normal transition window.
  while (step.repeat && !finished && frames.length < 26) {
    await Promise.race([wait(Math.max(360, step.repeat * 40)), done]);
    if (!finished) await snap();
  }
  const { gap, error } = await done;
  await snap(true);
  await tracks.evaluate(state => state.controller.abort());
  await tracks.dispose();
  const textures = step.textureVideo ? await page.evaluate(() => window.__twcTextureSample(false)) : undefined;
  if (travel) {
    travel.to = await position(page, step.travel);
    if (travel.from !== null && travel.to !== null) travel.delta = travel.to - travel.from;
  }
  // Don't block the input dispatch loop on PNG decoding and disk writes.
  const samples = [];
  for (const [i, frame] of frames.entries()) {
    const { colors, png } = sample(raw[i], region);
    raw[i] = null;
    samples.push(colors);
    await writeFile(join(dir, frame.file), png);
  }
  const checks = ['exposed', 'gone', 'dismissed', 'expect', 'minY', 'maxY', 'video', 'textureVideo', 'motion', 'travel',
    'startOn', 'whileHeld', 'during', 'still', 'caption']
    .filter(k => step[k] !== undefined && step[k] !== false);
  const trace = { action: entrance ? 'entrance' : actionOf(step), checks, region, frames, travel,
    ...motionSummary(samples, baseline), ...videoActivity(frames, baseline), textures };
  return { trace, gap: error ? 'action failed ' + error.message.split('\n')[0].slice(0, 160) : gap };
}

function slowestSample(trace) {
  // A slow pre-input baseline cannot explain a gap after the action.
  const samples = trace.frames?.filter(f => Number.isFinite(f.ms) && f.ms >= 0 &&
    Number.isFinite(f.latency) && f.latency >= 0);
  return samples?.length ? Math.max(...samples.map(f => f.latency)) : undefined;
}

export function responseIssues(id, source, local) {
  if (!source) return [];
  if (!local) return [id + ' missing response samples'];
  const issues = [];
  if (source.peak >= .003 && local.peak < source.peak * .12) issues.push(id + ' much weaker motion response');
  // Only switch signals when a majority of the observed pixels changed and
  // both baselines were quiet. Keep the prior check for returns and old files.
  const replacement = [source, local].every(t => t.end > .5 && t.idle < .01 && Number.isFinite(t.middle));
  const transient = t => replacement ? t.middle : t.peak - t.end;
  if (transient(source) >= .04 && transient(local) < transient(source) * .1) {
    const before = slowestSample(source), after = slowestSample(local);
    const timing = before === undefined || after === undefined ? '' :
      ' (slowest sample took ' + before + ' ms in the reference and ' + after + ' ms in the replay)';
    issues.push(id + ' transient motion missing or mistimed' + timing);
  }
  if (source.playing > local.playing) issues.push(id + ' fewer visible videos advancing');
  if (source.playingAtEnd > local.playingAtEnd) issues.push(id + ' fewer videos still advancing at the end');
  return issues;
}

export async function timeline(dir, plan, original, replay, issues, edited = false) {
  const rows = [];
  for (const [id, state] of Object.entries(replay.states)) {
    if (!state.trace) continue;
    const [view, index] = id.split('-');
    const step = plan.steps.filter(s => !s.view || s.view === baseView(view))[index - 1] ||
      (plan.entranceMs ? { entranceMs: plan.entranceMs } : {});
    rows.push({ id, step, before: original?.states[id]?.trace, after: state.trace });
  }
  if (!rows.length) return;
  const data = JSON.stringify({ edited, originalStatus: edited ? original?.status : undefined, rows, issues }, null, 2) + '\n';
  await writeFile(join(dir, 'EXPERIENCE.json'), data);
  const template = await readFile(new URL('../assets/experience.html', import.meta.url), 'utf8');
  await writeFile(join(dir, 'experience.html'), template.replace('/*REPLAY*/', () => data.replaceAll('<', '\\u003c')));
}
