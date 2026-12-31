const CORAL = '#ff7d6b';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Terrain is a fixed height field; `bump` lifts it under the pointer.
function height(x, y, bump) {
	let h = Math.sin(x * 0.0042 + 1.3) * Math.cos(y * 0.0051)
		+ 0.6 * Math.sin(x * 0.0071 - y * 0.0063 + 2)
		+ 0.35 * Math.cos(x * 0.0128 + y * 0.0113)
		+ 0.2 * Math.sin(y * 0.021 - x * 0.009);
	if (bump && bump.power > 0.01) {
		const d = (x - bump.x) ** 2 + (y - bump.y) ** 2;
		h += bump.power * Math.exp(-d / 32000);
	}
	return h;
}

// The photo is a summit: its outline wobbles and the terrain climbs towards it.
function outline(angle, time) {
	return 0.92 + 0.045 * Math.sin(2 * angle + 0.8 + time) + 0.035 * Math.sin(3 * angle - time * 1.3);
}

function raise(base, x, y, s) {
	const dx = (x - s.x) / s.rx, dy = (y - s.y) / s.ry;
	const d = Math.hypot(dx, dy) / outline(Math.atan2(dy, dx), s.time);
	if (d >= 2) return base;
	const t = Math.min(1, 2 - d);
	const mix = t * t * (3 - 2 * t);
	return base * (1 - mix) + (4.1 - 2.2 * d) * mix;
}

// Marching squares: edges crossed for each of the 16 corner combinations.
const EDGES = [[], [3, 2], [2, 1], [3, 1], [0, 1], [0, 3, 2, 1], [0, 2], [0, 3],
	[0, 3], [0, 2], [0, 1, 3, 2], [0, 1], [3, 1], [2, 1], [3, 2], []];

function drawContours(ctx, w, h, cam, bump, color, summit) {
	const cell = 14;
	const cols = Math.ceil(w / cell) + 1;
	const rows = Math.ceil(h / cell) + 1;
	const grid = new Float32Array(cols * rows);
	for (let r = 0; r < rows; r++) {
		for (let c = 0; c < cols; c++) {
			const base = height(cam.x + (c * cell - cam.ax) / cam.zoom, cam.y + (r * cell - cam.ay) / cam.zoom, bump);
			grid[r * cols + c] = summit ? raise(base, c * cell, r * cell, summit) : base;
		}
	}
	ctx.strokeStyle = color;
	for (let i = 0; i < 17; i++) {
		const level = -2 + i * 0.25;
		ctx.lineWidth = i % 4 === 0 ? 2.25 : 1;
		ctx.beginPath();
		for (let r = 0; r < rows - 1; r++) {
			for (let c = 0; c < cols - 1; c++) {
				const k = r * cols + c;
				const tl = grid[k], tr = grid[k + 1], bl = grid[k + cols], br = grid[k + cols + 1];
				const edges = EDGES[(tl > level) * 8 + (tr > level) * 4 + (br > level) * 2 + (bl > level) * 1];
				for (let e = 0; e < edges.length; e++) {
					let px = c, py = r;
					if (edges[e] === 0) px += (level - tl) / (tr - tl);
					else if (edges[e] === 1) { px += 1; py += (level - tr) / (br - tr); }
					else if (edges[e] === 2) { px += (level - bl) / (br - bl); py += 1; }
					else py += (level - tl) / (bl - tl);
					if (e % 2) ctx.lineTo(px * cell, py * cell);
					else ctx.moveTo(px * cell, py * cell);
				}
			}
		}
		ctx.stroke();
	}
}

function fit(canvas) {
	const dpr = Math.min(devicePixelRatio || 1, 2);
	const w = canvas.clientWidth, h = canvas.clientHeight;
	if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
	}
	const ctx = canvas.getContext('2d');
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.clearRect(0, 0, w, h);
	return { ctx, w, h };
}

/* Hero */
const hero = document.getElementById('hero-map');
const bump = { x: 0, y: 0, power: 0, target: 0 };
const photo = document.querySelector('.photo');
let drift = 0;

function shapePhoto(time) {
	const points = [];
	for (let i = 0; i < 90; i++) {
		const a = i / 90 * Math.PI * 2, r = outline(a, time) * 50;
		points.push(`${(50 + Math.cos(a) * r).toFixed(2)}% ${(50 + Math.sin(a) * r).toFixed(2)}%`);
	}
	photo.style.clipPath = `polygon(${points.join()})`;
}

