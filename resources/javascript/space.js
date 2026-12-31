/* Deep space theme: loaded after index.js, replaces what the two canvases draw.
   Scrolling, the pointer and the route itself still come from index.js. */
const GOLD = '#f5b82e';
const STAR_COLORS = ['#ffffff', '#ffffff', '#ffeab8', '#f5b82e'];
const TURN = Math.PI * 2;

// Seeded, so the sky is the same on every visit
let seed = 7;
const random = () => {
	seed = (seed * 16807) % 2147483647;
	return seed / 2147483647;
};

const stars = Array.from({ length: 1500 }, () => {
	const depth = 0.15 + random() ** 3 * 0.85;
	return { x: random(), y: random(), depth, size: 0.7 + depth * 1.9, color: STAR_COLORS[Math.floor(random() * 4)], phase: random() * TURN };
});

const spiral = Array.from({ length: 1500 }, (_, i) => {
	const r = random() ** 0.65;
	const spread = (random() + random() - 1) * 0.75;
	return { r, angle: (i % 2) * Math.PI + r * 5.2 + spread, size: 0.7 + random() * 1.3, color: r < 0.28 ? '#fff3d1' : STAR_COLORS[Math.floor(random() * 4)], alpha: 0.95 - r * 0.6 };
});

/* A gravitational lens: light passing near the pointer bends around it */
function bend(x, y, lens) {
	if (!lens || lens.power < 0.01) return [x, y, 1];
	const dx = x - lens.x, dy = y - lens.y;
	const r = Math.hypot(dx, dy) || 1;
	const ring = 62 * lens.power;
	const seen = (r + Math.sqrt(r * r + 4 * ring * ring)) / 2;
	return [lens.x + dx / r * seen, lens.y + dy / r * seen, 1 + 1.2 * lens.power * Math.exp(-(((seen - ring) / 45) ** 2))];
}

const wrap = (v, size) => ((v % size) + size) % size;

function drawStars(ctx, w, h, camX, camY, time, lens) {
	const count = Math.min(stars.length, Math.round(w * h / 850));
	for (let i = 0; i < count; i++) {
		const s = stars[i];
		const [x, y, boost] = bend(wrap(s.x * w - camX * s.depth, w), wrap(s.y * h - camY * s.depth, h), lens);
		const size = s.size * boost;
		ctx.globalAlpha = (0.4 + 0.6 * s.depth) * (0.75 + 0.25 * Math.sin(time * 0.04 + s.phase));
		ctx.fillStyle = s.color;
		ctx.fillRect(x - size / 2, y - size / 2, size, size);
	}
	ctx.globalAlpha = 1;
}

function drawGalaxy(ctx, cx, cy, radius, time, lens) {
	const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.5);
	glow.addColorStop(0, 'rgba(255, 234, 184, 0.5)');
	glow.addColorStop(0.25, 'rgba(245, 184, 46, 0.16)');
	glow.addColorStop(1, 'rgba(245, 184, 46, 0)');
	ctx.fillStyle = glow;
	ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
	const tilt = -0.45, cos = Math.cos(tilt), sin = Math.sin(tilt);
	for (const p of spiral) {
		const a = p.angle - time * 0.0016;
		const u = Math.cos(a) * p.r * radius, v = Math.sin(a) * p.r * radius * 0.48;
		const [x, y, boost] = bend(cx + u * cos - v * sin, cy + u * sin + v * cos, lens);
		const size = p.size * boost;
		ctx.globalAlpha = p.alpha;
		ctx.fillStyle = p.color;
		ctx.fillRect(x - size / 2, y - size / 2, size, size);
	}
	ctx.globalAlpha = 1;
}

