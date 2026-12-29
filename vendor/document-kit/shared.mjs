// Built from document-kit 2b7e803987e5bba737a06f25d8194469bf243be4. Do not edit: run scripts/refresh-document-kit.mjs.
import { unzlibSync } from "fflate";
//#region ../document-kit/src/ream/core/crypto/password-error.ts
/**
* Thrown when the bytes are encrypted and the password does not open them —
* the wrong one, or none where one is needed.
*/
var WrongPasswordError = class extends Error {
	/** @param message The message to carry; the default states the failure. */
	constructor(message = "Wrong password for this document") {
		super(message);
		this.name = "WrongPasswordError";
	}
};
//#endregion
//#region ../document-kit/src/ream/pdf/objects.ts
/** The PDF `null` object (§7.3.9), modelled as a unique symbol. */
var PDF_NULL = Symbol("PDF_NULL");
/** A PDF name object (§7.3.5), e.g. `/Type` — the leading slash is added on serialization. */
var PdfName = class {
	value;
	/** @param value The name's text, without the leading `/`. */
	constructor(value) {
		this.value = value;
	}
};
/** An indirect reference (§7.3.10), written `id gen R`. */
var PdfRef = class {
	id;
	generation;
	/**
	* @param id         The referenced object number.
	* @param generation The generation number (0 for freshly written objects).
	*/
	constructor(id, generation = 0) {
		this.id = id;
		this.generation = generation;
	}
};
/** A PDF stream object (§7.3.8): a dictionary plus its raw byte payload. */
var PdfStream = class {
	dict;
	data;
	/**
	* @param dict The stream dictionary (`/Length` is filled in on serialization).
	* @param data The raw stream bytes.
	*/
	constructor(dict, data) {
		this.dict = dict;
		this.data = data;
	}
};
/**
* A PDF hex string (§7.3.4.3), written as `<HEXBYTES>` and decoding to raw
* bytes. Used for `/Info` entries containing non-ASCII text: the bytes are
* UTF-16BE with a leading BOM, the PDF-standard form for Unicode strings.
*/
var PdfHexString = class {
	bytes;
	/** @param bytes The raw bytes to emit as hex. */
	constructor(bytes) {
		this.bytes = bytes;
	}
};
//#endregion
//#region ../document-kit/src/ream/pdf-reader/display.ts
/**
* The {@link Display} a page's shown box and `/Rotate` describe.
*
* `/Rotate` turns the page CLOCKWISE when shown, so the content turns with it —
* counter-clockwise by the same amount as seen from the content's own frame,
* which is what `turnDeg` states.
*
* @param page The page whose shown geometry is wanted.
* @returns Its size, its turn, and the map onto it.
*/
function displayOf(page) {
	const [x0, y0, x1, y1] = page.cropBox;
	const left = Math.min(x0, x1);
	const bottom = Math.min(y0, y1);
	const w = Math.abs(x1 - x0);
	const h = Math.abs(y1 - y0);
	const quarter = page.rotate === 90 || page.rotate === 270;
	const place = (x, y) => {
		const mx = x - left;
		const my = y - bottom;
		switch (page.rotate) {
			case 90: return {
				x: my,
				y: w - mx
			};
			case 180: return {
				x: w - mx,
				y: h - my
			};
			case 270: return {
				x: h - my,
				y: mx
			};
			default: return {
				x: mx,
				y: my
			};
		}
	};
	return {
		width: quarter ? h : w,
		height: quarter ? w : h,
		turnDeg: page.rotate === 90 ? -90 : page.rotate === 180 ? 180 : page.rotate === 270 ? 90 : 0,
		place
	};
}
//#endregion
//#region ../document-kit/src/ream/core/crypto/primitives.ts
/**
* RC4 stream cipher (§7.6.2). Symmetric, so the same call both encrypts and
* decrypts; used by the legacy V1/V2/V4 Standard security handlers.
*/
function rc4(key, data) {
	const s = /* @__PURE__ */ new Uint8Array(256);
	for (let i = 0; i < 256; i++) s[i] = i;
	let j = 0;
	for (let i = 0; i < 256; i++) {
		j = j + s[i] + key[i % key.length] & 255;
		[s[i], s[j]] = [s[j], s[i]];
	}
	const out = new Uint8Array(data.length);
	let a = 0;
	let b = 0;
	for (let k = 0; k < data.length; k++) {
		a = a + 1 & 255;
		b = b + s[a] & 255;
		[s[a], s[b]] = [s[b], s[a]];
		out[k] = data[k] ^ s[s[a] + s[b] & 255];
	}
	return out;
}
var MD5_S = [
	7,
	12,
	17,
	22,
	7,
	12,
	17,
	22,
	7,
	12,
	17,
	22,
	7,
	12,
	17,
	22,
	5,
	9,
	14,
	20,
	5,
	9,
	14,
	20,
	5,
	9,
	14,
	20,
	5,
	9,
	14,
	20,
	4,
	11,
	16,
	23,
	4,
	11,
	16,
	23,
	4,
	11,
	16,
	23,
	4,
	11,
	16,
	23,
	6,
	10,
	15,
	21,
	6,
	10,
	15,
	21,
	6,
	10,
	15,
	21,
	6,
	10,
	15,
	21
];
var MD5_K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296));
/** MD5 digest (RFC 1321) → 16 bytes; the key-derivation hash for V1/V2/V4. */
function md5(input) {
	const len = input.length;
	const withOne = (len + 8 >> 6) + 1;
	const msg = new Uint8Array(withOne * 64);
	msg.set(input);
	msg[len] = 128;
	const bitLen = len * 8;
	for (let i = 0; i < 4; i++) msg[msg.length - 8 + i] = bitLen >>> 8 * i & 255;
	let a0 = 1732584193;
	let b0 = 4023233417;
	let c0 = 2562383102;
	let d0 = 271733878;
	const rol = (x, c) => x << c | x >>> 32 - c;
	for (let off = 0; off < msg.length; off += 64) {
		const m = new Array(16);
		for (let i = 0; i < 16; i++) m[i] = msg[off + i * 4] | msg[off + i * 4 + 1] << 8 | msg[off + i * 4 + 2] << 16 | msg[off + i * 4 + 3] << 24;
		let a = a0;
		let b = b0;
		let c = c0;
		let d = d0;
		for (let i = 0; i < 64; i++) {
			let f;
			let g;
			if (i < 16) {
				f = b & c | ~b & d;
				g = i;
			} else if (i < 32) {
				f = d & b | ~d & c;
				g = (5 * i + 1) % 16;
			} else if (i < 48) {
				f = b ^ c ^ d;
				g = (3 * i + 5) % 16;
			} else {
				f = c ^ (b | ~d);
				g = 7 * i % 16;
			}
			f = f + a + MD5_K[i] + m[g] | 0;
			a = d;
			d = c;
			c = b;
			b = b + rol(f, MD5_S[i]) | 0;
		}
		a0 = a0 + a | 0;
		b0 = b0 + b | 0;
		c0 = c0 + c | 0;
		d0 = d0 + d | 0;
	}
	const out = /* @__PURE__ */ new Uint8Array(16);
	[
		a0,
		b0,
		c0,
		d0
	].forEach((v, i) => {
		out[i * 4] = v & 255;
		out[i * 4 + 1] = v >>> 8 & 255;
		out[i * 4 + 2] = v >>> 16 & 255;
		out[i * 4 + 3] = v >>> 24 & 255;
	});
	return out;
}
var SHA256_K = [
	1116352408,
	1899447441,
	3049323471,
	3921009573,
	961987163,
	1508970993,
	2453635748,
	2870763221,
	3624381080,
	310598401,
	607225278,
	1426881987,
	1925078388,
	2162078206,
	2614888103,
	3248222580,
	3835390401,
	4022224774,
	264347078,
	604807628,
	770255983,
	1249150122,
	1555081692,
	1996064986,
	2554220882,
	2821834349,
	2952996808,
	3210313671,
	3336571891,
	3584528711,
	113926993,
	338241895,
	666307205,
	773529912,
	1294757372,
	1396182291,
	1695183700,
	1986661051,
	2177026350,
	2456956037,
	2730485921,
	2820302411,
	3259730800,
	3345764771,
	3516065817,
	3600352804,
	4094571909,
	275423344,
	430227734,
	506948616,
	659060556,
	883997877,
	958139571,
	1322822218,
	1537002063,
	1747873779,
	1955562222,
	2024104815,
	2227730452,
	2361852424,
	2428436474,
	2756734187,
	3204031479,
	3329325298
];
function sha256(input) {
	const h = [
		1779033703,
		3144134277,
		1013904242,
		2773480762,
		1359893119,
		2600822924,
		528734635,
		1541459225
	];
	const len = input.length;
	const blocks = (len + 8 >> 6) + 1;
	const msg = new Uint8Array(blocks * 64);
	msg.set(input);
	msg[len] = 128;
	const bitLen = len * 8;
	const dv = new DataView(msg.buffer);
	dv.setUint32(msg.length - 4, bitLen >>> 0);
	dv.setUint32(msg.length - 8, Math.floor(bitLen / 4294967296));
	const rotr = (x, n) => x >>> n | x << 32 - n;
	const w = new Array(64);
	for (let off = 0; off < msg.length; off += 64) {
		for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
		for (let i = 16; i < 64; i++) {
			const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ w[i - 15] >>> 3;
			const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ w[i - 2] >>> 10;
			w[i] = w[i - 16] + s0 + w[i - 7] + s1 | 0;
		}
		let [a, b, c, d, e, f, g, hh] = h;
		for (let i = 0; i < 64; i++) {
			const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
			const ch = e & f ^ ~e & g;
			const t1 = hh + S1 + ch + SHA256_K[i] + w[i] | 0;
			const t2 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + (a & b ^ a & c ^ b & c) | 0;
			hh = g;
			g = f;
			f = e;
			e = d + t1 | 0;
			d = c;
			c = b;
			b = a;
			a = t1 + t2 | 0;
		}
		h[0] = h[0] + a | 0;
		h[1] = h[1] + b | 0;
		h[2] = h[2] + c | 0;
		h[3] = h[3] + d | 0;
		h[4] = h[4] + e | 0;
		h[5] = h[5] + f | 0;
		h[6] = h[6] + g | 0;
		h[7] = h[7] + hh | 0;
	}
	const out = /* @__PURE__ */ new Uint8Array(32);
	new DataView(out.buffer).setUint32(0, h[0] >>> 0);
	for (let i = 0; i < 8; i++) new DataView(out.buffer).setUint32(i * 4, h[i] >>> 0);
	return out;
}
var SHA512_K = [
	4794697086780616226n,
	8158064640168781261n,
	13096744586834688815n,
	16840607885511220156n,
	4131703408338449720n,
	6480981068601479193n,
	10538285296894168987n,
	12329834152419229976n,
	15566598209576043074n,
	1334009975649890238n,
	2608012711638119052n,
	6128411473006802146n,
	8268148722764581231n,
	9286055187155687089n,
	11230858885718282805n,
	13951009754708518548n,
	16472876342353939154n,
	17275323862435702243n,
	1135362057144423861n,
	2597628984639134821n,
	3308224258029322869n,
	5365058923640841347n,
	6679025012923562964n,
	8573033837759648693n,
	10970295158949994411n,
	12119686244451234320n,
	12683024718118986047n,
	13788192230050041572n,
	14330467153632333762n,
	15395433587784984357n,
	489312712824947311n,
	1452737877330783856n,
	2861767655752347644n,
	3322285676063803686n,
	5560940570517711597n,
	5996557281743188959n,
	7280758554555802590n,
	8532644243296465576n,
	9350256976987008742n,
	10552545826968843579n,
	11727347734174303076n,
	12113106623233404929n,
	14000437183269869457n,
	14369950271660146224n,
	15101387698204529176n,
	15463397548674623760n,
	17586052441742319658n,
	1182934255886127544n,
	1847814050463011016n,
	2177327727835720531n,
	2830643537854262169n,
	3796741975233480872n,
	4115178125766777443n,
	5681478168544905931n,
	6601373596472566643n,
	7507060721942968483n,
	8399075790359081724n,
	8693463985226723168n,
	9568029438360202098n,
	10144078919501101548n,
	10430055236837252648n,
	11840083180663258601n,
	13761210420658862357n,
	14299343276471374635n,
	14566680578165727644n,
	15097957966210449927n,
	16922976911328602910n,
	17689382322260857208n,
	500013540394364858n,
	748580250866718886n,
	1242879168328830382n,
	1977374033974150939n,
	2944078676154940804n,
	3659926193048069267n,
	4368137639120453308n,
	4836135668995329356n,
	5532061633213252278n,
	6448918945643986474n,
	6902733635092675308n,
	7801388544844847127n
];
var SHA512_KH = /* @__PURE__ */ new Int32Array(80);
var SHA512_KL = /* @__PURE__ */ new Int32Array(80);
for (let i = 0; i < 80; i++) {
	SHA512_KH[i] = Number(SHA512_K[i] >> 32n & 4294967295n) | 0;
	SHA512_KL[i] = Number(SHA512_K[i] & 4294967295n) | 0;
}
function sha512Core(iv, input, outLen) {
	const hh = /* @__PURE__ */ new Int32Array(8);
	const hl = /* @__PURE__ */ new Int32Array(8);
	for (let i = 0; i < 8; i++) {
		hh[i] = Number(iv[i] >> 32n & 4294967295n) | 0;
		hl[i] = Number(iv[i] & 4294967295n) | 0;
	}
	const len = input.length;
	const blocks = (len + 16 >> 7) + 1;
	const msg = new Uint8Array(blocks * 128);
	msg.set(input);
	msg[len] = 128;
	const view = new DataView(msg.buffer);
	const bits = len * 8;
	view.setUint32(msg.length - 4, bits >>> 0, false);
	view.setUint32(msg.length - 8, Math.floor(bits / 4294967296), false);
	const wh = /* @__PURE__ */ new Int32Array(80);
	const wl = /* @__PURE__ */ new Int32Array(80);
	for (let off = 0; off < msg.length; off += 128) {
		for (let i = 0; i < 16; i++) {
			wh[i] = view.getInt32(off + i * 8, false);
			wl[i] = view.getInt32(off + i * 8 + 4, false);
		}
		for (let i = 16; i < 80; i++) {
			const x15h = wh[i - 15];
			const x15l = wl[i - 15];
			const s0h = (x15h >>> 1 | x15l << 31) ^ (x15h >>> 8 | x15l << 24) ^ x15h >>> 7;
			const s0l = (x15l >>> 1 | x15h << 31) ^ (x15l >>> 8 | x15h << 24) ^ (x15l >>> 7 | x15h << 25);
			const x2h = wh[i - 2];
			const x2l = wl[i - 2];
			const s1h = (x2h >>> 19 | x2l << 13) ^ (x2l >>> 29 | x2h << 3) ^ x2h >>> 6;
			const s1l = (x2l >>> 19 | x2h << 13) ^ (x2h >>> 29 | x2l << 3) ^ (x2l >>> 6 | x2h << 26);
			let lo = (wl[i - 16] >>> 0) + (s0l >>> 0);
			let hi = (wh[i - 16] >>> 0) + (s0h >>> 0) + (lo > 4294967295 ? 1 : 0);
			lo = (lo >>> 0) + (wl[i - 7] >>> 0);
			hi = hi + (wh[i - 7] >>> 0) + (lo > 4294967295 ? 1 : 0);
			lo = (lo >>> 0) + (s1l >>> 0);
			hi = hi + (s1h >>> 0) + (lo > 4294967295 ? 1 : 0);
			wh[i] = hi | 0;
			wl[i] = lo | 0;
		}
		let ah = hh[0];
		let al = hl[0];
		let bh = hh[1];
		let bl = hl[1];
		let ch = hh[2];
		let cl = hl[2];
		let dh = hh[3];
		let dl = hl[3];
		let eh = hh[4];
		let el = hl[4];
		let fh = hh[5];
		let fl = hl[5];
		let gh = hh[6];
		let gl = hl[6];
		let xh = hh[7];
		let xl = hl[7];
		for (let i = 0; i < 80; i++) {
			const S1h = (eh >>> 14 | el << 18) ^ (eh >>> 18 | el << 14) ^ (el >>> 9 | eh << 23);
			const S1l = (el >>> 14 | eh << 18) ^ (el >>> 18 | eh << 14) ^ (eh >>> 9 | el << 23);
			const chh = eh & fh ^ ~eh & gh;
			const chl = el & fl ^ ~el & gl;
			const S0h = (ah >>> 28 | al << 4) ^ (al >>> 2 | ah << 30) ^ (al >>> 7 | ah << 25);
			const S0l = (al >>> 28 | ah << 4) ^ (ah >>> 2 | al << 30) ^ (ah >>> 7 | al << 25);
			const majh = ah & bh ^ ah & ch ^ bh & ch;
			const majl = al & bl ^ al & cl ^ bl & cl;
			let lo = (xl >>> 0) + (S1l >>> 0);
			let hi = (xh >>> 0) + (S1h >>> 0) + (lo > 4294967295 ? 1 : 0);
			lo = (lo >>> 0) + (chl >>> 0);
			hi = hi + (chh >>> 0) + (lo > 4294967295 ? 1 : 0);
			lo = (lo >>> 0) + (SHA512_KL[i] >>> 0);
			hi = hi + (SHA512_KH[i] >>> 0) + (lo > 4294967295 ? 1 : 0);
			lo = (lo >>> 0) + (wl[i] >>> 0);
			hi = hi + (wh[i] >>> 0) + (lo > 4294967295 ? 1 : 0);
			const t1h = hi | 0;
			const t1l = lo | 0;
			const lo2 = (S0l >>> 0) + (majl >>> 0);
			const t2h = (S0h >>> 0) + (majh >>> 0) + (lo2 > 4294967295 ? 1 : 0) | 0;
			const t2l = lo2 | 0;
			xh = gh;
			xl = gl;
			gh = fh;
			gl = fl;
			fh = eh;
			fl = el;
			lo = (dl >>> 0) + (t1l >>> 0);
			eh = (dh >>> 0) + (t1h >>> 0) + (lo > 4294967295 ? 1 : 0) | 0;
			el = lo | 0;
			dh = ch;
			dl = cl;
			ch = bh;
			cl = bl;
			bh = ah;
			bl = al;
			lo = (t1l >>> 0) + (t2l >>> 0);
			ah = (t1h >>> 0) + (t2h >>> 0) + (lo > 4294967295 ? 1 : 0) | 0;
			al = lo | 0;
		}
		const add = (i, addH, addL) => {
			const lo = (hl[i] >>> 0) + (addL >>> 0);
			hh[i] = (hh[i] >>> 0) + (addH >>> 0) + (lo > 4294967295 ? 1 : 0) | 0;
			hl[i] = lo | 0;
		};
		add(0, ah, al);
		add(1, bh, bl);
		add(2, ch, cl);
		add(3, dh, dl);
		add(4, eh, el);
		add(5, fh, fl);
		add(6, gh, gl);
		add(7, xh, xl);
	}
	const out = /* @__PURE__ */ new Uint8Array(64);
	const ov = new DataView(out.buffer);
	for (let i = 0; i < 8; i++) {
		ov.setInt32(i * 8, hh[i], false);
		ov.setInt32(i * 8 + 4, hl[i], false);
	}
	return out.slice(0, outLen);
}
function sha512(input) {
	return sha512Core([
		7640891576956012808n,
		13503953896175478587n,
		4354685564936845355n,
		11912009170470909681n,
		5840696475078001361n,
		11170449401992604703n,
		2270897969802886507n,
		6620516959819538809n
	], input, 64);
}
function sha384(input) {
	return sha512Core([
		14680500436340154072n,
		7105036623409894663n,
		10473403895298186519n,
		1526699215303891257n,
		7436329637833083697n,
		10282925794625328401n,
		15784041429090275239n,
		5167115440072839076n
	], input, 48);
}
var AES = buildAesTables();
function buildAesTables() {
	const exp = /* @__PURE__ */ new Uint8Array(256);
	const log = /* @__PURE__ */ new Uint8Array(256);
	let x = 1;
	for (let i = 0; i < 255; i++) {
		exp[i] = x;
		log[x] = i;
		x ^= x << 1 ^ (x & 128 ? 283 : 0);
		x &= 255;
	}
	const sbox = /* @__PURE__ */ new Uint8Array(256);
	const inv = /* @__PURE__ */ new Uint8Array(256);
	for (let i = 0; i < 256; i++) {
		const invByte = i === 0 ? 0 : exp[(255 - log[i]) % 255];
		let s = invByte;
		let acc = invByte;
		for (let r = 0; r < 4; r++) {
			acc = (acc << 1 | acc >> 7) & 255;
			s ^= acc;
		}
		s ^= 99;
		sbox[i] = s;
		inv[s] = i;
	}
	return {
		sbox,
		inv
	};
}
function gmul(a, b) {
	let p = 0;
	for (let i = 0; i < 8; i++) {
		if (b & 1) p ^= a;
		const hi = a & 128;
		a = a << 1 & 255;
		if (hi) a ^= 27;
		b >>= 1;
	}
	return p;
}
function expandKey(key) {
	const nk = key.length / 4;
	const total = 4 * (nk + 6 + 1);
	const w = new Uint8Array(total * 4);
	w.set(key);
	let rcon = 1;
	for (let i = nk; i < total; i++) {
		const t = [
			w[(i - 1) * 4],
			w[(i - 1) * 4 + 1],
			w[(i - 1) * 4 + 2],
			w[(i - 1) * 4 + 3]
		];
		if (i % nk === 0) {
			const tmp = t[0];
			t[0] = AES.sbox[t[1]] ^ rcon;
			t[1] = AES.sbox[t[2]];
			t[2] = AES.sbox[t[3]];
			t[3] = AES.sbox[tmp];
			rcon = gmul(rcon, 2);
		} else if (nk > 6 && i % nk === 4) for (let j = 0; j < 4; j++) t[j] = AES.sbox[t[j]];
		for (let j = 0; j < 4; j++) w[i * 4 + j] = w[(i - nk) * 4 + j] ^ t[j];
	}
	return w;
}
function decryptBlock(input, w, nr, out, outOff) {
	const s = input.slice(0, 16);
	const addRoundKey = (round) => {
		for (let i = 0; i < 16; i++) s[i] = s[i] ^ w[round * 16 + i];
	};
	addRoundKey(nr);
	for (let round = nr - 1; round >= 1; round--) {
		invShiftRows(s);
		invSubBytes(s);
		addRoundKey(round);
		invMixColumns(s);
	}
	invShiftRows(s);
	invSubBytes(s);
	addRoundKey(0);
	out.set(s, outOff);
}
function invSubBytes(s) {
	for (let i = 0; i < 16; i++) s[i] = AES.inv[s[i]];
}
function invShiftRows(s) {
	const t = s.slice();
	for (let r = 1; r < 4; r++) for (let c = 0; c < 4; c++) s[c * 4 + r] = t[(c - r + 4) % 4 * 4 + r];
}
function invMixColumns(s) {
	for (let c = 0; c < 4; c++) {
		const o = c * 4;
		const a0 = s[o];
		const a1 = s[o + 1];
		const a2 = s[o + 2];
		const a3 = s[o + 3];
		s[o] = gmul(a0, 14) ^ gmul(a1, 11) ^ gmul(a2, 13) ^ gmul(a3, 9);
		s[o + 1] = gmul(a0, 9) ^ gmul(a1, 14) ^ gmul(a2, 11) ^ gmul(a3, 13);
		s[o + 2] = gmul(a0, 13) ^ gmul(a1, 9) ^ gmul(a2, 14) ^ gmul(a3, 11);
		s[o + 3] = gmul(a0, 11) ^ gmul(a1, 13) ^ gmul(a2, 9) ^ gmul(a3, 14);
	}
}
function aesCbcDecrypt(key, iv, data, stripPad) {
	const w = expandKey(key);
	const nr = key.length / 4 + 6;
	const blocks = Math.floor(data.length / 16);
	const out = new Uint8Array(blocks * 16);
	let prev = iv;
	for (let i = 0; i < blocks; i++) {
		const cipher = data.subarray(i * 16, i * 16 + 16);
		decryptBlock(cipher, w, nr, out, i * 16);
		for (let j = 0; j < 16; j++) out[i * 16 + j] = out[i * 16 + j] ^ prev[j];
		prev = cipher;
	}
	if (!stripPad || out.length === 0) return out;
	const pad = out[out.length - 1];
	return pad >= 1 && pad <= 16 && pad <= out.length ? out.subarray(0, out.length - pad) : out;
}
function aesCbcEncrypt(key, iv, data) {
	const w = expandKey(key);
	const nr = key.length / 4 + 6;
	const blocks = Math.floor(data.length / 16);
	const out = new Uint8Array(blocks * 16);
	let prev = iv;
	for (let i = 0; i < blocks; i++) {
		const block = data.slice(i * 16, i * 16 + 16);
		for (let j = 0; j < 16; j++) block[j] = block[j] ^ prev[j];
		encryptBlock(block, w, nr, out, i * 16);
		prev = out.subarray(i * 16, i * 16 + 16);
	}
	return out;
}
function encryptBlock(input, w, nr, out, off) {
	const s = input.slice(0, 16);
	const addRoundKey = (round) => {
		for (let i = 0; i < 16; i++) s[i] = s[i] ^ w[round * 16 + i];
	};
	addRoundKey(0);
	for (let round = 1; round < nr; round++) {
		subBytes(s);
		shiftRows(s);
		mixColumns(s);
		addRoundKey(round);
	}
	subBytes(s);
	shiftRows(s);
	addRoundKey(nr);
	out.set(s, off);
}
function subBytes(s) {
	for (let i = 0; i < 16; i++) s[i] = AES.sbox[s[i]];
}
function shiftRows(s) {
	const t = s.slice();
	for (let r = 1; r < 4; r++) for (let c = 0; c < 4; c++) s[c * 4 + r] = t[(c + r) % 4 * 4 + r];
}
function mixColumns(s) {
	for (let c = 0; c < 4; c++) {
		const o = c * 4;
		const a0 = s[o];
		const a1 = s[o + 1];
		const a2 = s[o + 2];
		const a3 = s[o + 3];
		s[o] = gmul(a0, 2) ^ gmul(a1, 3) ^ a2 ^ a3;
		s[o + 1] = a0 ^ gmul(a1, 2) ^ gmul(a2, 3) ^ a3;
		s[o + 2] = a0 ^ a1 ^ gmul(a2, 2) ^ gmul(a3, 3);
		s[o + 3] = gmul(a0, 3) ^ a1 ^ a2 ^ gmul(a3, 2);
	}
}
//#endregion
//#region ../document-kit/src/ream/pdf-reader/decrypt.ts
var PAD = Uint8Array.from([
	40,
	191,
	78,
	94,
	78,
	117,
	138,
	65,
	100,
	0,
	78,
	86,
	255,
	250,
	1,
	8,
	46,
	46,
	0,
	182,
	208,
	104,
	62,
	128,
	47,
	12,
	169,
	254,
	100,
	83,
	105,
	122
]);
var AES_SALT = Uint8Array.from([
	115,
	65,
	108,
	84
]);
var ZERO16 = /* @__PURE__ */ new Uint8Array(16);
var EMPTY = /* @__PURE__ */ new Uint8Array(0);
/**
* Build a {@link Decryptor} from the `/Encrypt` dictionary and the file `/ID`
* (ISO 32000 §7.6.3 / ISO 32000-2 §7.6.4). Authenticates the password as the
* user's and then as the owner's, derives the file key for the handler's
* revision — R6/V5 via `/UE` or `/OE` (AES-256), else the legacy MD5 key — and
* picks the cipher (RC4, AES-128 `/AESV2`, AES-256 `/AESV3`).
*
* @param encrypt  The `/Encrypt` dictionary.
* @param idArray  The trailer `/ID` array (its first element seeds the legacy key).
* @param password The password (EP14), the user's or the owner's; the empty
*                 string opens permissions-only encryption.
* @returns The decryptor, or why there is none: a password the file's own
*          verifiers refuse, or a non-Standard filter or unencrypting crypt filter.
*/
function buildDecryptor(encrypt, idArray, password = "") {
	const filter = encrypt.get("Filter");
	if (!(filter instanceof PdfName) || filter.value !== "Standard") return { refused: "handler" };
	const v = numOf$1(encrypt.get("V"));
	const r = numOf$1(encrypt.get("R"));
	const o = strBytes(encrypt.get("O"));
	const u = strBytes(encrypt.get("U"));
	const methods = cryptMethods(encrypt, v, r);
	if (methods.stream === "none" && methods.string === "none") return { decryptor: { decrypt: (value) => value } };
	let fileKey;
	if (r >= 5 || v >= 5) fileKey = userKeyR6(u, strBytes(encrypt.get("UE")), password) ?? ownerKeyR6(o, u, strBytes(encrypt.get("OE")), password);
	else {
		const keyLen = Math.max(5, Math.min(16, (numOf$1(encrypt.get("Length")) || 40) / 8));
		const id0 = Array.isArray(idArray) ? strBytes(idArray[0]) : EMPTY;
		const keyFor = (padded) => {
			const key = deriveKeyLegacy(o, numOf$1(encrypt.get("P")) | 0, id0, r, keyLen, encrypt.get("EncryptMetadata") !== false, padded);
			return userKeyMatches(key, r, id0, u) ? key : void 0;
		};
		fileKey = keyFor(padPassword(password)) ?? keyFor(userPasswordFromOwner(password, o, r, keyLen));
	}
	if (!fileKey) return { refused: "password" };
	const key = fileKey;
	return { decryptor: { decrypt: (value, objNum, gen) => decryptValue(value, objNum, gen, key, methods) } };
}
function deriveKeyLegacy(o, p, id0, r, keyLen, encryptMetadata, padded) {
	const tail = r >= 4 && !encryptMetadata ? Uint8Array.from([
		255,
		255,
		255,
		255
	]) : EMPTY;
	let hash = md5(concat(padded, o.subarray(0, 32), p32le(p), id0, tail));
	if (r >= 3) for (let i = 0; i < 50; i++) hash = md5(hash.subarray(0, keyLen));
	return hash.subarray(0, keyLen);
}
function userKeyMatches(key, r, id0, u) {
	if (r <= 2) return u.length < 32 || equal(rc4(key, PAD), u.subarray(0, 32));
	if (u.length < 16) return true;
	let x = rc4(key, md5(concat(PAD, id0)));
	for (let i = 1; i <= 19; i++) x = rc4(xorKey(key, i), x);
	return equal(x, u.subarray(0, 16));
}
function userPasswordFromOwner(owner, o, r, keyLen) {
	let hash = md5(padPassword(owner));
	if (r >= 3) for (let i = 0; i < 50; i++) hash = md5(hash);
	const key = hash.subarray(0, r >= 3 ? keyLen : 5);
	let x = o.subarray(0, 32);
	if (r <= 2) return rc4(key, x);
	for (let i = 19; i >= 0; i--) x = rc4(xorKey(key, i), x);
	return x;
}
function xorKey(key, i) {
	return key.map((b) => b ^ i);
}
function userKeyR6(u, ue, password) {
	if (u.length < 48 || ue.length < 32) return void 0;
	const pw = passwordBytes(password);
	const validationSalt = u.subarray(32, 40);
	const keySalt = u.subarray(40, 48);
	if (!equal(hash2B(pw, validationSalt, EMPTY), u.subarray(0, 32))) return void 0;
	return aesCbcDecrypt(hash2B(pw, keySalt, EMPTY), ZERO16, ue.subarray(0, 32), false);
}
function ownerKeyR6(o, u, oe, password) {
	if (o.length < 48 || u.length < 48 || oe.length < 32) return void 0;
	const pw = passwordBytes(password);
	const udata = u.subarray(0, 48);
	if (!equal(hash2B(pw, o.subarray(32, 40), udata), o.subarray(0, 32))) return void 0;
	return aesCbcDecrypt(hash2B(pw, o.subarray(40, 48), udata), ZERO16, oe.subarray(0, 32), false);
}
function padPassword(password) {
	const raw = strToBytes(password);
	const out = /* @__PURE__ */ new Uint8Array(32);
	const n = Math.min(raw.length, 32);
	out.set(raw.subarray(0, n), 0);
	out.set(PAD.subarray(0, 32 - n), n);
	return out;
}
function passwordBytes(password) {
	return new TextEncoder().encode(password).subarray(0, 127);
}
function hash2B(pw, salt, udata) {
	let k = sha256(concat(pw, salt, udata));
	for (let round = 1; round <= 256; round++) {
		const block = concat(pw, k, udata);
		const k1 = new Uint8Array(block.length * 64);
		for (let i = 0; i < 64; i++) k1.set(block, i * block.length);
		const e = aesCbcEncrypt(k.subarray(0, 16), k.subarray(16, 32), k1);
		let sum = 0;
		for (let i = 0; i < 16; i++) sum += e[i];
		const mod = sum % 3;
		k = mod === 0 ? sha256(e) : mod === 1 ? sha384(e) : sha512(e);
		if (round >= 64 && e[e.length - 1] <= round - 32) break;
	}
	return k.subarray(0, 32);
}
function cryptMethods(encrypt, v, r) {
	if (v < 4) return {
		stream: "rc4",
		string: "rc4"
	};
	const fallback = r >= 5 || v >= 5 ? "aesv3" : "rc4";
	const methodOf = (key) => {
		const named = encrypt.get(key);
		const cfName = named instanceof PdfName ? named.value : "StdCF";
		if (cfName === "Identity") return "none";
		const cf = encrypt.get("CF");
		const cfDict = cf instanceof Map ? cf.get(cfName) : void 0;
		const cfm = cfDict instanceof Map ? cfDict.get("CFM") : void 0;
		if (cfm instanceof PdfName) {
			if (cfm.value === "AESV2") return "aesv2";
			if (cfm.value === "AESV3") return "aesv3";
			if (cfm.value === "V2") return "rc4";
			if (cfm.value === "None") return "none";
		}
		return fallback;
	};
	return {
		stream: methodOf("StmF"),
		string: methodOf("StrF")
	};
}
function objectKey(fileKey, objNum, gen, aes) {
	const extra = aes ? AES_SALT : EMPTY;
	const seed = new Uint8Array(fileKey.length + 5 + extra.length);
	seed.set(fileKey, 0);
	seed[fileKey.length] = objNum & 255;
	seed[fileKey.length + 1] = objNum >> 8 & 255;
	seed[fileKey.length + 2] = objNum >> 16 & 255;
	seed[fileKey.length + 3] = gen & 255;
	seed[fileKey.length + 4] = gen >> 8 & 255;
	seed.set(extra, fileKey.length + 5);
	return md5(seed).subarray(0, Math.min(fileKey.length + 5, 16));
}
function decryptBytes(data, objNum, gen, fileKey, method) {
	if (method === "none") return data;
	if (method === "aesv3") {
		if (data.length < 16) return data;
		return aesCbcDecrypt(fileKey, data.subarray(0, 16), data.subarray(16), true);
	}
	const key = objectKey(fileKey, objNum, gen, method === "aesv2");
	if (method === "aesv2") {
		if (data.length < 16) return data;
		return aesCbcDecrypt(key, data.subarray(0, 16), data.subarray(16), true);
	}
	return rc4(key, data);
}
function decryptValue(value, objNum, gen, fileKey, methods) {
	if (typeof value === "string") return latin1$1(decryptBytes(strToBytes(value), objNum, gen, fileKey, methods.string));
	if (value instanceof PdfHexString) return new PdfHexString(decryptBytes(value.bytes, objNum, gen, fileKey, methods.string));
	if (value instanceof PdfStream) {
		const dict = decryptValue(value.dict, objNum, gen, fileKey, methods);
		const data = decryptBytes(value.data, objNum, gen, fileKey, methods.stream);
		return new PdfStream(dict instanceof Map ? dict : value.dict, data);
	}
	if (Array.isArray(value)) return value.map((v) => decryptValue(v, objNum, gen, fileKey, methods));
	if (value instanceof Map) {
		const out = /* @__PURE__ */ new Map();
		for (const [k, v] of value) out.set(k, decryptValue(v, objNum, gen, fileKey, methods));
		return out;
	}
	return value;
}
function numOf$1(v) {
	return typeof v === "number" ? v : 0;
}
function strBytes(v) {
	if (v instanceof PdfHexString) return v.bytes;
	if (typeof v === "string") return strToBytes(v);
	return EMPTY;
}
function strToBytes(s) {
	const out = new Uint8Array(s.length);
	for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 255;
	return out;
}
function latin1$1(b) {
	let s = "";
	for (const x of b) s += String.fromCharCode(x);
	return s;
}
function p32le(p) {
	const u = p >>> 0;
	return Uint8Array.from([
		u & 255,
		u >> 8 & 255,
		u >> 16 & 255,
		u >> 24 & 255
	]);
}
function concat(...parts) {
	let total = 0;
	for (const p of parts) total += p.length;
	const out = new Uint8Array(total);
	let off = 0;
	for (const p of parts) {
		out.set(p, off);
		off += p.length;
	}
	return out;
}
function equal(a, b) {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
	return true;
}
//#endregion
//#region ../document-kit/src/ream/pdf-reader/lexer.ts
function isWhitespace(b) {
	return b === 0 || b === 9 || b === 10 || b === 12 || b === 13 || b === 32;
}
function isDelimiter(b) {
	return b === 40 || b === 41 || b === 60 || b === 62 || b === 91 || b === 93 || b === 123 || b === 125 || b === 47 || b === 37;
}
function isRegular(b) {
	return !isWhitespace(b) && !isDelimiter(b);
}
function hexVal$1(b) {
	if (b >= 48 && b <= 57) return b - 48;
	if (b >= 65 && b <= 70) return b - 65 + 10;
	if (b >= 97 && b <= 102) return b - 97 + 10;
	return -1;
}
/**
* COS lexer (ISO 32000-1 §7.2/§7.3): scans a PDF byte buffer into a stream of
* {@link Token}s. The parser drives it with look-ahead to recover the object
* grammar. `pos` is the public cursor; callers (and the parser's rewind logic)
* read and assign it directly.
*/
var Lexer = class {
	buf;
	pos;
	/**
	* @param buf The PDF byte buffer to tokenize.
	* @param pos The starting byte offset (defaults to the start of the buffer).
	*/
	constructor(buf, pos = 0) {
		this.buf = buf;
		this.pos = pos;
	}
	/** The length of the underlying byte buffer. */
	get length() {
		return this.buf.length;
	}
	/** The bytes between two offsets, as a view onto the buffer. */
	slice(from, to) {
		return this.buf.subarray(Math.max(0, from), Math.min(this.buf.length, Math.max(from, to)));
	}
	/** The byte at index `i`, or −1 when out of range. */
	byteAt(i) {
		return i >= 0 && i < this.buf.length ? this.buf[i] : -1;
	}
	/** §7.2.3 — skip whitespace and `%`-to-end-of-line comments. */
	skipWhitespace() {
		const buf = this.buf;
		while (this.pos < buf.length) {
			const b = buf[this.pos];
			if (isWhitespace(b)) this.pos++;
			else if (b === 37) {
				this.pos++;
				while (this.pos < buf.length && buf[this.pos] !== 10 && buf[this.pos] !== 13) this.pos++;
			} else break;
		}
	}
	/** Read and consume the next {@link Token} from the current position. */
	nextToken() {
		this.skipWhitespace();
		const buf = this.buf;
		if (this.pos >= buf.length) return { kind: "eof" };
		const b = buf[this.pos];
		switch (b) {
			case 91:
				this.pos++;
				return { kind: "arrayOpen" };
			case 93:
				this.pos++;
				return { kind: "arrayClose" };
			case 60:
				if (buf[this.pos + 1] === 60) {
					this.pos += 2;
					return { kind: "dictOpen" };
				}
				return this.readHexString();
			case 62:
				if (buf[this.pos + 1] === 62) {
					this.pos += 2;
					return { kind: "dictClose" };
				}
				this.pos++;
				return this.nextToken();
			case 40: return this.readLiteralString();
			case 47: return this.readName();
			case 123:
			case 125:
				this.pos++;
				return {
					kind: "keyword",
					value: String.fromCharCode(b)
				};
		}
		if (b === 43 || b === 45 || b === 46 || b >= 48 && b <= 57) return this.readNumber();
		if (isRegular(b)) return this.readKeyword();
		this.pos++;
		return this.nextToken();
	}
	/** Read a numeric token (optional sign, digits and a decimal point). */
	readNumber() {
		const buf = this.buf;
		const start = this.pos;
		if (buf[this.pos] === 43 || buf[this.pos] === 45) this.pos++;
		while (this.pos < buf.length) {
			const b = buf[this.pos];
			if (b >= 48 && b <= 57 || b === 46) this.pos++;
			else break;
		}
		const text = latin1(buf.subarray(start, this.pos));
		const value = Number(text);
		return {
			kind: "num",
			value: Number.isFinite(value) ? value : 0
		};
	}
	/** Read a `/Name` token, decoding `#XX` hex escapes (§7.3.5). */
	readName() {
		const buf = this.buf;
		this.pos++;
		const out = [];
		while (this.pos < buf.length) {
			const b = buf[this.pos];
			if (!isRegular(b)) break;
			if (b === 35 && this.pos + 2 < buf.length) {
				const hi = hexVal$1(buf[this.pos + 1]);
				const lo = hexVal$1(buf[this.pos + 2]);
				if (hi >= 0 && lo >= 0) {
					out.push(hi * 16 + lo);
					this.pos += 3;
					continue;
				}
			}
			out.push(b);
			this.pos++;
		}
		return {
			kind: "name",
			value: latin1(Uint8Array.from(out))
		};
	}
	/** Read a bare keyword token: a run of regular bytes (`obj`, `R`, `true`, …). */
	readKeyword() {
		const buf = this.buf;
		const start = this.pos;
		while (this.pos < buf.length && isRegular(buf[this.pos])) this.pos++;
		return {
			kind: "keyword",
			value: latin1(buf.subarray(start, this.pos))
		};
	}
	/** Read a `<…>` hex string (§7.3.4.3); an odd trailing digit takes a low nibble of 0. */
	readHexString() {
		const buf = this.buf;
		this.pos++;
		const out = [];
		let hi = -1;
		while (this.pos < buf.length) {
			const b = buf[this.pos];
			this.pos++;
			if (b === 62) break;
			const v = hexVal$1(b);
			if (v < 0) continue;
			if (hi < 0) hi = v;
			else {
				out.push(hi * 16 + v);
				hi = -1;
			}
		}
		if (hi >= 0) out.push(hi * 16);
		return {
			kind: "hexstr",
			bytes: Uint8Array.from(out)
		};
	}
	/**
	* Read a `(…)` literal string (§7.3.4.2): handles nested parentheses, backslash
	* escapes and octal codes. The bytes are decoded latin1.
	*/
	readLiteralString() {
		const buf = this.buf;
		this.pos++;
		const out = [];
		let depth = 1;
		while (this.pos < buf.length) {
			const b = buf[this.pos];
			this.pos++;
			if (b === 92) {
				if (this.pos >= buf.length) break;
				const e = buf[this.pos];
				this.pos++;
				switch (e) {
					case 110:
						out.push(10);
						break;
					case 114:
						out.push(13);
						break;
					case 116:
						out.push(9);
						break;
					case 98:
						out.push(8);
						break;
					case 102:
						out.push(12);
						break;
					case 10: break;
					case 13:
						if (buf[this.pos] === 10) this.pos++;
						break;
					default: if (e >= 48 && e <= 55) {
						let oct = e - 48;
						for (let k = 0; k < 2 && this.pos < buf.length; k++) {
							const d = buf[this.pos];
							if (d < 48 || d > 55) break;
							oct = oct * 8 + (d - 48);
							this.pos++;
						}
						out.push(oct & 255);
					} else out.push(e);
				}
				continue;
			}
			if (b === 40) {
				depth++;
				out.push(b);
				continue;
			}
			if (b === 41) {
				depth--;
				if (depth === 0) break;
				out.push(b);
				continue;
			}
			out.push(b);
		}
		return {
			kind: "str",
			value: latin1(Uint8Array.from(out))
		};
	}
	/**
	* First index of an ASCII `needle` at or after `from` (−1 if none). Used to find
	* `endstream` when a stream's `/Length` is missing or an unresolved reference.
	*/
	indexOfAscii(needle, from) {
		const buf = this.buf;
		const n = needle.length;
		outer: for (let i = from; i <= buf.length - n; i++) {
			for (let j = 0; j < n; j++) if (buf[i + j] !== needle.charCodeAt(j)) continue outer;
			return i;
		}
		return -1;
	}
	/**
	* Where `word` next stands as a keyword of its own — whitespace (or the
	* start) before it, whitespace, a delimiter or the end after it — rather
	* than as two bytes inside something else.
	*
	* @param word The keyword.
	* @param from Where to start looking.
	* @returns Its offset, or −1 where it does not stand anywhere after `from`.
	*/
	indexOfKeyword(word, from) {
		for (let at = this.indexOfAscii(word, from); at >= 0; at = this.indexOfAscii(word, at + 1)) {
			const before = this.byteAt(at - 1);
			const after = this.byteAt(at + word.length);
			if ((at === from || before < 0 || isWhitespace(before)) && (after < 0 || isWhitespace(after) || isDelimiter(after))) return at;
		}
		return -1;
	}
	/**
	* §7.3.8.1 — read a stream's raw bytes. `pos` must sit right after the `stream`
	* keyword. The keyword is followed by CRLF (or a lone LF); the data then runs
	* for `length` bytes, or — when the length is unknown — up to `endstream`.
	* Leaves `pos` at the `endstream` keyword.
	*/
	readStreamBody(length) {
		const buf = this.buf;
		if (buf[this.pos] === 13 && buf[this.pos + 1] === 10) this.pos += 2;
		else if (buf[this.pos] === 10 || buf[this.pos] === 13) this.pos += 1;
		const start = this.pos;
		if (length !== void 0 && length >= 0 && start + length <= buf.length) {
			this.pos = start + length;
			return buf.subarray(start, start + length);
		}
		const es = this.indexOfAscii("endstream", start);
		const end = es < 0 ? buf.length : es;
		let dataEnd = end;
		if (dataEnd > start && buf[dataEnd - 1] === 10) {
			dataEnd--;
			if (dataEnd > start && buf[dataEnd - 1] === 13) dataEnd--;
		} else if (dataEnd > start && buf[dataEnd - 1] === 13) dataEnd--;
		this.pos = end;
		return buf.subarray(start, dataEnd);
	}
};
/**
* Bytes → a Latin-1 (ISO-8859-1) string: each byte becomes the code point of the
* same value, so the string round-trips back to the exact bytes. PDF text in
* strings is decoded to Unicode later (via the font's `/ToUnicode`); at the COS
* layer a string is just bytes.
*/
function latin1(bytes) {
	let s = "";
	for (const b of bytes) s += String.fromCharCode(b);
	return s;
}
//#endregion
//#region ../document-kit/src/ream/pdf-reader/parser.ts
/** Parse one object value at the lexer's current position. */
function parseObject(lexer, resolveLength) {
	return parseValue(lexer, lexer.nextToken(), resolveLength);
}
/**
* Parse an `N G obj … endobj` definition (the lexer must sit at the leading
* integer).
*
* @returns The {@link IndirectObject} (id, generation and contained value), or
*          `undefined` when the `N G obj` header does not parse.
*/
function parseIndirectObject(lexer, resolveLength) {
	const idTok = lexer.nextToken();
	if (idTok.kind !== "num") return void 0;
	const genTok = lexer.nextToken();
	if (genTok.kind !== "num") return void 0;
	const objTok = lexer.nextToken();
	if (objTok.kind !== "keyword" || objTok.value !== "obj") return void 0;
	const value = parseObject(lexer, resolveLength);
	const save = lexer.pos;
	const end = lexer.nextToken();
	if (!(end.kind === "keyword" && end.value === "endobj")) lexer.pos = save;
	return {
		id: idTok.value,
		generation: genTok.value,
		value
	};
}
function parseValue(lexer, tok, resolveLength) {
	switch (tok.kind) {
		case "num": return parseNumberOrRef(lexer, tok.value);
		case "name": return new PdfName(tok.value);
		case "str": return tok.value;
		case "hexstr": return new PdfHexString(tok.bytes);
		case "arrayOpen": return parseArray(lexer, resolveLength);
		case "dictOpen": return parseDictOrStream(lexer, resolveLength);
		case "keyword":
			if (tok.value === "true") return true;
			if (tok.value === "false") return false;
			return PDF_NULL;
		default: return PDF_NULL;
	}
}
function parseNumberOrRef(lexer, first) {
	if (!Number.isInteger(first) || first < 0) return first;
	const save = lexer.pos;
	const gen = lexer.nextToken();
	if (gen.kind === "num" && Number.isInteger(gen.value)) {
		const r = lexer.nextToken();
		if (r.kind === "keyword" && r.value === "R") return new PdfRef(first, gen.value);
	}
	lexer.pos = save;
	return first;
}
function parseArray(lexer, resolveLength) {
	const out = [];
	for (;;) {
		const tok = lexer.nextToken();
		if (tok.kind === "arrayClose" || tok.kind === "eof") break;
		out.push(parseValue(lexer, tok, resolveLength));
	}
	return out;
}
function parseDictOrStream(lexer, resolveLength) {
	const map = /* @__PURE__ */ new Map();
	for (;;) {
		const keyTok = lexer.nextToken();
		if (keyTok.kind === "dictClose" || keyTok.kind === "eof") break;
		if (keyTok.kind !== "name") {
			if (keyTok.kind === "arrayOpen" || keyTok.kind === "dictOpen") parseValue(lexer, keyTok, resolveLength);
			continue;
		}
		const value = parseObject(lexer, resolveLength);
		map.set(keyTok.value, value);
	}
	const save = lexer.pos;
	const next = lexer.nextToken();
	if (next.kind === "keyword" && next.value === "stream") {
		const lengthVal = map.get("Length");
		let length;
		if (typeof lengthVal === "number") length = lengthVal;
		else if (lengthVal instanceof PdfRef && resolveLength) length = resolveLength(lengthVal);
		const data = lexer.readStreamBody(length);
		const endTok = lexer.nextToken();
		if (!(endTok.kind === "keyword" && endTok.value === "endstream")) {}
		return new PdfStream(map, data);
	}
	lexer.pos = save;
	return map;
}
//#endregion
//#region ../document-kit/src/ream/pdf-reader/predictor.ts
/**
* Reverse a stream's `/Predictor` (ISO 32000-1 §7.4.4.4) after FlateDecode. Undoes
* a PNG predictor (`/Predictor` ≥ 10, each row prefixed with a filter-type byte:
* None/Sub/Up/Average/Paeth) or TIFF horizontal differencing (`/Predictor` 2,
* 8-bit components only). Shared by image XObjects (image-decode.ts) and
* cross-reference / object streams (document.ts). A `/Predictor` < 2, or
* unsupported parameters, returns the data unchanged.
*/
function reversePredictor(data, p) {
	if (p.predictor < 2) return data;
	const bpp = Math.max(1, Math.ceil(p.colors * p.bitsPerComponent / 8));
	const rowBytes = Math.ceil(p.colors * p.bitsPerComponent * p.columns / 8);
	if (rowBytes <= 0) return data;
	if (p.predictor === 2) {
		if (p.bitsPerComponent !== 8) return data;
		const rows = Math.floor(data.length / rowBytes);
		const out = data.slice(0, rows * rowBytes);
		for (let r = 0; r < rows; r++) {
			const off = r * rowBytes;
			for (let i = bpp; i < rowBytes; i++) out[off + i] = out[off + i] + out[off + i - bpp] & 255;
		}
		return out;
	}
	const stride = rowBytes + 1;
	const rows = Math.floor(data.length / stride);
	const out = new Uint8Array(rows * rowBytes);
	let prev = new Uint8Array(rowBytes);
	for (let r = 0; r < rows; r++) {
		const ft = data[r * stride];
		const src = r * stride + 1;
		const dst = r * rowBytes;
		for (let i = 0; i < rowBytes; i++) {
			const x = data[src + i];
			const a = i >= bpp ? out[dst + i - bpp] : 0;
			const b = prev[i];
			const c = i >= bpp ? prev[i - bpp] : 0;
			let v;
			switch (ft) {
				case 1:
					v = x + a;
					break;
				case 2:
					v = x + b;
					break;
				case 3:
					v = x + (a + b >> 1);
					break;
				case 4:
					v = x + paeth(a, b, c);
					break;
				default: v = x;
			}
			out[dst + i] = v & 255;
		}
		prev = out.subarray(dst, dst + rowBytes);
	}
	return out;
}
function paeth(a, b, c) {
	const p = a + b - c;
	const pa = Math.abs(p - a);
	const pb = Math.abs(p - b);
	const pc = Math.abs(p - c);
	if (pa <= pb && pa <= pc) return a;
	return pb <= pc ? b : c;
}
//#endregion
//#region ../document-kit/src/ream/pdf-reader/stream-filters.ts
/** §7.4.5 — a byte, then that many literal bytes, or a run of one repeated. */
function runLengthDecode(data) {
	const out = [];
	let i = 0;
	while (i < data.length) {
		const len = data[i++];
		if (len === 128) break;
		if (len < 128) for (let j = 0; j <= len && i < data.length; j++) out.push(data[i++]);
		else {
			const b = data[i++] ?? 0;
			for (let j = 0; j < 257 - len; j++) out.push(b);
		}
	}
	return Uint8Array.from(out);
}
/** §7.4.3 — four bytes as five base-85 digits, `z` for four zeroes, `~>` ends. */
function ascii85Decode(data) {
	const out = [];
	let tuple = 0;
	let count = 0;
	for (const c of data) {
		if (c === 126) break;
		if (c <= 32) continue;
		if (c === 122 && count === 0) {
			out.push(0, 0, 0, 0);
			continue;
		}
		if (c < 33 || c > 117) continue;
		tuple = tuple * 85 + (c - 33);
		if (++count === 5) {
			out.push(tuple >>> 24 & 255, tuple >>> 16 & 255, tuple >>> 8 & 255, tuple & 255);
			tuple = 0;
			count = 0;
		}
	}
	if (count > 0) {
		for (let i = count; i < 5; i++) tuple = tuple * 85 + 84;
		for (let i = 0; i < count - 1; i++) out.push(tuple >>> 24 - i * 8 & 255);
	}
	return Uint8Array.from(out);
}
/** §7.4.2 — one byte as two hex digits, `>` ends, an odd last digit is halved. */
function asciiHexDecode(data) {
	const out = [];
	let hi = -1;
	for (const c of data) {
		if (c === 62) break;
		const v = hexVal(c);
		if (v < 0) continue;
		if (hi < 0) hi = v;
		else {
			out.push(hi << 4 | v);
			hi = -1;
		}
	}
	if (hi >= 0) out.push(hi << 4);
	return Uint8Array.from(out);
}
function hexVal(b) {
	if (b >= 48 && b <= 57) return b - 48;
	if (b >= 65 && b <= 70) return b - 65 + 10;
	if (b >= 97 && b <= 102) return b - 97 + 10;
	return -1;
}
//#endregion
//#region ../document-kit/src/ream/core/lzw.ts
/**
* Decode an MSB-first LZW stream (TIFF 6.0 §13 / ISO 32000-1 §7.4.4.2). The
* KwKwK case (a code not yet in the table) repeats the previous string plus its
* own first byte. Truncated input ends the stream where it stops rather than
* throwing: a partly-decoded strip still prints.
*/
function lzwDecodeMsb(data, options) {
	const earlyChange = options.earlyChange ?? 1;
	let out = /* @__PURE__ */ new Uint8Array(4096);
	let outLen = 0;
	const emit = (e) => {
		if (outLen + e.length > options.limit) return false;
		if (outLen + e.length > out.length) {
			let cap = out.length * 2;
			while (cap < outLen + e.length) cap *= 2;
			const grown = new Uint8Array(cap);
			grown.set(out.subarray(0, outLen));
			out = grown;
		}
		out.set(e, outLen);
		outLen += e.length;
		return true;
	};
	let bitBuffer = 0;
	let bitCount = 0;
	let pos = 0;
	let codeLength = 9;
	const readCode = () => {
		while (bitCount < codeLength) {
			if (pos >= data.length) return -1;
			bitBuffer = (bitBuffer << 8 | data[pos++]) >>> 0;
			bitCount += 8;
		}
		bitCount -= codeLength;
		return bitBuffer >>> bitCount & (1 << codeLength) - 1;
	};
	const dict = new Array(4096);
	let nextCode = 258;
	let prev = -1;
	const reset = () => {
		for (let i = 0; i < 256; i++) dict[i] = Uint8Array.of(i);
		nextCode = 258;
		codeLength = 9;
		prev = -1;
	};
	reset();
	for (;;) {
		const code = readCode();
		if (code < 0 || code === 257) break;
		if (code === 256) {
			reset();
			continue;
		}
		if (prev < 0) {
			const first = dict[code];
			if (!first || !emit(first)) break;
			prev = code;
			continue;
		}
		const prevEntry = dict[prev];
		let entry = code < nextCode ? dict[code] : void 0;
		if (!entry) {
			entry = new Uint8Array(prevEntry.length + 1);
			entry.set(prevEntry);
			entry[prevEntry.length] = prevEntry[0];
		}
		if (!emit(entry)) break;
		if (nextCode < 4096) {
			const added = new Uint8Array(prevEntry.length + 1);
			added.set(prevEntry);
			added[prevEntry.length] = entry[0];
			dict[nextCode++] = added;
			if (nextCode + earlyChange === 512) codeLength = 10;
			else if (nextCode + earlyChange === 1024) codeLength = 11;
			else if (nextCode + earlyChange === 2048) codeLength = 12;
		}
		prev = code;
	}
	return out.subarray(0, outLen);
}
//#endregion
//#region ../document-kit/src/ream/pdf-reader/document.ts
var DEFAULT_MEDIA_BOX = [
	0,
	0,
	612,
	792
];
var MAX_PAGES = 5e4;
var MAX_OBJSTM_N = 2e5;
/**
* The document layer (E-PDF EP1/EP7): wraps a whole PDF byte buffer and exposes
* its objects — the cross-reference table (classic `xref` + `trailer` and
* cross-reference streams), cached indirect-reference resolution (including
* objects packed inside object streams), the page tree (walked with attribute
* inheritance), and stream decoding (FlateDecode + predictors). A brute-force
* object scan recovers files whose xref is broken. Construct via {@link PdfFile.parse}.
*/
var PdfFile = class PdfFile {
	buf;
	xref;
	trailer;
	filters;
	cache = /* @__PURE__ */ new Map();
	objStmCache = /* @__PURE__ */ new Map();
	decryptor;
	refused;
	encryptObjNum = -1;
	scanned;
	constructor(buf, xref, trailer, filters = {}) {
		this.buf = buf;
		this.xref = xref;
		this.trailer = trailer;
		this.filters = filters;
	}
	/**
	* Parse a whole PDF byte buffer: read the cross-reference chain (or brute-force
	* recover a broken one) and initialize decryption from `/Encrypt` (§7.6).
	*
	* @param bytes    The complete PDF file bytes.
	* @param password The user password for an encrypted source (EP14); the empty
	*                 string opens permissions-only encryption.
	* @param filters  Decoders for `/Filter` names this reader does not implement.
	* @returns A ready-to-query {@link PdfFile}.
	*/
	static parse(bytes, password = "", filters = {}) {
		const unknownFilters = /* @__PURE__ */ new Set();
		let xref = /* @__PURE__ */ new Map();
		let trailer = /* @__PURE__ */ new Map();
		try {
			const start = findStartXref(bytes);
			if (start >= 0) {
				const built = readXrefChain(bytes, start, unknownFilters, filters);
				xref = built.xref;
				trailer = built.trailer;
			}
		} catch {}
		if (xref.size === 0 || !(trailer.get("Root") instanceof PdfRef)) {
			const scanned = bruteForceScan(bytes, unknownFilters, filters);
			for (const [id, entry] of scanned.xref) if (!xref.has(id)) xref.set(id, entry);
			if (!(trailer.get("Root") instanceof PdfRef) && scanned.root) {
				trailer = new Map([...scanned.trailer, ...trailer]);
				trailer.set("Root", scanned.root);
			}
		}
		const file = new PdfFile(bytes, xref, trailer, filters);
		for (const name of unknownFilters) file.unknownFilters.add(name);
		file.initEncryption(password);
		return file;
	}
	/**
	* Build the decryptor from `/Encrypt` (§7.6). Runs before any other object is
	* resolved, so the `/Encrypt` dictionary itself is read in the clear; its object
	* is then never decrypted.
	*/
	initEncryption(password) {
		const encVal = this.trailer.get("Encrypt");
		if (encVal === void 0) return;
		if (encVal instanceof PdfRef) this.encryptObjNum = encVal.id;
		const enc = this.resolve(encVal);
		if (!(enc instanceof Map)) return;
		const id = this.trailer.get("ID");
		const built = buildDecryptor(enc, Array.isArray(id) ? id : void 0, password);
		if ("decryptor" in built) this.decryptor = built.decryptor;
		else this.refused = built.refused;
	}
	/** Resolve a stream's `/Length` when it is an indirect reference. */
	lengthResolver = (r) => {
		const n = this.resolve(r);
		return typeof n === "number" ? n : void 0;
	};
	/**
	* Dereference one level: a `PdfRef` becomes the object it points at (parsed and
	* cached); any other value is returned unchanged. Decrypts each resolved
	* string/stream (§7.6) except the `/Encrypt` dictionary itself, and guards
	* against self-referential cycles.
	*/
	resolve(value) {
		if (!(value instanceof PdfRef)) return value;
		const cached = this.cache.get(value.id);
		if (cached !== void 0) return cached;
		const entry = this.xref.get(value.id);
		if (entry === void 0) return PDF_NULL;
		this.cache.set(value.id, PDF_NULL);
		let result = PDF_NULL;
		if (entry.kind === "uncompressed") {
			if (entry.offset >= 0 && entry.offset < this.buf.length) {
				const obj = this.objectAt(value.id, entry.offset);
				result = obj ? obj.value : PDF_NULL;
				if (this.decryptor && value.id !== this.encryptObjNum) result = this.decryptor.decrypt(result, value.id, obj?.generation ?? 0);
			}
		} else result = this.objectFromStream(entry.streamObj).get(value.id) ?? PDF_NULL;
		this.cache.set(value.id, result);
		return result;
	}
	/**
	* document-kit: the object an uncompressed entry points at. An entry that points at something else (a table whose
	* offsets are out by a few bytes) is looked up in a scan of the file, made once and only when it is needed; the
	* object the entry does point at stands when the scan finds no other.
	*/
	objectAt(id, offset) {
		const obj = parseIndirectObject(new Lexer(this.buf, offset), this.lengthResolver);
		if (obj?.id === id) return obj;
		this.scanned ??= bruteForceScan(this.buf, this.unknownFilters, this.filters).xref;
		const found = this.scanned.get(id);
		if (found?.kind !== "uncompressed" || found.offset === offset) return obj;
		return parseIndirectObject(new Lexer(this.buf, found.offset), this.lengthResolver) ?? obj;
	}
	/** Decode (once) the members of an object stream (§7.5.7) and return objNum → value. */
	objectFromStream(streamObj) {
		const cached = this.objStmCache.get(streamObj);
		if (cached) return cached;
		const out = /* @__PURE__ */ new Map();
		this.objStmCache.set(streamObj, out);
		const entry = this.xref.get(streamObj);
		if (!entry || entry.kind !== "uncompressed") return out;
		const obj = this.objectAt(streamObj, entry.offset);
		if (!obj || !(obj.value instanceof PdfStream)) return out;
		let stream = obj.value;
		if (this.decryptor) {
			const dec = this.decryptor.decrypt(stream, streamObj, obj.generation);
			if (dec instanceof PdfStream) stream = dec;
		}
		const data = inflateStream(stream, this.unknownFilters, this.filters);
		const first = numOf(this.resolve(stream.dict.get("First") ?? PDF_NULL));
		for (const member of objStmHeader(data, numOf(this.resolve(stream.dict.get("N") ?? PDF_NULL)))) out.set(member.id, parseObject(new Lexer(data, first + member.off), this.lengthResolver));
		return out;
	}
	/** Resolve `dict[key]` in one step (look up then dereference). */
	get(dict, key) {
		return this.resolve(dict.get(key) ?? PDF_NULL);
	}
	/** The document catalog (`/Root`), or an empty dict when it cannot be resolved. */
	get catalog() {
		const root = this.resolve(this.trailer.get("Root") ?? PDF_NULL);
		return root instanceof Map ? root : /* @__PURE__ */ new Map();
	}
	/**
	* The document is encrypted but no decryptor could be built (an unsupported
	* handler, or a refused password) — its content is unreadable.
	*/
	get encryptionUnsupported() {
		return this.trailer.get("Encrypt") !== void 0 && this.decryptor === void 0;
	}
	/**
	* §7.6.3.4 — the document is encrypted and the password it was opened with is
	* neither its user's nor its owner's, by the verifiers the file itself stores.
	*/
	get passwordRefused() {
		return this.refused === "password";
	}
	/** The leaf pages, in document order, each with its inherited `/MediaBox` and `/Resources`. */
	pages() {
		const out = [];
		const root = this.get(this.catalog, "Pages");
		if (root instanceof Map) this.walkPageTree(root, {}, out, /* @__PURE__ */ new Set());
		return out;
	}
	/**
	* Recurse the `/Pages` tree, accumulating leaf pages into `out` with inherited
	* `/MediaBox` and `/Resources`. Bounded by `MAX_PAGES` and a `seen` set (cycle
	* guard).
	*/
	walkPageTree(node, inherited, out, seen) {
		if (out.length >= MAX_PAGES || seen.has(node)) return;
		seen.add(node);
		const mediaBox = readRectangle(this.get(node, "MediaBox")) ?? inherited.mediaBox;
		const cropBox = readRectangle(this.get(node, "CropBox")) ?? inherited.cropBox;
		const resourcesVal = this.get(node, "Resources");
		const resources = resourcesVal instanceof Map ? resourcesVal : inherited.resources;
		const rotate = readRotate(this.get(node, "Rotate")) ?? inherited.rotate;
		const type = node.get("Type");
		const kids = this.get(node, "Kids");
		if (type instanceof PdfName && type.value === "Pages" && Array.isArray(kids)) {
			for (const kid of kids) {
				const kidNode = this.resolve(kid);
				if (kidNode instanceof Map) this.walkPageTree(kidNode, {
					mediaBox,
					cropBox,
					resources,
					rotate
				}, out, seen);
				if (out.length >= MAX_PAGES) break;
			}
			return;
		}
		const media = mediaBox !== void 0 && hasArea(mediaBox) ? mediaBox : DEFAULT_MEDIA_BOX;
		out.push({
			dict: node,
			mediaBox: media,
			cropBox: shownBox(media, cropBox),
			rotate: rotate ?? 0,
			resources
		});
	}
	/**
	* A page's concatenated, decoded content stream bytes (`/Contents` may be a
	* single stream or an array of streams joined with a separator, per §7.8.2).
	*/
	pageContent(page) {
		const contents = this.get(page.dict, "Contents");
		const streams = [];
		if (contents instanceof PdfStream) streams.push(contents);
		else if (Array.isArray(contents)) for (const c of contents) {
			const s = this.resolve(c);
			if (s instanceof PdfStream) streams.push(s);
		}
		return concatWithSpaces(streams.map((s) => this.streamData(s)));
	}
	/**
	* Decode a stream's bytes, applying its `/Filter` chain (FlateDecode + any
	* `/Predictor` supported; unknown filters pass through undecoded).
	*/
	streamData(stream) {
		let data = stream.data;
		const filter = this.resolve(stream.dict.get("Filter") ?? PDF_NULL);
		const filters = Array.isArray(filter) ? filter : [filter];
		let flate = false;
		for (const f of filters) {
			if (!(f instanceof PdfName)) continue;
			if (f.value === "FlateDecode" || f.value === "Fl") try {
				data = unzlibSync(data);
				flate = true;
			} catch {}
			else if (GENERAL_FILTERS[f.value]) {
				data = GENERAL_FILTERS[f.value](data);
				flate = true;
			} else if (f.value === "LZWDecode" || f.value === "LZW") {
				const parms = this.resolve(stream.dict.get("DecodeParms") ?? PDF_NULL);
				const p = Array.isArray(parms) ? this.resolve(parms[0] ?? PDF_NULL) : parms;
				const early = p instanceof Map ? this.resolve(p.get("EarlyChange") ?? PDF_NULL) : void 0;
				data = lzwDecodeMsb(data, {
					earlyChange: early === 0 ? 0 : 1,
					limit: MAX_LZW_OUT
				});
				flate = true;
			} else if (this.filters[f.value]) {
				const decoded = runFilter(this.filters[f.value], data);
				if (decoded) data = decoded;
				else this.unknownFilters.add(f.value);
			} else if (!PASSTHROUGH_FILTERS.has(f.value)) this.unknownFilters.add(f.value);
		}
		return flate ? applyStreamPredictor(this, stream.dict, data) : data;
	}
	/** Filter names met in this file that nothing here can undo. */
	unknownFilters = /* @__PURE__ */ new Set();
};
/** Run a supplied filter, treating a throw as a filter that cannot decode. */
function runFilter(filter, data) {
	if (!filter) return void 0;
	try {
		const out = filter(data);
		return out.length > 0 ? out : void 0;
	} catch {
		return;
	}
}
/** A decompressed LZW stream larger than this is a bomb, not a document. */
var MAX_LZW_OUT = 1 << 28;
/** §7.4.2–7.4.5 — the filters that are transport, whatever the stream holds. */
var GENERAL_FILTERS = {
	ASCIIHexDecode: asciiHexDecode,
	AHx: asciiHexDecode,
	ASCII85Decode: ascii85Decode,
	A85: ascii85Decode,
	RunLengthDecode: runLengthDecode,
	RL: runLengthDecode
};
var PASSTHROUGH_FILTERS = /* @__PURE__ */ new Set([
	"DCTDecode",
	"DCT",
	"JPXDecode",
	"JBIG2Decode",
	"CCITTFaxDecode",
	"CCF",
	"Crypt"
]);
function findStartXref(buf) {
	const tail = lastIndexOfAscii(buf, "startxref");
	if (tail < 0) return -1;
	const tok = new Lexer(buf, tail + 9).nextToken();
	return tok.kind === "num" ? tok.value : -1;
}
function readXrefChain(buf, offset, unknown, filters = {}) {
	const xref = /* @__PURE__ */ new Map();
	let trailer = /* @__PURE__ */ new Map();
	const visited = /* @__PURE__ */ new Set();
	const queue = [offset];
	while (queue.length > 0) {
		const at = queue.shift();
		if (at < 0 || at >= buf.length || visited.has(at)) continue;
		visited.add(at);
		const section = readXrefAt(buf, at, unknown, filters);
		if (!section) continue;
		for (const [id, entry] of section.xref) if (!xref.has(id)) xref.set(id, entry);
		if (trailer.size === 0) trailer = section.trailer;
		const xrefStm = section.trailer.get("XRefStm");
		if (typeof xrefStm === "number") queue.push(xrefStm);
		const prev = section.trailer.get("Prev");
		if (typeof prev === "number") queue.push(prev);
	}
	return {
		xref,
		trailer
	};
}
function readXrefAt(buf, offset, unknown, filters = {}) {
	const lexer = new Lexer(buf, offset);
	const head = lexer.nextToken();
	if (head.kind === "keyword" && head.value === "xref") return readClassicXref(lexer);
	const obj = parseIndirectObject(new Lexer(buf, offset));
	if (obj && obj.value instanceof PdfStream) return readXrefStream(obj.value, unknown, filters);
}
function readClassicXref(lexer) {
	const xref = /* @__PURE__ */ new Map();
	for (;;) {
		const tok = lexer.nextToken();
		if (tok.kind === "keyword" && tok.value === "trailer") break;
		if (tok.kind !== "num") return void 0;
		const first = tok.value;
		const countTok = lexer.nextToken();
		if (countTok.kind !== "num") return void 0;
		const count = countTok.value;
		for (let i = 0; i < count; i++) {
			const off = lexer.nextToken();
			const gen = lexer.nextToken();
			const type = lexer.nextToken();
			if (off.kind !== "num" || gen.kind !== "num" || type.kind !== "keyword") return void 0;
			if (type.value === "n" && !xref.has(first + i)) xref.set(first + i, {
				kind: "uncompressed",
				offset: off.value
			});
		}
	}
	const trailerVal = parseObject(lexer);
	return {
		xref,
		trailer: trailerVal instanceof Map ? trailerVal : /* @__PURE__ */ new Map()
	};
}
function readXrefStream(stream, unknown, filters = {}) {
	const dict = stream.dict;
	const wv = dict.get("W");
	if (!Array.isArray(wv) || wv.length < 3) return void 0;
	const w0 = numOf(wv[0]);
	const w1 = numOf(wv[1]);
	const w2 = numOf(wv[2]);
	const rowLen = w0 + w1 + w2;
	if (rowLen <= 0) return void 0;
	const data = inflateStream(stream, unknown, filters);
	const size = numOf(dict.get("Size"));
	const indexV = dict.get("Index");
	const index = Array.isArray(indexV) ? indexV.map(numOf) : [0, size];
	const xref = /* @__PURE__ */ new Map();
	let pos = 0;
	for (let s = 0; s + 1 < index.length; s += 2) {
		const start = index[s];
		const count = index[s + 1];
		for (let i = 0; i < count && pos + rowLen <= data.length; i++) {
			const type = w0 === 0 ? 1 : readBE(data, pos, w0);
			const f2 = readBE(data, pos + w0, w1);
			const f3 = readBE(data, pos + w0 + w1, w2);
			pos += rowLen;
			const id = start + i;
			if (xref.has(id)) continue;
			if (type === 1) xref.set(id, {
				kind: "uncompressed",
				offset: f2
			});
			else if (type === 2) xref.set(id, {
				kind: "compressed",
				streamObj: f2,
				index: f3
			});
		}
	}
	return {
		xref,
		trailer: dict
	};
}
function objStmHeader(data, n) {
	const out = [];
	const lexer = new Lexer(data, 0);
	for (let i = 0; i < Math.min(n, MAX_OBJSTM_N); i++) {
		const idTok = lexer.nextToken();
		const offTok = lexer.nextToken();
		if (idTok.kind !== "num" || offTok.kind !== "num") break;
		out.push({
			id: idTok.value,
			off: offTok.value
		});
	}
	return out;
}
function inflateStream(stream, unknown, filters = {}) {
	let data = stream.data;
	const filter = stream.dict.get("Filter") ?? PDF_NULL;
	const chain = Array.isArray(filter) ? filter : [filter];
	for (const f of chain) {
		if (!(f instanceof PdfName)) continue;
		if (f.value === "FlateDecode" || f.value === "Fl") try {
			data = unzlibSync(data);
		} catch {
			return /* @__PURE__ */ new Uint8Array(0);
		}
		else if (!PASSTHROUGH_FILTERS.has(f.value)) {
			const decoded = runFilter(filters[f.value], data);
			if (decoded) data = decoded;
			else unknown?.add(f.value);
		}
	}
	const parmsVal = stream.dict.get("DecodeParms") ?? stream.dict.get("DP");
	const parms = parmsVal instanceof Map ? parmsVal : Array.isArray(parmsVal) ? parmsVal.find((p) => p instanceof Map) : void 0;
	if (parms) {
		const predictor = numOf(parms.get("Predictor"));
		if (predictor >= 2) data = reversePredictor(data, {
			predictor,
			colors: numOf(parms.get("Colors")) || 1,
			bitsPerComponent: numOf(parms.get("BitsPerComponent")) || 8,
			columns: numOf(parms.get("Columns")) || 1
		});
	}
	return data;
}
function applyStreamPredictor(file, dict, data) {
	const parmsVal = file.get(dict, "DecodeParms");
	const parms = parmsVal instanceof Map ? parmsVal : void 0;
	if (!parms) return data;
	const predictor = numOf(file.get(parms, "Predictor"));
	if (predictor < 2) return data;
	return reversePredictor(data, {
		predictor,
		colors: numOf(file.get(parms, "Colors")) || 1,
		bitsPerComponent: numOf(file.get(parms, "BitsPerComponent")) || 8,
		columns: numOf(file.get(parms, "Columns")) || 1
	});
}
function bruteForceScan(buf, unknown, filters = {}) {
	const xref = /* @__PURE__ */ new Map();
	const objStmObjs = [];
	const xrefStreams = [];
	let trailer = /* @__PURE__ */ new Map();
	let root;
	const lexer = new Lexer(buf);
	let prev2;
	let prev1;
	for (;;) {
		lexer.skipWhitespace();
		const start = lexer.pos;
		const tok = lexer.nextToken();
		if (tok.kind === "eof") break;
		if (tok.kind === "keyword" && tok.value === "trailer") {
			const dict = parseObject(new Lexer(buf, lexer.pos));
			if (dict instanceof Map && dict.get("Root") instanceof PdfRef) trailer = dict;
		}
		if (tok.kind === "keyword" && tok.value === "obj" && prev2 && prev1) {
			xref.set(prev2.value, {
				kind: "uncompressed",
				offset: prev2.start
			});
			const at = new Lexer(buf, prev2.start);
			const value = parseIndirectObject(at)?.value;
			const dict = value instanceof PdfStream ? value.dict : value;
			if (value instanceof PdfStream) lexer.pos = streamEnd(buf, start, at.pos);
			if (dict instanceof Map) {
				const type = dict.get("Type");
				if (type instanceof PdfName && type.value === "Catalog" && root === void 0) root = new PdfRef(prev2.value, prev1.value);
				else if (type instanceof PdfName && type.value === "ObjStm") objStmObjs.push(prev2.value);
				else if (type instanceof PdfName && type.value === "XRef" && value instanceof PdfStream) {
					xrefStreams.push(value);
					if (dict.get("Root") instanceof PdfRef) trailer = dict;
				}
			}
		}
		prev2 = prev1;
		prev1 = tok.kind === "num" ? {
			start,
			value: tok.value
		} : void 0;
	}
	if (trailer.get("Encrypt") !== void 0) {
		for (const stream of xrefStreams.reverse()) for (const [id, entry] of readXrefStream(stream, unknown, filters)?.xref ?? []) if (entry.kind === "compressed" && !xref.has(id)) xref.set(id, entry);
	}
	for (const streamObj of objStmObjs.reverse()) {
		const entry = xref.get(streamObj);
		if (!entry || entry.kind !== "uncompressed") continue;
		const obj = parseIndirectObject(new Lexer(buf, entry.offset));
		if (!obj || !(obj.value instanceof PdfStream)) continue;
		const data = inflateStream(obj.value, unknown, filters);
		const first = numOf(obj.value.dict.get("First") ?? PDF_NULL);
		objStmHeader(data, numOf(obj.value.dict.get("N") ?? PDF_NULL)).forEach((member, index) => {
			if (!xref.has(member.id)) xref.set(member.id, {
				kind: "compressed",
				streamObj,
				index
			});
			if (root === void 0) {
				const v = parseObject(new Lexer(data, first + member.off));
				if (v instanceof Map) {
					const t = v.get("Type");
					if (t instanceof PdfName && t.value === "Catalog") root = new PdfRef(member.id, 0);
				}
			}
		});
	}
	const named = trailer.get("Root");
	if (named instanceof PdfRef && xref.has(named.id)) root = named;
	return {
		xref,
		root,
		trailer
	};
}
function streamEnd(buf, start, parsed) {
	const endsWith = (word) => [...word].every((c, i) => buf[parsed - word.length + i] === c.charCodeAt(0));
	if (parsed > start && (endsWith("endobj") || endsWith("endstream"))) return parsed;
	const end = new Lexer(buf, start).indexOfAscii("endstream", start);
	return end < 0 ? buf.length : end;
}
function readBE(data, offset, width) {
	let v = 0;
	for (let i = 0; i < width; i++) v = v * 256 + (data[offset + i] ?? 0);
	return v;
}
function numOf(v) {
	return typeof v === "number" ? v : 0;
}
function readRectangle(value) {
	if (!Array.isArray(value) || value.length < 4) return void 0;
	const nums = value.slice(0, 4).map((v) => typeof v === "number" ? v : NaN);
	if (nums.some((n) => !Number.isFinite(n))) return void 0;
	return [
		nums[0],
		nums[1],
		nums[2],
		nums[3]
	];
}
/**
* §14.11.1 `/Rotate` — a multiple of 90, and the spec says so, but a file is
* free to write −90 or 450 and readers take both. Anything that is not a
* quarter turn is no turn at all.
*/
function readRotate(value) {
	if (typeof value !== "number" || !Number.isFinite(value)) return void 0;
	if (value % 90 !== 0) return void 0;
	return [
		0,
		90,
		180,
		270
	][(value / 90 % 4 + 4) % 4];
}
function concatWithSpaces(parts) {
	if (parts.length === 1) return parts[0];
	const total = parts.reduce((n, p) => n + p.length + 1, 0);
	const out = new Uint8Array(Math.max(0, total - 1));
	let at = 0;
	parts.forEach((p, i) => {
		out.set(p, at);
		at += p.length;
		if (i < parts.length - 1) out[at++] = 10;
	});
	return out;
}
function lastIndexOfAscii(buf, needle) {
	const n = needle.length;
	outer: for (let i = buf.length - n; i >= 0; i--) {
		for (let j = 0; j < n; j++) if (buf[i + j] !== needle.charCodeAt(j)) continue outer;
		return i;
	}
	return -1;
}
/**
* §14.11.2 — the box a viewer SHOWS: the crop box where there is one, clipped
* to the media box, and the media box where there is not.
*
* A crop box that states nothing usable — zero-sized, or outside the sheet
* altogether — is a crop box no viewer honours, and the media box stands.
* bug1844576.pdf is 612×792 of paper cropped to 181×53.75, and read as its
* media box the form on it arrived a fifth of the way down a letter page.
*/
/** Whether a rectangle bounds anything: a point or a line is no page. */
function hasArea([x0, y0, x1, y1]) {
	return Math.abs(x1 - x0) > 1 && Math.abs(y1 - y0) > 1;
}
function shownBox(media, crop) {
	if (!crop) return media;
	const [mx0, my0, mx1, my1] = media;
	const [cx0, cy0, cx1, cy1] = crop;
	const x0 = Math.max(Math.min(mx0, mx1), Math.min(cx0, cx1));
	const y0 = Math.max(Math.min(my0, my1), Math.min(cy0, cy1));
	const x1 = Math.min(Math.max(mx0, mx1), Math.max(cx0, cx1));
	const y1 = Math.min(Math.max(my0, my1), Math.max(cy0, cy1));
	return x1 - x0 > 1 && y1 - y0 > 1 ? [
		x0,
		y0,
		x1,
		y1
	] : media;
}
//#endregion
//#region ../document-kit/src/ream/pdf-reader/encodings.ts
/**
* Code → glyph name, from names read in code order. `.` marks a code the
* encoding leaves unused, and the rows are the spec's own — sixteen to a line,
* so a row can be checked against Annex D at a glance.
*/
function table(start, ...rows) {
	const out = /* @__PURE__ */ new Map();
	let code = start;
	for (const row of rows) for (const name of row.split(/\s+/u).filter(Boolean)) {
		if (name !== ".") out.set(code, name);
		code++;
	}
	return out;
}
var ASCII = table(32, "space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash", "zero one two three four five six seven eight nine colon semicolon less equal greater question", "at A B C D E F G H I J K L M N O", "P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore", "grave a b c d e f g h i j k l m n o", "p q r s t u v w x y z braceleft bar braceright asciitilde .");
new Map([
	...ASCII,
	...table(39, "quoteright"),
	...table(96, "quoteleft"),
	...table(160, ". exclamdown cent sterling fraction yen florin section currency quotesingle quotedblleft guillemotleft guilsinglleft guilsinglright fi fl", ". endash dagger daggerdbl periodcentered . paragraph bullet quotesinglbase quotedblbase quotedblright guillemotright ellipsis perthousand . questiondown", ". grave acute circumflex tilde macron breve dotaccent dieresis . ring cedilla . hungarumlaut ogonek caron", "emdash . . . . . . . . . . . . . . .", ". AE . ordfeminine . . . . Lslash Oslash OE ordmasculine . . . .", ". ae . . . dotlessi . . lslash oslash oe germandbls . . . .")
]);
new Map([...ASCII, ...table(128, "Euro . quotesinglbase florin quotedblbase ellipsis dagger daggerdbl circumflex perthousand Scaron guilsinglleft OE . Zcaron .", ". quoteleft quoteright quotedblleft quotedblright bullet endash emdash tilde trademark scaron guilsinglright oe . zcaron Ydieresis")]);
new Map([...ASCII, ...table(128, "Adieresis Aring Ccedilla Eacute Ntilde Odieresis Udieresis aacute agrave acircumflex adieresis atilde aring ccedilla eacute egrave", "ecircumflex edieresis iacute igrave icircumflex idieresis ntilde oacute ograve ocircumflex odieresis otilde uacute ugrave ucircumflex udieresis", "dagger degree cent sterling section bullet paragraph germandbls registered copyright trademark acute dieresis notequal AE Oslash", "infinity plusminus lessequal greaterequal yen mu partialdiff summation product pi integral ordfeminine ordmasculine Omega ae oslash", "questiondown exclamdown logicalnot radical florin approxequal Delta guillemotleft guillemotright ellipsis space Agrave Atilde Otilde OE oe", "endash emdash quotedblleft quotedblright quoteleft quoteright divide lozenge ydieresis Ydieresis fraction currency guilsinglleft guilsinglright fi fl", "daggerdbl periodcentered quotesinglbase quotedblbase perthousand Acircumflex Ecircumflex Aacute Edieresis Egrave Iacute Icircumflex Idieresis Igrave Oacute Ocircumflex", ". Ograve Uacute Ucircumflex Ugrave dotlessi circumflex tilde macron breve dotaccent ring cedilla hungarumlaut ogonek caron")]);
table(160, "space exclamdown cent sterling currency yen brokenbar section dieresis copyright ordfeminine guillemotleft logicalnot hyphen registered macron", "degree plusminus twosuperior threesuperior acute mu paragraph periodcentered cedilla onesuperior ordmasculine guillemotright onequarter onehalf threequarters questiondown", "Agrave Aacute Acircumflex Atilde Adieresis Aring AE Ccedilla Egrave Eacute Ecircumflex Edieresis Igrave Iacute Icircumflex Idieresis", "Eth Ntilde Ograve Oacute Ocircumflex Otilde Odieresis multiply Oslash Ugrave Uacute Ucircumflex Udieresis Yacute Thorn germandbls", "agrave aacute acircumflex atilde adieresis aring ae ccedilla egrave eacute ecircumflex edieresis igrave iacute icircumflex idieresis", "eth ntilde ograve oacute ocircumflex otilde odieresis divide oslash ugrave uacute ucircumflex udieresis yacute thorn ydieresis");
`
.notdef .null nonmarkingreturn space exclam quotedbl numbersign dollar
percent ampersand quotesingle parenleft parenright asterisk plus comma
hyphen period slash zero one two three four
five six seven eight nine colon semicolon less
equal greater question at A B C D
E F G H I J K L
M N O P Q R S T
U V W X Y Z bracketleft backslash
bracketright asciicircum underscore grave a b c d
e f g h i j k l
m n o p q r s t
u v w x y z braceleft bar
braceright asciitilde Adieresis Aring Ccedilla Eacute Ntilde Odieresis
Udieresis aacute agrave acircumflex adieresis atilde aring ccedilla
eacute egrave ecircumflex edieresis iacute igrave icircumflex idieresis
ntilde oacute ograve ocircumflex odieresis otilde uacute ugrave
ucircumflex udieresis dagger degree cent sterling section bullet
paragraph germandbls registered copyright trademark acute dieresis notequal
AE Oslash infinity plusminus lessequal greaterequal yen mu
partialdiff summation product pi integral ordfeminine ordmasculine Omega
ae oslash questiondown exclamdown logicalnot radical florin approxequal
Delta guillemotleft guillemotright ellipsis nonbreakingspace Agrave Atilde Otilde
OE oe endash emdash quotedblleft quotedblright quoteleft quoteright
divide lozenge ydieresis Ydieresis fraction currency guilsinglleft guilsinglright
fi fl daggerdbl periodcentered quotesinglbase quotedblbase perthousand Acircumflex
Ecircumflex Aacute Edieresis Egrave Iacute Icircumflex Idieresis Igrave
Oacute Ocircumflex apple Ograve Uacute Ucircumflex Ugrave dotlessi
circumflex tilde macron breve dotaccent ring cedilla hungarumlaut
ogonek caron Lslash lslash Scaron scaron Zcaron zcaron
brokenbar Eth eth Yacute yacute Thorn thorn minus
multiply onesuperior twosuperior threesuperior onehalf onequarter threequarters franc
Gbreve gbreve Idotaccent Scedilla scedilla Cacute cacute Ccaron
ccaron dcroat
`.split(/\s+/u).filter(Boolean);
var PDF_DOC = new Map([
	...[
		728,
		711,
		710,
		729,
		733,
		731,
		730,
		732
	].map((cp, i) => [24 + i, cp]),
	...[
		8226,
		8224,
		8225,
		8230,
		8212,
		8211,
		402,
		8260,
		8249,
		8250,
		8722,
		8240,
		8222,
		8220,
		8221,
		8216,
		8217,
		8218,
		8482,
		64257,
		64258,
		321,
		338,
		352,
		376,
		381,
		305,
		322,
		339,
		353,
		382
	].map((cp, i) => [128 + i, cp]),
	[160, 8364]
]);
/**
* §7.9.2.2 — the characters of a text string: UTF-16BE behind its byte-order
* mark, UTF-8 behind its own (PDF 2.0), and otherwise PDFDocEncoding, one byte
* to a character.
*
* @param bytes The string's bytes, as written literal or in hex.
* @returns The text it stands for.
*/
function pdfTextString(bytes) {
	if (bytes[0] === 254 && bytes[1] === 255) {
		let out = "";
		for (let i = 2; i + 1 < bytes.length; i += 2) out += String.fromCharCode(bytes[i] << 8 | bytes[i + 1]);
		return out;
	}
	if (bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191) return new TextDecoder("utf-8").decode(bytes.subarray(3));
	let out = "";
	for (const b of bytes) out += String.fromCodePoint(PDF_DOC.get(b) ?? b);
	return out;
}
//#endregion
//#region ../document-kit/src/layout/pdfRead.ts
/** Whether the bytes begin as a PDF does. */
function startsWithPdfHeader(bytes) {
	return new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-");
}
/** A PDF text string (§7.9.2.2) as text, or undefined for anything else. */
function textOf(value) {
	if (value instanceof PdfHexString) return pdfTextString(value.bytes);
	if (typeof value === "string") return pdfTextString(Uint8Array.from(value, (c) => c.charCodeAt(0) & 255));
}
//#endregion
//#region ../document-kit/src/pdf-form/read.ts
/**
* The fields of a fillable PDF (its AcroForm, ISO 32000-1 §12.7), each with its place on the page as it is shown.
*
* It reads the file's objects through the engine's PDF reader and never interprets a page: no content stream, font or
* picture is read, and nothing is drawn. No DOM, no network.
*/
/** Field flags (§12.7.3.1, tables 221, 226, 228) and annotation flags (§12.5.3, table 165), as masks. */
var READ_ONLY = 1;
var REQUIRED = 2;
var MULTILINE = 4096;
var RADIO = 32768;
var PUSH_BUTTON = 65536;
var COMBO = 1 << 17;
var MULTI_SELECT = 1 << 21;
var COMB = 1 << 24;
/**
* Read the fields of a fillable PDF.
*
* @param pdf The PDF's bytes.
* @throws When the bytes are not a PDF; `WrongPasswordError` when the password does not open it.
*/
function readPdfForm(pdf, options = {}) {
	if (!(pdf instanceof Uint8Array) || !startsWithPdfHeader(pdf)) throw new Error("Not a PDF file.");
	const file = PdfFile.parse(pdf, options.password ?? "");
	if (file.passwordRefused) throw new WrongPasswordError();
	if (file.encryptionUnsupported) throw new Error("This PDF is encrypted in a way that cannot be read.");
	const pages = [];
	const fields = [];
	const { listed, order } = listedFields(file);
	const placed = /* @__PURE__ */ new Map();
	file.pages().forEach((page, pageIndex) => {
		const shown = displayOf(page);
		pages.push({
			width: shown.width,
			height: shown.height
		});
		const annotations = file.get(page.dict, "Annots");
		if (!Array.isArray(annotations)) return;
		let index = 0;
		for (const entry of annotations) {
			const widget = file.resolve(entry);
			if (!(widget instanceof Map) || nameOf(file.get(widget, "Subtype")) !== "Widget") continue;
			const listing = listingOf(file, widget);
			if (!listing) continue;
			const { name, kind, readOnly, required } = listing;
			const [x0, y0, x1, y1] = rectangle(file, widget);
			const place = {
				page: pageIndex,
				rect: [
					Math.min(x0, x1),
					Math.min(y0, y1),
					Math.max(x0, x1),
					Math.max(y0, y1)
				]
			};
			placed.set(place, order.get(widget) ?? order.size);
			const known = listed.get(name);
			if (known) known.places.push(place);
			else listed.set(name, {
				...listing,
				places: [place]
			});
			if (kind === "button" || kind === "signature") continue;
			const flags = flagsOf(file, widget);
			place.id = `${pageIndex}:${index++}`;
			const a = shown.place(x0, y0);
			const b = shown.place(x1, y1);
			const width = Math.abs(a.x - b.x);
			const height = Math.abs(a.y - b.y);
			const annotationFlags = numberOf(file.get(widget, "F")) ?? 0;
			const label = textOf(inherited(file, widget, "TU"));
			fields.push({
				id: place.id,
				page: pageIndex,
				name,
				kind,
				x: Math.min(a.x, b.x),
				y: shown.height - Math.max(a.y, b.y),
				width,
				height,
				readOnly,
				required,
				hidden: (annotationFlags & 34) !== 0 || width === 0 || height === 0,
				...label ? { label } : {},
				...kind === "text" ? textParts(file, widget, flags) : {},
				...kind === "checkbox" || kind === "radio" ? buttonParts(file, widget, entry, kind) : {},
				...kind === "dropdown" ? choiceParts(file, widget, flags) : {}
			});
		}
	});
	const rank = (place) => placed.get(place) ?? 0;
	for (const { places } of listed.values()) places.sort((a, b) => rank(a) - rank(b));
	return {
		pages,
		fields,
		listed: [...listed.values()]
	};
}
/**
* The form's own list (§12.7.2), by name, and the place of each control in it. A node with a named kid is a group of
* fields; any other is a field, and its kids are its controls.
*/
function listedFields(file) {
	const listed = /* @__PURE__ */ new Map();
	const order = /* @__PURE__ */ new Map();
	const seen = /* @__PURE__ */ new Set();
	const visit = (entries) => {
		for (const entry of Array.isArray(entries) ? entries : []) {
			const node = file.resolve(entry);
			if (!(node instanceof Map) || seen.has(node)) continue;
			seen.add(node);
			const kids = file.get(node, "Kids");
			if (Array.isArray(kids) && kids.some((kid) => isNamed(file, file.resolve(kid)))) {
				visit(kids);
				continue;
			}
			for (const control of [node, ...Array.isArray(kids) ? kids.map((kid) => file.resolve(kid)) : []]) if (control instanceof Map && !order.has(control)) order.set(control, order.size);
			const listing = listingOf(file, node);
			if (listing && !listed.has(listing.name)) listed.set(listing.name, listing);
		}
	};
	const form = file.get(file.catalog, "AcroForm");
	if (form instanceof Map) visit(file.get(form, "Fields"));
	return {
		listed,
		order
	};
}
var isNamed = (file, node) => node instanceof Map && textOf(file.get(node, "T")) !== void 0;
function listingOf(file, node) {
	const flags = flagsOf(file, node);
	const kind = kindOf(nameOf(inherited(file, node, "FT")), flags);
	if (!kind) return void 0;
	return {
		name: fullName(file, node),
		kind,
		readOnly: (flags & READ_ONLY) !== 0,
		required: (flags & REQUIRED) !== 0,
		places: []
	};
}
var flagsOf = (file, node) => numberOf(inherited(file, node, "Ff")) ?? 0;
function kindOf(type, flags) {
	if (type === "Tx") return "text";
	if (type === "Ch") return "dropdown";
	if (type === "Sig") return "signature";
	if (type !== "Btn") return void 0;
	if (flags & PUSH_BUTTON) return "button";
	return flags & RADIO ? "radio" : "checkbox";
}
function textParts(file, widget, flags) {
	const maxLength = numberOf(inherited(file, widget, "MaxLen"));
	const value = longText(file, inherited(file, widget, "V"));
	return {
		align: alignOf(file, widget),
		...flags & MULTILINE ? { multiline: true } : {},
		...flags & COMB && maxLength ? { comb: true } : {},
		...maxLength ? { maxLength } : {},
		...value ? { value } : {}
	};
}
function choiceParts(file, widget, flags) {
	const listed = inherited(file, widget, "Opt");
	const options = [];
	for (const entry of Array.isArray(listed) ? listed : []) {
		const option = file.resolve(entry);
		const pair = Array.isArray(option);
		const value = textOf(pair ? file.resolve(option[0] ?? PDF_NULL) : option);
		if (value === void 0) continue;
		options.push({
			value,
			label: (pair ? textOf(file.resolve(option[1] ?? PDF_NULL)) : void 0) ?? value
		});
	}
	const chosen = inherited(file, widget, "V");
	const selected = (Array.isArray(chosen) ? chosen : [chosen]).map((value) => textOf(file.resolve(value))).filter((v) => v !== void 0 && v !== "");
	return {
		align: alignOf(file, widget),
		options,
		...selected.length > 0 ? { selected } : {},
		...flags & MULTI_SELECT && !(flags & COMBO) ? { multiple: true } : {}
	};
}
/**
* §12.7.4.2 — a button's own "on" state is the name in its normal appearance that is not `/Off`; `/Opt` can give the
* states of a field better values, by each widget's place among the field's kids (or by the number a state is named).
*/
function buttonParts(file, widget, entry, kind) {
	const set = nameOf(file.get(widget, "AS")) ?? nameOf(inherited(file, widget, "V"));
	const current = (kind === "radio" ? nameOf(inherited(file, widget, "V")) : void 0) ?? set;
	const on = current !== void 0 && current !== "Off" ? current : void 0;
	const states = onStates(file, widget);
	const state = on !== void 0 && states.includes(on) ? on : states[0] ?? (kind === "checkbox" ? on : void 0);
	if (state === void 0) return { checked: false };
	return {
		onValue: optionValue(file, widget, entry, state) ?? state,
		checked: state === on
	};
}
function onStates(file, widget) {
	const appearance = file.get(widget, "AP");
	const normal = appearance instanceof Map ? file.get(appearance, "N") : void 0;
	return normal instanceof Map ? [...normal.keys()].filter((state) => state !== "Off") : [];
}
function optionValue(file, widget, entry, state) {
	const listed = inherited(file, widget, "Opt");
	if (!Array.isArray(listed)) return void 0;
	const at = (index) => textOf(file.resolve(listed[index] ?? PDF_NULL));
	const parent = file.get(widget, "Parent");
	const kids = parent instanceof Map ? file.get(parent, "Kids") : void 0;
	if (Array.isArray(kids)) {
		const place = kids.findIndex((kid) => kid instanceof PdfRef && entry instanceof PdfRef ? kid.id === entry.id : file.resolve(kid) === widget);
		const value = place < 0 ? void 0 : at(place);
		if (value !== void 0) return value;
	} else if (listed.length === 1) return at(0);
	return /^\d+$/.test(state) ? at(Number(state)) : void 0;
}
/** `dict[key]`, or the nearest parent's: a field's kids take what it says (§12.7.3.1). */
function inherited(file, widget, key) {
	for (const node of lineage(file, widget)) {
		const value = file.get(node, key);
		if (value !== PDF_NULL) return value;
	}
	return PDF_NULL;
}
/** The widget's dictionary, then its field's, then each parent's. */
function* lineage(file, widget) {
	const seen = /* @__PURE__ */ new Set();
	for (let node = widget; node instanceof Map && !seen.has(node); node = file.get(node, "Parent")) {
		seen.add(node);
		yield node;
	}
}
function fullName(file, widget) {
	const parts = [];
	for (const node of lineage(file, widget)) {
		const part = textOf(file.get(node, "T"));
		if (part !== void 0) parts.unshift(part);
	}
	return parts.join(".");
}
function rectangle(file, widget) {
	const rect = file.get(widget, "Rect");
	const at = (i) => Array.isArray(rect) ? numberOf(file.resolve(rect[i] ?? PDF_NULL)) ?? 0 : 0;
	return [
		at(0),
		at(1),
		at(2),
		at(3)
	];
}
function alignOf(file, widget) {
	const own = numberOf(inherited(file, widget, "Q"));
	const form = file.get(file.catalog, "AcroForm");
	const q = own ?? (form instanceof Map ? numberOf(file.get(form, "Q")) : void 0);
	return q === 1 ? "center" : q === 2 ? "right" : "left";
}
/** A text field's value: a text string, or a stream of one (§12.7.4.3). */
function longText(file, value) {
	if (!(value instanceof PdfStream)) return textOf(value);
	return textOf(Array.from(file.streamData(value), (byte) => String.fromCharCode(byte)).join(""));
}
var numberOf = (value) => typeof value === "number" ? value : void 0;
var nameOf = (value) => value instanceof PdfName ? value.value : textOf(value);
//#endregion
//#region ../document-kit/src/model/builders.ts
var document = (sections, options = {}) => ({
	...options,
	sections
});
var section = (body, options = {}) => ({
	...options,
	body
});
var text = (value, style = {}) => ({
	...style,
	type: "text",
	text: value
});
var paragraph = (content, options = {}) => ({
	...options,
	type: "paragraph",
	content
});
/**
* Blocks in a text frame placed on the page: `x`, `y` from the page's top-left corner (or the margins', with
* `relativeTo: 'margin'`), `width` wide, in points.
*/
var frame = (blocks, box, options = {}) => ({
	...options,
	type: "frame",
	blocks,
	...box
});
/**
* A picture placed out of the flow, behind the text unless `behind: false`: `'page'` covers the whole page (a cover's
* artwork), or a box in points.
*/
var floatingImage = (image, box, options = {}) => ({
	...options,
	type: "floatingImage",
	image,
	box
});
//#endregion
//#region ../document-kit/src/model/inline.ts
/** Rich text as a list of runs. */
function inlines(text) {
	if (typeof text === "string") return [text];
	return isInlineList(text) ? text : [text];
}
var isInlineList = (text) => Array.isArray(text);
/** True when a value is rich text (a string, a run, or a list of runs) rather than an object of another kind. */
function isRichText(value) {
	if (typeof value === "string" || Array.isArray(value)) return true;
	return typeof value === "object" && value !== null && typeof value.type === "string";
}
var SLOT = /\{(\w+)\}/g;
/**
* Fills `{slot}`s from `values`. A slot whose value is null, undefined or an empty string leaves the whole sentence
* unfilled (`text: null`): a sentence is never printed with a hole or a brace in it.
*/
function fillSlots(template, values) {
	const missing = [];
	const text = template.replace(SLOT, (_, key) => {
		const value = values[key];
		if (value === null || value === void 0 || value === "") {
			if (!missing.includes(key)) missing.push(key);
			return "";
		}
		return String(value);
	});
	return {
		text: missing.length ? null : text,
		missing
	};
}
/**
* A sentence run's printed text, or null when it is left out. A sentence that prints its missing slots as
* placeholders reads them as `[slot]`.
*/
var sentenceText = (run) => {
	if (run.missing !== "placeholder") return fillSlots(run.template, run.values).text;
	return plainText(placeholderSentence(run));
};
var isNoValue = (value) => value === null || value === void 0 || value === "";
/**
* A sentence printed with each missing slot as a placeholder (`[slot]`, a {@link BlankRun} shown as its name), the
* filled text as text runs in the sentence's style.
*/
function placeholderSentence(run) {
	const { type: _type, template, values, label: _label, missing: _missing, ...style } = run;
	const out = [];
	let last = 0;
	let text = "";
	const flush = () => {
		if (text) out.push({
			...style,
			type: "text",
			text
		});
		text = "";
	};
	for (const match of template.matchAll(SLOT)) {
		const key = match[1] ?? "";
		const at = match.index ?? 0;
		text += template.slice(last, at);
		last = at + match[0].length;
		const value = values[key];
		if (isNoValue(value)) {
			flush();
			out.push({
				...style,
				type: "blank",
				what: key,
				show: "placeholder"
			});
		} else text += String(value);
	}
	text += template.slice(last);
	flush();
	return out;
}
var isSpace = (inline) => typeof inline === "string" && /^\s*$/.test(inline);
/**
* The runs as printed: each sentence filled into a text run, and each left-out sentence dropped with the space that
* separated it from its neighbour, so "A. B. C." without B reads "A. C.". Returns an empty list when nothing is left.
*/
function resolveSentences(text) {
	const list = inlines(text);
	if (!list.some((inline) => typeof inline !== "string" && inline.type === "sentence")) return [...list];
	const out = [];
	let dropSpaceAfter = false;
	for (const inline of list) {
		if (typeof inline !== "string" && inline.type === "sentence") {
			if (inline.missing === "placeholder" && fillSlots(inline.template, inline.values).text === null) {
				out.push(...placeholderSentence(inline));
				dropSpaceAfter = false;
				continue;
			}
			const filled = sentenceText(inline);
			if (filled === null) {
				dropSpaceAfter = true;
				continue;
			}
			const { type: _type, template: _template, values: _values, label: _label, missing: _missing, ...style } = inline;
			out.push({
				...style,
				type: "text",
				text: filled
			});
			dropSpaceAfter = false;
			continue;
		}
		if (dropSpaceAfter && isSpace(inline)) {
			dropSpaceAfter = false;
			continue;
		}
		dropSpaceAfter = false;
		out.push(inline);
	}
	while (out.length && isSpace(out[out.length - 1])) out.pop();
	while (out.length && isSpace(out[0])) out.shift();
	return out;
}
/** Rich text as plain text: fields read as `#`, a blank as underscores, an image as its alt text. */
function plainText(text) {
	if (text === null || text === void 0) return "";
	return inlines(text).map((inline) => {
		if (typeof inline === "string") return inline;
		switch (inline.type) {
			case "text": return inline.text;
			case "footnote":
			case "field": return "#";
			case "break": return "\n";
			case "tab": return "	";
			case "blank": return inline.show === "placeholder" ? `[${inline.what ?? ""}]` : "______";
			case "checkbox": return inline.checked ? "☒" : "☐";
			case "image": return inline.alt ?? "";
			case "sentence": return sentenceText(inline) ?? "";
		}
	}).join("");
}
//#endregion
//#region ../document-kit/src/ream/pdf-reader/standard-metrics.ts
/**
* One face's metrics: `name code width` triples, where the name is the
* glyph's own, the code is the one Adobe's built-in encoding gives it, and
* the width is its advance in 1000ths of an em.
*/
var STANDARD_METRICS = {
	Helvetica: "space 32 278 exclam 33 278 quotedbl 34 355 numbersign 35 556 dollar 36 556 percent 37 889 ampersand 38 667 quoteright 39 222 parenleft 40 333 parenright 41 333 asterisk 42 389 plus 43 584 comma 44 278 hyphen 45 333 period 46 278 slash 47 278 zero 48 556 one 49 556 two 50 556 three 51 556 four 52 556 five 53 556 six 54 556 seven 55 556 eight 56 556 nine 57 556 colon 58 278 semicolon 59 278 less 60 584 equal 61 584 greater 62 584 question 63 556 at 64 1015 A 65 667 B 66 667 C 67 722 D 68 722 E 69 667 F 70 611 G 71 778 H 72 722 I 73 278 J 74 500 K 75 667 L 76 556 M 77 833 N 78 722 O 79 778 P 80 667 Q 81 778 R 82 722 S 83 667 T 84 611 U 85 722 V 86 667 W 87 944 X 88 667 Y 89 667 Z 90 611 bracketleft 91 278 backslash 92 278 bracketright 93 278 asciicircum 94 469 underscore 95 556 quoteleft 96 222 a 97 556 b 98 556 c 99 500 d 100 556 e 101 556 f 102 278 g 103 556 h 104 556 i 105 222 j 106 222 k 107 500 l 108 222 m 109 833 n 110 556 o 111 556 p 112 556 q 113 556 r 114 333 s 115 500 t 116 278 u 117 556 v 118 500 w 119 722 x 120 500 y 121 500 z 122 500 braceleft 123 334 bar 124 260 braceright 125 334 asciitilde 126 584 exclamdown 161 333 cent 162 556 sterling 163 556 fraction 164 167 yen 165 556 florin 166 556 section 167 556 currency 168 556 quotesingle 169 191 quotedblleft 170 333 guillemotleft 171 556 guilsinglleft 172 333 guilsinglright 173 333 fi 174 500 fl 175 500 endash 177 556 dagger 178 556 daggerdbl 179 556 periodcentered 180 278 paragraph 182 537 bullet 183 350 quotesinglbase 184 222 quotedblbase 185 333 quotedblright 186 333 guillemotright 187 556 ellipsis 188 1000 perthousand 189 1000 questiondown 191 611 grave 193 333 acute 194 333 circumflex 195 333 tilde 196 333 macron 197 333 breve 198 333 dotaccent 199 333 dieresis 200 333 ring 202 333 cedilla 203 333 hungarumlaut 205 333 ogonek 206 333 caron 207 333 emdash 208 1000 AE 225 1000 ordfeminine 227 370 Lslash 232 556 Oslash 233 778 OE 234 1000 ordmasculine 235 365 ae 241 889 dotlessi 245 278 lslash 248 222 oslash 249 611 oe 250 944 germandbls 251 611 Idieresis -1 278 eacute -1 556 abreve -1 556 uhungarumlaut -1 556 ecaron -1 556 Ydieresis -1 667 divide -1 584 Yacute -1 667 Acircumflex -1 667 aacute -1 556 Ucircumflex -1 722 yacute -1 500 scommaaccent -1 500 ecircumflex -1 556 Uring -1 722 Udieresis -1 722 aogonek -1 556 Uacute -1 722 uogonek -1 556 Edieresis -1 667 Dcroat -1 722 commaaccent -1 250 copyright -1 737 Emacron -1 667 ccaron -1 500 aring -1 556 Ncommaaccent -1 722 lacute -1 222 agrave -1 556 Tcommaaccent -1 611 Cacute -1 722 atilde -1 556 Edotaccent -1 667 scaron -1 500 scedilla -1 500 iacute -1 278 lozenge -1 471 Rcaron -1 722 Gcommaaccent -1 778 ucircumflex -1 556 acircumflex -1 556 Amacron -1 667 rcaron -1 333 ccedilla -1 500 Zdotaccent -1 611 Thorn -1 667 Omacron -1 778 Racute -1 722 Sacute -1 667 dcaron -1 643 Umacron -1 722 uring -1 556 threesuperior -1 333 Ograve -1 778 Agrave -1 667 Abreve -1 667 multiply -1 584 uacute -1 556 Tcaron -1 611 partialdiff -1 476 ydieresis -1 500 Nacute -1 722 icircumflex -1 278 Ecircumflex -1 667 adieresis -1 556 edieresis -1 556 cacute -1 500 nacute -1 556 umacron -1 556 Ncaron -1 722 Iacute -1 278 plusminus -1 584 brokenbar -1 260 registered -1 737 Gbreve -1 778 Idotaccent -1 278 summation -1 600 Egrave -1 667 racute -1 333 omacron -1 556 Zacute -1 611 Zcaron -1 611 greaterequal -1 549 Eth -1 722 Ccedilla -1 722 lcommaaccent -1 222 tcaron -1 317 eogonek -1 556 Uogonek -1 722 Aacute -1 667 Adieresis -1 667 egrave -1 556 zacute -1 500 iogonek -1 222 Oacute -1 778 oacute -1 556 amacron -1 556 sacute -1 500 idieresis -1 278 Ocircumflex -1 778 Ugrave -1 722 Delta -1 612 thorn -1 556 twosuperior -1 333 Odieresis -1 778 mu -1 556 igrave -1 278 ohungarumlaut -1 556 Eogonek -1 667 dcroat -1 556 threequarters -1 834 Scedilla -1 667 lcaron -1 299 Kcommaaccent -1 667 Lacute -1 556 trademark -1 1000 edotaccent -1 556 Igrave -1 278 Imacron -1 278 Lcaron -1 556 onehalf -1 834 lessequal -1 549 ocircumflex -1 556 ntilde -1 556 Uhungarumlaut -1 722 Eacute -1 667 emacron -1 556 gbreve -1 556 onequarter -1 834 Scaron -1 667 Scommaaccent -1 667 Ohungarumlaut -1 778 degree -1 400 ograve -1 556 Ccaron -1 722 ugrave -1 556 radical -1 453 Dcaron -1 722 rcommaaccent -1 333 Ntilde -1 722 otilde -1 556 Rcommaaccent -1 722 Lcommaaccent -1 556 Atilde -1 667 Aogonek -1 667 Aring -1 667 Otilde -1 778 zdotaccent -1 500 Ecaron -1 667 Iogonek -1 278 kcommaaccent -1 500 minus -1 584 Icircumflex -1 278 ncaron -1 556 tcommaaccent -1 278 logicalnot -1 584 odieresis -1 556 udieresis -1 556 notequal -1 549 gcommaaccent -1 556 eth -1 556 zcaron -1 500 ncommaaccent -1 556 onesuperior -1 333 imacron -1 278 Euro -1 556",
	"Helvetica-Bold": "space 32 278 exclam 33 333 quotedbl 34 474 numbersign 35 556 dollar 36 556 percent 37 889 ampersand 38 722 quoteright 39 278 parenleft 40 333 parenright 41 333 asterisk 42 389 plus 43 584 comma 44 278 hyphen 45 333 period 46 278 slash 47 278 zero 48 556 one 49 556 two 50 556 three 51 556 four 52 556 five 53 556 six 54 556 seven 55 556 eight 56 556 nine 57 556 colon 58 333 semicolon 59 333 less 60 584 equal 61 584 greater 62 584 question 63 611 at 64 975 A 65 722 B 66 722 C 67 722 D 68 722 E 69 667 F 70 611 G 71 778 H 72 722 I 73 278 J 74 556 K 75 722 L 76 611 M 77 833 N 78 722 O 79 778 P 80 667 Q 81 778 R 82 722 S 83 667 T 84 611 U 85 722 V 86 667 W 87 944 X 88 667 Y 89 667 Z 90 611 bracketleft 91 333 backslash 92 278 bracketright 93 333 asciicircum 94 584 underscore 95 556 quoteleft 96 278 a 97 556 b 98 611 c 99 556 d 100 611 e 101 556 f 102 333 g 103 611 h 104 611 i 105 278 j 106 278 k 107 556 l 108 278 m 109 889 n 110 611 o 111 611 p 112 611 q 113 611 r 114 389 s 115 556 t 116 333 u 117 611 v 118 556 w 119 778 x 120 556 y 121 556 z 122 500 braceleft 123 389 bar 124 280 braceright 125 389 asciitilde 126 584 exclamdown 161 333 cent 162 556 sterling 163 556 fraction 164 167 yen 165 556 florin 166 556 section 167 556 currency 168 556 quotesingle 169 238 quotedblleft 170 500 guillemotleft 171 556 guilsinglleft 172 333 guilsinglright 173 333 fi 174 611 fl 175 611 endash 177 556 dagger 178 556 daggerdbl 179 556 periodcentered 180 278 paragraph 182 556 bullet 183 350 quotesinglbase 184 278 quotedblbase 185 500 quotedblright 186 500 guillemotright 187 556 ellipsis 188 1000 perthousand 189 1000 questiondown 191 611 grave 193 333 acute 194 333 circumflex 195 333 tilde 196 333 macron 197 333 breve 198 333 dotaccent 199 333 dieresis 200 333 ring 202 333 cedilla 203 333 hungarumlaut 205 333 ogonek 206 333 caron 207 333 emdash 208 1000 AE 225 1000 ordfeminine 227 370 Lslash 232 611 Oslash 233 778 OE 234 1000 ordmasculine 235 365 ae 241 889 dotlessi 245 278 lslash 248 278 oslash 249 611 oe 250 944 germandbls 251 611 Idieresis -1 278 eacute -1 556 abreve -1 556 uhungarumlaut -1 611 ecaron -1 556 Ydieresis -1 667 divide -1 584 Yacute -1 667 Acircumflex -1 722 aacute -1 556 Ucircumflex -1 722 yacute -1 556 scommaaccent -1 556 ecircumflex -1 556 Uring -1 722 Udieresis -1 722 aogonek -1 556 Uacute -1 722 uogonek -1 611 Edieresis -1 667 Dcroat -1 722 commaaccent -1 250 copyright -1 737 Emacron -1 667 ccaron -1 556 aring -1 556 Ncommaaccent -1 722 lacute -1 278 agrave -1 556 Tcommaaccent -1 611 Cacute -1 722 atilde -1 556 Edotaccent -1 667 scaron -1 556 scedilla -1 556 iacute -1 278 lozenge -1 494 Rcaron -1 722 Gcommaaccent -1 778 ucircumflex -1 611 acircumflex -1 556 Amacron -1 722 rcaron -1 389 ccedilla -1 556 Zdotaccent -1 611 Thorn -1 667 Omacron -1 778 Racute -1 722 Sacute -1 667 dcaron -1 743 Umacron -1 722 uring -1 611 threesuperior -1 333 Ograve -1 778 Agrave -1 722 Abreve -1 722 multiply -1 584 uacute -1 611 Tcaron -1 611 partialdiff -1 494 ydieresis -1 556 Nacute -1 722 icircumflex -1 278 Ecircumflex -1 667 adieresis -1 556 edieresis -1 556 cacute -1 556 nacute -1 611 umacron -1 611 Ncaron -1 722 Iacute -1 278 plusminus -1 584 brokenbar -1 280 registered -1 737 Gbreve -1 778 Idotaccent -1 278 summation -1 600 Egrave -1 667 racute -1 389 omacron -1 611 Zacute -1 611 Zcaron -1 611 greaterequal -1 549 Eth -1 722 Ccedilla -1 722 lcommaaccent -1 278 tcaron -1 389 eogonek -1 556 Uogonek -1 722 Aacute -1 722 Adieresis -1 722 egrave -1 556 zacute -1 500 iogonek -1 278 Oacute -1 778 oacute -1 611 amacron -1 556 sacute -1 556 idieresis -1 278 Ocircumflex -1 778 Ugrave -1 722 Delta -1 612 thorn -1 611 twosuperior -1 333 Odieresis -1 778 mu -1 611 igrave -1 278 ohungarumlaut -1 611 Eogonek -1 667 dcroat -1 611 threequarters -1 834 Scedilla -1 667 lcaron -1 400 Kcommaaccent -1 722 Lacute -1 611 trademark -1 1000 edotaccent -1 556 Igrave -1 278 Imacron -1 278 Lcaron -1 611 onehalf -1 834 lessequal -1 549 ocircumflex -1 611 ntilde -1 611 Uhungarumlaut -1 722 Eacute -1 667 emacron -1 556 gbreve -1 611 onequarter -1 834 Scaron -1 667 Scommaaccent -1 667 Ohungarumlaut -1 778 degree -1 400 ograve -1 611 Ccaron -1 722 ugrave -1 611 radical -1 549 Dcaron -1 722 rcommaaccent -1 389 Ntilde -1 722 otilde -1 611 Rcommaaccent -1 722 Lcommaaccent -1 611 Atilde -1 722 Aogonek -1 722 Aring -1 722 Otilde -1 778 zdotaccent -1 500 Ecaron -1 667 Iogonek -1 278 kcommaaccent -1 556 minus -1 584 Icircumflex -1 278 ncaron -1 611 tcommaaccent -1 333 logicalnot -1 584 odieresis -1 611 udieresis -1 611 notequal -1 549 gcommaaccent -1 611 eth -1 611 zcaron -1 500 ncommaaccent -1 611 onesuperior -1 333 imacron -1 278 Euro -1 556",
	"Times-Roman": "space 32 250 exclam 33 333 quotedbl 34 408 numbersign 35 500 dollar 36 500 percent 37 833 ampersand 38 778 quoteright 39 333 parenleft 40 333 parenright 41 333 asterisk 42 500 plus 43 564 comma 44 250 hyphen 45 333 period 46 250 slash 47 278 zero 48 500 one 49 500 two 50 500 three 51 500 four 52 500 five 53 500 six 54 500 seven 55 500 eight 56 500 nine 57 500 colon 58 278 semicolon 59 278 less 60 564 equal 61 564 greater 62 564 question 63 444 at 64 921 A 65 722 B 66 667 C 67 667 D 68 722 E 69 611 F 70 556 G 71 722 H 72 722 I 73 333 J 74 389 K 75 722 L 76 611 M 77 889 N 78 722 O 79 722 P 80 556 Q 81 722 R 82 667 S 83 556 T 84 611 U 85 722 V 86 722 W 87 944 X 88 722 Y 89 722 Z 90 611 bracketleft 91 333 backslash 92 278 bracketright 93 333 asciicircum 94 469 underscore 95 500 quoteleft 96 333 a 97 444 b 98 500 c 99 444 d 100 500 e 101 444 f 102 333 g 103 500 h 104 500 i 105 278 j 106 278 k 107 500 l 108 278 m 109 778 n 110 500 o 111 500 p 112 500 q 113 500 r 114 333 s 115 389 t 116 278 u 117 500 v 118 500 w 119 722 x 120 500 y 121 500 z 122 444 braceleft 123 480 bar 124 200 braceright 125 480 asciitilde 126 541 exclamdown 161 333 cent 162 500 sterling 163 500 fraction 164 167 yen 165 500 florin 166 500 section 167 500 currency 168 500 quotesingle 169 180 quotedblleft 170 444 guillemotleft 171 500 guilsinglleft 172 333 guilsinglright 173 333 fi 174 556 fl 175 556 endash 177 500 dagger 178 500 daggerdbl 179 500 periodcentered 180 250 paragraph 182 453 bullet 183 350 quotesinglbase 184 333 quotedblbase 185 444 quotedblright 186 444 guillemotright 187 500 ellipsis 188 1000 perthousand 189 1000 questiondown 191 444 grave 193 333 acute 194 333 circumflex 195 333 tilde 196 333 macron 197 333 breve 198 333 dotaccent 199 333 dieresis 200 333 ring 202 333 cedilla 203 333 hungarumlaut 205 333 ogonek 206 333 caron 207 333 emdash 208 1000 AE 225 889 ordfeminine 227 276 Lslash 232 611 Oslash 233 722 OE 234 889 ordmasculine 235 310 ae 241 667 dotlessi 245 278 lslash 248 278 oslash 249 500 oe 250 722 germandbls 251 500 Idieresis -1 333 eacute -1 444 abreve -1 444 uhungarumlaut -1 500 ecaron -1 444 Ydieresis -1 722 divide -1 564 Yacute -1 722 Acircumflex -1 722 aacute -1 444 Ucircumflex -1 722 yacute -1 500 scommaaccent -1 389 ecircumflex -1 444 Uring -1 722 Udieresis -1 722 aogonek -1 444 Uacute -1 722 uogonek -1 500 Edieresis -1 611 Dcroat -1 722 commaaccent -1 250 copyright -1 760 Emacron -1 611 ccaron -1 444 aring -1 444 Ncommaaccent -1 722 lacute -1 278 agrave -1 444 Tcommaaccent -1 611 Cacute -1 667 atilde -1 444 Edotaccent -1 611 scaron -1 389 scedilla -1 389 iacute -1 278 lozenge -1 471 Rcaron -1 667 Gcommaaccent -1 722 ucircumflex -1 500 acircumflex -1 444 Amacron -1 722 rcaron -1 333 ccedilla -1 444 Zdotaccent -1 611 Thorn -1 556 Omacron -1 722 Racute -1 667 Sacute -1 556 dcaron -1 588 Umacron -1 722 uring -1 500 threesuperior -1 300 Ograve -1 722 Agrave -1 722 Abreve -1 722 multiply -1 564 uacute -1 500 Tcaron -1 611 partialdiff -1 476 ydieresis -1 500 Nacute -1 722 icircumflex -1 278 Ecircumflex -1 611 adieresis -1 444 edieresis -1 444 cacute -1 444 nacute -1 500 umacron -1 500 Ncaron -1 722 Iacute -1 333 plusminus -1 564 brokenbar -1 200 registered -1 760 Gbreve -1 722 Idotaccent -1 333 summation -1 600 Egrave -1 611 racute -1 333 omacron -1 500 Zacute -1 611 Zcaron -1 611 greaterequal -1 549 Eth -1 722 Ccedilla -1 667 lcommaaccent -1 278 tcaron -1 326 eogonek -1 444 Uogonek -1 722 Aacute -1 722 Adieresis -1 722 egrave -1 444 zacute -1 444 iogonek -1 278 Oacute -1 722 oacute -1 500 amacron -1 444 sacute -1 389 idieresis -1 278 Ocircumflex -1 722 Ugrave -1 722 Delta -1 612 thorn -1 500 twosuperior -1 300 Odieresis -1 722 mu -1 500 igrave -1 278 ohungarumlaut -1 500 Eogonek -1 611 dcroat -1 500 threequarters -1 750 Scedilla -1 556 lcaron -1 344 Kcommaaccent -1 722 Lacute -1 611 trademark -1 980 edotaccent -1 444 Igrave -1 333 Imacron -1 333 Lcaron -1 611 onehalf -1 750 lessequal -1 549 ocircumflex -1 500 ntilde -1 500 Uhungarumlaut -1 722 Eacute -1 611 emacron -1 444 gbreve -1 500 onequarter -1 750 Scaron -1 556 Scommaaccent -1 556 Ohungarumlaut -1 722 degree -1 400 ograve -1 500 Ccaron -1 667 ugrave -1 500 radical -1 453 Dcaron -1 722 rcommaaccent -1 333 Ntilde -1 722 otilde -1 500 Rcommaaccent -1 667 Lcommaaccent -1 611 Atilde -1 722 Aogonek -1 722 Aring -1 722 Otilde -1 722 zdotaccent -1 444 Ecaron -1 611 Iogonek -1 333 kcommaaccent -1 500 minus -1 564 Icircumflex -1 333 ncaron -1 500 tcommaaccent -1 278 logicalnot -1 564 odieresis -1 500 udieresis -1 500 notequal -1 549 gcommaaccent -1 500 eth -1 500 zcaron -1 444 ncommaaccent -1 500 onesuperior -1 300 imacron -1 278 Euro -1 500",
	"Times-Bold": "space 32 250 exclam 33 333 quotedbl 34 555 numbersign 35 500 dollar 36 500 percent 37 1000 ampersand 38 833 quoteright 39 333 parenleft 40 333 parenright 41 333 asterisk 42 500 plus 43 570 comma 44 250 hyphen 45 333 period 46 250 slash 47 278 zero 48 500 one 49 500 two 50 500 three 51 500 four 52 500 five 53 500 six 54 500 seven 55 500 eight 56 500 nine 57 500 colon 58 333 semicolon 59 333 less 60 570 equal 61 570 greater 62 570 question 63 500 at 64 930 A 65 722 B 66 667 C 67 722 D 68 722 E 69 667 F 70 611 G 71 778 H 72 778 I 73 389 J 74 500 K 75 778 L 76 667 M 77 944 N 78 722 O 79 778 P 80 611 Q 81 778 R 82 722 S 83 556 T 84 667 U 85 722 V 86 722 W 87 1000 X 88 722 Y 89 722 Z 90 667 bracketleft 91 333 backslash 92 278 bracketright 93 333 asciicircum 94 581 underscore 95 500 quoteleft 96 333 a 97 500 b 98 556 c 99 444 d 100 556 e 101 444 f 102 333 g 103 500 h 104 556 i 105 278 j 106 333 k 107 556 l 108 278 m 109 833 n 110 556 o 111 500 p 112 556 q 113 556 r 114 444 s 115 389 t 116 333 u 117 556 v 118 500 w 119 722 x 120 500 y 121 500 z 122 444 braceleft 123 394 bar 124 220 braceright 125 394 asciitilde 126 520 exclamdown 161 333 cent 162 500 sterling 163 500 fraction 164 167 yen 165 500 florin 166 500 section 167 500 currency 168 500 quotesingle 169 278 quotedblleft 170 500 guillemotleft 171 500 guilsinglleft 172 333 guilsinglright 173 333 fi 174 556 fl 175 556 endash 177 500 dagger 178 500 daggerdbl 179 500 periodcentered 180 250 paragraph 182 540 bullet 183 350 quotesinglbase 184 333 quotedblbase 185 500 quotedblright 186 500 guillemotright 187 500 ellipsis 188 1000 perthousand 189 1000 questiondown 191 500 grave 193 333 acute 194 333 circumflex 195 333 tilde 196 333 macron 197 333 breve 198 333 dotaccent 199 333 dieresis 200 333 ring 202 333 cedilla 203 333 hungarumlaut 205 333 ogonek 206 333 caron 207 333 emdash 208 1000 AE 225 1000 ordfeminine 227 300 Lslash 232 667 Oslash 233 778 OE 234 1000 ordmasculine 235 330 ae 241 722 dotlessi 245 278 lslash 248 278 oslash 249 500 oe 250 722 germandbls 251 556 Idieresis -1 389 eacute -1 444 abreve -1 500 uhungarumlaut -1 556 ecaron -1 444 Ydieresis -1 722 divide -1 570 Yacute -1 722 Acircumflex -1 722 aacute -1 500 Ucircumflex -1 722 yacute -1 500 scommaaccent -1 389 ecircumflex -1 444 Uring -1 722 Udieresis -1 722 aogonek -1 500 Uacute -1 722 uogonek -1 556 Edieresis -1 667 Dcroat -1 722 commaaccent -1 250 copyright -1 747 Emacron -1 667 ccaron -1 444 aring -1 500 Ncommaaccent -1 722 lacute -1 278 agrave -1 500 Tcommaaccent -1 667 Cacute -1 722 atilde -1 500 Edotaccent -1 667 scaron -1 389 scedilla -1 389 iacute -1 278 lozenge -1 494 Rcaron -1 722 Gcommaaccent -1 778 ucircumflex -1 556 acircumflex -1 500 Amacron -1 722 rcaron -1 444 ccedilla -1 444 Zdotaccent -1 667 Thorn -1 611 Omacron -1 778 Racute -1 722 Sacute -1 556 dcaron -1 672 Umacron -1 722 uring -1 556 threesuperior -1 300 Ograve -1 778 Agrave -1 722 Abreve -1 722 multiply -1 570 uacute -1 556 Tcaron -1 667 partialdiff -1 494 ydieresis -1 500 Nacute -1 722 icircumflex -1 278 Ecircumflex -1 667 adieresis -1 500 edieresis -1 444 cacute -1 444 nacute -1 556 umacron -1 556 Ncaron -1 722 Iacute -1 389 plusminus -1 570 brokenbar -1 220 registered -1 747 Gbreve -1 778 Idotaccent -1 389 summation -1 600 Egrave -1 667 racute -1 444 omacron -1 500 Zacute -1 667 Zcaron -1 667 greaterequal -1 549 Eth -1 722 Ccedilla -1 722 lcommaaccent -1 278 tcaron -1 416 eogonek -1 444 Uogonek -1 722 Aacute -1 722 Adieresis -1 722 egrave -1 444 zacute -1 444 iogonek -1 278 Oacute -1 778 oacute -1 500 amacron -1 500 sacute -1 389 idieresis -1 278 Ocircumflex -1 778 Ugrave -1 722 Delta -1 612 thorn -1 556 twosuperior -1 300 Odieresis -1 778 mu -1 556 igrave -1 278 ohungarumlaut -1 500 Eogonek -1 667 dcroat -1 556 threequarters -1 750 Scedilla -1 556 lcaron -1 394 Kcommaaccent -1 778 Lacute -1 667 trademark -1 1000 edotaccent -1 444 Igrave -1 389 Imacron -1 389 Lcaron -1 667 onehalf -1 750 lessequal -1 549 ocircumflex -1 500 ntilde -1 556 Uhungarumlaut -1 722 Eacute -1 667 emacron -1 444 gbreve -1 500 onequarter -1 750 Scaron -1 556 Scommaaccent -1 556 Ohungarumlaut -1 778 degree -1 400 ograve -1 500 Ccaron -1 722 ugrave -1 556 radical -1 549 Dcaron -1 722 rcommaaccent -1 444 Ntilde -1 722 otilde -1 500 Rcommaaccent -1 722 Lcommaaccent -1 667 Atilde -1 722 Aogonek -1 722 Aring -1 722 Otilde -1 778 zdotaccent -1 444 Ecaron -1 667 Iogonek -1 389 kcommaaccent -1 556 minus -1 570 Icircumflex -1 389 ncaron -1 556 tcommaaccent -1 333 logicalnot -1 570 odieresis -1 500 udieresis -1 556 notequal -1 549 gcommaaccent -1 500 eth -1 500 zcaron -1 444 ncommaaccent -1 556 onesuperior -1 300 imacron -1 278 Euro -1 500",
	"Times-Italic": "space 32 250 exclam 33 333 quotedbl 34 420 numbersign 35 500 dollar 36 500 percent 37 833 ampersand 38 778 quoteright 39 333 parenleft 40 333 parenright 41 333 asterisk 42 500 plus 43 675 comma 44 250 hyphen 45 333 period 46 250 slash 47 278 zero 48 500 one 49 500 two 50 500 three 51 500 four 52 500 five 53 500 six 54 500 seven 55 500 eight 56 500 nine 57 500 colon 58 333 semicolon 59 333 less 60 675 equal 61 675 greater 62 675 question 63 500 at 64 920 A 65 611 B 66 611 C 67 667 D 68 722 E 69 611 F 70 611 G 71 722 H 72 722 I 73 333 J 74 444 K 75 667 L 76 556 M 77 833 N 78 667 O 79 722 P 80 611 Q 81 722 R 82 611 S 83 500 T 84 556 U 85 722 V 86 611 W 87 833 X 88 611 Y 89 556 Z 90 556 bracketleft 91 389 backslash 92 278 bracketright 93 389 asciicircum 94 422 underscore 95 500 quoteleft 96 333 a 97 500 b 98 500 c 99 444 d 100 500 e 101 444 f 102 278 g 103 500 h 104 500 i 105 278 j 106 278 k 107 444 l 108 278 m 109 722 n 110 500 o 111 500 p 112 500 q 113 500 r 114 389 s 115 389 t 116 278 u 117 500 v 118 444 w 119 667 x 120 444 y 121 444 z 122 389 braceleft 123 400 bar 124 275 braceright 125 400 asciitilde 126 541 exclamdown 161 389 cent 162 500 sterling 163 500 fraction 164 167 yen 165 500 florin 166 500 section 167 500 currency 168 500 quotesingle 169 214 quotedblleft 170 556 guillemotleft 171 500 guilsinglleft 172 333 guilsinglright 173 333 fi 174 500 fl 175 500 endash 177 500 dagger 178 500 daggerdbl 179 500 periodcentered 180 250 paragraph 182 523 bullet 183 350 quotesinglbase 184 333 quotedblbase 185 556 quotedblright 186 556 guillemotright 187 500 ellipsis 188 889 perthousand 189 1000 questiondown 191 500 grave 193 333 acute 194 333 circumflex 195 333 tilde 196 333 macron 197 333 breve 198 333 dotaccent 199 333 dieresis 200 333 ring 202 333 cedilla 203 333 hungarumlaut 205 333 ogonek 206 333 caron 207 333 emdash 208 889 AE 225 889 ordfeminine 227 276 Lslash 232 556 Oslash 233 722 OE 234 944 ordmasculine 235 310 ae 241 667 dotlessi 245 278 lslash 248 278 oslash 249 500 oe 250 667 germandbls 251 500 Idieresis -1 333 eacute -1 444 abreve -1 500 uhungarumlaut -1 500 ecaron -1 444 Ydieresis -1 556 divide -1 675 Yacute -1 556 Acircumflex -1 611 aacute -1 500 Ucircumflex -1 722 yacute -1 444 scommaaccent -1 389 ecircumflex -1 444 Uring -1 722 Udieresis -1 722 aogonek -1 500 Uacute -1 722 uogonek -1 500 Edieresis -1 611 Dcroat -1 722 commaaccent -1 250 copyright -1 760 Emacron -1 611 ccaron -1 444 aring -1 500 Ncommaaccent -1 667 lacute -1 278 agrave -1 500 Tcommaaccent -1 556 Cacute -1 667 atilde -1 500 Edotaccent -1 611 scaron -1 389 scedilla -1 389 iacute -1 278 lozenge -1 471 Rcaron -1 611 Gcommaaccent -1 722 ucircumflex -1 500 acircumflex -1 500 Amacron -1 611 rcaron -1 389 ccedilla -1 444 Zdotaccent -1 556 Thorn -1 611 Omacron -1 722 Racute -1 611 Sacute -1 500 dcaron -1 544 Umacron -1 722 uring -1 500 threesuperior -1 300 Ograve -1 722 Agrave -1 611 Abreve -1 611 multiply -1 675 uacute -1 500 Tcaron -1 556 partialdiff -1 476 ydieresis -1 444 Nacute -1 667 icircumflex -1 278 Ecircumflex -1 611 adieresis -1 500 edieresis -1 444 cacute -1 444 nacute -1 500 umacron -1 500 Ncaron -1 667 Iacute -1 333 plusminus -1 675 brokenbar -1 275 registered -1 760 Gbreve -1 722 Idotaccent -1 333 summation -1 600 Egrave -1 611 racute -1 389 omacron -1 500 Zacute -1 556 Zcaron -1 556 greaterequal -1 549 Eth -1 722 Ccedilla -1 667 lcommaaccent -1 278 tcaron -1 300 eogonek -1 444 Uogonek -1 722 Aacute -1 611 Adieresis -1 611 egrave -1 444 zacute -1 389 iogonek -1 278 Oacute -1 722 oacute -1 500 amacron -1 500 sacute -1 389 idieresis -1 278 Ocircumflex -1 722 Ugrave -1 722 Delta -1 612 thorn -1 500 twosuperior -1 300 Odieresis -1 722 mu -1 500 igrave -1 278 ohungarumlaut -1 500 Eogonek -1 611 dcroat -1 500 threequarters -1 750 Scedilla -1 500 lcaron -1 300 Kcommaaccent -1 667 Lacute -1 556 trademark -1 980 edotaccent -1 444 Igrave -1 333 Imacron -1 333 Lcaron -1 611 onehalf -1 750 lessequal -1 549 ocircumflex -1 500 ntilde -1 500 Uhungarumlaut -1 722 Eacute -1 611 emacron -1 444 gbreve -1 500 onequarter -1 750 Scaron -1 500 Scommaaccent -1 500 Ohungarumlaut -1 722 degree -1 400 ograve -1 500 Ccaron -1 667 ugrave -1 500 radical -1 453 Dcaron -1 722 rcommaaccent -1 389 Ntilde -1 667 otilde -1 500 Rcommaaccent -1 611 Lcommaaccent -1 556 Atilde -1 611 Aogonek -1 611 Aring -1 611 Otilde -1 722 zdotaccent -1 389 Ecaron -1 611 Iogonek -1 333 kcommaaccent -1 444 minus -1 675 Icircumflex -1 333 ncaron -1 500 tcommaaccent -1 278 logicalnot -1 675 odieresis -1 500 udieresis -1 500 notequal -1 549 gcommaaccent -1 500 eth -1 500 zcaron -1 389 ncommaaccent -1 500 onesuperior -1 300 imacron -1 278 Euro -1 500",
	"Times-BoldItalic": "space 32 250 exclam 33 389 quotedbl 34 555 numbersign 35 500 dollar 36 500 percent 37 833 ampersand 38 778 quoteright 39 333 parenleft 40 333 parenright 41 333 asterisk 42 500 plus 43 570 comma 44 250 hyphen 45 333 period 46 250 slash 47 278 zero 48 500 one 49 500 two 50 500 three 51 500 four 52 500 five 53 500 six 54 500 seven 55 500 eight 56 500 nine 57 500 colon 58 333 semicolon 59 333 less 60 570 equal 61 570 greater 62 570 question 63 500 at 64 832 A 65 667 B 66 667 C 67 667 D 68 722 E 69 667 F 70 667 G 71 722 H 72 778 I 73 389 J 74 500 K 75 667 L 76 611 M 77 889 N 78 722 O 79 722 P 80 611 Q 81 722 R 82 667 S 83 556 T 84 611 U 85 722 V 86 667 W 87 889 X 88 667 Y 89 611 Z 90 611 bracketleft 91 333 backslash 92 278 bracketright 93 333 asciicircum 94 570 underscore 95 500 quoteleft 96 333 a 97 500 b 98 500 c 99 444 d 100 500 e 101 444 f 102 333 g 103 500 h 104 556 i 105 278 j 106 278 k 107 500 l 108 278 m 109 778 n 110 556 o 111 500 p 112 500 q 113 500 r 114 389 s 115 389 t 116 278 u 117 556 v 118 444 w 119 667 x 120 500 y 121 444 z 122 389 braceleft 123 348 bar 124 220 braceright 125 348 asciitilde 126 570 exclamdown 161 389 cent 162 500 sterling 163 500 fraction 164 167 yen 165 500 florin 166 500 section 167 500 currency 168 500 quotesingle 169 278 quotedblleft 170 500 guillemotleft 171 500 guilsinglleft 172 333 guilsinglright 173 333 fi 174 556 fl 175 556 endash 177 500 dagger 178 500 daggerdbl 179 500 periodcentered 180 250 paragraph 182 500 bullet 183 350 quotesinglbase 184 333 quotedblbase 185 500 quotedblright 186 500 guillemotright 187 500 ellipsis 188 1000 perthousand 189 1000 questiondown 191 500 grave 193 333 acute 194 333 circumflex 195 333 tilde 196 333 macron 197 333 breve 198 333 dotaccent 199 333 dieresis 200 333 ring 202 333 cedilla 203 333 hungarumlaut 205 333 ogonek 206 333 caron 207 333 emdash 208 1000 AE 225 944 ordfeminine 227 266 Lslash 232 611 Oslash 233 722 OE 234 944 ordmasculine 235 300 ae 241 722 dotlessi 245 278 lslash 248 278 oslash 249 500 oe 250 722 germandbls 251 500 Idieresis -1 389 eacute -1 444 abreve -1 500 uhungarumlaut -1 556 ecaron -1 444 Ydieresis -1 611 divide -1 570 Yacute -1 611 Acircumflex -1 667 aacute -1 500 Ucircumflex -1 722 yacute -1 444 scommaaccent -1 389 ecircumflex -1 444 Uring -1 722 Udieresis -1 722 aogonek -1 500 Uacute -1 722 uogonek -1 556 Edieresis -1 667 Dcroat -1 722 commaaccent -1 250 copyright -1 747 Emacron -1 667 ccaron -1 444 aring -1 500 Ncommaaccent -1 722 lacute -1 278 agrave -1 500 Tcommaaccent -1 611 Cacute -1 667 atilde -1 500 Edotaccent -1 667 scaron -1 389 scedilla -1 389 iacute -1 278 lozenge -1 494 Rcaron -1 667 Gcommaaccent -1 722 ucircumflex -1 556 acircumflex -1 500 Amacron -1 667 rcaron -1 389 ccedilla -1 444 Zdotaccent -1 611 Thorn -1 611 Omacron -1 722 Racute -1 667 Sacute -1 556 dcaron -1 608 Umacron -1 722 uring -1 556 threesuperior -1 300 Ograve -1 722 Agrave -1 667 Abreve -1 667 multiply -1 570 uacute -1 556 Tcaron -1 611 partialdiff -1 494 ydieresis -1 444 Nacute -1 722 icircumflex -1 278 Ecircumflex -1 667 adieresis -1 500 edieresis -1 444 cacute -1 444 nacute -1 556 umacron -1 556 Ncaron -1 722 Iacute -1 389 plusminus -1 570 brokenbar -1 220 registered -1 747 Gbreve -1 722 Idotaccent -1 389 summation -1 600 Egrave -1 667 racute -1 389 omacron -1 500 Zacute -1 611 Zcaron -1 611 greaterequal -1 549 Eth -1 722 Ccedilla -1 667 lcommaaccent -1 278 tcaron -1 366 eogonek -1 444 Uogonek -1 722 Aacute -1 667 Adieresis -1 667 egrave -1 444 zacute -1 389 iogonek -1 278 Oacute -1 722 oacute -1 500 amacron -1 500 sacute -1 389 idieresis -1 278 Ocircumflex -1 722 Ugrave -1 722 Delta -1 612 thorn -1 500 twosuperior -1 300 Odieresis -1 722 mu -1 576 igrave -1 278 ohungarumlaut -1 500 Eogonek -1 667 dcroat -1 500 threequarters -1 750 Scedilla -1 556 lcaron -1 382 Kcommaaccent -1 667 Lacute -1 611 trademark -1 1000 edotaccent -1 444 Igrave -1 389 Imacron -1 389 Lcaron -1 611 onehalf -1 750 lessequal -1 549 ocircumflex -1 500 ntilde -1 556 Uhungarumlaut -1 722 Eacute -1 667 emacron -1 444 gbreve -1 500 onequarter -1 750 Scaron -1 556 Scommaaccent -1 556 Ohungarumlaut -1 722 degree -1 400 ograve -1 500 Ccaron -1 667 ugrave -1 556 radical -1 549 Dcaron -1 722 rcommaaccent -1 389 Ntilde -1 722 otilde -1 500 Rcommaaccent -1 667 Lcommaaccent -1 611 Atilde -1 667 Aogonek -1 667 Aring -1 667 Otilde -1 722 zdotaccent -1 389 Ecaron -1 667 Iogonek -1 389 kcommaaccent -1 500 minus -1 606 Icircumflex -1 389 ncaron -1 556 tcommaaccent -1 278 logicalnot -1 606 odieresis -1 500 udieresis -1 556 notequal -1 549 gcommaaccent -1 500 eth -1 500 zcaron -1 389 ncommaaccent -1 556 onesuperior -1 300 imacron -1 278 Euro -1 500",
	Symbol: "space 32 250 exclam 33 333 universal 34 713 numbersign 35 500 existential 36 549 percent 37 833 ampersand 38 778 suchthat 39 439 parenleft 40 333 parenright 41 333 asteriskmath 42 500 plus 43 549 comma 44 250 minus 45 549 period 46 250 slash 47 278 zero 48 500 one 49 500 two 50 500 three 51 500 four 52 500 five 53 500 six 54 500 seven 55 500 eight 56 500 nine 57 500 colon 58 278 semicolon 59 278 less 60 549 equal 61 549 greater 62 549 question 63 444 congruent 64 549 Alpha 65 722 Beta 66 667 Chi 67 722 Delta 68 612 Epsilon 69 611 Phi 70 763 Gamma 71 603 Eta 72 722 Iota 73 333 theta1 74 631 Kappa 75 722 Lambda 76 686 Mu 77 889 Nu 78 722 Omicron 79 722 Pi 80 768 Theta 81 741 Rho 82 556 Sigma 83 592 Tau 84 611 Upsilon 85 690 sigma1 86 439 Omega 87 768 Xi 88 645 Psi 89 795 Zeta 90 611 bracketleft 91 333 therefore 92 863 bracketright 93 333 perpendicular 94 658 underscore 95 500 radicalex 96 500 alpha 97 631 beta 98 549 chi 99 549 delta 100 494 epsilon 101 439 phi 102 521 gamma 103 411 eta 104 603 iota 105 329 phi1 106 603 kappa 107 549 lambda 108 549 mu 109 576 nu 110 521 omicron 111 549 pi 112 549 theta 113 521 rho 114 549 sigma 115 603 tau 116 439 upsilon 117 576 omega1 118 713 omega 119 686 xi 120 493 psi 121 686 zeta 122 494 braceleft 123 480 bar 124 200 braceright 125 480 similar 126 549 Euro 160 750 Upsilon1 161 620 minute 162 247 lessequal 163 549 fraction 164 167 infinity 165 713 florin 166 500 club 167 753 diamond 168 753 heart 169 753 spade 170 753 arrowboth 171 1042 arrowleft 172 987 arrowup 173 603 arrowright 174 987 arrowdown 175 603 degree 176 400 plusminus 177 549 second 178 411 greaterequal 179 549 multiply 180 549 proportional 181 713 partialdiff 182 494 bullet 183 460 divide 184 549 notequal 185 549 equivalence 186 549 approxequal 187 549 ellipsis 188 1000 arrowvertex 189 603 arrowhorizex 190 1000 carriagereturn 191 658 aleph 192 823 Ifraktur 193 686 Rfraktur 194 795 weierstrass 195 987 circlemultiply 196 768 circleplus 197 768 emptyset 198 823 intersection 199 768 union 200 768 propersuperset 201 713 reflexsuperset 202 713 notsubset 203 713 propersubset 204 713 reflexsubset 205 713 element 206 713 notelement 207 713 angle 208 768 gradient 209 713 registerserif 210 790 copyrightserif 211 790 trademarkserif 212 890 product 213 823 radical 214 549 dotmath 215 250 logicalnot 216 713 logicaland 217 603 logicalor 218 603 arrowdblboth 219 1042 arrowdblleft 220 987 arrowdblup 221 603 arrowdblright 222 987 arrowdbldown 223 603 lozenge 224 494 angleleft 225 329 registersans 226 790 copyrightsans 227 790 trademarksans 228 786 summation 229 713 parenlefttp 230 384 parenleftex 231 384 parenleftbt 232 384 bracketlefttp 233 384 bracketleftex 234 384 bracketleftbt 235 384 bracelefttp 236 494 braceleftmid 237 494 braceleftbt 238 494 braceex 239 494 angleright 241 329 integral 242 274 integraltp 243 686 integralex 244 686 integralbt 245 686 parenrighttp 246 384 parenrightex 247 384 parenrightbt 248 384 bracketrighttp 249 384 bracketrightex 250 384 bracketrightbt 251 384 bracerighttp 252 494 bracerightmid 253 494 bracerightbt 254 494 apple -1 790",
	ZapfDingbats: "space 32 278 a1 33 974 a2 34 961 a202 35 974 a3 36 980 a4 37 719 a5 38 789 a119 39 790 a118 40 791 a117 41 690 a11 42 960 a12 43 939 a13 44 549 a14 45 855 a15 46 911 a16 47 933 a105 48 911 a17 49 945 a18 50 974 a19 51 755 a20 52 846 a21 53 762 a22 54 761 a23 55 571 a24 56 677 a25 57 763 a26 58 760 a27 59 759 a28 60 754 a6 61 494 a7 62 552 a8 63 537 a9 64 577 a10 65 692 a29 66 786 a30 67 788 a31 68 788 a32 69 790 a33 70 793 a34 71 794 a35 72 816 a36 73 823 a37 74 789 a38 75 841 a39 76 823 a40 77 833 a41 78 816 a42 79 831 a43 80 923 a44 81 744 a45 82 723 a46 83 749 a47 84 790 a48 85 792 a49 86 695 a50 87 776 a51 88 768 a52 89 792 a53 90 759 a54 91 707 a55 92 708 a56 93 682 a57 94 701 a58 95 826 a59 96 815 a60 97 789 a61 98 789 a62 99 707 a63 100 687 a64 101 696 a65 102 689 a66 103 786 a67 104 787 a68 105 713 a69 106 791 a70 107 785 a71 108 791 a72 109 873 a73 110 761 a74 111 762 a203 112 762 a75 113 759 a204 114 759 a76 115 892 a77 116 892 a78 117 788 a79 118 784 a81 119 438 a82 120 138 a83 121 277 a84 122 415 a97 123 392 a98 124 392 a99 125 668 a100 126 668 a89 128 390 a90 129 390 a93 130 317 a94 131 317 a91 132 276 a92 133 276 a205 134 509 a85 135 509 a206 136 410 a86 137 410 a87 138 234 a88 139 234 a95 140 334 a96 141 334 a101 161 732 a102 162 544 a103 163 544 a104 164 910 a106 165 667 a107 166 760 a108 167 760 a112 168 776 a111 169 595 a110 170 694 a109 171 626 a120 172 788 a121 173 788 a122 174 788 a123 175 788 a124 176 788 a125 177 788 a126 178 788 a127 179 788 a128 180 788 a129 181 788 a130 182 788 a131 183 788 a132 184 788 a133 185 788 a134 186 788 a135 187 788 a136 188 788 a137 189 788 a138 190 788 a139 191 788 a140 192 788 a141 193 788 a142 194 788 a143 195 788 a144 196 788 a145 197 788 a146 198 788 a147 199 788 a148 200 788 a149 201 788 a150 202 788 a151 203 788 a152 204 788 a153 205 788 a154 206 788 a155 207 788 a156 208 788 a157 209 788 a158 210 788 a159 211 788 a160 212 894 a161 213 838 a163 214 1016 a164 215 458 a196 216 748 a165 217 924 a192 218 748 a166 219 918 a167 220 927 a168 221 928 a169 222 928 a170 223 834 a171 224 873 a172 225 828 a173 226 924 a162 227 924 a174 228 917 a175 229 930 a176 230 931 a177 231 463 a178 232 883 a179 233 836 a193 234 836 a180 235 867 a199 236 867 a181 237 696 a200 238 696 a182 239 874 a201 241 874 a183 242 760 a184 243 946 a197 244 771 a185 245 865 a194 246 771 a198 247 888 a186 248 967 a195 249 888 a187 250 831 a188 251 873 a189 252 927 a190 253 970 a191 254 918"
};
//#endregion
//#region ../document-kit/src/ream/pdf-reader/dingbats.ts
/**
* The character a dingbat's glyph NAME stands for — `a38` is ✫ — for a font
* that names its glyphs through `/Differences` (§9.6.6.1).
*
* @param name The glyph name.
*/
function dingbatChar(name) {
	const found = /^a(\d{1,3})$/u.exec(name);
	const cp = found ? BY_NAME.get(Number(found[1])) : void 0;
	return cp === void 0 ? void 0 : String.fromCodePoint(cp);
}
/** Code, the number in its `aNN` name, the character. */
var DINGBATS = [
	[
		33,
		1,
		9985
	],
	[
		34,
		2,
		9986
	],
	[
		35,
		202,
		9987
	],
	[
		36,
		3,
		9988
	],
	[
		37,
		4,
		9742
	],
	[
		38,
		5,
		9990
	],
	[
		39,
		119,
		9991
	],
	[
		40,
		118,
		9992
	],
	[
		41,
		117,
		9993
	],
	[
		42,
		11,
		9755
	],
	[
		43,
		12,
		9758
	],
	[
		44,
		13,
		9996
	],
	[
		45,
		14,
		9997
	],
	[
		46,
		15,
		9998
	],
	[
		47,
		16,
		9999
	],
	[
		48,
		105,
		1e4
	],
	[
		49,
		17,
		10001
	],
	[
		50,
		18,
		10002
	],
	[
		51,
		19,
		10003
	],
	[
		52,
		20,
		10004
	],
	[
		53,
		21,
		10005
	],
	[
		54,
		22,
		10006
	],
	[
		55,
		23,
		10007
	],
	[
		56,
		24,
		10008
	],
	[
		57,
		25,
		10009
	],
	[
		58,
		26,
		10010
	],
	[
		59,
		27,
		10011
	],
	[
		60,
		28,
		10012
	],
	[
		61,
		6,
		10013
	],
	[
		62,
		7,
		10014
	],
	[
		63,
		8,
		10015
	],
	[
		64,
		9,
		10016
	],
	[
		65,
		10,
		10017
	],
	[
		66,
		29,
		10018
	],
	[
		67,
		30,
		10019
	],
	[
		68,
		31,
		10020
	],
	[
		69,
		32,
		10021
	],
	[
		70,
		33,
		10022
	],
	[
		71,
		34,
		10023
	],
	[
		72,
		35,
		9733
	],
	[
		73,
		36,
		10025
	],
	[
		74,
		37,
		10026
	],
	[
		75,
		38,
		10027
	],
	[
		76,
		39,
		10028
	],
	[
		77,
		40,
		10029
	],
	[
		78,
		41,
		10030
	],
	[
		79,
		42,
		10031
	],
	[
		80,
		43,
		10032
	],
	[
		81,
		44,
		10033
	],
	[
		82,
		45,
		10034
	],
	[
		83,
		46,
		10035
	],
	[
		84,
		47,
		10036
	],
	[
		85,
		48,
		10037
	],
	[
		86,
		49,
		10038
	],
	[
		87,
		50,
		10039
	],
	[
		88,
		51,
		10040
	],
	[
		89,
		52,
		10041
	],
	[
		90,
		53,
		10042
	],
	[
		91,
		54,
		10043
	],
	[
		92,
		55,
		10044
	],
	[
		93,
		56,
		10045
	],
	[
		94,
		57,
		10046
	],
	[
		95,
		58,
		10047
	],
	[
		96,
		59,
		10048
	],
	[
		97,
		60,
		10049
	],
	[
		98,
		61,
		10050
	],
	[
		99,
		62,
		10051
	],
	[
		100,
		63,
		10052
	],
	[
		101,
		64,
		10053
	],
	[
		102,
		65,
		10054
	],
	[
		103,
		66,
		10055
	],
	[
		104,
		67,
		10056
	],
	[
		105,
		68,
		10057
	],
	[
		106,
		69,
		10058
	],
	[
		107,
		70,
		10059
	],
	[
		108,
		71,
		9679
	],
	[
		109,
		72,
		10061
	],
	[
		110,
		73,
		9632
	],
	[
		111,
		74,
		10063
	],
	[
		112,
		203,
		10064
	],
	[
		113,
		75,
		10065
	],
	[
		114,
		204,
		10066
	],
	[
		115,
		76,
		9650
	],
	[
		116,
		77,
		9660
	],
	[
		117,
		78,
		9670
	],
	[
		118,
		79,
		10070
	],
	[
		119,
		81,
		9687
	],
	[
		120,
		82,
		10072
	],
	[
		121,
		83,
		10073
	],
	[
		122,
		84,
		10074
	],
	[
		123,
		97,
		10075
	],
	[
		124,
		98,
		10076
	],
	[
		125,
		99,
		10077
	],
	[
		126,
		100,
		10078
	],
	[
		128,
		89,
		63703
	],
	[
		129,
		90,
		63704
	],
	[
		130,
		93,
		63705
	],
	[
		131,
		94,
		63706
	],
	[
		132,
		91,
		63707
	],
	[
		133,
		92,
		63708
	],
	[
		134,
		205,
		63709
	],
	[
		135,
		85,
		63710
	],
	[
		136,
		206,
		63711
	],
	[
		137,
		86,
		63712
	],
	[
		138,
		87,
		63713
	],
	[
		139,
		88,
		63714
	],
	[
		140,
		95,
		63715
	],
	[
		141,
		96,
		63716
	],
	[
		161,
		101,
		10081
	],
	[
		162,
		102,
		10082
	],
	[
		163,
		103,
		10083
	],
	[
		164,
		104,
		10084
	],
	[
		165,
		106,
		10085
	],
	[
		166,
		107,
		10086
	],
	[
		167,
		108,
		10087
	],
	[
		168,
		112,
		9827
	],
	[
		169,
		111,
		9830
	],
	[
		170,
		110,
		9829
	],
	[
		171,
		109,
		9824
	],
	[
		172,
		120,
		9312
	],
	[
		173,
		121,
		9313
	],
	[
		174,
		122,
		9314
	],
	[
		175,
		123,
		9315
	],
	[
		176,
		124,
		9316
	],
	[
		177,
		125,
		9317
	],
	[
		178,
		126,
		9318
	],
	[
		179,
		127,
		9319
	],
	[
		180,
		128,
		9320
	],
	[
		181,
		129,
		9321
	],
	[
		182,
		130,
		10102
	],
	[
		183,
		131,
		10103
	],
	[
		184,
		132,
		10104
	],
	[
		185,
		133,
		10105
	],
	[
		186,
		134,
		10106
	],
	[
		187,
		135,
		10107
	],
	[
		188,
		136,
		10108
	],
	[
		189,
		137,
		10109
	],
	[
		190,
		138,
		10110
	],
	[
		191,
		139,
		10111
	],
	[
		192,
		140,
		10112
	],
	[
		193,
		141,
		10113
	],
	[
		194,
		142,
		10114
	],
	[
		195,
		143,
		10115
	],
	[
		196,
		144,
		10116
	],
	[
		197,
		145,
		10117
	],
	[
		198,
		146,
		10118
	],
	[
		199,
		147,
		10119
	],
	[
		200,
		148,
		10120
	],
	[
		201,
		149,
		10121
	],
	[
		202,
		150,
		10122
	],
	[
		203,
		151,
		10123
	],
	[
		204,
		152,
		10124
	],
	[
		205,
		153,
		10125
	],
	[
		206,
		154,
		10126
	],
	[
		207,
		155,
		10127
	],
	[
		208,
		156,
		10128
	],
	[
		209,
		157,
		10129
	],
	[
		210,
		158,
		10130
	],
	[
		211,
		159,
		10131
	],
	[
		212,
		160,
		10132
	],
	[
		213,
		161,
		8594
	],
	[
		214,
		163,
		8596
	],
	[
		215,
		164,
		8597
	],
	[
		216,
		196,
		10136
	],
	[
		217,
		165,
		10137
	],
	[
		218,
		192,
		10138
	],
	[
		219,
		166,
		10139
	],
	[
		220,
		167,
		10140
	],
	[
		221,
		168,
		10141
	],
	[
		222,
		169,
		10142
	],
	[
		223,
		170,
		10143
	],
	[
		224,
		171,
		10144
	],
	[
		225,
		172,
		10145
	],
	[
		226,
		173,
		10146
	],
	[
		227,
		162,
		10147
	],
	[
		228,
		174,
		10148
	],
	[
		229,
		175,
		10149
	],
	[
		230,
		176,
		10150
	],
	[
		231,
		177,
		10151
	],
	[
		232,
		178,
		10152
	],
	[
		233,
		179,
		10153
	],
	[
		234,
		193,
		10154
	],
	[
		235,
		180,
		10155
	],
	[
		236,
		199,
		10156
	],
	[
		237,
		181,
		10157
	],
	[
		238,
		200,
		10158
	],
	[
		239,
		182,
		10159
	],
	[
		241,
		201,
		10161
	],
	[
		242,
		183,
		10162
	],
	[
		243,
		184,
		10163
	],
	[
		244,
		197,
		10164
	],
	[
		245,
		185,
		10165
	],
	[
		246,
		194,
		10166
	],
	[
		247,
		198,
		10167
	],
	[
		248,
		186,
		10168
	],
	[
		249,
		195,
		10169
	],
	[
		250,
		187,
		10170
	],
	[
		251,
		188,
		10171
	],
	[
		252,
		189,
		10172
	],
	[
		253,
		190,
		10173
	],
	[
		254,
		191,
		10174
	]
];
new Map(DINGBATS.map(([code, , cp]) => [code, cp]));
var BY_NAME = new Map(DINGBATS.map(([, name, cp]) => [name, cp]));
//#endregion
//#region ../document-kit/src/ream/pdf-reader/glyph-names.ts
/** Glyph name → the text it stands for. */
var GLYPHS = {
	AE: "Æ",
	Aacute: "Á",
	Abreve: "Ă",
	Acaron: "Ǎ",
	Acircumflex: "Â",
	Adieresis: "Ä",
	Adotaccent: "Ȧ",
	Agrave: "À",
	Alpha: "Α",
	Amacron: "Ā",
	Aogonek: "Ą",
	Aring: "Å",
	Atilde: "Ã",
	Bdotaccent: "Ḃ",
	Beta: "Β",
	Cacute: "Ć",
	Ccaron: "Č",
	Ccedilla: "Ç",
	Ccircumflex: "Ĉ",
	Cdotaccent: "Ċ",
	Chi: "Χ",
	Dcaron: "Ď",
	Dcedilla: "Ḑ",
	Ddotaccent: "Ḋ",
	Delta: "∆",
	Eacute: "É",
	Ebreve: "Ĕ",
	Ecaron: "Ě",
	Ecedilla: "Ȩ",
	Ecircumflex: "Ê",
	Edieresis: "Ë",
	Edotaccent: "Ė",
	Egrave: "È",
	Emacron: "Ē",
	Eogonek: "Ę",
	Epsilon: "Ε",
	Eta: "Η",
	Eth: "Ð",
	Etilde: "Ẽ",
	Euro: "€",
	Fdotaccent: "Ḟ",
	Gacute: "Ǵ",
	Gamma: "Γ",
	Gbreve: "Ğ",
	Gcaron: "Ǧ",
	Gcedilla: "Ģ",
	Gcircumflex: "Ĝ",
	Gdotaccent: "Ġ",
	Gmacron: "Ḡ",
	Hcaron: "Ȟ",
	Hcedilla: "Ḩ",
	Hcircumflex: "Ĥ",
	Hdieresis: "Ḧ",
	Hdotaccent: "Ḣ",
	Iacute: "Í",
	Ibreve: "Ĭ",
	Icaron: "Ǐ",
	Icircumflex: "Î",
	Idieresis: "Ï",
	Idotaccent: "İ",
	Ifractur: "ℑ",
	Igrave: "Ì",
	Imacron: "Ī",
	Iogonek: "Į",
	Iota: "Ι",
	Itilde: "Ĩ",
	Jcircumflex: "Ĵ",
	Kacute: "Ḱ",
	Kappa: "Κ",
	Kcaron: "Ǩ",
	Kcedilla: "Ķ",
	Lacute: "Ĺ",
	Lambda: "Λ",
	Lcaron: "Ľ",
	Lcedilla: "Ļ",
	Lslash: "Ł",
	Macute: "Ḿ",
	Mdotaccent: "Ṁ",
	Mu: "Μ",
	Nacute: "Ń",
	Ncaron: "Ň",
	Ncedilla: "Ņ",
	Ndotaccent: "Ṅ",
	Ngrave: "Ǹ",
	Ntilde: "Ñ",
	Nu: "Ν",
	OE: "Œ",
	Oacute: "Ó",
	Obreve: "Ŏ",
	Ocaron: "Ǒ",
	Ocircumflex: "Ô",
	Odieresis: "Ö",
	Odotaccent: "Ȯ",
	Ograve: "Ò",
	Ohungarumlaut: "Ő",
	Omacron: "Ō",
	Omega: "Ω",
	Omicron: "Ο",
	Oogonek: "Ǫ",
	Oslash: "Ø",
	Otilde: "Õ",
	Pacute: "Ṕ",
	Pdotaccent: "Ṗ",
	Phi: "Φ",
	Pi: "Π",
	Psi: "Ψ",
	Racute: "Ŕ",
	Rcaron: "Ř",
	Rcedilla: "Ŗ",
	Rdotaccent: "Ṙ",
	Rfractur: "ℜ",
	Rho: "Ρ",
	Sacute: "Ś",
	Scaron: "Š",
	Scedilla: "Ş",
	Scircumflex: "Ŝ",
	Sdotaccent: "Ṡ",
	Sigma: "Σ",
	Tau: "Τ",
	Tcaron: "Ť",
	Tcedilla: "Ţ",
	Tdotaccent: "Ṫ",
	Theta: "Θ",
	Thorn: "Þ",
	Uacute: "Ú",
	Ubreve: "Ŭ",
	Ucaron: "Ǔ",
	Ucircumflex: "Û",
	Udieresis: "Ü",
	Ugrave: "Ù",
	Uhungarumlaut: "Ű",
	Umacron: "Ū",
	Uogonek: "Ų",
	Upsilon: "Υ",
	Upsilon1: "ϒ",
	Uring: "Ů",
	Utilde: "Ũ",
	Vtilde: "Ṽ",
	Wacute: "Ẃ",
	Wcircumflex: "Ŵ",
	Wdieresis: "Ẅ",
	Wdotaccent: "Ẇ",
	Wgrave: "Ẁ",
	Xdieresis: "Ẍ",
	Xdotaccent: "Ẋ",
	Xi: "Ξ",
	Yacute: "Ý",
	Ycircumflex: "Ŷ",
	Ydieresis: "Ÿ",
	Ydotaccent: "Ẏ",
	Ygrave: "Ỳ",
	Ymacron: "Ȳ",
	Ytilde: "Ỹ",
	Zacute: "Ź",
	Zcaron: "Ž",
	Zcircumflex: "Ẑ",
	Zdotaccent: "Ż",
	Zeta: "Ζ",
	aacute: "á",
	abreve: "ă",
	acaron: "ǎ",
	acircumflex: "â",
	acute: "´",
	adieresis: "ä",
	adotaccent: "ȧ",
	ae: "æ",
	agrave: "à",
	aleph: "ℵ",
	alpha: "α",
	amacron: "ā",
	ampersand: "&",
	angbracketleft: "⟨",
	angbracketright: "⟩",
	angle: "∠",
	angleleft: "〈",
	angleright: "〉",
	aogonek: "ą",
	approxequal: "≈",
	aring: "å",
	arrowboth: "↔",
	arrowbothv: "↕",
	arrowdblboth: "⇔",
	arrowdblbothv: "⇕",
	arrowdbldown: "⇓",
	arrowdblleft: "⇐",
	arrowdblright: "⇒",
	arrowdblup: "⇑",
	arrowdown: "↓",
	arrowleft: "←",
	arrownortheast: "↗",
	arrownorthwest: "↖",
	arrowright: "→",
	arrowsoutheast: "↘",
	arrowsouthwest: "↙",
	arrowup: "↑",
	arrowupdn: "↕",
	asciicircum: "^",
	asciitilde: "~",
	asterisk: "*",
	asteriskmath: "∗",
	at: "@",
	atilde: "ã",
	backslash: "\\",
	bar: "|",
	bardbl: "‖",
	bdotaccent: "ḃ",
	beta: "β",
	braceleft: "{",
	braceright: "}",
	bracketleft: "[",
	bracketright: "]",
	breve: "˘",
	brokenbar: "¦",
	bullet: "•",
	cacute: "ć",
	caron: "ˇ",
	ccaron: "č",
	ccedilla: "ç",
	ccircumflex: "ĉ",
	cdotaccent: "ċ",
	cedilla: "¸",
	ceilingleft: "⌈",
	ceilingright: "⌉",
	cent: "¢",
	chi: "χ",
	circlecopyrt: "◯",
	circledivide: "⊘",
	circledot: "⊙",
	circleminus: "⊖",
	circlemultiply: "⊗",
	circleplus: "⊕",
	circumflex: "ˆ",
	club: "♣",
	colon: ":",
	comma: ",",
	congruent: "≅",
	coproduct: "⨿",
	copyright: "©",
	currency: "¤",
	dagger: "†",
	daggerdbl: "‡",
	dcaron: "ď",
	dcedilla: "ḑ",
	ddotaccent: "ḋ",
	degree: "°",
	delta: "δ",
	diamond: "♢",
	diamondmath: "⋄",
	dieresis: "¨",
	divide: "÷",
	dollar: "$",
	dotaccent: "˙",
	dotlessi: "ı",
	dotlessj: "ȷ",
	dotmath: "⋅",
	eacute: "é",
	ebreve: "ĕ",
	ecaron: "ě",
	ecedilla: "ȩ",
	ecircumflex: "ê",
	edieresis: "ë",
	edotaccent: "ė",
	egrave: "è",
	eight: "8",
	element: "∈",
	ellipsis: "…",
	emacron: "ē",
	emdash: "—",
	emptyset: "∅",
	endash: "–",
	eogonek: "ę",
	epsilon: "ε",
	epsilon1: "ϵ",
	equal: "=",
	equivalence: "≡",
	equivasymptotic: "≍",
	eta: "η",
	eth: "ð",
	etilde: "ẽ",
	euro: "€",
	exclam: "!",
	exclamdown: "¡",
	existential: "∃",
	fdotaccent: "ḟ",
	ff: "ﬀ",
	ffi: "ﬃ",
	ffl: "ﬄ",
	fi: "ﬁ",
	five: "5",
	fl: "ﬂ",
	flat: "♭",
	floorleft: "⌊",
	floorright: "⌋",
	florin: "ƒ",
	follows: "≻",
	followsequal: "⪰",
	four: "4",
	fraction: "⁄",
	gacute: "ǵ",
	gamma: "γ",
	gbreve: "ğ",
	gcaron: "ǧ",
	gcedilla: "ģ",
	gcircumflex: "ĝ",
	gdotaccent: "ġ",
	germandbls: "ß",
	gmacron: "ḡ",
	gradient: "∇",
	grave: "`",
	greater: ">",
	greaterequal: "≥",
	greatermuch: "≫",
	guillemotleft: "«",
	guillemotright: "»",
	guilsinglleft: "‹",
	guilsinglright: "›",
	hcaron: "ȟ",
	hcedilla: "ḩ",
	hcircumflex: "ĥ",
	hdieresis: "ḧ",
	hdotaccent: "ḣ",
	heart: "♡",
	hungarumlaut: "˝",
	hyphen: "-",
	iacute: "í",
	ibreve: "ĭ",
	icaron: "ǐ",
	icircumflex: "î",
	idieresis: "ï",
	igrave: "ì",
	infinity: "∞",
	integral: "∫",
	imacron: "ī",
	intersection: "∩",
	intersectionsq: "⊓",
	iogonek: "į",
	iota: "ι",
	itilde: "ĩ",
	jcaron: "ǰ",
	jcircumflex: "ĵ",
	kacute: "ḱ",
	kappa: "κ",
	kcaron: "ǩ",
	kcedilla: "ķ",
	lacute: "ĺ",
	lambda: "λ",
	latticetop: "⊤",
	lcaron: "ľ",
	lcedilla: "ļ",
	less: "<",
	lessequal: "≤",
	lessmuch: "≪",
	logicaland: "∧",
	logicalnot: "¬",
	logicalor: "∨",
	lozenge: "◊",
	lscript: "ℓ",
	lslash: "ł",
	macron: "¯",
	macute: "ḿ",
	mapsto: "↦",
	mdotaccent: "ṁ",
	minus: "−",
	minusplus: "∓",
	mu: "µ",
	multiply: "×",
	nabla: "∇",
	nacute: "ń",
	natural: "♮",
	nbspace: "\xA0",
	ncaron: "ň",
	ncedilla: "ņ",
	ndotaccent: "ṅ",
	negationslash: "̸",
	ngrave: "ǹ",
	nine: "9",
	notelement: "∉",
	notequal: "≠",
	notsubset: "⊄",
	ntilde: "ñ",
	nu: "ν",
	numbersign: "#",
	oacute: "ó",
	obreve: "ŏ",
	ocaron: "ǒ",
	ocircumflex: "ô",
	odieresis: "ö",
	odotaccent: "ȯ",
	oe: "œ",
	ogonek: "˛",
	ograve: "ò",
	ohungarumlaut: "ő",
	omacron: "ō",
	omega: "ω",
	omega1: "ϖ",
	omicron: "ο",
	one: "1",
	onehalf: "½",
	onequarter: "¼",
	onesuperior: "¹",
	oogonek: "ǫ",
	openbullet: "◦",
	ordfeminine: "ª",
	ordmasculine: "º",
	oslash: "ø",
	otilde: "õ",
	owner: "∋",
	pacute: "ṕ",
	paragraph: "¶",
	parenleft: "(",
	parenright: ")",
	partialdiff: "∂",
	pdotaccent: "ṗ",
	percent: "%",
	period: ".",
	periodcentered: "·",
	perpendicular: "⊥",
	perthousand: "‰",
	phi: "φ",
	phi1: "ϕ",
	pi: "π",
	pi1: "ϖ",
	plus: "+",
	plusminus: "±",
	precedes: "≺",
	precedesequal: "⪯",
	prime: "′",
	product: "∏",
	propersubset: "⊂",
	propersuperset: "⊃",
	proportional: "∝",
	psi: "ψ",
	question: "?",
	questiondown: "¿",
	quotedbl: "\"",
	quotedblbase: "„",
	quotedblleft: "“",
	quotedblright: "”",
	quoteleft: "‘",
	quoteright: "’",
	quotesinglbase: "‚",
	quotesingle: "'",
	radical: "√",
	racute: "ŕ",
	rcaron: "ř",
	rcedilla: "ŗ",
	rdotaccent: "ṙ",
	reflexsubset: "⊆",
	reflexsuperset: "⊇",
	registered: "®",
	rho: "ρ",
	rho1: "ϱ",
	ring: "˚",
	sacute: "ś",
	scaron: "š",
	scedilla: "ş",
	scircumflex: "ŝ",
	sdotaccent: "ṡ",
	section: "§",
	semicolon: ";",
	seven: "7",
	sfthyphen: "­",
	sharp: "♯",
	sigma: "σ",
	sigma1: "ς",
	similar: "∼",
	similarequal: "≃",
	six: "6",
	slash: "/",
	softhyphen: "­",
	space: " ",
	spade: "♠",
	star: "⋆",
	sterling: "£",
	subsetsqequal: "⊑",
	suchthat: "∋",
	summation: "∑",
	supersetsqequal: "⊒",
	tau: "τ",
	tcaron: "ť",
	tcedilla: "ţ",
	tdieresis: "ẗ",
	tdotaccent: "ṫ",
	therefore: "∴",
	theta: "θ",
	theta1: "ϑ",
	thorn: "þ",
	three: "3",
	threequarters: "¾",
	threesuperior: "³",
	tilde: "˜",
	trademark: "™",
	triangle: "△",
	triangleinv: "▽",
	triangleleft: "◁",
	triangleright: "▷",
	turnstileleft: "⊢",
	turnstileright: "⊣",
	two: "2",
	twosuperior: "²",
	uacute: "ú",
	ubreve: "ŭ",
	ucaron: "ǔ",
	ucircumflex: "û",
	udieresis: "ü",
	ugrave: "ù",
	uhungarumlaut: "ű",
	umacron: "ū",
	underscore: "_",
	union: "∪",
	unionmulti: "⊎",
	unionsq: "⊔",
	universal: "∀",
	uogonek: "ų",
	upsilon: "υ",
	uring: "ů",
	utilde: "ũ",
	vtilde: "ṽ",
	wacute: "ẃ",
	wcircumflex: "ŵ",
	wdieresis: "ẅ",
	wdotaccent: "ẇ",
	weierstrass: "℘",
	wgrave: "ẁ",
	wreathproduct: "≀",
	wring: "ẘ",
	xdieresis: "ẍ",
	xdotaccent: "ẋ",
	xi: "ξ",
	yacute: "ý",
	ycircumflex: "ŷ",
	ydieresis: "ÿ",
	ydotaccent: "ẏ",
	yen: "¥",
	ygrave: "ỳ",
	ymacron: "ȳ",
	yring: "ẙ",
	ytilde: "ỹ",
	zacute: "ź",
	zcaron: "ž",
	zcircumflex: "ẑ",
	zdotaccent: "ż",
	zero: "0",
	zeta: "ζ"
};
var CYRILLIC = /* @__PURE__ */ new Map([
	["afii10023", 1025],
	["Iocyrillic", 1025],
	["afii10051", 1026],
	["Djecyrillic", 1026],
	["afii10052", 1027],
	["Gjecyrillic", 1027],
	["afii10053", 1028],
	["Ecyrillic", 1028],
	["afii10054", 1029],
	["Dzecyrillic", 1029],
	["afii10055", 1030],
	["Icyrillic", 1030],
	["afii10056", 1031],
	["Yicyrillic", 1031],
	["afii10057", 1032],
	["Jecyrillic", 1032],
	["afii10058", 1033],
	["Ljecyrillic", 1033],
	["afii10059", 1034],
	["Njecyrillic", 1034],
	["afii10060", 1035],
	["Tshecyrillic", 1035],
	["afii10061", 1036],
	["Kjecyrillic", 1036],
	["afii10062", 1038],
	["Ushortcyrillic", 1038],
	["afii10145", 1039],
	["Dzhecyrillic", 1039],
	["Acyrillic", 1040],
	["afii10017", 1040],
	["afii10018", 1041],
	["Becyrillic", 1041],
	["afii10019", 1042],
	["Vecyrillic", 1042],
	["afii10020", 1043],
	["Gecyrillic", 1043],
	["afii10021", 1044],
	["Decyrillic", 1044],
	["afii10022", 1045],
	["Iecyrillic", 1045],
	["afii10024", 1046],
	["Zhecyrillic", 1046],
	["afii10025", 1047],
	["Zecyrillic", 1047],
	["afii10026", 1048],
	["Iicyrillic", 1048],
	["afii10027", 1049],
	["Iishortcyrillic", 1049],
	["afii10028", 1050],
	["Kacyrillic", 1050],
	["afii10029", 1051],
	["Elcyrillic", 1051],
	["afii10030", 1052],
	["Emcyrillic", 1052],
	["afii10031", 1053],
	["Encyrillic", 1053],
	["afii10032", 1054],
	["Ocyrillic", 1054],
	["afii10033", 1055],
	["Pecyrillic", 1055],
	["afii10034", 1056],
	["Ercyrillic", 1056],
	["afii10035", 1057],
	["Escyrillic", 1057],
	["afii10036", 1058],
	["Tecyrillic", 1058],
	["afii10037", 1059],
	["Ucyrillic", 1059],
	["afii10038", 1060],
	["Efcyrillic", 1060],
	["afii10039", 1061],
	["Khacyrillic", 1061],
	["afii10040", 1062],
	["Tsecyrillic", 1062],
	["afii10041", 1063],
	["Checyrillic", 1063],
	["afii10042", 1064],
	["Shacyrillic", 1064],
	["afii10043", 1065],
	["Shchacyrillic", 1065],
	["afii10044", 1066],
	["Hardsigncyrillic", 1066],
	["afii10045", 1067],
	["Yericyrillic", 1067],
	["afii10046", 1068],
	["Softsigncyrillic", 1068],
	["afii10047", 1069],
	["Ereversedcyrillic", 1069],
	["afii10048", 1070],
	["IUcyrillic", 1070],
	["afii10049", 1071],
	["IAcyrillic", 1071],
	["acyrillic", 1072],
	["afii10065", 1072],
	["afii10066", 1073],
	["becyrillic", 1073],
	["afii10067", 1074],
	["vecyrillic", 1074],
	["afii10068", 1075],
	["gecyrillic", 1075],
	["afii10069", 1076],
	["decyrillic", 1076],
	["afii10070", 1077],
	["iecyrillic", 1077],
	["afii10072", 1078],
	["zhecyrillic", 1078],
	["afii10073", 1079],
	["zecyrillic", 1079],
	["afii10074", 1080],
	["iicyrillic", 1080],
	["afii10075", 1081],
	["iishortcyrillic", 1081],
	["afii10076", 1082],
	["kacyrillic", 1082],
	["afii10077", 1083],
	["elcyrillic", 1083],
	["afii10078", 1084],
	["emcyrillic", 1084],
	["afii10079", 1085],
	["encyrillic", 1085],
	["afii10080", 1086],
	["ocyrillic", 1086],
	["afii10081", 1087],
	["pecyrillic", 1087],
	["afii10082", 1088],
	["ercyrillic", 1088],
	["afii10083", 1089],
	["escyrillic", 1089],
	["afii10084", 1090],
	["tecyrillic", 1090],
	["afii10085", 1091],
	["ucyrillic", 1091],
	["afii10086", 1092],
	["efcyrillic", 1092],
	["afii10087", 1093],
	["khacyrillic", 1093],
	["afii10088", 1094],
	["tsecyrillic", 1094],
	["afii10089", 1095],
	["checyrillic", 1095],
	["afii10090", 1096],
	["shacyrillic", 1096],
	["afii10091", 1097],
	["shchacyrillic", 1097],
	["afii10092", 1098],
	["hardsigncyrillic", 1098],
	["afii10093", 1099],
	["yericyrillic", 1099],
	["afii10094", 1100],
	["softsigncyrillic", 1100],
	["afii10095", 1101],
	["ereversedcyrillic", 1101],
	["afii10096", 1102],
	["iucyrillic", 1102],
	["afii10097", 1103],
	["iacyrillic", 1103],
	["afii10071", 1105],
	["iocyrillic", 1105],
	["afii10099", 1106],
	["djecyrillic", 1106],
	["afii10100", 1107],
	["gjecyrillic", 1107],
	["afii10101", 1108],
	["ecyrillic", 1108],
	["afii10102", 1109],
	["dzecyrillic", 1109],
	["afii10103", 1110],
	["icyrillic", 1110],
	["afii10104", 1111],
	["yicyrillic", 1111],
	["afii10105", 1112],
	["jecyrillic", 1112],
	["afii10106", 1113],
	["ljecyrillic", 1113],
	["afii10107", 1114],
	["njecyrillic", 1114],
	["afii10108", 1115],
	["tshecyrillic", 1115],
	["afii10109", 1116],
	["kjecyrillic", 1116],
	["afii10110", 1118],
	["ushortcyrillic", 1118],
	["afii10193", 1119],
	["dzhecyrillic", 1119],
	["Omegacyrillic", 1120],
	["omegacyrillic", 1121],
	["afii10146", 1122],
	["Yatcyrillic", 1122],
	["afii10194", 1123],
	["yatcyrillic", 1123],
	["Eiotifiedcyrillic", 1124],
	["eiotifiedcyrillic", 1125],
	["Yuslittlecyrillic", 1126],
	["yuslittlecyrillic", 1127],
	["Yuslittleiotifiedcyrillic", 1128],
	["yuslittleiotifiedcyrillic", 1129],
	["Yusbigcyrillic", 1130],
	["yusbigcyrillic", 1131],
	["Yusbigiotifiedcyrillic", 1132],
	["yusbigiotifiedcyrillic", 1133],
	["Ksicyrillic", 1134],
	["ksicyrillic", 1135],
	["Psicyrillic", 1136],
	["psicyrillic", 1137],
	["afii10147", 1138],
	["Fitacyrillic", 1138],
	["afii10195", 1139],
	["fitacyrillic", 1139],
	["afii10148", 1140],
	["Izhitsacyrillic", 1140],
	["afii10196", 1141],
	["izhitsacyrillic", 1141],
	["Izhitsadblgravecyrillic", 1142],
	["izhitsadblgravecyrillic", 1143],
	["Ukcyrillic", 1144],
	["ukcyrillic", 1145],
	["Omegaroundcyrillic", 1146],
	["omegaroundcyrillic", 1147],
	["Omegatitlocyrillic", 1148],
	["omegatitlocyrillic", 1149],
	["Otcyrillic", 1150],
	["otcyrillic", 1151],
	["Koppacyrillic", 1152],
	["koppacyrillic", 1153],
	["thousandcyrillic", 1154],
	["titlocyrilliccmb", 1155],
	["palatalizationcyrilliccmb", 1156],
	["dasiapneumatacyrilliccmb", 1157],
	["psilipneumatacyrilliccmb", 1158],
	["afii10050", 1168],
	["Gheupturncyrillic", 1168],
	["afii10098", 1169],
	["gheupturncyrillic", 1169],
	["Ghestrokecyrillic", 1170],
	["ghestrokecyrillic", 1171],
	["Ghemiddlehookcyrillic", 1172],
	["ghemiddlehookcyrillic", 1173],
	["Zhedescendercyrillic", 1174],
	["zhedescendercyrillic", 1175],
	["Zedescendercyrillic", 1176],
	["zedescendercyrillic", 1177],
	["Kadescendercyrillic", 1178],
	["kadescendercyrillic", 1179],
	["Kaverticalstrokecyrillic", 1180],
	["kaverticalstrokecyrillic", 1181],
	["Kastrokecyrillic", 1182],
	["kastrokecyrillic", 1183],
	["Kabashkircyrillic", 1184],
	["kabashkircyrillic", 1185],
	["Endescendercyrillic", 1186],
	["endescendercyrillic", 1187],
	["Enghecyrillic", 1188],
	["enghecyrillic", 1189],
	["Pemiddlehookcyrillic", 1190],
	["pemiddlehookcyrillic", 1191],
	["Haabkhasiancyrillic", 1192],
	["haabkhasiancyrillic", 1193],
	["Esdescendercyrillic", 1194],
	["esdescendercyrillic", 1195],
	["Tedescendercyrillic", 1196],
	["tedescendercyrillic", 1197],
	["Ustraightcyrillic", 1198],
	["ustraightcyrillic", 1199],
	["Ustraightstrokecyrillic", 1200],
	["ustraightstrokecyrillic", 1201],
	["Hadescendercyrillic", 1202],
	["hadescendercyrillic", 1203],
	["Tetsecyrillic", 1204],
	["tetsecyrillic", 1205],
	["Chedescendercyrillic", 1206],
	["chedescendercyrillic", 1207],
	["Cheverticalstrokecyrillic", 1208],
	["cheverticalstrokecyrillic", 1209],
	["Shhacyrillic", 1210],
	["shhacyrillic", 1211],
	["Cheabkhasiancyrillic", 1212],
	["cheabkhasiancyrillic", 1213],
	["Chedescenderabkhasiancyrillic", 1214],
	["chedescenderabkhasiancyrillic", 1215],
	["palochkacyrillic", 1216],
	["Zhebrevecyrillic", 1217],
	["zhebrevecyrillic", 1218],
	["Kahookcyrillic", 1219],
	["kahookcyrillic", 1220],
	["Enhookcyrillic", 1223],
	["enhookcyrillic", 1224],
	["Chekhakassiancyrillic", 1227],
	["chekhakassiancyrillic", 1228],
	["Abrevecyrillic", 1232],
	["abrevecyrillic", 1233],
	["Adieresiscyrillic", 1234],
	["adieresiscyrillic", 1235],
	["Aiecyrillic", 1236],
	["aiecyrillic", 1237],
	["Iebrevecyrillic", 1238],
	["iebrevecyrillic", 1239],
	["Schwacyrillic", 1240],
	["afii10846", 1241],
	["schwacyrillic", 1241],
	["Schwadieresiscyrillic", 1242],
	["schwadieresiscyrillic", 1243],
	["Zhedieresiscyrillic", 1244],
	["zhedieresiscyrillic", 1245],
	["Zedieresiscyrillic", 1246],
	["zedieresiscyrillic", 1247],
	["Dzeabkhasiancyrillic", 1248],
	["dzeabkhasiancyrillic", 1249],
	["Imacroncyrillic", 1250],
	["imacroncyrillic", 1251],
	["Idieresiscyrillic", 1252],
	["idieresiscyrillic", 1253],
	["Odieresiscyrillic", 1254],
	["odieresiscyrillic", 1255],
	["Obarredcyrillic", 1256],
	["obarredcyrillic", 1257],
	["Obarreddieresiscyrillic", 1258],
	["obarreddieresiscyrillic", 1259],
	["Umacroncyrillic", 1262],
	["umacroncyrillic", 1263],
	["Udieresiscyrillic", 1264],
	["udieresiscyrillic", 1265],
	["Uhungarumlautcyrillic", 1266],
	["uhungarumlautcyrillic", 1267],
	["Chedieresiscyrillic", 1268],
	["chedieresiscyrillic", 1269],
	["Yerudieresiscyrillic", 1272],
	["yerudieresiscyrillic", 1273]
]);
/**
* The text a glyph name stands for, or `undefined` when the name says nothing.
*
* @param name The name as `/Differences` (or a font program's charset) gives it.
*/
function textForGlyphName(name) {
	const base = name.includes(".") ? name.split(".")[0] ?? name : name;
	if (base === "") return void 0;
	if (base.includes("_")) {
		const parts = base.split("_").map((p) => textForGlyphName(p));
		return parts.every((p) => p !== void 0) ? parts.join("") : void 0;
	}
	const known = GLYPHS[base];
	if (known !== void 0) return known;
	const cyrillic = CYRILLIC.get(base);
	if (cyrillic !== void 0) return String.fromCodePoint(cyrillic);
	if (base.length === 1) return base;
	const uni = /^uni((?:[0-9A-Fa-f]{4})+)$/u.exec(base);
	if (uni) {
		const hex = uni[1];
		let out = "";
		for (let i = 0; i < hex.length; i += 4) out += String.fromCodePoint(parseInt(hex.slice(i, i + 4), 16));
		return out;
	}
	const u = /^u([0-9A-Fa-f]{4,6})$/u.exec(base);
	if (u) {
		const cp = parseInt(u[1], 16);
		return cp <= 1114111 ? String.fromCodePoint(cp) : void 0;
	}
	const dingbat = dingbatChar(base);
	if (dingbat !== void 0) return dingbat;
}
//#endregion
//#region ../document-kit/src/ream/pdf-reader/standard-widths.ts
/** Parsed on first use and kept: a face is asked for once per font, not once per glyph. */
var parsed = /* @__PURE__ */ new Map();
function metricsOf(face) {
	const had = parsed.get(face);
	if (had) return had;
	const byChar = /* @__PURE__ */ new Map();
	const byCode = /* @__PURE__ */ new Map();
	const triples = (STANDARD_METRICS[face] ?? "").split(" ");
	for (let i = 0; i + 2 < triples.length; i += 3) {
		const name = triples[i];
		const code = Number(triples[i + 1]);
		const width = Number(triples[i + 2]);
		if (!Number.isFinite(width)) continue;
		if (Number.isFinite(code) && code >= 0) byCode.set(code, width);
		const text = textForGlyphName(name);
		if (text !== void 0 && text.length > 0 && !byChar.has(text)) byChar.set(text, width);
	}
	const made = {
		byChar,
		byCode
	};
	parsed.set(face, made);
	return made;
}
/**
* Which of the standard 14 a `/BaseFont` names, or `undefined` for a face this
* has no metrics for.
*
* The four obliques are the upright slanted rather than respaced, so they share
* its table, and every Courier is 600 flat. The names Arial, Times New Roman
* and Courier New are matched too: a file that names one and embeds nothing is
* asking for the metric-compatible face every reader substitutes, and giving it
* anything else measures the page wrong.
*/
function standardFace(baseFont) {
	const name = baseFont.replace(/^[A-Z]{6}\+/u, "").toLowerCase();
	const bold = /bold|black|heavy|[-,]bd\b/u.test(name);
	const italic = /italic|oblique|[-,]it\b/u.test(name);
	if (/courier|mono/u.test(name)) return "Courier";
	if (/times|serif|roman|georgia|book/u.test(name) && !/sans/u.test(name)) return bold ? italic ? "Times-BoldItalic" : "Times-Bold" : italic ? "Times-Italic" : "Times-Roman";
	if (/zapf|dingbat/u.test(name)) return "ZapfDingbats";
	if (/symbol/u.test(name)) return "Symbol";
	if (/helvetica|arial|sans|verdana|tahoma|segoe|calibri/u.test(name)) return bold ? "Helvetica-Bold" : "Helvetica";
}
/**
* The advance of one code in a standard face, in 1000ths of an em.
*
* @param face   One of the names {@link standardFace} returns.
* @param code   The character code, as the content stream showed it.
* @param text   What that code decodes to, when the font could say.
* @returns The width, or `undefined` where the face states none for it.
*/
function standardWidth(face, code, text) {
	if (face === "Courier") return 600;
	const metrics = metricsOf(face);
	return (text.length > 0 ? metrics.byChar.get(text) : void 0) ?? metrics.byCode.get(code);
}
//#endregion
//#region ../document-kit/src/pdf-form/document.ts
var FONT = "Arial";
/** Text starts this far in from a field's left and right edges, points. */
var INSET = 1.1;
/** Nothing smaller than this can be clicked or read, points. */
var LEAST_TEXT_BOX = 6;
var LEAST_TICK_BOX = 4;
var OUTLINE = {
	style: "single",
	width: .25,
	color: "9CC3FF",
	space: 0
};
/**
* Find the answers that would not be in the Word document as given, or not be readable there, without making it: to warn
* while a form is being filled in. {@link pdfFormDocument} finds the same ones.
*/
function pdfFormIssues(form, answers, options = {}) {
	const issues = [];
	const font = options.font ?? FONT;
	const ids = new Set(form.fields.map((field) => field.id));
	for (const [id, answer] of Object.entries(answers)) if (!ids.has(id) && !isBlank(answer)) issues.push({
		kind: "unknownField",
		id,
		message: `The form has no field "${id}": its answer is left out.`
	});
	for (const field of [...form.fields].sort((a, b) => a.page - b.page)) {
		const answer = answers[field.id];
		if (isBlank(answer)) continue;
		if (field.hidden) issues.push({
			kind: "hidden",
			id: field.id,
			name: field.name,
			message: `"${field.name}" is not shown on the form: its answer is left out.`
		});
		else if (!isButton(field) && typeof answer === "string") issues.push(...misfits(field, textBox(field, answer, font)));
	}
	return issues;
}
/**
* Build the Word overlay of a PDF form.
*
* @param form     The form, as `readPdfForm` reads it.
* @param pictures A picture of each page, in order, drawn by the caller (the kit draws no PDF pages); null leaves that
*                 page white. Draw them without the form's own answers, or those print under the ones given here.
* @param answers  By field id. A field without one gets an empty frame to type in; an unticked box gets none.
*/
function pdfFormDocument(form, pictures, answers = {}, options = {}) {
	if (pictures.length !== form.pages.length) throw new Error(`document-kit: the form has ${form.pages.length} pages and ${pictures.length} page pictures were given`);
	const settings = {
		font: options.font ?? FONT,
		tick: options.tick ?? "X",
		outline: options.outline ?? false
	};
	return {
		document: document(form.pages.map((page, index) => {
			const body = [];
			const picture = pictures[index];
			if (picture) body.push(floatingImage(picture, "page", { alt: "" }));
			for (const field of form.fields) {
				if (field.page !== index) continue;
				if (field.hidden) continue;
				const answer = answers[field.id];
				const block = isButton(field) ? tickFrame(field, answer, settings) : textFrame(field, answer, settings);
				if (block) body.push(block);
			}
			body.push(paragraph("", { spacing: {
				before: 0,
				after: 0
			} }));
			return section(body, {
				page: {
					paper: {
						width: Math.min(page.width, page.height),
						height: Math.max(page.width, page.height)
					},
					orientation: page.width > page.height ? "landscape" : "portrait",
					margins: {
						top: 0,
						right: 0,
						bottom: 0,
						left: 0,
						header: 0,
						footer: 0
					}
				},
				header: [],
				footer: []
			});
		}), options.title ? { metadata: { title: options.title } } : {}),
		issues: pdfFormIssues(form, answers, settings)
	};
}
var isButton = (field) => field.kind === "checkbox" || field.kind === "radio";
var isBlank = (answer) => answer === void 0 || answer === null || answer === false || answer === "" || Array.isArray(answer) && answer.length === 0;
var between = (n, least, most) => Math.max(least, Math.min(most, n));
function tickFrame(field, answer, settings) {
	if (isBlank(answer) && !settings.outline) return null;
	const content = answer === true ? text(settings.tick, { bold: true }) : richText(answer);
	const height = Math.max(field.height, LEAST_TICK_BOX);
	return frame([paragraph(content, {
		align: "center",
		spacing: {
			before: 0,
			after: 0,
			line: { exact: height }
		},
		text: {
			font: settings.font,
			size: between(Math.round(field.height * .95), 6, 16)
		},
		...outlined(settings)
	})], {
		x: field.x,
		y: field.y,
		width: Math.max(field.width, LEAST_TICK_BOX),
		height
	}, {
		wrap: "none",
		heightRule: "exact"
	});
}
function textFrame(field, answer, settings) {
	if (answer === true) throw new Error(`document-kit: "${field.name}" (${field.id}) is a ${field.kind} field: its answer is text, not true`);
	const { content, width, height, multiline, style } = textBox(field, answer, settings.font);
	return frame([paragraph(content, {
		align: field.align ?? "left",
		spacing: {
			before: 0,
			after: 0,
			line: multiline ? 1 : { exact: height }
		},
		text: style,
		...outlined(settings)
	})], {
		x: field.x + INSET,
		y: field.y,
		width,
		height
	}, {
		wrap: "none",
		heightRule: multiline ? "atLeast" : "exact"
	});
}
/** A field's answer, and the box and size of type it is set in. */
function textBox(field, answer, font) {
	const multiline = field.multiline === true;
	return {
		content: typeof answer === "string" && !multiline ? answer.replace(/\s*[\r\n]+\s*/g, " ") : richText(answer),
		width: Math.max(field.width - INSET * 2, LEAST_TEXT_BOX),
		height: Math.max(field.height, LEAST_TEXT_BOX),
		multiline,
		style: {
			font,
			size: between(Math.round(field.height * .72), 7, 11)
		}
	};
}
var richText = (answer) => isRichText(answer) ? answer : "";
var outlined = (settings) => settings.outline ? { borders: {
	top: OUTLINE,
	bottom: OUTLINE,
	left: OUTLINE,
	right: OUTLINE
} } : {};
function misfits(field, box) {
	if (typeof box.content !== "string") return [];
	const issues = [];
	const given = {
		id: field.id,
		name: field.name
	};
	const length = [...box.content].length;
	if (field.maxLength !== void 0 && length > field.maxLength) issues.push({
		kind: "tooLong",
		...given,
		message: `"${field.name}" takes ${field.maxLength} characters and its answer has ${length}.`
	});
	const lines = linesNeeded(box.content, box);
	if (lines === void 0) return issues;
	if (!(box.multiline ? lines * (box.style.size ?? 0) * 1.15 <= box.height + .5 : lines <= 1)) issues.push({
		kind: "overflow",
		...given,
		message: box.multiline ? `The answer to "${field.name}" is longer than its box and may run over what is below it.` : `The answer to "${field.name}" is longer than its box and may be cut off.`
	});
	return issues;
}
/** How many lines the text takes in the box, or undefined for a font whose widths are not known here. */
function linesNeeded(text, box) {
	const face = standardFace(box.style.font ?? "");
	if (!face) return void 0;
	const size = box.style.size ?? 0;
	const measure = (s) => [...s].reduce((sum, c) => sum + (standardWidth(face, -1, c) ?? 1e3), 0) * (size / 1e3);
	const space = measure(" ");
	let lines = 0;
	for (const line of text.split(/\r\n|\r|\n/)) {
		lines += 1;
		let used = 0;
		for (const word of line.split(" ")) {
			const width = measure(word);
			if (used > 0 && used + space + width > box.width) {
				lines += 1;
				used = 0;
			}
			if (width > box.width) lines += Math.ceil(width / box.width) - 1;
			used = width > box.width ? width % box.width : used + (used > 0 ? space : 0) + width;
		}
	}
	return lines;
}
//#endregion
export { plainText as a, WrongPasswordError as c, isRichText as i, pdfFormIssues as n, resolveSentences as o, inlines as r, readPdfForm as s, pdfFormDocument as t };