hero.parentElement.addEventListener('pointermove', (e) => {
	const box = hero.getBoundingClientRect();
	bump.sx = e.clientX - box.left;
	bump.sy = e.clientY - box.top;
	bump.target = calm.matches ? 0 : 1.6;
});
hero.parentElement.addEventListener('pointerleave', () => { bump.target = 0; });

function drawHero() {
	const { ctx, w, h } = fit(hero);
	const cam = { x: 300 + drift, y: 200, ax: 0, ay: 0, zoom: 1 };
	bump.power += (bump.target - bump.power) * 0.08;
	bump.x = cam.x + (bump.sx || 0);
	bump.y = cam.y + (bump.sy || 0);
	const summit = {
		x: photo.offsetLeft + photo.offsetWidth / 2,
		y: photo.offsetTop + photo.offsetHeight / 2,
		rx: photo.offsetWidth / 2,
		ry: photo.offsetHeight / 2,
		time: drift * 0.02,
	};
	shapePhoto(summit.time);
	drawContours(ctx, w, h, cam, bump, 'rgba(20, 23, 58, 0.34)', summit);
}

/* Route: two bezier legs, Guimarães to Braga to everywhere */
const LEGS = [
	[[0, 0], [420, 160], [380, -520], [900, -480]],
	[[900, -480], [1400, -440], [1300, 160], [1950, -60]],
];
const STOPS = [[0, 0], [900, -480], [1950, -60]];
const map = document.getElementById('route-map');
const journey = map.closest('.journey');
let shown = null;

function routePoint(t) {
	const leg = Math.min(Math.floor(t), 1), u = t - leg, v = 1 - u;
	const [a, b, c, d] = LEGS[leg];
	return [0, 1].map((i) => v ** 3 * a[i] + 3 * v * v * u * b[i] + 3 * v * u * u * c[i] + u ** 3 * d[i]);
}

function drawRoute() {
	const { ctx, w, h } = fit(map);
	const box = journey.getBoundingClientRect();
	const target = 2 * Math.min(1, Math.max(0, -box.top / (box.height - innerHeight)));
	const goal = calm.matches ? Math.round(target) : target;
	shown = shown === null || calm.matches ? goal : shown + (goal - shown) * 0.12;

	const narrow = w < 704;
	const far = Math.max(0, shown - 1);
	const [x, y] = routePoint(shown);
	const cam = { x, y, ax: w * (narrow ? 0.5 : 0.72), ay: h * (narrow ? 0.26 : 0.5), zoom: (narrow ? 0.7 : 1) * (1 - 0.45 * far) };
	const sx = (p) => (p[0] - cam.x) * cam.zoom + cam.ax;
	const sy = (p) => (p[1] - cam.y) * cam.zoom + cam.ay;

	drawContours(ctx, w, h, cam, null, 'rgba(203, 214, 255, 0.3)');

	const trace = (from, to) => {
		ctx.beginPath();
		for (let i = 0; i <= 80; i++) {
			const p = routePoint(from + (to - from) * i / 80);
			ctx.lineTo(sx(p), sy(p));
		}
		ctx.stroke();
	};
	// Faint behind the text (on the left, or below on phones), full colour towards the current stop
	const fade = narrow ? ctx.createLinearGradient(0, h * 0.55, 0, h * 0.4) : ctx.createLinearGradient(w * 0.42, 0, w * 0.6, 0);
	fade.addColorStop(0, `${CORAL}38`);
	fade.addColorStop(1, CORAL);
	ctx.strokeStyle = fade;
	ctx.lineCap = 'round';
	ctx.lineWidth = 3;
	ctx.setLineDash([2, 12]);
	trace(shown, 2);
	ctx.setLineDash([]);
	ctx.lineWidth = 7;
	trace(0, shown);

	// Remote has no single destination, so the route fans out.
	const open = Math.max(0, (far - 0.75) * 4);
	if (open > 0) {
		ctx.lineWidth = 3;
		for (let i = 0; i < 9; i++) {
			const a = -2.2 + i * 0.55, reach = open * 1100;
			const end = [1950 + Math.cos(a) * reach, -60 + Math.sin(a) * reach];
			const mid = [1950 + Math.cos(a - 0.5) * reach * 0.5, -60 + Math.sin(a - 0.5) * reach * 0.5];
			ctx.beginPath();
			ctx.moveTo(sx(STOPS[2]), sy(STOPS[2]));
			ctx.quadraticCurveTo(sx(mid), sy(mid), sx(end), sy(end));
			ctx.stroke();
		}
	}

	STOPS.forEach((p, i) => {
		ctx.beginPath();
		ctx.arc(sx(p), sy(p), 13, 0, Math.PI * 2);
		ctx.fillStyle = shown >= i - 0.02 ? '#fff' : '#14173a';
		ctx.fill();
		ctx.lineWidth = 6;
		ctx.stroke();
	});
}