/* Planets are painted once each and then reused at any size */
function paintPlanet({ base, bands = [], craters = 0 }) {
	const R = 256, canvas = document.createElement('canvas');
	canvas.width = canvas.height = R * 2;
	const ctx = canvas.getContext('2d');
	ctx.beginPath();
	ctx.arc(R, R, R - 1, 0, TURN);
	ctx.clip();
	ctx.fillStyle = base;
	ctx.fillRect(0, 0, R * 2, R * 2);
	for (const [y, height, color] of bands) {
		ctx.fillStyle = color;
		ctx.beginPath();
		const wave = (x, shift) => y * R * 2 + shift + Math.sin(x * 0.017 + y * 20) * 7 + Math.sin(x * 0.041 + y * 9) * 3;
		for (let x = 0; x <= R * 2; x += 8) ctx.lineTo(x, wave(x, 0));
		for (let x = R * 2; x >= 0; x -= 8) ctx.lineTo(x, wave(x + 60, height * R * 2));
		ctx.fill();
	}
	const placed = [];
	for (let i = 0; i < craters * 8 && placed.length < craters; i++) {
		const a = random() * TURN, d = Math.sqrt(random()) * R * 0.92, r = 8 + random() ** 2 * 44;
		const x = R + Math.cos(a) * d, y = R + Math.sin(a) * d;
		if (placed.some((c) => Math.hypot(c[0] - x, c[1] - y) < c[2] + r + 6)) continue;
		placed.push([x, y, r]);
		ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
		ctx.beginPath(); ctx.arc(x + 4, y + 4, r, 0, TURN); ctx.fill();
		ctx.fillStyle = 'rgba(30, 24, 14, 0.26)';
		ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fill();
	}
	// Lit from the upper left, night on the other side
	const shade = ctx.createRadialGradient(R * 0.6, R * 0.55, R * 0.25, R * 0.75, R * 0.72, R * 1.42);
	shade.addColorStop(0, 'rgba(255, 246, 220, 0.28)');
	shade.addColorStop(0.35, 'rgba(7, 7, 12, 0)');
	shade.addColorStop(0.75, 'rgba(7, 7, 12, 0.72)');
	shade.addColorStop(1, 'rgba(7, 7, 12, 0.97)');
	ctx.fillStyle = shade;
	ctx.fillRect(0, 0, R * 2, R * 2);
	return canvas;
}

const ROCKY = paintPlanet({ base: '#b9b3a6', craters: 30 });
const BANDED = paintPlanet({ base: '#e9d9b4', bands: [[0.12, 0.1, '#c98f2a'], [0.3, 0.05, '#fff6df'], [0.42, 0.14, '#a8641c'], [0.62, 0.05, '#f5c45a'], [0.74, 0.1, '#c98f2a']] });
const GOLDEN = paintPlanet({ base: '#f5b82e', bands: [[0.16, 0.08, '#ffd672'], [0.36, 0.1, '#d8921a'], [0.55, 0.05, '#ffe6a6'], [0.68, 0.12, '#d8921a']] });

function drawPlanet(ctx, sprite, x, y, r, ringed) {
	const rings = (from, to) => {
		if (!ringed) return;
		for (const [size, width, color] of [[1.5, 0.13, 'rgba(255, 234, 184, 0.85)'], [1.72, 0.2, 'rgba(245, 184, 46, 0.7)'], [2.02, 0.07, 'rgba(255, 255, 255, 0.55)']]) {
			ctx.beginPath();
			ctx.ellipse(x, y, r * size, r * size * 0.27, -0.38, from, to);
			ctx.strokeStyle = color;
			ctx.lineWidth = r * width * 0.75;
			ctx.stroke();
		}
	};
	ctx.lineCap = 'butt';
	rings(Math.PI, TURN);
	ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
	rings(0, Math.PI);
}

function drawSun(ctx, x, y, r) {
	const glow = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 3.6);
	glow.addColorStop(0, 'rgba(245, 184, 46, 0.55)');
	glow.addColorStop(0.3, 'rgba(245, 184, 46, 0.16)');
	glow.addColorStop(1, 'rgba(245, 184, 46, 0)');
	ctx.fillStyle = glow;
	ctx.fillRect(x - r * 3.6, y - r * 3.6, r * 7.2, r * 7.2);
	const disc = ctx.createRadialGradient(x, y, 0, x, y, r);
	disc.addColorStop(0, '#fffbee');
	disc.addColorStop(0.6, '#ffe39a');
	disc.addColorStop(1, '#f5b82e');
	ctx.fillStyle = disc;
	ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fill();
}

/* Hero: a sun in the corner, and the portrait is one of the planets going around it */
function outline() { return 1; }
photo.after(Object.assign(document.createElement('span'), { className: 'air' }));