/* Only draw what is on screen */
const visible = new Set();
let frame = 0;

function tick() {
	frame = 0;
	if (visible.has(hero)) {
		if (!calm.matches) drift += 0.25;
		drawHero();
	}
	if (visible.has(map)) drawRoute();
	if (visible.size && !calm.matches) request();
}
function request() { if (!frame) frame = requestAnimationFrame(tick); }

const watcher = new IntersectionObserver((entries) => {
	entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
	request();
});
watcher.observe(hero);
watcher.observe(map);
addEventListener('scroll', request, { passive: true });
addEventListener('resize', request);

/* Ticker: eight copies, and the CSS animation moves by exactly one */
const track = document.querySelector('.track');
if (!calm.matches) {
	const list = track.firstElementChild;
	for (let i = 1; i < 8; i++) {
		const copy = list.cloneNode(true);
		copy.setAttribute('aria-hidden', 'true');
		track.append(copy);
	}
	track.classList.add('running');
}

/* Delivery steps: three in view, rolling up to the release */
const steps = document.querySelector('.steps');

// Runs `play` with a scheduler while `element` is on screen, and `reset` when it leaves.
function whileVisible(element, play, reset) {
	let timers = [];
	const stop = () => {
		timers.forEach(clearTimeout);
		timers = [];
		reset();
	};
	const start = () => {
		stop();
		play((ms, run) => timers.push(setTimeout(run, ms)), start);
	};
	new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop())).observe(element);
}

if (!calm.matches) {
	const items = [...steps.children];
	const crew = document.querySelector('.crew');
	const BEAT = 1800;
	const WORK = 1100;
	const release = 500 + BEAT * (items.length - 1);

	const pipeline = steps.parentElement;
	const rocket = document.querySelector('.rocket');

	// Leaves a puff of smoke at the tail, which is the emoji's lower left corner.
	const puff = () => {
		const from = pipeline.getBoundingClientRect(), box = rocket.getBoundingClientRect();
		const smoke = document.createElement('span');
		smoke.className = 'puff';
		smoke.style.left = `${box.left - from.left + box.width * 0.2}px`;
		smoke.style.top = `${box.top - from.top + box.height * 0.85}px`;
		pipeline.append(smoke);
		const dx = -8 - Math.random() * 18, dy = 4 + Math.random() * 16;
		smoke.animate([
			{ transform: 'scale(0.5)', opacity: 0.95 },
			{ transform: `translate(${dx}px, ${dy}px) scale(${1.6 + Math.random()})`, opacity: 0 },
		], { duration: 900 + Math.random() * 500, easing: 'ease-out' }).onfinish = () => smoke.remove();
	};

	const progress = document.createElement('span');
	progress.className = 'progress';
	progress.setAttribute('aria-hidden', 'true');
	const marks = items.map(() => progress.appendChild(document.createElement('i')));
	pipeline.append(progress);

	const centre = (index) => {
		steps.style.setProperty('--now', index);
		items.forEach((item, i) => {
			item.classList.toggle('now', i === index);
			item.classList.toggle('near', Math.abs(i - index) === 1);
		});
	};
	const finish = (index) => [items[index], marks[index]].forEach((el) => el.classList.add('on'));

	steps.classList.add('live');
	whileVisible(pipeline, (at, again) => {
		at(200, () => {
			crew.classList.add('out');
			steps.classList.add('rolling');
		});
		items.slice(0, -1).forEach((_, i) => {
			at(500 + i * BEAT, () => crew.classList.add('working'));
			at(500 + i * BEAT + WORK, () => {
				finish(i);
				crew.classList.remove('working');
			});
			at(500 + i * BEAT + WORK + 150, () => centre(i + 1));
		});
		at(release, () => {
			finish(items.length - 1);
			[steps, progress].forEach((el) => el.classList.add('released'));
			crew.classList.add('aboard');
		});
		at(release + 1200, () => steps.classList.add('launched'));
		for (let ms = 500; ms < 1200; ms += 110) at(release + ms, puff);
		for (let ms = 1200; ms < 2550; ms += 35) at(release + ms, puff);
		at(release + 4700, () => steps.classList.add('reset'));
		at(release + 5200, again);
	}, () => {
		steps.classList.remove('rolling', 'released', 'launched', 'reset');
		progress.classList.remove('released');
		[...items, ...marks].forEach((el) => el.classList.remove('on'));
		crew.classList.remove('out', 'working', 'aboard');
		centre(0);
	});
}