function drawHero() {
	const { ctx, w, h } = fit(hero);
	bump.power += (bump.target - bump.power) * 0.08;
	const px = bump.sx ?? w / 2, py = bump.sy ?? h / 2;
	const lens = { x: px, y: py, power: bump.power / 1.6 };
	// Nearer things shift more when the pointer moves
	const shift = (depth) => [(px / w - 0.5) * -60 * depth * lens.power, (py / h - 0.5) * -60 * depth * lens.power];
	const narrow = w < 704;

	shapePhoto(0);
	const [starX, starY] = shift(0.5);
	drawStars(ctx, w, h, drift * 0.6 - starX, -starY, drift, lens);

	const [gx, gy] = shift(0.35);
	drawGalaxy(ctx, w * (narrow ? 0.72 : 0.84) + gx, h * (narrow ? 0.4 : 0.17) + gy, Math.min(w * 0.42, h * 0.42), drift, lens);

	const sun = { x: w * (narrow ? 1.04 : 1), y: h * (narrow ? 1.03 : 1.04), r: Math.min(w, h) * 0.17 };
	const reach = (x, y) => Math.hypot(x - sun.x, y - sun.y);
	const portrait = reach(photo.offsetLeft + photo.offsetWidth / 2, photo.offsetTop + photo.offsetHeight / 2);
	const ringed = { x: w * (narrow ? 0.2 : 0.5), y: h * (narrow ? 0.62 : 0.87), r: Math.min(w, h) * (narrow ? 0.09 : 0.085) };
	// Where it would sit behind the job title, move it above
	const foot = document.querySelector('.hero-foot');
	if (!narrow && ringed.x - ringed.r * 2.1 < 482) ringed.y = foot.offsetTop - ringed.r * 1.6;
	const middle = reach(ringed.x, ringed.y), outer = middle * 1.36;

	ctx.strokeStyle = 'rgba(245, 184, 46, 0.45)';
	ctx.lineWidth = 1.5;
	for (const orbit of [portrait, middle, outer]) {
		ctx.beginPath();
		ctx.arc(sun.x, sun.y, orbit, 0, TURN);
		ctx.stroke();
	}
	drawSun(ctx, sun.x, sun.y, sun.r);

	// Several per orbit, so one is usually passing through the visible quarter
	const unit = Math.min(w, h);
	[[BANDED, middle, 0.026, 0.0011, 4.35], [ROCKY, outer, 0.034, 0.0007, 3.75], [ROCKY, portrait, 0.012, 0.0024, 3.3]].forEach(([sprite, orbit, size, speed, start]) => {
		for (let i = 0; i < 3; i++) {
			const a = start + drift * speed + i * TURN / 3;
			drawPlanet(ctx, sprite, sun.x + Math.cos(a) * orbit, sun.y + Math.sin(a) * orbit, unit * size);
		}
	});

	const [nx, ny] = shift(1.4);
	drawPlanet(ctx, GOLDEN, ringed.x + nx, ringed.y + ny, ringed.r, true);

	if (lens.power > 0.01) {
		ctx.globalAlpha = lens.power;
		const halo = ctx.createRadialGradient(px, py, 24, px, py, 62);
		halo.addColorStop(0, 'rgba(245, 184, 46, 0)');
		halo.addColorStop(0.35, 'rgba(255, 234, 184, 0.55)');
		halo.addColorStop(1, 'rgba(245, 184, 46, 0)');
		ctx.fillStyle = halo;
		ctx.beginPath(); ctx.arc(px, py, 62, 0, TURN); ctx.fill();
		ctx.fillStyle = '#000';
		ctx.beginPath(); ctx.arc(px, py, 30, 0, TURN); ctx.fill();
		ctx.globalAlpha = 1;
	}
}

/* Route: a trajectory from planet to planet */
const WORLDS = [[ROCKY, 84, false], [BANDED, 116, false], [GOLDEN, 104, true]];
let clock = 0;

function drawRoute() {
	const { ctx, w, h } = fit(map);
	if (!calm.matches) clock += 0.25;
	const box = journey.getBoundingClientRect();
	const target = 2 * Math.min(1, Math.max(0, -box.top / (box.height - innerHeight)));
	const goal = calm.matches ? Math.round(target) : target;
	shown = shown === null || calm.matches ? goal : shown + (goal - shown) * 0.12;

	const narrow = w < 704;
	const far = Math.max(0, shown - 1);
	const [x, y] = routePoint(shown);
	const cam = { x, y, ax: w * (narrow ? 0.5 : 0.72), ay: h * (narrow ? 0.26 : 0.5), zoom: (narrow ? 0.7 : 1) * (1 - 0.3 * far) };
	const sx = (p) => (p[0] - cam.x) * cam.zoom + cam.ax;
	const sy = (p) => (p[1] - cam.y) * cam.zoom + cam.ay;

	drawStars(ctx, w, h, x * 0.7 + clock * 0.4, y * 0.7, clock);
	drawGalaxy(ctx, w * 0.62 - (x - 900) * 0.25, h * 0.3 - (y + 480) * 0.25, Math.min(w, h) * 0.36, clock);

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
	fade.addColorStop(0, `${GOLD}38`);
	fade.addColorStop(1, GOLD);
	ctx.strokeStyle = fade;
	ctx.lineCap = 'round';
	ctx.lineWidth = 3;
	ctx.setLineDash([2, 12]);
	trace(shown, 2);
	ctx.setLineDash([]);
	ctx.lineWidth = 5;
	trace(0, shown);

	// Remote has no single destination, so the trajectories fan out.
	const open = Math.max(0, (far - 0.75) * 4);
	if (open > 0) {
		ctx.lineWidth = 2.5;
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
		const [sprite, r, ringed] = WORLDS[i];
		drawPlanet(ctx, sprite, sx(p), sy(p), r * cam.zoom * (narrow ? 0.95 : 1), ringed);
	});
}
request();