/* Troubleshooting log */
if (!calm.matches) {
	const list = document.querySelector('.log ul');
	const lens = document.querySelector('.lens');
	const ROUTINE = ['request completed', 'message published', 'job finished', 'cache refreshed', 'health check passed'];
	let next = 0;

	const write = (level, text, state = '') => {
		const line = document.createElement('li');
		const tag = document.createElement('b');
		tag.textContent = level;
		line.className = state;
		line.append(tag, ` ${text}`);
		list.append(line);
		list.firstElementChild.remove();
		[...list.children].forEach((item) => item.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' }));
		return line;
	};
	const routine = () => write('INFO', ROUTINE[next++ % ROUTINE.length]);

	whileVisible(list.parentElement, (at, again) => {
		let broken;
		for (let i = 0; i < 5; i++) at(500 + i * 450, routine);
		at(2750, () => { broken = write('ERROR', 'request timed out', 'bad'); });
		at(3200, routine);
		at(3650, routine);
		at(4300, () => {
			const text = document.createRange();
			text.selectNodeContents(broken);
			const end = text.getBoundingClientRect().right - list.parentElement.getBoundingClientRect().left;
			lens.style.setProperty('--col', `${Math.min(end + 10, list.parentElement.clientWidth - 48)}px`);
			lens.style.setProperty('--row', `${broken.offsetTop - list.offsetTop}px`);
			lens.classList.add('looking');
		});
		at(6300, () => {
			broken.className = 'fixed';
			broken.firstChild.textContent = 'OK';
			broken.lastChild.textContent = ' issue resolved';
		});
		at(7300, () => lens.classList.remove('looking'));
		at(8300, again);
	}, () => lens.classList.remove('looking'));
}

/* Refinement: comments come in and the initiative gets clearer */
if (!calm.matches) {
	const refine = document.querySelector('.refine');
	const lines = [...refine.querySelectorAll('.card li')];
	const notes = [...refine.querySelectorAll('.notes li')];

	refine.classList.add('playing');
	whileVisible(refine, (at, again) => {
		notes.forEach((note, i) => {
			at(900 + i * 1500, () => note.classList.add('said'));
			at(1600 + i * 1500, () => lines[i].classList.add('clear'));
		});
		at(5300, () => refine.classList.add('ready'));
		at(8500, again);
	}, () => {
		refine.classList.remove('ready');
		notes.forEach((note) => note.classList.remove('said'));
		lines.forEach((line) => line.classList.remove('clear'));
	});
}

/* Teamwork: each relationship has its own kind of exchange */
if (!calm.matches) {
	const team = document.querySelector('.team');
	const links = [...team.querySelectorAll('.link')];
	const people = [...team.querySelectorAll('.person:not(.me)')];
	const signs = [...team.querySelectorAll('.sign')];
	const movers = [...team.querySelectorAll('.mover')];
	const [idea, reply, book, chat] = movers;
	const ME = [210, 106], PEERS = [55, 56], NEWCOMERS = [210, 226], OTHERS = [365, 56], HALFWAY = [132, 81];

	const fly = (mover, from, to) => {
		const place = ([x, y]) => `translate(${x}px, ${y}px)`;
		mover.animate([
			{ transform: place(from), opacity: 0 },
			{ opacity: 1, offset: 0.2 },
			{ opacity: 1, offset: 0.85 },
			{ transform: place(to), opacity: 0 },
		], { duration: 900, easing: 'ease-in-out' });
	};
	const connect = (i) => [links[i], people[i]].forEach((item) => item.classList.add('lit'));
	const show = (i) => signs[i].classList.add('lit');

	team.classList.add('playing');
	whileVisible(team, (at, again) => {
		// Peers: both sides bring something
		at(500, () => { fly(idea, ME, HALFWAY); fly(reply, PEERS, HALFWAY); });
		at(1300, () => { connect(0); show(0); });
		// Newcomers: get help, bring a fresh idea back, and grow
		at(2600, () => fly(book, ME, NEWCOMERS));
		at(3500, () => fly(reply, NEWCOMERS, ME));
		at(4300, () => { connect(1); show(1); });
		// Other teams: back and forth until aligned
		at(6000, () => fly(chat, ME, OTHERS));
		at(6900, () => fly(chat, OTHERS, ME));
		at(7800, () => fly(chat, ME, OTHERS));
		at(8600, () => { connect(2); show(2); });
		at(11400, again);
	}, () => {
		[...links, ...people, ...signs].forEach((item) => item.classList.remove('lit'));
		movers.forEach((mover) => mover.getAnimations().forEach((animation) => animation.cancel()));
	});
}
