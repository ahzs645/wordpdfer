// Built from document-kit 2b7e803987e5bba737a06f25d8194469bf243be4. Do not edit: run scripts/refresh-document-kit.mjs.
import { a as plainText, c as WrongPasswordError, i as isRichText, n as pdfFormIssues, o as resolveSentences, r as inlines, s as readPdfForm, t as pdfFormDocument } from "./shared.mjs";
import { strFromU8, strToU8, unzipSync, zipSync, zlibSync } from "fflate";
import { AlignmentType, Bookmark, BorderStyle, CheckBox, Document, ExternalHyperlink, Footer, FootnoteReferenceRun, FrameAnchorType, FrameWrap, Header, HeadingLevel, HeightRule, HorizontalPositionAlign, HorizontalPositionRelativeFrom, ImageRun, InternalHyperlink, LeaderType, LevelFormat, LineNumberRestartFormat, LineRuleType, Math as Math$1, MathAngledBrackets, MathFraction, MathRadical, MathRoundBrackets, MathRun, MathSquareBrackets, MathSubScript, MathSubSuperScript, MathSuperScript, NoBreakHyphen, Packer, PageNumber, PageOrientation, Paragraph, SimpleField, Tab, TabStopType, Table, TableCell, TableLayoutType, TableOfContents, TableRow, TextDirection, TextRun, TextWrappingType, VerticalAlignSection, VerticalAlignTable, VerticalMergeType, VerticalPositionAlign, VerticalPositionRelativeFrom, WidthType } from "docx";
import { XMLParser } from "fast-xml-parser";
//#region ../document-kit/src/model/equation.ts
var LETTERS = {
	alpha: "α",
	beta: "β",
	gamma: "γ",
	delta: "δ",
	epsilon: "ε",
	lambda: "λ",
	mu: "μ",
	nu: "ν",
	rho: "ρ",
	sigma: "σ",
	tau: "τ",
	omega: "ω",
	Delta: "Δ",
	Sigma: "Σ",
	Omega: "Ω",
	infty: "∞"
};
var OPERATORS = {
	cdot: "·",
	times: "×",
	approx: "≈",
	le: "≤",
	leq: "≤",
	ge: "≥",
	geq: "≥",
	ne: "≠",
	neq: "≠",
	pm: "±",
	to: "→",
	propto: "∝"
};
var FUNCTIONS = /* @__PURE__ */ new Set([
	"ln",
	"log",
	"exp",
	"min",
	"max"
]);
var SPACES = {
	",": " ",
	";": " ",
	" ": " ",
	quad: " "
};
var CLOSERS = {
	"(": ")",
	"[": "]",
	"⟨": "⟩"
};
var fail$1 = (what) => {
	throw new Error(`document-kit: equation: ${what}`);
};
/** Reads the kit's subset of LaTeX. Throws, naming the command or bracket, for anything it cannot write. */
function parseEquation(latex) {
	const found = [...latex.matchAll(/\\[A-Za-z]+|\\.|\s+|\d+(?:\.\d+)?|[\s\S]/gu)].filter((match) => !/^\s+$/.test(match[0]));
	const tokens = found.map((match) => match[0]);
	let at = 0;
	const opener = (token) => token === "(" || token === "[" ? token : token === "\\langle" ? "⟨" : void 0;
	const closer = (token) => token === "\\rangle" ? "⟩" : token;
	const list = (until) => {
		const out = [];
		for (;;) {
			const token = tokens[at];
			if (token === void 0) return until === void 0 ? out : fail$1(`"${until}" is missing`);
			if (until !== void 0 && (token === until || until !== "}" && closer(token) === until)) {
				at += 1;
				return out;
			}
			out.push(scripted());
		}
	};
	const argument = (command) => {
		if (tokens[at] === void 0) return fail$1(`${command} needs an argument`);
		if (tokens[at] !== "{") return [atom()];
		at += 1;
		return list("}");
	};
	/** Text in braces, spaces kept: read from the source, since spaces are not tokens. */
	const words = (command) => {
		if (tokens[at] !== "{") return fail$1(`${command} needs text in braces`);
		const open = found[at].index;
		while (tokens[at] !== "}") {
			if (tokens[at] === void 0) return fail$1("\"}\" is missing");
			at += 1;
		}
		at += 1;
		return latex.slice(open + 1, found[at - 1].index);
	};
	const scripted = () => {
		const base = atom();
		let sub, sup;
		while (tokens[at] === "_" || tokens[at] === "^") {
			const mark = tokens[at];
			at += 1;
			if (mark === "_" ? sub : sup) return fail$1(`two "${mark}" on one symbol`);
			if (mark === "_") sub = argument("_");
			else sup = argument("^");
		}
		return sub || sup ? {
			type: "script",
			base: [base],
			...sub ? { sub } : {},
			...sup ? { sup } : {}
		} : base;
	};
	const atom = () => {
		const token = tokens[at];
		if (token === void 0) return fail$1("a symbol is missing");
		at += 1;
		if (token === "\\left" || token === "\\right") {
			if (token === "\\right") return fail$1("\\right without \\left");
			const open = opener(tokens[at]) ?? fail$1(`\\left ${tokens[at] ?? ""} is not supported`);
			at += 1;
			const body = [];
			while (tokens[at] !== "\\right") {
				if (tokens[at] === void 0) return fail$1("\\right is missing");
				body.push(scripted());
			}
			at += 1;
			if (closer(tokens[at]) !== CLOSERS[open]) return fail$1(`\\left ${open} is closed by ${tokens[at] ?? "nothing"}`);
			at += 1;
			return {
				type: "group",
				open,
				body
			};
		}
		const open = opener(token);
		if (open) return {
			type: "group",
			open,
			body: list(CLOSERS[open])
		};
		if (token === "{") return fail$1("a bare { group is not supported: give it to a command, ^ or _");
		if ([
			"}",
			")",
			"]",
			"\\rangle",
			"_",
			"^",
			"&",
			"$",
			"#",
			"%",
			"~"
		].includes(token)) return fail$1(`unexpected ${token}`);
		if (token === "\\frac") return {
			type: "fraction",
			numerator: argument(token),
			denominator: argument(token)
		};
		if (token === "\\sqrt") return {
			type: "root",
			body: argument(token)
		};
		if (token === "\\text" || token === "\\mathrm") return {
			type: "run",
			kind: "text",
			text: words(token)
		};
		if (token.startsWith("\\")) {
			const name = token.slice(1);
			if (Object.hasOwn(LETTERS, name)) return {
				type: "run",
				kind: name === "infty" ? "number" : "variable",
				text: LETTERS[name]
			};
			if (Object.hasOwn(OPERATORS, name)) return {
				type: "run",
				kind: "operator",
				text: OPERATORS[name]
			};
			if (FUNCTIONS.has(name)) return {
				type: "run",
				kind: "text",
				text: name
			};
			if (Object.hasOwn(SPACES, name)) return {
				type: "run",
				kind: "text",
				text: SPACES[name]
			};
			return fail$1(`${token} is not supported`);
		}
		if (/^\d/.test(token)) return {
			type: "run",
			kind: "number",
			text: token
		};
		if (token === "-") return {
			type: "run",
			kind: "operator",
			text: "−"
		};
		return {
			type: "run",
			kind: /\p{L}/u.test(token) ? "variable" : "operator",
			text: token
		};
	};
	const nodes = list();
	return nodes.length ? nodes : fail$1("it is empty");
}
//#endregion
//#region ../document-kit/src/model/theme.ts
/** Paper sizes in points, portrait. A4 is 210 × 297 mm, written to the twip Word uses (11906 × 16838). */
var PAPER = {
	letter: {
		width: 612,
		height: 792
	},
	legal: {
		width: 612,
		height: 1008
	},
	a4: {
		width: 595.3,
		height: 841.9
	},
	tabloid: {
		width: 792,
		height: 1224
	}
};
var INCH = 72;
var DEFAULT_THEME = {
	body: {
		font: "Calibri",
		size: 11,
		color: "1f2933",
		after: 6,
		line: 1.15
	},
	title: {
		size: 24,
		bold: true,
		after: 12,
		align: "center"
	},
	subtitle: {
		size: 14,
		color: "52606d",
		after: 12,
		align: "center"
	},
	headings: [
		{
			size: 16,
			bold: true,
			before: 18,
			after: 6
		},
		{
			size: 13,
			bold: true,
			before: 14,
			after: 4
		},
		{
			size: 12,
			bold: true,
			before: 12,
			after: 4
		},
		{
			size: 11,
			bold: true,
			italic: true,
			before: 10,
			after: 3
		},
		{
			size: 11,
			italic: true,
			before: 8,
			after: 2
		},
		{
			size: 10,
			italic: true,
			before: 6,
			after: 2
		}
	],
	caption: {
		size: 10,
		bold: true,
		before: 6,
		after: 6
	},
	note: {
		size: 9,
		color: "52606d",
		after: 6
	},
	small: {
		size: 8,
		color: "52606d",
		after: 4
	},
	header: {
		size: 8,
		color: "52606d",
		after: 0
	},
	footer: {
		size: 8,
		color: "52606d",
		after: 0
	},
	link: {
		color: "1d4ed8",
		underline: true
	},
	table: {
		size: 9,
		headerFill: "e4e7eb",
		headerText: { bold: true },
		headerAlign: "center",
		groupFill: "f0f2f5",
		groupText: { bold: true },
		noteText: {
			size: 8,
			color: "52606d"
		},
		labelFill: "f5f7fa",
		outerBorder: {
			style: "single",
			width: .5,
			color: "9aa5b1"
		},
		innerBorder: {
			style: "single",
			width: .25,
			color: "cbd2d9"
		},
		cellPadding: {
			top: 3,
			bottom: 3,
			left: 5,
			right: 5
		},
		spacerHeight: 6,
		spaceAfter: 9,
		placeholderFill: "f5f7fa",
		placeholderBorder: {
			style: "dashed",
			width: .75,
			color: "9aa5b1"
		},
		placeholderText: {
			size: 10,
			color: "7b8794"
		}
	},
	captions: {
		table: "Table",
		figure: "Figure",
		separator: ": "
	},
	blankWidth: 144,
	placeholderMark: { highlight: "yellow" },
	page: {
		paper: "letter",
		orientation: "portrait",
		margins: {
			top: INCH,
			right: INCH,
			bottom: INCH,
			left: INCH,
			header: INCH / 2,
			footer: INCH / 2
		}
	}
};
var isPlain = (value) => typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Uint8Array);
function merge(base, over) {
	if (over === void 0) return base;
	if (!isPlain(base) || !isPlain(over)) return over;
	const out = { ...base };
	for (const [key, value] of Object.entries(over)) {
		if (value === void 0) continue;
		out[key] = merge(out[key], value);
	}
	return out;
}
/**
* The theme a writer uses: the application's parts over the default. Heading levels merge one by one, so a theme can
* restyle level 1 alone.
*/
function resolveTheme(input) {
	if (!input) return DEFAULT_THEME;
	const { headings, ...rest } = input;
	const theme = merge(DEFAULT_THEME, rest);
	if (!headings) return theme;
	const levels = DEFAULT_THEME.headings.map((level, index) => merge(level, headings[index]));
	return {
		...theme,
		headings: levels
	};
}
//#endregion
//#region ../document-kit/src/model/page.ts
/** A section's page in points: its paper turned to its orientation, its margins, and the box text fills. */
function pageBox(setup, theme) {
	const paperSpec = setup?.paper ?? theme.page.paper;
	const paper = typeof paperSpec === "string" ? PAPER[paperSpec] : paperSpec;
	if (!paper || !(paper.width > 0) || !(paper.height > 0)) throw new Error(`document-kit: unknown paper ${JSON.stringify(paperSpec)}`);
	const orientation = setup?.orientation ?? theme.page.orientation;
	const short = Math.min(paper.width, paper.height);
	const long = Math.max(paper.width, paper.height);
	const width = orientation === "landscape" ? long : short;
	const height = orientation === "landscape" ? short : long;
	const margins = {
		...theme.page.margins,
		...definedOnly(setup?.margins)
	};
	return {
		width,
		height,
		orientation,
		margins,
		contentWidth: width - margins.left - margins.right,
		contentHeight: height - margins.top - margins.bottom
	};
}
function definedOnly(value) {
	if (!value) return {};
	return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== void 0));
}
//#endregion
//#region ../document-kit/src/model/lineHeight.ts
/** Word's largest line height, 1584 points (22 inches); its multiples go to 132 lines. */
var MAX_POINTS$1 = 1584;
var MAX_MULTIPLE = 132;
var fail = (value, why) => {
	throw new Error(`document-kit: the line height ${JSON.stringify(value)} ${why}`);
};
/**
* A line height read and checked: a positive multiple (at most 132), or `{ exact }` or `{ atLeast }` with a positive
* number of points (at most 1584), one of the two. Throws an error naming the value on anything else.
*/
function readLineHeight(value) {
	if (typeof value === "number") {
		if (!Number.isFinite(value) || value <= 0 || value > MAX_MULTIPLE) fail(value, `is not a multiple of single spacing from more than 0 to ${MAX_MULTIPLE}`);
		return {
			rule: "multiple",
			value
		};
	}
	if (typeof value !== "object" || value === null || Array.isArray(value)) return fail(value, "is neither a multiple nor { exact } or { atLeast } in points");
	const keys = Object.keys(value).filter((key) => value[key] !== void 0);
	if (keys.length !== 1 || keys[0] !== "exact" && keys[0] !== "atLeast") return fail(value, "takes one of exact or atLeast, in points");
	const rule = keys[0];
	const points = value[rule];
	if (typeof points !== "number" || !Number.isFinite(points) || points <= 0 || points > MAX_POINTS$1) fail(value, `needs a number of points from more than 0 to ${MAX_POINTS$1}`);
	return {
		rule,
		value: points
	};
}
//#endregion
//#region ../document-kit/src/model/kerning.ts
/** Word's largest font size, 1638 points; a threshold above it kerns nothing. */
var MAX_POINTS = 1638;
/**
* The smallest size, in points, that a kerning setting kerns text at: `true` kerns at every size (from 1 point,
* Word's "Kerning for fonts: 1 pt and above"), a number from that many points up, `false` or `0` not at all (`0`).
* Throws an error naming the value on anything else.
*/
function kerningFrom(value) {
	if (value === true) return 1;
	if (value === false) return 0;
	if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > MAX_POINTS) throw new Error(`document-kit: the kerning ${JSON.stringify(value)} is not true, false or a size in points from 0 to ${MAX_POINTS}`);
	return value;
}
//#endregion
//#region ../document-kit/src/model/table.ts
/** A cell object has no `type`; a run (`{ type: 'text', … }`) is the cell's content. */
var isCellObject = (input) => input !== null && typeof input === "object" && !Array.isArray(input) && !("type" in input);
/** A cell input as a {@link TableCell}. A string, a list of runs or null is the cell's content. */
function toCell(input) {
	return isCellObject(input) ? input : { content: input };
}
/**
* The number of grid columns: the column widths' count when given, else the widest row counting spans and the cells
* that rows above carry down into it.
*/
function tableColumns(table) {
	if (table.columnWidths?.length) return table.columnWidths.length;
	return placeRows(table.rows, Number.POSITIVE_INFINITY).columns;
}
/**
* Places the rows on the grid. A `note` or `spacer` row with a single unspanned cell spans the whole width. Throws
* when a row holds more than the columns, or a span runs past the last row.
*/
function tableGrid(table) {
	const columns = tableColumns(table);
	return {
		...placeRows(table.rows, columns),
		columns
	};
}
function placeRows(rows, limit) {
	const covered = rows.map(() => /* @__PURE__ */ new Map());
	const out = [];
	const cells = [];
	let widest = 0;
	rows.forEach((row, r) => {
		const line = [];
		const spanAll = (row.role === "note" || row.role === "spacer") && row.cells.length <= 1 && Number.isFinite(limit);
		let column = 0;
		const advanceOverCovered = () => {
			while (covered[r]?.has(column)) {
				const by = covered[r]?.get(column);
				if (by && by.column === column) line.push({
					kind: "covered",
					by
				});
				column += 1;
			}
		};
		const inputs = row.cells.length ? row.cells : row.role === "spacer" || row.role === "note" ? [""] : [];
		for (const input of inputs) {
			advanceOverCovered();
			const cell = toCell(input);
			const colSpan = spanAll && !cell.colSpan ? Math.max(1, limit - column) : Math.max(1, Math.floor(cell.colSpan ?? 1));
			const rowSpan = Math.max(1, Math.floor(cell.rowSpan ?? 1));
			if (column + colSpan > limit) throw new Error(`document-kit: table row ${r + 1} needs ${column + colSpan} columns but the table has ${limit}`);
			if (r + rowSpan > rows.length) throw new Error(`document-kit: a cell in table row ${r + 1} spans ${rowSpan} rows, past the table's last row`);
			const placedCell = {
				cell,
				row: r,
				column,
				colSpan,
				rowSpan
			};
			cells.push(placedCell);
			line.push({
				kind: "cell",
				placed: placedCell
			});
			for (let below = 1; below < rowSpan; below += 1) for (let c = column; c < column + colSpan; c += 1) {
				const map = covered[r + below];
				if (map?.has(c)) throw new Error(`document-kit: two cells overlap in table row ${r + below + 1}`);
				map?.set(c, placedCell);
			}
			column += colSpan;
		}
		advanceOverCovered();
		widest = Math.max(widest, column);
		out.push(line);
	});
	return {
		columns: Number.isFinite(limit) ? limit : widest,
		rows: out,
		cells
	};
}
//#endregion
//#region ../document-kit/src/model/image.ts
var PNG_SIGNATURE = [
	137,
	80,
	78,
	71,
	13,
	10,
	26,
	10
];
function pngInfo(bytes) {
	if (bytes.length < 24 || PNG_SIGNATURE.some((byte, i) => bytes[i] !== byte)) return null;
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	return {
		format: "png",
		width: view.getUint32(16),
		height: view.getUint32(20)
	};
}
function jpegInfo(bytes) {
	if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216) return null;
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	let at = 2;
	while (at + 4 <= bytes.length) {
		if (bytes[at] !== 255) {
			at += 1;
			continue;
		}
		const marker = bytes[at + 1] ?? 0;
		if (marker === 255) {
			at += 1;
			continue;
		}
		if (marker === 1 || marker >= 208 && marker <= 216) {
			at += 2;
			continue;
		}
		if (marker === 217 || marker === 218) return null;
		const length = view.getUint16(at + 2);
		if (marker >= 192 && marker <= 207 && marker !== 196 && marker !== 200 && marker !== 204) {
			if (at + 9 > bytes.length) return null;
			return {
				format: "jpeg",
				height: view.getUint16(at + 5),
				width: view.getUint16(at + 7)
			};
		}
		if (length < 2) return null;
		at += 2 + length;
	}
	return null;
}
/** The format and pixel size in a PNG or JPEG file's header, or null when the bytes are neither or are cut short. */
function imageInfo(bytes) {
	const info = pngInfo(bytes) ?? jpegInfo(bytes);
	return info && info.width > 0 && info.height > 0 ? info : null;
}
/**
* A picture's format and size: what the caller gave, the rest read from its header. Throws when the bytes are not a
* PNG or JPEG the kit can read and the caller did not say. With a `printWidth` the size is the one it is printed at,
* so every writer draws it at that width.
*/
function resolveImage(image) {
	const read = image.format && image.width && image.height ? null : imageInfo(image.bytes);
	const format = image.format ?? read?.format;
	const width = image.width ?? read?.width;
	const height = image.height ?? read?.height;
	if (!format || !width || !height) throw new Error("document-kit: a picture is not a PNG or JPEG whose size can be read; give its format and size");
	if (image.printWidth === void 0) return {
		format,
		width,
		height
	};
	if (!(image.printWidth > 0 && Number.isFinite(image.printWidth))) throw new Error("document-kit: a picture's printWidth must be a positive number of points");
	const printed = image.printWidth / POINTS_PER_PIXEL;
	return {
		format,
		width: printed,
		height: printed * height / width
	};
}
/** Points per pixel, at 96 pixels to the inch. */
var POINTS_PER_PIXEL = 72 / 96;
/**
* The size in points a picture of `width` × `height` pixels is drawn at to fit inside `box`, keeping its
* proportions. Without `upscale`, a picture smaller than the box keeps its own size (pixels at 96 to the inch).
*/
function fitImage(pixels, box, upscale = false) {
	const natural = {
		width: pixels.width * POINTS_PER_PIXEL,
		height: pixels.height * POINTS_PER_PIXEL
	};
	const scales = [box.width === void 0 ? Infinity : box.width / natural.width];
	scales.push(box.height === void 0 ? Infinity : box.height / natural.height);
	let scale = Math.min(...scales);
	if (!Number.isFinite(scale)) scale = 1;
	if (!upscale) scale = Math.min(scale, 1);
	return {
		width: natural.width * scale,
		height: natural.height * scale
	};
}
/** The size a picture in a line of text is drawn at: as stated, or fitted into that box when it has a `printWidth`. */
function inlineSize(inline) {
	const box = {
		width: inline.width,
		height: inline.height
	};
	return inline.image.printWidth === void 0 ? box : fitImage(resolveImage(inline.image), box, true);
}
//#endregion
//#region ../document-kit/src/model/walk.ts
/** Visiting every block in reading order, into table cells. */
/** Every block of a list in reading order, a table's cell blocks (and a pinned block's blocks) after the block itself. */
function* walkBlocks(blocks, context) {
	for (const block of blocks) {
		yield {
			...context,
			block
		};
		if (block.type === "pinned" || block.type === "frame") yield* walkBlocks(block.blocks, {
			...context,
			parents: [...context.parents, block]
		});
		else if (block.type === "table") for (const row of block.rows) for (const input of row.cells) {
			const cell = toCell(input);
			if (cell.blocks?.length) yield* walkBlocks(cell.blocks, {
				...context,
				parents: [...context.parents, block]
			});
		}
	}
}
/** Every block in the document: each section's body first, then its headers and footers. */
function* walkDocument(document, options = {}) {
	for (const [section, sec] of document.sections.entries()) {
		yield* walkBlocks(sec.body, {
			section,
			part: "body",
			parents: []
		});
		if (options.headers === false) continue;
		if (sec.header) yield* walkBlocks(sec.header, {
			section,
			part: "header",
			parents: []
		});
		if (sec.footer) yield* walkBlocks(sec.footer, {
			section,
			part: "footer",
			parents: []
		});
		if (sec.firstPage?.header) yield* walkBlocks(sec.firstPage.header, {
			section,
			part: "firstHeader",
			parents: []
		});
		if (sec.firstPage?.footer) yield* walkBlocks(sec.firstPage.footer, {
			section,
			part: "firstFooter",
			parents: []
		});
	}
}
//#endregion
//#region ../document-kit/src/model/custom.ts
/**
* Custom blocks: the blocks an application has and the kit does not know. The application registers, per kind, a
* function that expands the block's data into the kit's own blocks; the writers expand before they write. A kind with
* no expander is an error naming the kind, never a block silently left out.
*/
var UnknownCustomBlockError = class extends Error {
	kind;
	constructor(kind, known) {
		super(`document-kit: no expander is registered for custom block kind "${kind}"` + (known.length ? ` (registered: ${known.join(", ")})` : " (no kinds are registered)"));
		this.name = "UnknownCustomBlockError";
		this.kind = kind;
	}
};
/**
* The blocks with every custom block expanded, into table cells too. An expansion may itself hold custom blocks; they
* are expanded in turn. Throws {@link UnknownCustomBlockError} for a kind the registry does not have.
*/
function expandBlocks(blocks, registry, context, depth = 0) {
	if (depth > 16) throw new Error(`document-kit: custom blocks expanded more than 16 levels deep; is one a loop?`);
	const out = [];
	for (const block of blocks) if (block.type === "custom") {
		const expander = registry?.get(block.kind);
		if (!expander) throw new UnknownCustomBlockError(block.kind, registry?.kinds ?? []);
		const expanded = expandBlocks(expander(block.data, context, block), registry, context, depth + 1);
		if (block.pageBreakBefore && expanded[0]) expanded[0] = {
			...expanded[0],
			pageBreakBefore: true
		};
		if (block.pending?.length) {
			if (expanded[0]) {
				const first = expanded[0];
				expanded[0] = {
					...first,
					pending: [...first.pending ?? [], ...block.pending]
				};
			} else out.push({
				type: "spacer",
				height: 0,
				pending: block.pending
			});
		}
		out.push(...expanded);
	} else if (block.type === "table") out.push(expandTable(block, registry, context, depth));
	else if ((block.type === "pinned" || block.type === "frame") && block.blocks.some(holdsCustom)) out.push({
		...block,
		blocks: expandBlocks(block.blocks, registry, context, depth)
	});
	else out.push(block);
	return out;
}
function expandTable(table, registry, context, depth) {
	let changed = false;
	const rows = table.rows.map((row) => {
		let rowChanged = false;
		const cells = row.cells.map((input) => {
			const cell = toCell(input);
			if (!cell.blocks?.some(holdsCustom)) return input;
			rowChanged = true;
			return {
				...cell,
				blocks: expandBlocks(cell.blocks, registry, context, depth)
			};
		});
		if (!rowChanged) return row;
		changed = true;
		return {
			...row,
			cells
		};
	});
	return changed ? {
		...table,
		rows
	} : table;
}
function holdsCustom(block) {
	if (block.type === "custom") return true;
	if (block.type === "pinned" || block.type === "frame") return block.blocks.some(holdsCustom);
	if (block.type !== "table") return false;
	return block.rows.some((row) => row.cells.some((input) => toCell(input).blocks?.some(holdsCustom) ?? false));
}
/** True when a document holds a custom block anywhere. */
function hasCustomBlocks(document) {
	return document.sections.some((section) => sectionParts(section).some((blocks) => blocks.some(holdsCustom)));
}
function sectionParts(section) {
	return [
		section.body,
		section.header ?? [],
		section.footer ?? [],
		section.firstPage?.header ?? [],
		section.firstPage?.footer ?? []
	];
}
/**
* The document with every custom block expanded, in its body, headers and footers. A document without custom blocks
* comes back as it is (the same object).
*/
function expandDocument(document, registry) {
	if (!hasCustomBlocks(document)) return document;
	const theme = resolveTheme(document.theme);
	const sections = document.sections.map((section, index) => {
		const context = {
			theme,
			page: pageBox(section.page, theme),
			section: index
		};
		const expand = (blocks) => blocks === void 0 ? void 0 : expandBlocks(blocks, registry, context);
		const next = {
			...section,
			body: expandBlocks(section.body, registry, context)
		};
		const header = expand(section.header);
		const footer = expand(section.footer);
		if (header) next.header = header;
		if (footer) next.footer = footer;
		if (section.firstPage) {
			const firstPage = {};
			const firstHeader = expand(section.firstPage.header);
			const firstFooter = expand(section.firstPage.footer);
			if (firstHeader) firstPage.header = firstHeader;
			if (firstFooter) firstPage.footer = firstFooter;
			next.firstPage = firstPage;
		}
		return next;
	});
	return {
		...document,
		sections
	};
}
//#endregion
//#region ../document-kit/src/model/captions.ts
/**
* Caption numbering: tables and figures numbered in reading order, each kind on its own count ("Table 1", "Table 2",
* "Figure 1"), across every section's body. Pure, so an application can ask what number a table will print with.
*/
/**
* Which count a block's caption takes: a table's (tables and spreadsheets share one), or a figure's (figures and figure
* grids share one).
*/
function captionKind(block) {
	if (block.type === "table" || block.type === "spreadsheet") return "table";
	if (block.type === "figure" || block.type === "figureGrid") return "figure";
	return null;
}
/** True when the caption takes a number of its kind (printed or not). */
var takesNumber = (caption) => caption !== void 0 && caption.numbered !== false;
/**
* Each captioned table and figure's number, by block, in reading order. Custom blocks are not looked into: number the
* expanded document ({@link expandDocument}) to count what they become, as the writers do.
*/
function numberCaptions(source) {
	const numbers = /* @__PURE__ */ new Map();
	const counts = {
		table: 0,
		figure: 0
	};
	const document = Array.isArray(source) ? { sections: [{ body: source }] } : source;
	for (const { block } of walkDocument(document, { headers: false })) {
		const kind = captionKind(block);
		if (!kind) continue;
		const captioned = block;
		if (!takesNumber(captioned.caption)) continue;
		counts[kind] += 1;
		numbers.set(captioned, counts[kind]);
	}
	return numbers;
}
/** "Table 3", in the theme's words. */
function captionLabel(kind, number, theme) {
	return `${kind === "table" ? theme.captions.table : theme.captions.figure} ${number}`;
}
/**
* What a caption prints before its own text: `"Table 3: "` for a numbered caption, nothing for `numbered: false` or
* `'silent'`. A caption with no text of its own prints the label alone.
*/
function captionPrefix(kind, caption, number, theme, hasText = true) {
	if (caption.numbered === false || caption.numbered === "silent" || number === void 0) return "";
	return captionLabel(kind, number, theme) + (hasText ? theme.captions.separator : "");
}
//#endregion
//#region ../document-kit/src/model/textRules.ts
/**
* Text rules: automatic text touches stated as data (a document's `textRules`), applied to the text's ordinary runs so
* every writer, the layout and the PDF follow them. Web and e-mail addresses become links, listed terms go into
* italics, footnote markers are raised, the digits of listed formulas are set low — none of it hard-coded: an
* application states its patterns and term lists as JSON, and the kit ships only generic built-ins.
*
* Patterns come from JSON a person may edit, so they are read through a safe subset of regular expressions and every
* search is bounded (see {@link TEXT_RULE_LIMITS} and `docs/model.md`, "Text rules"). Pure: no DOM, no network.
*
* How rules compose: a block's rules are applied one after another in the order the document lists them, each to the
* runs the rules before it made. A rule sees a stretch of consecutive text runs as one text, so a match may run across
* two runs of different looks; a link, a field, a break, a tab, a blank, a picture or a tick box ends a stretch. Text
* inside a link (a run with `link`, given or made by an earlier rule) is never searched again, so nothing is linked
* twice and a web address's digits are never set low. A style is laid over the matched text's own.
*/
/** Bounds on text rules; each may be lowered or raised (`compileTextRules(rules, limits)`, `applyTextRules`). */
var TEXT_RULE_LIMITS = {
	/** Rules in a document. */
	rules: 100,
	/** Characters in one pattern. */
	patternLength: 200,
	/** Most times `*`, `+` or `{n,}` repeat; an explicit `{n,m}` may not ask for more. */
	repeat: 100,
	/** The product, over a pattern's repeats, of (most times + 1): a bound on how hard one search can try. */
	cost: 12e3,
	/** Terms in one rule's list, and characters in one term. */
	terms: 1e3,
	termLength: 100,
	/** Characters of one stretch of text a pattern or term list searches; a longer stretch is left as it is, and reported. */
	textLength: 1e4,
	/** Matches in one document, every rule together; past it, applying the rules stops with an error. */
	matches: 2e4
};
/** Rules that cannot be used, each problem named; or a document whose rules found more matches than allowed. */
var TextRuleError = class extends Error {
	problems;
	constructor(message, problems = []) {
		super(`document-kit: ${message}`);
		this.name = "TextRuleError";
		this.problems = problems;
	}
};
var RULE_KEYS = /* @__PURE__ */ new Set([
	"id",
	"pattern",
	"flags",
	"terms",
	"ignoreCase",
	"builtIn",
	"group",
	"style",
	"link",
	"schemes",
	"domains",
	"markers",
	"formulas",
	"in",
	"auto"
]);
var BUILT_INS = /* @__PURE__ */ new Set([
	"links",
	"trailingMarker",
	"leadingMarker",
	"formulaDigits"
]);
var PLACES = /* @__PURE__ */ new Set([
	"paragraph",
	"heading",
	"list",
	"label",
	"value",
	"cell",
	"caption",
	"note",
	"signature",
	"choice",
	"header",
	"footer"
]);
var STYLE_KEYS = /* @__PURE__ */ new Set([
	"bold",
	"italic",
	"underline",
	"strike",
	"superscript",
	"subscript",
	"smallCaps",
	"allCaps",
	"color",
	"size",
	"font",
	"highlight"
]);
var DEFAULT_SCHEMES = [
	"https",
	"http",
	"mailto"
];
/** Top-level domains a bare address (`example.org/page`) is linked on, unless a rule gives its own. */
var DEFAULT_DOMAINS = [
	"com",
	"org",
	"net",
	"edu",
	"gov",
	"int",
	"info",
	"io",
	"ca",
	"us",
	"uk",
	"au",
	"nz",
	"ie",
	"eu",
	"de",
	"fr"
];
/**
* A pattern checked against the safe subset and rewritten for the search: `*`, `+` and `{n,}` become bounded repeats.
* Refused: back-references (`\1`, `\k<name>`), look-arounds (`(?=`, `(?!`, `(?<=`, `(?<!`), Unicode property escapes,
* a repeat of a group that holds a repeat or an alternative (`(a+)+`, `(a|b)*`), a `{` that is not a repeat, an
* explicit repeat past `repeat`, and patterns whose repeats together could try more than `cost` ways.
*/
function safePattern(pattern, limits) {
	if (pattern.length === 0) return { problem: "is empty" };
	if (pattern.length > limits.patternLength) return { problem: `is longer than ${limits.patternLength} characters` };
	let out = "";
	const root = {
		repeats: false,
		alternates: false
	};
	const stack = [];
	const top = () => stack[stack.length - 1] ?? root;
	let last = null;
	let cost = 1;
	let i = 0;
	while (i < pattern.length) {
		const c = pattern[i];
		if (c === "\\") {
			const next = pattern[i + 1];
			if (next === void 0) return { problem: "ends in a lone \\" };
			if (/[1-9]/.test(next) || next === "k") return { problem: `uses a back-reference (\\${next}), which cannot be bounded` };
			if (next === "p" || next === "P") return { problem: `uses a Unicode property (\\${next}{…}), which this subset does not read` };
			if (next === "c") return { problem: "uses a control escape (\\c), which this subset does not read" };
			if (next === "u") {
				if (!/^[0-9a-fA-F]{4}$/.test(pattern.slice(i + 2, i + 6))) return { problem: "has a \\u that is not four hex digits" };
				out += pattern.slice(i, i + 6);
				i += 6;
				last = "atom";
				continue;
			}
			if (next === "x") {
				if (!/^[0-9a-fA-F]{2}$/.test(pattern.slice(i + 2, i + 4))) return { problem: "has a \\x that is not two hex digits" };
				out += pattern.slice(i, i + 4);
				i += 4;
				last = "atom";
				continue;
			}
			out += c + next;
			i += 2;
			last = next === "b" || next === "B" ? null : "atom";
			continue;
		}
		if (c === "[") {
			let j = i + 1;
			if (pattern[j] === "^") j += 1;
			if (pattern[j] === "]") j += 1;
			while (j < pattern.length && pattern[j] !== "]") if (pattern[j] === "\\") {
				const next = pattern[j + 1];
				if (next === "p" || next === "P") return { problem: `uses a Unicode property (\\${next}{…}), which this subset does not read` };
				j += 2;
			} else j += 1;
			if (j >= pattern.length) return { problem: "has a [ with no ]" };
			out += pattern.slice(i, j + 1);
			i = j + 1;
			last = "atom";
			continue;
		}
		if (c === "(") {
			if (pattern.startsWith("(?=", i) || pattern.startsWith("(?!", i) || pattern.startsWith("(?<=", i) || pattern.startsWith("(?<!", i)) return { problem: "uses a look-around ((?= (?! (?<= (?<!), which this subset does not read" };
			let open = "(";
			if (pattern.startsWith("(?:", i)) open = "(?:";
			else if (pattern.startsWith("(?<", i)) {
				const name = /^\(\?<([A-Za-z_][A-Za-z0-9_]*)>/.exec(pattern.slice(i));
				if (!name) return { problem: "has a (?< that is not a named group (?<name>…)" };
				open = name[0];
			} else if (pattern.startsWith("(?", i)) return { problem: "has a (? this subset does not read" };
			out += open;
			i += open.length;
			stack.push({
				repeats: false,
				alternates: false
			});
			last = null;
			continue;
		}
		if (c === ")") {
			const group = stack.pop();
			if (!group) return { problem: "has a ) with no (" };
			const parent = top();
			parent.repeats ||= group.repeats;
			parent.alternates ||= group.alternates;
			out += ")";
			i += 1;
			last = group;
			continue;
		}
		if (c === "|") {
			top().alternates = true;
			out += c;
			i += 1;
			last = null;
			continue;
		}
		if (c === "*" || c === "+" || c === "?" || c === "{") {
			let min;
			let max;
			let length = 1;
			if (c === "{") {
				const repeat = /^\{(\d{1,4})(,(\d{0,4}))?\}/.exec(pattern.slice(i));
				if (!repeat) return { problem: "has a { that is not a repeat ({2}, {1,3}); write \\{ for the character" };
				min = Number(repeat[1]);
				max = repeat[2] === void 0 ? min : repeat[3] === "" ? Infinity : Number(repeat[3]);
				length = repeat[0].length;
				if (max !== Infinity && max > limits.repeat) return { problem: `repeats up to ${max} times; ${limits.repeat} is the most` };
				if (min > max || min > limits.repeat) return { problem: `has a repeat ${repeat[0]} that cannot be met` };
			} else {
				min = c === "+" ? 1 : 0;
				max = c === "?" ? 1 : Infinity;
			}
			if (last === null) return { problem: `has a ${c} with nothing to repeat` };
			if (last !== "atom" && (last.repeats || last.alternates)) return { problem: "repeats a group that holds a repeat or an alternative ((a+)+, (a|b)*), which cannot be bounded" };
			if (max === Infinity) max = Math.max(min, limits.repeat);
			top().repeats = true;
			cost *= max + 1;
			if (cost > limits.cost) return { problem: `repeats too much: its repeats together could try more than ${limits.cost} ways` };
			out += c === "?" ? "?" : `{${min},${max}}`;
			i += length;
			if (pattern[i] === "?") {
				out += "?";
				i += 1;
			}
			last = null;
			continue;
		}
		if (c === "^" || c === "$") {
			out += c;
			i += 1;
			last = null;
			continue;
		}
		out += c;
		i += 1;
		last = "atom";
	}
	if (stack.length) return { problem: "has a ( with no )" };
	return { source: out };
}
var EMAIL = "[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\\.[A-Za-z0-9-]{1,63}){1,8}";
var SCHEMED = "\\b[A-Za-z][A-Za-z0-9+.-]{0,30}:\\/\\/[^\\s<>\"]{1,2000}|\\bmailto:[^\\s<>\"]{1,500}";
var WWW = "\\bwww\\.[^\\s<>\"]{1,2000}";
/** The address a text is a link to, under the allowed schemes; undefined when it is not one. */
function linkHref(text, schemes) {
	const allowed = new Set(schemes.map((s) => s.toLowerCase()));
	const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(text)?.[1]?.toLowerCase();
	if (scheme && (text.slice(scheme.length + 1).startsWith("//") || scheme === "mailto")) return allowed.has(scheme) ? text : void 0;
	if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return allowed.has("mailto") ? `mailto:${text}` : void 0;
	if (/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(\/\S*)?$/.test(text)) {
		if (allowed.has("https")) return `https://${text}`;
		if (allowed.has("http")) return `http://${text}`;
	}
}
/** Trailing sentence punctuation, and a closing bracket the address did not open, stay outside the link. */
function trimLink(text) {
	let out = text;
	for (;;) {
		const last = out[out.length - 1];
		if (last === void 0) return out;
		if (".,;:!?'\"’”".includes(last)) out = out.slice(0, -1);
		else if (last === ")" && count(out, "(") < count(out, ")")) out = out.slice(0, -1);
		else if (last === "]" && count(out, "[") < count(out, "]")) out = out.slice(0, -1);
		else return out;
	}
}
var count = (text, ch) => text.split(ch).length - 1;
function linkFinder(rule) {
	const schemes = rule.schemes ?? DEFAULT_SCHEMES;
	const domains = (rule.domains ?? DEFAULT_DOMAINS).map((d) => d.replace(/[^A-Za-z0-9-]/g, "")).filter(Boolean);
	const source = `${EMAIL}|${SCHEMED}|${WWW}${domains.length ? `|\\b(?:[A-Za-z0-9-]{1,63}\\.){1,8}(?:${domains.join("|")})\\b(?:\\/[^\\s<>"]{0,2000})?` : ""}`;
	return (text) => {
		const out = [];
		const regex = new RegExp(source, "gi");
		for (const match of text.matchAll(regex)) {
			const start = match.index ?? 0;
			const before = text[start - 1];
			if (before !== void 0 && /[A-Za-z0-9@./_-]/.test(before)) continue;
			const link = trimLink(match[0]);
			if (!link) continue;
			const href = linkHref(link, schemes);
			if (!href) continue;
			out.push({
				start,
				end: start + link.length,
				href,
				...rule.style ? { style: rule.style } : {}
			});
		}
		return out;
	};
}
/** A marker character list (`a-h`, `abc`, `a-cx`) as a set of characters; null when it does not read. */
function markerSet(spec) {
	if (!spec || spec.length > 40) return null;
	const set = /* @__PURE__ */ new Set();
	for (let i = 0; i < spec.length; i += 1) {
		const ch = spec[i];
		if (!/[A-Za-z0-9*†‡§]/.test(ch)) return null;
		if (spec[i + 1] === "-" && spec[i + 2] !== void 0) {
			const end = spec[i + 2];
			const from = ch.charCodeAt(0);
			const to = end.charCodeAt(0);
			if (to < from || to - from > 60) return null;
			for (let code = from; code <= to; code += 1) set.add(String.fromCharCode(code));
			i += 2;
		} else set.add(ch);
	}
	return set;
}
var isSpace = (ch) => ch !== void 0 && /\s/.test(ch);
/** "Total a", "Lead a, b": the trailing marker letters, after a space, after some text. */
function trailingFinder(markers, style) {
	return (text) => {
		let i = text.length - 1;
		if (i < 0 || !markers.has(text[i])) return [];
		let first = i;
		i -= 1;
		for (;;) {
			let j = i;
			while (j >= 0 && text[j] === " ") j -= 1;
			if (text[j] !== ",") break;
			j -= 1;
			while (j >= 0 && text[j] === " ") j -= 1;
			if (j < 0 || !markers.has(text[j]) || j > 0 && !isSpace(text[j - 1]) && text[j - 1] !== ",") break;
			first = j;
			i = j - 1;
		}
		if (!isSpace(text[first - 1])) return [];
		let k = first - 1;
		while (k >= 0 && isSpace(text[k])) k -= 1;
		if (k < 0) return [];
		return [{
			start: first,
			end: text.length,
			style
		}];
	};
}
/** "a Dried at 105 °C", "bAir dried": a marker letter opening the text, then a space and more, or a capital. */
function leadingFinder(markers, style) {
	return (text) => {
		const first = text[0];
		if (first === void 0 || !markers.has(first)) return [];
		const next = text[1];
		const spaced = isSpace(next) && /\S/.test(text.slice(1));
		const capital = next !== void 0 && /[A-Z]/.test(next);
		return spaced || capital ? [{
			start: 0,
			end: 1,
			style
		}] : [];
	};
}
var escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
function formulaFinder(formulas, style) {
	const source = `(?<![A-Za-z0-9])(?:${[...formulas].sort((a, b) => b.length - a.length).map(escapeRegex).join("|")})(?![A-Za-z0-9])`;
	return (text) => {
		const out = [];
		for (const match of text.matchAll(new RegExp(source, "g"))) {
			const start = match.index ?? 0;
			for (const digits of match[0].matchAll(/\d+/g)) {
				const at = start + (digits.index ?? 0);
				out.push({
					start: at,
					end: at + digits[0].length,
					style
				});
			}
		}
		return out;
	};
}
function regexFinder(regex, rule) {
	const group = rule.group;
	return (text) => {
		const out = [];
		regex.lastIndex = 0;
		for (;;) {
			const match = regex.exec(text);
			if (!match) break;
			if (match[0] === "") {
				regex.lastIndex += 1;
				continue;
			}
			const range = group === void 0 ? match.indices?.[0] : typeof group === "number" ? match.indices?.[group] : match.indices?.groups?.[group];
			if (!range || range[0] === range[1]) continue;
			const hit = {
				start: range[0],
				end: range[1],
				...rule.style ? { style: rule.style } : {}
			};
			if (rule.link) {
				const href = linkHref(text.slice(range[0], range[1]), rule.schemes ?? DEFAULT_SCHEMES);
				if (href) hit.href = href;
			}
			if (hit.style || hit.href) out.push(hit);
		}
		return out;
	};
}
var isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
/**
* Reads and checks a list of rules. Throws a {@link TextRuleError} naming every problem: an unknown key, a pattern
* outside the safe subset or past a limit, a built-in without what it needs, a style key the model does not have.
*/
function compileTextRules(input, limits = {}) {
	const bounds = {
		...TEXT_RULE_LIMITS,
		...limits
	};
	const rules = [];
	const problems = [];
	const list = input ?? [];
	if (!Array.isArray(list)) throw new TextRuleError("the text rules are not a list");
	if (list.length > bounds.rules) problems.push({
		rule: bounds.rules,
		key: "",
		message: `more than ${bounds.rules} rules`
	});
	const ids = /* @__PURE__ */ new Set();
	list.slice(0, bounds.rules).forEach((raw, index) => {
		const problem = (key, message) => problems.push({
			rule: index,
			key,
			message
		});
		if (!isRecord(raw)) return problem("", "is not an object");
		const rule = raw;
		for (const key of Object.keys(raw)) if (!RULE_KEYS.has(key)) problem(key, `has no key "${key}"`);
		if (rule.id !== void 0) {
			if (typeof rule.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(rule.id)) problem("id", "is not an id (letters, digits, - _ .)");
			else if (ids.has(rule.id)) problem("id", `repeats the id "${rule.id}"`);
			else ids.add(rule.id);
		}
		if ([
			"pattern",
			"terms",
			"builtIn"
		].filter((key) => raw[key] !== void 0).length !== 1) problem("", "gives one of pattern, terms or builtIn");
		if (rule.style !== void 0) {
			if (!isRecord(rule.style)) problem("style", "is not an object");
			else for (const key of Object.keys(rule.style)) if (!STYLE_KEYS.has(key)) problem(`style.${key}`, `is not a text style (${[...STYLE_KEYS].join(", ")})`);
		}
		if (rule.link !== void 0 && typeof rule.link !== "boolean") problem("link", "is not true or false");
		if (rule.auto !== void 0 && typeof rule.auto !== "boolean") problem("auto", "is not true or false");
		if (rule.ignoreCase !== void 0 && typeof rule.ignoreCase !== "boolean") problem("ignoreCase", "is not true or false");
		for (const key of [
			"schemes",
			"domains",
			"formulas",
			"terms"
		]) {
			const value = rule[key];
			if (value !== void 0 && (!Array.isArray(value) || value.some((item) => typeof item !== "string" || !item))) problem(key, "is not a list of words");
		}
		let places = null;
		if (rule.in !== void 0) {
			if (!Array.isArray(rule.in) || rule.in.some((place) => !PLACES.has(place))) problem("in", `is not a list of ${[...PLACES].join(", ")}`);
			else places = new Set(rule.in);
		}
		let find = null;
		let bounded = false;
		if (rule.pattern !== void 0) {
			bounded = true;
			if (typeof rule.pattern !== "string") problem("pattern", "is not text");
			else if (rule.flags !== void 0 && (typeof rule.flags !== "string" || !/^i?$/.test(rule.flags))) problem("flags", "is not \"i\" (the only flag)");
			else if (rule.group !== void 0 && !(typeof rule.group === "string" || Number.isInteger(rule.group) && rule.group >= 0)) problem("group", "is not a group number or name");
			else if (!rule.style && !rule.link) problem("", "says neither style nor link: it would do nothing");
			else {
				const safe = safePattern(rule.pattern, bounds);
				if ("problem" in safe) problem("pattern", safe.problem);
				else try {
					const regex = new RegExp(safe.source, `gd${rule.flags ?? ""}`);
					if (typeof rule.group === "number" && rule.group > groupCount(regex)) problem("group", `names group ${rule.group}; the pattern has ${groupCount(regex)}`);
					else if (typeof rule.group === "string" && !safe.source.includes(`(?<${rule.group}>`)) problem("group", `names a group "${rule.group}" the pattern does not have`);
					else find = regexFinder(regex, rule);
				} catch (error) {
					problem("pattern", `does not read: ${error instanceof Error ? error.message : String(error)}`);
				}
			}
		} else if (rule.terms !== void 0) {
			bounded = true;
			const terms = Array.isArray(rule.terms) ? rule.terms : [];
			if (terms.length === 0) problem("terms", "is empty");
			else if (terms.length > bounds.terms) problem("terms", `holds more than ${bounds.terms} terms`);
			else if (terms.some((term) => typeof term === "string" && term.length > bounds.termLength)) problem("terms", `holds a term longer than ${bounds.termLength} characters`);
			else if (!rule.style && !rule.link) problem("", "says neither style nor link: it would do nothing");
			else if (terms.every((term) => typeof term === "string" && term)) {
				const alternatives = [...terms].sort((a, b) => b.length - a.length).map((term) => `${/^\w/.test(term) ? "(?<![A-Za-z0-9_])" : ""}${escapeRegex(term)}${/\w$/.test(term) ? "(?![A-Za-z0-9_])" : ""}`);
				const { group: _group, ...whole } = rule;
				find = regexFinder(new RegExp(alternatives.join("|"), `gd${rule.ignoreCase ? "i" : ""}`), whole);
			}
		} else if (rule.builtIn !== void 0) {
			if (!BUILT_INS.has(rule.builtIn)) problem("builtIn", `is not one of ${[...BUILT_INS].join(", ")}`);
			else if (rule.builtIn === "links") find = linkFinder(rule);
			else if (rule.builtIn === "formulaDigits") {
				const formulas = Array.isArray(rule.formulas) ? rule.formulas : [];
				if (!formulas.length) problem("formulas", "lists no formulas (formulaDigits sets only the formulas listed)");
				else if (formulas.length > bounds.terms) problem("formulas", `holds more than ${bounds.terms} formulas`);
				else if (formulas.some((f) => typeof f !== "string" || !/^[A-Za-z0-9()]{1,40}$/.test(f) || !/\d/.test(f))) problem("formulas", "holds something that is not a formula with a digit (letters, digits and brackets)");
				else find = formulaFinder(formulas, rule.style ?? { subscript: true });
			} else {
				const markers = markerSet(rule.markers ?? "a-z");
				if (!markers) problem("markers", "is not a list of marker characters with ranges (a-h)");
				else {
					const style = rule.style ?? { superscript: true };
					find = rule.builtIn === "trailingMarker" ? trailingFinder(markers, style) : leadingFinder(markers, style);
				}
			}
		}
		if (find) rules.push({
			index,
			...typeof rule.id === "string" ? { id: rule.id } : {},
			auto: rule.auto !== false,
			places,
			bounded,
			find
		});
	});
	if (problems.length) {
		const first = problems[0];
		const more = problems.length > 1 ? ` and ${problems.length - 1} more` : "";
		throw new TextRuleError(`text rule ${first.rule}${first.key ? ` (${first.key})` : ""} ${first.message}${more}`, problems);
	}
	return {
		rules,
		limits: bounds
	};
}
var groupCount = (regex) => (new RegExp(`${regex.source}|`).exec("")?.length ?? 1) - 1;
var inStretch = (inline) => typeof inline === "string" || inline.type === "text" && !inline.link;
var textOf = (run) => typeof run === "string" ? run : run.text;
function applyRule(list, rule, budget) {
	const out = [];
	let i = 0;
	while (i < list.length) {
		const inline = list[i];
		if (!inStretch(inline)) {
			out.push(inline);
			i += 1;
			continue;
		}
		let j = i;
		while (j < list.length && inStretch(list[j])) j += 1;
		out.push(...applyToStretch(list.slice(i, j), rule, budget));
		i = j;
	}
	return out;
}
function applyToStretch(runs, rule, budget) {
	const text = runs.map(textOf).join("");
	if (!text) return [...runs];
	if (rule.bounded && text.length > budget.textLength) {
		budget.skipped.push({
			rule: rule.index,
			...rule.id ? { id: rule.id } : {},
			length: text.length,
			start: text.slice(0, 40)
		});
		return [...runs];
	}
	const hits = [];
	for (const hit of rule.find(text).sort((a, b) => a.start - b.start)) {
		const last = hits[hits.length - 1];
		if (hit.end <= hit.start || last && hit.start < last.end) continue;
		hits.push(hit);
	}
	if (!hits.length) return [...runs];
	budget.matches += hits.length;
	if (budget.matches > budget.limit) throw new TextRuleError(`the text rules found more than ${budget.limit} matches in one document (rule ${rule.index}${rule.id ? `, "${rule.id}"` : ""} reached it)`);
	const out = [];
	let offset = 0;
	for (const run of runs) {
		const own = textOf(run);
		const start = offset;
		const end = offset + own.length;
		offset = end;
		if (!own) continue;
		const cuts = /* @__PURE__ */ new Set([start, end]);
		for (const hit of hits) {
			if (hit.start > start && hit.start < end) cuts.add(hit.start);
			if (hit.end > start && hit.end < end) cuts.add(hit.end);
		}
		const points = [...cuts].sort((a, b) => a - b);
		for (let k = 0; k + 1 < points.length; k += 1) {
			const a = points[k];
			const b = points[k + 1];
			const piece = own.slice(a - start, b - start);
			const hit = hits.find((h) => h.start <= a && h.end >= b);
			if (!hit) {
				out.push(typeof run === "string" ? piece : {
					...run,
					text: piece
				});
				continue;
			}
			const base = typeof run === "string" ? {
				type: "text",
				text: piece
			} : {
				...run,
				text: piece
			};
			out.push({
				...base,
				...hit.style ?? {},
				...hit.href ? { link: hit.href } : {}
			});
		}
	}
	return out;
}
/** Which rules a block's text takes: the automatic ones, plus those it names, in the document's order; none for `false`. */
function rulesFor(compiled, setting, place) {
	if (setting === false) return [];
	const named = new Set(setting ?? []);
	return compiled.rules.filter((rule) => (rule.auto || rule.id !== void 0 && named.has(rule.id)) && (!rule.places || rule.places.has(place)));
}
var newBudget = (limits) => ({
	matches: 0,
	limit: limits.matches,
	skipped: [],
	textLength: limits.textLength
});
/**
* The document with its `textRules` applied to every block's text (bodies, headers and footers, table cells, pinned
* blocks), each rule where its places and the block's setting allow. Throws a {@link TextRuleError} for rules that do
* not read, and when the rules together find more than `matches` matches. A document without rules comes back as it is.
*/
function applyTextRules(document, limits = {}) {
	if (!document.textRules?.length) return {
		document,
		skipped: []
	};
	const compiled = compileTextRules(document.textRules, limits);
	const budget = newBudget(compiled.limits);
	const ctx = {
		compiled,
		budget,
		part: null
	};
	const sections = document.sections.map((section) => {
		const next = {
			...section,
			body: blocksWith(section.body, {
				...ctx,
				part: null
			}, void 0)
		};
		if (section.header) next.header = blocksWith(section.header, {
			...ctx,
			part: "header"
		}, void 0);
		if (section.footer) next.footer = blocksWith(section.footer, {
			...ctx,
			part: "footer"
		}, void 0);
		if (section.firstPage) {
			const first = {};
			if (section.firstPage.header) first.header = blocksWith(section.firstPage.header, {
				...ctx,
				part: "header"
			}, void 0);
			if (section.firstPage.footer) first.footer = blocksWith(section.firstPage.footer, {
				...ctx,
				part: "footer"
			}, void 0);
			next.firstPage = first;
		}
		return next;
	});
	const { textRules: _rules, ...rest } = document;
	return {
		document: {
			...rest,
			sections
		},
		skipped: budget.skipped
	};
}
function blocksWith(blocks, ctx, inherited) {
	return blocks.map((block) => blockWith(block, ctx, block.textRules === void 0 ? inherited : block.textRules));
}
function blockWith(block, ctx, setting) {
	const rich = (text, place) => {
		const at = ctx.part ?? place;
		const rules = rulesFor(ctx.compiled, setting, at);
		if (!rules.length) return text;
		let list = resolveSentences(text);
		for (const rule of rules) list = applyRule(list, rule, ctx.budget);
		return list.length === 1 && typeof list[0] === "string" ? list[0] : list;
	};
	const opt = (text, place) => text === void 0 ? void 0 : rich(text, place);
	const nul = (text, place) => text === null || text === void 0 ? text : rich(text, place);
	const row = (r, label, value) => ({
		...r,
		label: rich(r.label, label),
		value: nul(r.value, value) ?? null
	});
	const set = (base, over) => {
		const out = { ...base };
		for (const [key, value] of Object.entries(over)) if (value !== void 0) out[key] = value;
		return out;
	};
	switch (block.type) {
		case "heading": return {
			...block,
			content: rich(block.content, "heading")
		};
		case "paragraph": {
			const place = block.style === "caption" ? "caption" : block.style === "note" || block.style === "small" ? "note" : "paragraph";
			return {
				...block,
				content: rich(block.content, place)
			};
		}
		case "list": {
			const items = (entries) => entries.map((entry) => {
				if (!(typeof entry === "object" && entry !== null && !Array.isArray(entry) && !("type" in entry))) return rich(entry, "list");
				const item = entry;
				return {
					...item,
					content: rich(item.content, "list"),
					...item.items ? { items: items(item.items) } : {}
				};
			});
			return {
				...block,
				items: items(block.items)
			};
		}
		case "fields": return set(block, {
			title: opt(block.title, "label"),
			rows: block.rows.map((r) => row(r, "label", "value"))
		});
		case "table": return tableWith(block, ctx, setting, rich);
		case "figure":
		case "spreadsheet": return set(block, {
			caption: block.caption ? {
				...block.caption,
				text: rich(block.caption.text, "caption")
			} : void 0,
			note: opt(block.note, "note"),
			placeholder: opt(block.placeholder, "note")
		});
		case "figureGrid": return set(block, {
			caption: block.caption ? {
				...block.caption,
				text: rich(block.caption.text, "caption")
			} : void 0,
			items: block.items.map((item) => set(item, {
				label: opt(item.label, "caption"),
				placeholder: opt(item.placeholder, "note")
			}))
		});
		case "signature": return set(block, {
			label: opt(block.label, "signature"),
			name: nul(block.name, "signature"),
			title: nul(block.title, "signature"),
			lines: block.lines?.map((r) => row(r, "label", "value"))
		});
		case "choices": return set(block, {
			label: opt(block.label, "choice"),
			answer: nul(block.answer, "value")
		});
		case "pinned":
		case "frame": return {
			...block,
			blocks: blocksWith(block.blocks, ctx, setting)
		};
		case "toc": return set(block, { title: opt(block.title, "heading") });
		default: return block;
	}
}
function tableWith(table, ctx, setting, rich) {
	const rows = table.rows.map((r) => ({
		...r,
		cells: r.cells.map((input) => {
			const cell = toCell(input);
			if (cell.blocks?.length) return {
				...cell,
				blocks: blocksWith(cell.blocks, ctx, setting)
			};
			if (cell.content === null || cell.content === void 0) return input;
			const content = rich(cell.content, "cell");
			return input === null || typeof input === "string" || Array.isArray(input) || typeof input === "object" && "type" in input ? content : {
				...cell,
				content
			};
		})
	}));
	const out = {
		...table,
		rows
	};
	if (table.caption) out.caption = {
		...table.caption,
		text: rich(table.caption.text, "caption")
	};
	if (table.note !== void 0) out.note = rich(table.note, "note");
	return out;
}
//#endregion
//#region ../document-kit/src/model/styles.ts
/** The Word style id of each theme style a block or a definition can name. */
var THEME_STYLE_IDS = {
	normal: "Normal",
	title: "Title",
	subtitle: "Subtitle",
	caption: "Caption",
	note: "KitNote",
	small: "KitSmall",
	heading1: "Heading1",
	heading2: "Heading2",
	heading3: "Heading3",
	heading4: "Heading4",
	heading5: "Heading5",
	heading6: "Heading6",
	header: "Header",
	footer: "Footer",
	table: "KitTable"
};
/** Ids the theme's styles take in a Word file; a defined style may not take one (in any case). */
var RESERVED = new Set([
	...Object.keys(THEME_STYLE_IDS),
	...Object.values(THEME_STYLE_IDS),
	"KitTocTitle",
	"ListParagraph",
	"Hyperlink",
	"FootnoteText",
	"FootnoteReference"
].map((id) => id.toLowerCase()));
var ID = /^[A-Za-z][A-Za-z0-9]{0,99}$/;
/** An error in the styles a document defines, or a reference to one it does not. */
var StyleError = class extends Error {
	constructor(message) {
		super(`document-kit: ${message}`);
		this.name = "StyleError";
	}
};
var defined = (value) => Object.fromEntries(Object.entries(value ?? {}).filter(([, v]) => v !== void 0));
/** The theme's paragraph styles, resolved, in the order the Word writer writes them. */
function themeStyles(theme) {
	const body = {
		after: 6,
		line: 1.15,
		...defined(theme.body)
	};
	const over = (id, name, text, extra = {}) => ({
		id,
		name,
		basedOn: "Normal",
		next: "Normal",
		defined: false,
		text: {
			...body,
			...defined(text)
		},
		...extra
	});
	const headings = theme.headings.map((level, index) => over(`Heading${index + 1}`, `heading ${index + 1}`, {
		...level,
		color: level.color ?? theme.body.color,
		keepWithNext: level.keepWithNext ?? true
	}));
	return [
		{
			id: "Normal",
			name: "Normal",
			defined: false,
			text: body
		},
		over("Title", "Title", {
			...theme.title,
			color: theme.title.color ?? theme.body.color
		}),
		over("Subtitle", "Subtitle", theme.subtitle),
		...headings,
		over("Caption", "caption", theme.caption),
		over("KitNote", "Note", theme.note),
		over("KitSmall", "Small", theme.small),
		over("Header", "header", {
			after: 0,
			line: 1,
			...defined(theme.header)
		}),
		over("Footer", "footer", {
			after: 0,
			line: 1,
			...defined(theme.footer)
		}),
		over("KitTable", "Table text", {
			size: theme.table.size,
			before: 0,
			after: 0,
			line: theme.table.line ?? 1
		})
	];
}
/** The Word id a definition's `basedOn` or `next` names: a theme style by its model name, or a defined id. */
function referenced(name, ids, what) {
	const themeId = THEME_STYLE_IDS[name];
	if (themeId) return themeId;
	if (ids.has(name)) return name;
	throw new StyleError(`${what} names the style "${name}", which is neither a theme style nor one the document defines`);
}
function checkId(id, seen, kind) {
	if (typeof id !== "string" || !ID.test(id)) throw new StyleError(`the ${kind} style id ${JSON.stringify(id)} must be a letter followed by letters and digits`);
	if (RESERVED.has(id.toLowerCase())) throw new StyleError(`the ${kind} style id "${id}" is the theme's own; choose another`);
	if (seen.has(id.toLowerCase())) throw new StyleError(`the style id "${id}" is defined twice`);
	seen.add(id.toLowerCase());
}
/**
* The document's named styles: the theme's and its own, each resolved through the styles it is based on. Throws a
* {@link StyleError} on an id that is malformed, taken twice or the theme's own, on a `basedOn` or `next` naming no
* style, and on styles based on each other in a circle.
*/
function styleTable(theme, styles) {
	const paragraph = /* @__PURE__ */ new Map();
	for (const style of themeStyles(theme)) paragraph.set(style.id, style);
	const character = /* @__PURE__ */ new Map();
	const seen = /* @__PURE__ */ new Set();
	const paragraphs = styles?.paragraph ?? [];
	const characters = styles?.character ?? [];
	for (const definition of paragraphs) checkId(definition.id, seen, "paragraph");
	for (const definition of characters) checkId(definition.id, seen, "character");
	const paragraphIds = new Set(paragraphs.map((d) => d.id));
	const characterIds = new Set(characters.map((d) => d.id));
	const byId = new Map(paragraphs.map((d) => [d.id, d]));
	const resolving = /* @__PURE__ */ new Set();
	const resolve = (definition) => {
		const done = paragraph.get(definition.id);
		if (done) return done;
		if (resolving.has(definition.id)) throw new StyleError(`the paragraph style "${definition.id}" is based on itself`);
		resolving.add(definition.id);
		const basedOn = referenced(definition.basedOn ?? "normal", paragraphIds, `the paragraph style "${definition.id}"`);
		const next = definition.next === void 0 ? void 0 : referenced(definition.next, paragraphIds, `the paragraph style "${definition.id}"`);
		const base = byId.has(basedOn) ? resolve(byId.get(basedOn)) : paragraph.get(basedOn);
		const own = defined(definition.text);
		const resolved = {
			id: definition.id,
			name: definition.name ?? definition.id,
			basedOn,
			...next ? { next } : {},
			defined: true,
			text: {
				...base.text,
				...own
			},
			...definition.indent ?? base.indent ? { indent: {
				...base.indent,
				...definition.indent
			} } : {},
			...definition.borders ?? base.borders ? { borders: {
				...base.borders,
				...definition.borders
			} } : {},
			...definition.shading ?? base.shading ? { shading: definition.shading ?? base.shading } : {},
			...(definition.keepLinesTogether ?? base.keepLinesTogether) !== void 0 ? { keepLinesTogether: definition.keepLinesTogether ?? base.keepLinesTogether } : {},
			definition
		};
		resolving.delete(definition.id);
		paragraph.set(definition.id, resolved);
		return resolved;
	};
	for (const definition of paragraphs) resolve(definition);
	const characterById = new Map(characters.map((d) => [d.id, d]));
	const resolveCharacter = (definition) => {
		const done = character.get(definition.id);
		if (done) return done;
		if (resolving.has(definition.id)) throw new StyleError(`the character style "${definition.id}" is based on itself`);
		resolving.add(definition.id);
		let base = {};
		if (definition.basedOn !== void 0) {
			const parent = characterById.get(definition.basedOn);
			if (!parent || !characterIds.has(definition.basedOn)) throw new StyleError(`the character style "${definition.id}" is based on "${definition.basedOn}", which the document does not define`);
			base = resolveCharacter(parent).text;
		}
		const resolved = {
			id: definition.id,
			name: definition.name ?? definition.id,
			...definition.basedOn !== void 0 ? { basedOn: definition.basedOn } : {},
			text: {
				...base,
				...definition.text
			},
			definition
		};
		resolving.delete(definition.id);
		character.set(definition.id, resolved);
		return resolved;
	};
	for (const definition of characters) resolveCharacter(definition);
	return {
		paragraph,
		character
	};
}
/**
* The Word style id of a paragraph's `style`: the theme style's (none for `normal`, which is the default), or a
* defined style's id. Throws a {@link StyleError} naming a style the table does not have.
*/
function paragraphStyleId(table, style) {
	if (style === void 0 || style === "normal") return void 0;
	const themeId = THEME_STYLE_IDS[style];
	if (themeId && !style.startsWith("heading") && ![
		"header",
		"footer",
		"table"
	].includes(style)) return themeId;
	if (table.paragraph.get(style)?.defined) return style;
	throw new StyleError(`a paragraph names the style "${style}", which is neither a theme style nor one the document defines`);
}
/** Checks a run's `characterStyle` against the table; throws a {@link StyleError} naming one it does not have. */
function characterStyleId(table, id) {
	if (id === void 0) return void 0;
	if (table.character.has(id)) return id;
	throw new StyleError(`a run names the character style "${id}", which the document does not define`);
}
//#endregion
//#region ../document-kit/src/model/fonts.ts
var asBytes = (value) => value instanceof Uint8Array ? value : new Uint8Array(value);
var tag = (bytes, at) => String.fromCharCode(...bytes.subarray(at, at + 4));
/** The offset and length of one table of an sfnt font, or undefined. */
function table(bytes, name) {
	if (bytes.length < 12) return void 0;
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const count = view.getUint16(4);
	for (let i = 0; i < count; i += 1) {
		const at = 12 + i * 16;
		if (at + 16 > bytes.length) return void 0;
		if (tag(bytes, at) !== name) continue;
		const offset = view.getUint32(at + 8);
		const length = view.getUint32(at + 12);
		return offset + length <= bytes.length ? {
			offset,
			length
		} : void 0;
	}
}
/** Whether a CFF table's first Top DICT says it is CID-keyed (the ROS operator, 12 30). */
function cidKeyed(bytes, cff) {
	const data = bytes.subarray(cff.offset, cff.offset + cff.length);
	if (data.length < 4) return false;
	const headerSize = data[2];
	const index = (at) => {
		if (at + 2 > data.length) return void 0;
		const count = data[at] << 8 | data[at + 1];
		if (count === 0) return {
			items: [],
			end: at + 2
		};
		const offSize = data[at + 2];
		if (offSize < 1 || offSize > 4) return void 0;
		const offsetAt = (i) => {
			let value = 0;
			for (let k = 0; k < offSize; k += 1) value = value * 256 + data[at + 3 + i * offSize + k];
			return value;
		};
		const base = at + 3 + (count + 1) * offSize - 1;
		const items = [];
		for (let i = 0; i < count; i += 1) items.push([base + offsetAt(i), base + offsetAt(i + 1)]);
		return {
			items,
			end: base + offsetAt(count)
		};
	};
	const names = index(headerSize);
	const first = (names ? index(names.end) : void 0)?.items[0];
	if (!first) return false;
	for (let i = first[0]; i < first[1] && i < data.length;) {
		const b = data[i];
		if (b === 12) {
			if (data[i + 1] === 30) return true;
			i += 2;
		} else if (b <= 21) i += 1;
		else if (b === 28) i += 3;
		else if (b === 29) i += 5;
		else if (b === 30) {
			i += 1;
			while (i < first[1] && (data[i] & 15) !== 15 && data[i] >> 4 !== 15) i += 1;
			i += 1;
		} else if (b >= 32 && b <= 246) i += 1;
		else if (b >= 247 && b <= 254) i += 2;
		else i += 1;
	}
	return false;
}
/**
* What a font file is: TrueType or CFF outlines (and whether a CFF font is CID-keyed), a collection, or something
* else; and its OS/2 embedding permission (OpenType spec, OS/2 `fsType`). For a table of version 0 to 2 several
* permission bits may be set, and the least restrictive applies, as the specification says.
*/
function fontFileInfo(input) {
	const bytes = asBytes(input);
	const signature = bytes.length >= 4 ? tag(bytes, 0) : "";
	let format = "unknown";
	if (signature === "ttcf") format = "collection";
	else if (signature === "OTTO") {
		const cff = table(bytes, "CFF ");
		format = cff && cidKeyed(bytes, cff) ? "cff-cid" : "cff";
	} else if (signature === "true" || bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0) format = table(bytes, "glyf") ? "truetype" : "unknown";
	const os2 = format === "collection" ? void 0 : table(bytes, "OS/2");
	if (!os2 || os2.length < 10) return {
		format,
		level: "unknown",
		bitmapOnly: false
	};
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const version = view.getUint16(os2.offset);
	const fsType = view.getUint16(os2.offset + 8);
	const bits = fsType & 15;
	let level;
	if (bits === 0) level = "installable";
	else if (version <= 2 ? (bits & 8) !== 0 : bits === 8) level = "editable";
	else if (version <= 2 ? (bits & 4) !== 0 : bits === 4) level = "previewPrint";
	else if (bits & 2) level = "restricted";
	else level = "unknown";
	return {
		format,
		fsType,
		level,
		bitmapOnly: (fsType & 512) !== 0
	};
}
/** The slot a face fills in its family: 600 and heavier is bold. */
function fontSlot(font) {
	const bold = (font.weight ?? 400) >= 600;
	const italic = font.style === "italic";
	return bold && italic ? "boldItalic" : bold ? "bold" : italic ? "italic" : "regular";
}
/** How far a face's weight is from the weight its slot stands for (400 or 700). */
var slotDistance = (font) => Math.abs((font.weight ?? 400) - ((font.weight ?? 400) >= 600 ? 700 : 400));
/** The family name as the writers and the layout key it: trimmed, lower case. */
var familyKey = (family) => family.trim().toLowerCase();
/**
* The faces of each family, one a slot: where two faces want the same slot, the one whose weight is nearer 400
* (regular) or 700 (bold) has it, and the other is returned in `extra`.
*/
function groupFonts(fonts) {
	const families = /* @__PURE__ */ new Map();
	const extra = [];
	for (const font of fonts) {
		if (typeof font.family !== "string" || !font.family.trim()) throw new Error("document-kit: a font needs a family name");
		const key = familyKey(font.family);
		const entry = families.get(key) ?? {
			family: font.family.trim(),
			faces: {}
		};
		families.set(key, entry);
		const slot = fontSlot(font);
		const held = entry.faces[slot];
		if (!held) entry.faces[slot] = font;
		else if (slotDistance(font) < slotDistance(held)) {
			extra.push(held);
			entry.faces[slot] = font;
		} else extra.push(font);
	}
	return {
		families,
		extra
	};
}
var LEVEL_WORDS = {
	installable: "installable embedding",
	editable: "editable embedding",
	previewPrint: "preview & print embedding only",
	restricted: "restricted licence embedding (no embedding)",
	unknown: "no embedding permission it states"
};
/**
* Which faces a writer embeds, and why each is or is not, by the font's own licence flags (OS/2 `fsType`) and what the
* target can carry:
*
* - `docx`: TrueType outlines only (Word embeds no CFF), and only installable or editable embedding, since a Word file
*   stays editable. Embedded whole, never subset.
* - `html`: TrueType or OpenType; installable, editable or preview & print embedding (a print view is viewed and
*   printed). Bitmap-only and restricted faces are never embedded.
*
* `writeDocx` (option `embedFonts`) and `writeHtml` (option `fonts`) embed exactly the faces this marks `embedded`. A
* family is embedded only when one of its faces can fill the regular slot (Word needs a regular face; the bold one
* stands in when there is no regular).
*/
function fontEmbeddingReport(fonts, target) {
	const { families, extra } = groupFonts(fonts);
	const out = [];
	const describe = (font, embedded, reason, info) => ({
		family: font.family.trim(),
		weight: font.weight ?? 400,
		style: font.style ?? "normal",
		slot: fontSlot(font),
		format: info.format,
		...info.fsType !== void 0 ? { fsType: info.fsType } : {},
		embedded,
		reason
	});
	for (const font of fonts) {
		const info = fontFileInfo(font.bytes);
		if (extra.includes(font)) {
			out.push(describe(font, false, `another face of "${font.family.trim()}" nearer the ${fontSlot(font)} weight fills its slot`, info));
			continue;
		}
		const refusal = refuse(info, target);
		if (refusal) {
			out.push(describe(font, false, refusal, info));
			continue;
		}
		out.push(describe(font, true, `${info.format === "truetype" ? "TrueType" : "OpenType"} face with ${LEVEL_WORDS[info.level]}; embedded whole, not subset`, info));
	}
	if (target === "docx") for (const [, family] of families) {
		const ok = (slot) => out.some((e) => e.embedded && e.family === family.family && e.slot === slot);
		if (ok("regular") || ok("bold")) continue;
		for (let i = 0; i < out.length; i += 1) {
			const entry = out[i];
			if (entry.embedded && familyKey(entry.family) === familyKey(family.family)) out[i] = {
				...entry,
				embedded: false,
				reason: `"${family.family}" has no regular or bold face that can be embedded, and Word needs one to read the family`
			};
		}
	}
	return out;
}
function refuse(info, target) {
	if (info.format === "collection") return "a font collection (.ttc) cannot be embedded; pass its faces one by one";
	if (info.format === "unknown") return "the file is not a TrueType or OpenType font";
	if (target === "docx" && info.format !== "truetype") return "OpenType (CFF) outlines: Word embeds TrueType outlines only; install the font where the document is opened, or supply a TrueType build";
	if (info.fsType === void 0) return "the font has no OS/2 table stating its embedding permission; install it where the document is opened";
	if (info.bitmapOnly) return "the font permits bitmap embedding only";
	if (info.level === "restricted") return "the font forbids embedding (restricted licence)";
	if (info.level === "unknown") return `the font's embedding flags (fsType ${info.fsType}) grant no embedding`;
	if (target === "docx" && info.level === "previewPrint") return "the font permits preview & print embedding only, which an editable Word file cannot use; install it where the document is opened";
}
//#endregion
//#region ../document-kit/src/model/choices.ts
var isChosen = (block, option) => Array.isArray(block.chosen) ? block.chosen.includes(option) : block.chosen === option;
/** A tick box and its option's words, kept together. */
function choiceRuns(block, option) {
	const source = block.source ? { source: block.source } : {};
	return [{
		type: "checkbox",
		checked: isChosen(block, option),
		...source
	}, {
		type: "text",
		text: ` ${option}`,
		...source
	}];
}
/**
* A tick-box question as the kit's own blocks: the question and its boxes on one line (`inline`), the question over one
* option a line (`list`), or a ruled box with the question at the left and the boxes at the right (`boxed`). The
* answer line, when there is one, goes under the question.
*/
function choiceBlocks(block, theme) {
	const answer = block.answer === void 0 ? [] : [{
		type: "paragraph",
		content: block.answer === null ? [{ type: "blank" }] : block.answer,
		text: { bold: true },
		...block.source ? { source: block.source } : {}
	}];
	const label = block.label === void 0 ? [] : [block.label];
	if (block.boxed) {
		const look = theme.table;
		const options = block.options.map((option) => ({
			type: "paragraph",
			content: choiceRuns(block, option),
			spacing: { after: 0 }
		}));
		return [{
			type: "table",
			columnWidths: [3, 1],
			borders: { insideVertical: look.outerBorder },
			rows: [{
				cantSplit: true,
				cells: [{ blocks: [...label.map((content) => ({
					type: "paragraph",
					content,
					spacing: { after: 2 }
				})), ...answer] }, {
					blocks: options,
					verticalAlign: "center"
				}]
			}]
		}];
	}
	if ((block.layout ?? "inline") === "list") return [
		...label.map((content) => ({
			type: "paragraph",
			content,
			keepWithNext: true,
			spacing: { after: 2 }
		})),
		...block.options.map((option, i) => ({
			type: "paragraph",
			content: choiceRuns(block, option),
			indent: { left: 14 },
			spacing: { after: 0 },
			keepWithNext: i < block.options.length - 1 || answer.length > 0
		})),
		...answer
	];
	const runs = [];
	if (block.label !== void 0) runs.push(...Array.isArray(block.label) ? block.label : [block.label], "   ");
	block.options.forEach((option, i) => {
		if (i) runs.push("   ");
		runs.push(...choiceRuns(block, option));
	});
	return [{
		type: "paragraph",
		content: runs,
		keepWithNext: answer.length > 0
	}, ...answer];
}
//#endregion
//#region ../document-kit/src/docx/units.ts
/** Points to the units a Word file counts in. */
/** Twentieths of a point: page sizes, margins, indents, spacing, table widths. */
var twips = (points) => Math.round(points * 20);
/** Half-points: font sizes. */
var halfPoints = (points) => Math.round(points * 2);
/** Whether Word can hold a font size as it is: a whole number of half-points. */
var halfPointSize = (points) => Math.abs(points * 2 - Math.round(points * 2)) < 1e-6;
/**
* A font size as Word holds it. `w:sz` counts whole half-points, so a size between two (9.3 pt, a 12.4 px design size)
* is written as the nearest one with the character scale (`w:w`, whole percent) that sets its text as wide as the size
* asked for: 9.5 pt at 98%. Its lines then break where the HTML writer's, set at the size itself, do; rounded alone,
* every line is 2% longer and a full page runs over. With `reset`, a size Word holds as it is says 100%, so a run or a
* style never takes the scale of a style beneath it.
*/
function fontSize(points, reset = false) {
	const size = halfPoints(points);
	if (size < 1) return { size };
	const scale = halfPointSize(points) ? 100 : Math.min(600, Math.max(1, Math.round(points * 200 / size)));
	return scale !== 100 || reset ? {
		size,
		scale
	} : { size };
}
/** Eighths of a point: border widths, from 2 (a quarter point) to 96 (twelve points). */
var eighths = (points) => Math.min(96, Math.max(2, Math.round(points * 8)));
/** Pixels at 96 to the inch, which docx takes for a picture's drawn size. */
var pixels = (points) => Math.max(1, Math.round(points * 96 / 72));
/**
* Kerning as Word's `w:kern`: the size kerning starts at, in half-points. The docx library leaves out a 0; a value under
* one writes the explicit 0 that undoes a style's kerning.
*/
var kernHalfPoints = (value) => halfPoints(kerningFrom(value)) || Number.EPSILON;
/** Line height as a multiple, in Word's 240ths. */
var lineMultiple = (multiple) => Math.round(multiple * 240);
/**
* A line height as Word's `w:spacing` `w:line` and `w:lineRule`: a multiple in 240ths, an exact or least height in
* twips. Emit the multiple explicitly so Office and LibreOffice agree even after style changes.
*/
function lineSpacing(value, _inherited) {
	if (value === void 0) return {};
	const read = readLineHeight(value);
	if (read.rule === "exact") return {
		line: twips(read.value),
		lineRule: LineRuleType.EXACT
	};
	if (read.rule === "atLeast") return {
		line: twips(read.value),
		lineRule: LineRuleType.AT_LEAST
	};
	return {
		line: lineMultiple(read.value),
		lineRule: LineRuleType.AUTO
	};
}
/**
* A colour as Word writes it: six upper-case hex digits. Takes `#rrggbb`, `rrggbb`, `#rgb` or `rgb` in any case (the
* short form doubles each digit, as CSS does: `#0a3` is `00AA33`); throws on anything else, naming the value.
*/
function hex(color) {
	const cleaned = typeof color === "string" ? color.trim().replace(/^#/, "") : "";
	if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toUpperCase();
	if (/^[0-9a-fA-F]{3}$/.test(cleaned)) return [...cleaned].map((digit) => digit + digit).join("").toUpperCase();
	throw new Error(`document-kit: ${JSON.stringify(color)} is not a hex colour; write it as #rrggbb or #rgb (the # is optional)`);
}
var STYLES = {
	single: BorderStyle.SINGLE,
	double: BorderStyle.DOUBLE,
	dashed: BorderStyle.DASHED,
	dotted: BorderStyle.DOTTED,
	none: BorderStyle.NONE
};
function border(value) {
	if (!value) return void 0;
	const style = STYLES[value.style ?? "single"];
	if (style === BorderStyle.NONE) return {
		style,
		size: 0,
		color: "auto"
	};
	return {
		style,
		size: eighths(value.width ?? .5),
		color: value.color ? hex(value.color) : "auto",
		space: Math.max(0, Math.round(value.space ?? 0))
	};
}
//#endregion
//#region ../document-kit/src/docx/inline.ts
/** Inline text to docx runs: styles, links, fields, breaks, tabs, blanks and pictures in a line. */
/**
* A model text style as docx run options. Only what is set is written, so styles underneath show through. `reset`
* writes a size's character scale even at 100% ({@link fontSize}), for a document whose styles scale theirs.
*/
function runOptions(style, reset = false) {
	const out = {};
	if (style.bold !== void 0) out.bold = style.bold;
	if (style.italic !== void 0) out.italics = style.italic;
	if (style.underline) out.underline = {};
	if (style.strike !== void 0) out.strike = style.strike;
	if (style.superscript) out.superScript = true;
	if (style.subscript) out.subScript = true;
	if (style.smallCaps !== void 0) out.smallCaps = style.smallCaps;
	if (style.allCaps !== void 0) out.allCaps = style.allCaps;
	if (style.color) out.color = hex(style.color);
	if (style.size !== void 0) Object.assign(out, fontSize(style.size, reset));
	if (style.font) out.font = style.font;
	if (style.highlight) out.highlight = style.highlight;
	if (style.characterSpacing !== void 0) out.characterSpacing = twips(style.characterSpacing) || Number.EPSILON;
	if (style.kern !== void 0) out.kern = kernHalfPoints(style.kern);
	if (style.characterStyle) out.style = style.characterStyle;
	return out;
}
/** The style keys of a run, without its content keys. */
function styleOf(value) {
	const out = {};
	for (const key of [
		"bold",
		"italic",
		"underline",
		"strike",
		"superscript",
		"subscript",
		"smallCaps",
		"allCaps",
		"color",
		"size",
		"font",
		"highlight",
		"characterSpacing",
		"kern",
		"characterStyle"
	]) if (value[key] !== void 0) out[key] = value[key];
	return out;
}
/** A blank rule: underlined no-break spaces, about `width` points long at the text size. */
function blankRun(width, size, style, reset = false) {
	const count = Math.max(4, Math.round(width / (size * .25)));
	return new TextRun({
		...runOptions(style, reset),
		underline: {},
		text: "\xA0".repeat(count)
	});
}
/** Plain text with its newlines as line breaks, its tab characters as tabs and its no-break hyphens as Word's. */
function textRuns(text, options) {
	const out = [];
	text.split("\n").forEach((line, index) => {
		if (index) out.push(new TextRun({
			...options,
			break: 1
		}));
		line.split("	").forEach((part, partIndex) => {
			if (partIndex) out.push(new TextRun({
				...options,
				children: [new Tab()]
			}));
			if (!part) return;
			if (!part.includes("‑")) {
				out.push(new TextRun({
					...options,
					text: part
				}));
				return;
			}
			const children = [];
			part.split("‑").forEach((piece, at) => {
				if (at) children.push(new NoBreakHyphen());
				if (piece) children.push(piece);
			});
			out.push(new TextRun({
				...options,
				children
			}));
		});
	});
	return out;
}
/**
* The media an `ImageRun` writes: the raster, or the SVG with the raster as its fallback (Office's `asvg:svgBlip`
* extension).
*/
function imageMedia(image, info) {
	const raster = {
		type: info.format === "jpeg" ? "jpg" : "png",
		data: image.bytes
	};
	return image.svg ? {
		type: "svg",
		data: new TextEncoder().encode(image.svg),
		fallback: raster
	} : raster;
}
function imageRun(image, width, height, alt, look = {}) {
	const info = resolveImage(image);
	const crop = look.crop;
	return new ImageRun({
		...imageMedia(image, info),
		transformation: {
			width: pixels(width),
			height: pixels(height)
		},
		...alt ? { altText: {
			name: alt,
			description: alt,
			title: alt
		} } : {},
		...crop && Object.values(crop).some((share) => (share ?? 0) > 0) ? { crop: {
			top: (crop.top ?? 0) * 100,
			right: (crop.right ?? 0) * 100,
			bottom: (crop.bottom ?? 0) * 100,
			left: (crop.left ?? 0) * 100
		} } : {},
		...look.border ? { outline: {
			type: "solidFill",
			solidFillType: "rgb",
			value: hex(look.border.color),
			width: Math.round(look.border.width * EMU_PER_POINT$1)
		} } : {}
	});
}
var EMU_PER_POINT$1 = 12700;
/**
* A crop checked and the pixels it leaves: each share in [0, 1), and less than the whole picture cut away across and
* down. Throws, naming the crop, on anything else.
*/
function croppedPixels(info, crop) {
	if (!crop) return {
		width: info.width,
		height: info.height
	};
	const { top = 0, right = 0, bottom = 0, left = 0 } = crop;
	if (![
		top,
		right,
		bottom,
		left
	].every((share) => Number.isFinite(share) && share >= 0 && share < 1) || left + right >= 1 || top + bottom >= 1) throw new Error(`document-kit: crop ${JSON.stringify(crop)} must cut away shares from 0 to 1 that leave part of the picture`);
	return {
		width: info.width * (1 - left - right),
		height: info.height * (1 - top - bottom)
	};
}
/**
* Rich text as docx paragraph children. Sentences with a missing slot are left out ({@link resolveSentences}). Runs
* that carry a source (their own, else the container's) take the writer's style for that source over their own.
*/
function inlineChildren(text, context, base = {}) {
	const children = [];
	const baseStyle = base.style ?? {};
	const reset = context.scaledSizes ?? false;
	const sourced = (style, source) => {
		const from = source ?? base.source;
		const mark = from ? context.sourceStyles[from] : void 0;
		const out = mark ? {
			...style,
			...mark
		} : style;
		characterStyleId(context.styles, out.characterStyle);
		return out;
	};
	for (const inline of resolveSentences(text)) {
		if (typeof inline === "string") {
			children.push(...textRuns(inline, runOptions(sourced(baseStyle, void 0), reset)));
			continue;
		}
		switch (inline.type) {
			case "text": {
				const style = sourced({
					...baseStyle,
					...styleOf(inline)
				}, inline.source);
				if (inline.link) {
					const linkStyle = {
						color: context.theme.link.color,
						...context.theme.link.underline ? { underline: true } : {},
						...style
					};
					const runs = textRuns(inline.text, runOptions(linkStyle, reset));
					children.push(inline.link.startsWith("#") ? new InternalHyperlink({
						anchor: inline.link.slice(1),
						children: runs
					}) : new ExternalHyperlink({
						link: inline.link,
						children: runs
					}));
				} else children.push(...textRuns(inline.text, runOptions(style, reset)));
				break;
			}
			case "footnote":
				if (context.part !== "body") throw new Error("document-kit: footnote citations belong in the document body");
				children.push(context.footnotes.reference(inline.id));
				break;
			case "field": {
				const style = sourced({
					...baseStyle,
					...styleOf(inline)
				}, void 0);
				const field = inline.field === "page" ? PageNumber.CURRENT : inline.field === "pages" ? PageNumber.TOTAL_PAGES : PageNumber.TOTAL_PAGES_IN_SECTION;
				children.push(new TextRun({
					...runOptions(style, reset),
					children: [field]
				}));
				break;
			}
			case "break":
				children.push(new TextRun({
					...runOptions(baseStyle, reset),
					break: 1
				}));
				break;
			case "tab":
				children.push(new TextRun({
					...runOptions(baseStyle, reset),
					children: [new Tab()]
				}));
				break;
			case "blank": {
				const style = sourced({
					...baseStyle,
					...styleOf(inline)
				}, inline.source);
				if (inline.show === "placeholder") {
					children.push(...textRuns(`[${inline.what ?? ""}]`, runOptions({
						...style,
						...context.theme.placeholderMark
					}, reset)));
					break;
				}
				const size = style.size ?? context.theme.body.size;
				children.push(blankRun(inline.width ?? context.theme.blankWidth, size, style, reset));
				break;
			}
			case "checkbox":
				children.push(new CheckBox({ checked: inline.checked }));
				break;
			case "image": {
				const size = inlineSize(inline);
				children.push(imageRun(inline.image, size.width, size.height, inline.alt));
				break;
			}
		}
	}
	return children;
}
/** A blank rule on its own, for a null field value or signature line. */
function blankChildren(context, style, width) {
	return [blankRun(width ?? context.theme.blankWidth, style.size ?? context.theme.body.size, style)];
}
//#endregion
//#region ../document-kit/src/docx/bookmarks.ts
function bookmarked(name, children, context) {
	if (name === void 0) return children;
	if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(name) || /^dkNote_/i.test(name)) throw new Error(`Invalid Word bookmark name: ${name}`);
	if (context.bookmarks.has(name.toLowerCase())) throw new Error(`Duplicate Word bookmark: ${name}`);
	context.bookmarks.add(name.toLowerCase());
	return [new Bookmark({
		id: name,
		children
	})];
}
//#endregion
//#region ../document-kit/src/docx/paragraphs.ts
/** Paragraph-level helpers shared by the block writers. */
function alignment(align) {
	switch (align) {
		case "center": return AlignmentType.CENTER;
		case "right": return AlignmentType.RIGHT;
		case "justify": return AlignmentType.JUSTIFIED;
		case "left": return AlignmentType.LEFT;
		default: return;
	}
}
/** Word style ids for the model's paragraph styles. */
var STYLE_IDS = {
	normal: void 0,
	title: "Title",
	subtitle: "Subtitle",
	caption: "Caption",
	note: "KitNote",
	small: "KitSmall"
};
var TABLE_STYLE_ID = "KitTable";
var TOC_TITLE_STYLE_ID = "KitTocTitle";
function tabStop(stop, context) {
	const at = stop.at === "end" ? context.width : stop.at === "middle" ? context.width / 2 : stop.at;
	return {
		type: stop.align === "right" ? TabStopType.RIGHT : stop.align === "center" ? TabStopType.CENTER : TabStopType.LEFT,
		position: twips(at),
		...stop.leader === "dot" ? { leader: LeaderType.DOT } : {}
	};
}
/** The object without its undefined keys, so optional options are left out rather than given as undefined. */
function compact(value) {
	return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== void 0));
}
/** A model paragraph as a docx paragraph; null when every sentence in it was left out. */
function writeParagraph(block, context, breakBefore) {
	const list = inlines(block.content);
	if (list.some((inline) => typeof inline !== "string" && inline.type === "sentence") && !resolveSentences(list).length) return null;
	const children = inlineChildren(block.content, context, compact({
		style: block.text,
		source: block.source
	}));
	const style = paragraphStyleId(context.styles, block.style) ?? (context.part === "header" ? "Header" : context.part === "footer" ? "Footer" : void 0);
	const spacing = block.spacing ? compact({
		before: block.spacing.before === void 0 ? void 0 : twips(block.spacing.before),
		after: block.spacing.after === void 0 ? void 0 : twips(block.spacing.after),
		...lineSpacing(block.spacing.line, context.styles.paragraph.get(style ?? "Normal")?.text.line)
	}) : void 0;
	const indent = block.indent ? compact({
		left: block.indent.left === void 0 ? void 0 : twips(block.indent.left),
		right: block.indent.right === void 0 ? void 0 : twips(block.indent.right),
		firstLine: block.indent.firstLine === void 0 ? void 0 : twips(block.indent.firstLine),
		hanging: block.indent.hanging === void 0 ? void 0 : twips(block.indent.hanging)
	}) : void 0;
	const borders = block.borders ? compact({
		top: border(block.borders.top),
		bottom: border(block.borders.bottom),
		left: border(block.borders.left),
		right: border(block.borders.right)
	}) : void 0;
	const options = compact({
		style,
		alignment: alignment(block.align),
		spacing,
		indent,
		keepNext: block.keepWithNext || void 0,
		keepLines: block.keepLinesTogether || void 0,
		pageBreakBefore: breakBefore || block.pageBreakBefore || void 0,
		border: borders,
		shading: block.shading ? {
			fill: hex(block.shading),
			color: "auto",
			type: "clear"
		} : void 0,
		tabStops: block.tabs?.map((stop) => tabStop(stop, context)),
		frame: context.frame,
		children: bookmarked(block.bookmark, children, context)
	});
	return new Paragraph(options);
}
/** An empty paragraph exactly `height` points tall (a spacer, or the carrier of a page break before a table). */
function gapParagraph(height, breakBefore = false, frame) {
	return new Paragraph(compact({
		spacing: {
			before: 0,
			after: 0,
			line: Math.max(1, twips(height)),
			lineRule: LineRuleType.EXACT
		},
		pageBreakBefore: breakBefore || void 0,
		frame,
		children: []
	}));
}
/**
* A caption paragraph: `Table`, the number as a SEQ field (so Word's table of figures and cross-references find it)
* with its value already written, the separator, then the caption's own text.
*/
function captionParagraph(block, caption, context, options = {}) {
	const kind = captionKind(block) ?? "figure";
	const number = context.captions.get(block);
	const own = inlineChildren(caption.text, context, compact({ source: block.source }));
	const prefix = captionPrefix(kind, caption, number, context.theme, own.length > 0);
	const children = [];
	if (prefix && number !== void 0) {
		const word = kind === "table" ? context.theme.captions.table : context.theme.captions.figure;
		const identifier = kind === "table" ? "Table" : "Figure";
		children.push(new TextRun(`${word} `));
		children.push(new SimpleField(`SEQ ${identifier} \\* ARABIC`, String(number)));
		if (own.length) children.push(new TextRun(context.theme.captions.separator));
	}
	children.push(...own);
	return new Paragraph(compact({
		style: "Caption",
		keepNext: options.keepNext || void 0,
		pageBreakBefore: options.breakBefore || void 0,
		alignment: alignment(options.align),
		frame: context.frame,
		children: bookmarked(caption.bookmark, children, context)
	}));
}
/** A paragraph of rich text in a named style, for notes and labels the writers add. */
function styledParagraph(style, content, context, options = {}) {
	return new Paragraph(compact({
		style: STYLE_IDS[style],
		alignment: alignment(options.align),
		keepNext: options.keepNext || void 0,
		frame: context.frame,
		children: inlineChildren(content, context, compact({
			style: options.text,
			source: options.source
		}))
	}));
}
//#endregion
//#region ../document-kit/src/docx/equation.ts
/** Display equations as Word's own mathematics (OMML), so they stay editable in Word. */
var write = (nodes) => nodes.map((node) => {
	switch (node.type) {
		case "run": return new MathRun(node.text);
		case "fraction": return new MathFraction({
			numerator: write(node.numerator),
			denominator: write(node.denominator)
		});
		case "root": return new MathRadical({ children: write(node.body) });
		case "group": {
			const children = write(node.body);
			if (node.open === "(") return new MathRoundBrackets({ children });
			return node.open === "[" ? new MathSquareBrackets({ children }) : new MathAngledBrackets({ children });
		}
		case "script": {
			const children = write(node.base);
			if (node.sub && node.sup) return new MathSubSuperScript({
				children,
				subScript: write(node.sub),
				superScript: write(node.sup)
			});
			return node.sub ? new MathSubScript({
				children,
				subScript: write(node.sub)
			}) : new MathSuperScript({
				children,
				superScript: write(node.sup ?? [])
			});
		}
	}
});
/** The equation centred on the text, its number at the right edge. */
function writeEquation(block, context, breakBefore) {
	const math = new Math$1({ children: write(parseEquation(block.latex)) });
	const number = block.number === void 0 ? [] : [new TextRun({ children: [new Tab()] }), ...bookmarked(block.bookmark, inlineChildren(block.number, context), context)];
	return new Paragraph(compact({
		pageBreakBefore: breakBefore || void 0,
		keepLines: true,
		frame: context.frame,
		tabStops: [{
			type: TabStopType.CENTER,
			position: twips(context.width / 2)
		}, {
			type: TabStopType.RIGHT,
			position: twips(context.width)
		}],
		children: [
			new TextRun({ children: [new Tab()] }),
			math,
			...number
		]
	}));
}
//#endregion
//#region ../document-kit/src/docx/spreadsheet.ts
function spreadsheetTable() {
	throw new Error("WordPDFer's copy of document-kit leaves out Excel ranges.");
}
//#endregion
//#region ../document-kit/src/docx/table.ts
/** Tables: the grid, merges, row roles, repeating header rows, borders, shading, captions and notes. */
/** Splits `total` twips by `weights`, rounding so the parts add up to exactly `total`. */
function splitWidths(total, weights) {
	const clean = weights.map((weight) => Number.isFinite(weight) && weight > 0 ? weight : 0);
	const sum = clean.reduce((a, b) => a + b, 0);
	const shares = sum > 0 ? clean.map((weight) => weight / sum) : clean.map(() => 1 / clean.length);
	const out = [];
	let used = 0;
	let cumulative = 0;
	shares.forEach((share) => {
		cumulative += share;
		const edge = Math.round(total * cumulative);
		out.push(edge - used);
		used = edge;
	});
	return out;
}
var textStyleOf = (text) => compact({
	font: text?.font,
	size: text?.size,
	color: text?.color,
	bold: text?.bold,
	italic: text?.italic,
	allCaps: text?.allCaps,
	smallCaps: text?.smallCaps
});
var verticalAlign = (value) => value === "center" ? VerticalAlignTable.CENTER : value === "bottom" ? VerticalAlignTable.BOTTOM : void 0;
/** The leading rows Word repeats at the top of each page. */
function repeatedRows(table) {
	if (table.repeatHeader === false) return 0;
	let count = 0;
	for (const row of table.rows) {
		if (!(row.repeat ?? row.role === "header")) break;
		count += 1;
	}
	return count;
}
function roleLook(role, context) {
	const look = context.theme.table;
	switch (role) {
		case "header": return {
			fill: look.headerFill,
			text: textStyleOf(look.headerText),
			align: look.headerAlign
		};
		case "group": return {
			fill: look.groupFill,
			text: textStyleOf(look.groupText),
			align: look.groupText.align ?? "left"
		};
		case "note": return {
			fill: void 0,
			text: textStyleOf(look.noteText),
			align: look.noteText.align ?? "left"
		};
		default: return {
			fill: void 0,
			text: {},
			align: void 0
		};
	}
}
function writeTable(table, context, writeBlocks, breakBefore) {
	const grid = tableGrid(table);
	const look = context.theme.table;
	const columnTwips = splitWidths(twips(context.width * Math.min(100, Math.max(1, table.width ?? 100)) / 100), table.columnWidths ?? Array.from({ length: grid.columns }, () => 1));
	const padding = {
		...look.cellPadding,
		...compact(table.cellPadding ?? {})
	};
	const size = table.size;
	const repeat = repeatedRows(table);
	const spanTwips = (column, span) => columnTwips.slice(column, column + span).reduce((a, b) => a + b, 0);
	const cellBorders = (cell) => {
		const borders = compact({
			top: border(cell.borders?.top),
			bottom: border(cell.borders?.bottom),
			left: border(cell.borders?.left),
			right: border(cell.borders?.right),
			diagonalDown: cell.diagonal === "down" ? border(look.outerBorder) : void 0,
			diagonalUp: cell.diagonal === "up" ? border(look.outerBorder) : void 0
		});
		return Object.keys(borders).length ? borders : void 0;
	};
	const cellMargins = (cell) => {
		if (!cell.padding) return void 0;
		const own = {
			...padding,
			...compact(cell.padding)
		};
		return {
			top: twips(own.top),
			bottom: twips(own.bottom),
			left: twips(own.left),
			right: twips(own.right)
		};
	};
	const rows = grid.rows.map((line, r) => {
		const row = table.rows[r];
		const role = row.role ?? "body";
		const roleStyle = roleLook(role, context);
		const cells = [];
		let column = 0;
		const shadingOf = (cell) => {
			const fill = cell.shading ?? roleStyle.fill;
			return fill ? {
				fill: hex(fill),
				color: "auto",
				type: "clear"
			} : void 0;
		};
		for (const entry of line) {
			if (entry.kind === "covered") {
				const { by } = entry;
				cells.push(new TableCell(compact({
					children: [new Paragraph({
						style: TABLE_STYLE_ID,
						children: []
					})],
					columnSpan: by.colSpan > 1 ? by.colSpan : void 0,
					verticalMerge: VerticalMergeType.CONTINUE,
					width: {
						size: spanTwips(by.column, by.colSpan),
						type: WidthType.DXA
					},
					shading: shadingOf(by.cell),
					borders: cellBorders(by.cell)
				})));
				column = by.column + by.colSpan;
				continue;
			}
			const placed = entry.placed;
			cells.push(writeCell(placed, row.role ?? "body", roleStyle, column));
			column = placed.column + placed.colSpan;
		}
		while (column < grid.columns) {
			cells.push(new TableCell({
				children: [new Paragraph({
					style: TABLE_STYLE_ID,
					children: []
				})],
				width: {
					size: columnTwips[column] ?? 0,
					type: WidthType.DXA
				}
			}));
			column += 1;
		}
		const least = row.height ?? (role === "header" ? look.headerRowHeight : look.rowHeight);
		const height = role === "spacer" ? {
			value: twips(row.height ?? look.spacerHeight),
			rule: HeightRule.EXACT
		} : least !== void 0 ? {
			value: twips(least),
			rule: HeightRule.ATLEAST
		} : void 0;
		const last = r === table.rows.length - 1;
		const keepNext = row.keepWithNext ?? (!last && (table.keepTogether === true || role === "header"));
		return new TableRow(compact({
			children: cells,
			tableHeader: r < repeat || void 0,
			cantSplit: row.cantSplit ?? (table.keepTogether || table.cantSplit) ?? void 0,
			keepNext: keepNext || void 0,
			height
		}));
		function writeCell(placed, rowRole, style, at) {
			const cell = placed.cell;
			const width = spanTwips(placed.column, placed.colSpan);
			const own = {
				...padding,
				...compact(cell.padding ?? {})
			};
			const inner = Math.max(12, width / 20 - own.left - own.right);
			const cellAlign = cell.align ?? style.align ?? (rowRole === "body" ? table.columnAlign?.[at] : void 0);
			const base = {
				...size === void 0 ? {} : { size },
				...style.text,
				...cell.text ?? {}
			};
			let children;
			if (rowRole === "spacer") children = [gapParagraph(1)];
			else if (cell.blocks?.length) {
				children = writeBlocks(cell.blocks, {
					...context,
					width: inner,
					inCell: true
				});
				if (!(children[children.length - 1] instanceof Paragraph)) children.push(new Paragraph({ children: [] }));
			} else {
				const content = cell.content;
				const runs = content === null && context.nullCells === "rule" ? blankChildren(context, base, Math.min(inner * .8, context.theme.blankWidth)) : content === null || content === void 0 ? [] : inlineChildren(content, context, compact({
					style: base,
					source: cell.source
				}));
				children = [new Paragraph(compact({
					style: TABLE_STYLE_ID,
					alignment: alignment(cellAlign),
					spacing: table.line === void 0 ? void 0 : typeof table.line === "number" && autoLineTables.has(table) ? {
						line: lineMultiple(table.line),
						lineRule: LineRuleType.AUTO
					} : lineSpacing(table.line, context.theme.table.line ?? 1),
					children: runs
				}))];
			}
			return new TableCell(compact({
				children,
				columnSpan: placed.colSpan > 1 ? placed.colSpan : void 0,
				verticalMerge: placed.rowSpan > 1 ? VerticalMergeType.RESTART : void 0,
				width: {
					size: width,
					type: WidthType.DXA
				},
				shading: shadingOf(cell),
				verticalAlign: verticalAlign(cell.verticalAlign),
				textDirection: cell.textDirection === "up" ? TextDirection.BOTTOM_TO_TOP_LEFT_TO_RIGHT : cell.textDirection === "down" ? TextDirection.TOP_TO_BOTTOM_RIGHT_TO_LEFT : void 0,
				borders: cellBorders(cell),
				margins: cellMargins(cell)
			}));
		}
	});
	const borders = {
		...tableBorders(context),
		...compact(table.borders ?? {})
	};
	const docxTable = new Table(compact({
		rows,
		width: {
			size: columnTwips.reduce((a, b) => a + b, 0),
			type: WidthType.DXA
		},
		columnWidths: columnTwips,
		layout: table.autoFit ? TableLayoutType.AUTOFIT : TableLayoutType.FIXED,
		alignment: alignment(table.align),
		margins: {
			top: twips(padding.top),
			bottom: twips(padding.bottom),
			left: twips(padding.left),
			right: twips(padding.right)
		},
		borders: compact({
			top: border(borders.top),
			bottom: border(borders.bottom),
			left: border(borders.left),
			right: border(borders.right),
			insideHorizontal: border(borders.insideHorizontal),
			insideVertical: border(borders.insideVertical)
		})
	}));
	const out = [];
	const above = table.caption && (table.captionPosition ?? "above") === "above";
	if (table.caption && above) out.push(captionParagraph(table, table.caption, context, {
		keepNext: true,
		breakBefore
	}));
	else if (breakBefore) out.push(gapParagraph(1, true));
	out.push(docxTable);
	if (table.caption && !above) out.push(captionParagraph(table, table.caption, context));
	if (table.note !== void 0) out.push(styledParagraph("note", table.note, context, compact({ source: table.source })));
	const after = table.spaceAfter ?? context.theme.table.spaceAfter ?? 0;
	if (after > 0 && context.part === "body" && !context.inCell && !context.frame) {
		const gap = gapParagraph(after);
		tableGaps.add(gap);
		out.push(gap);
	}
	return out;
}
/**
* Tables whose line height is written with an explicit `w:lineRule="auto"`. Word reads a `w:line` without a rule as a
* multiple; LibreOffice does not, and sets large text (a spreadsheet's 20pt title) on lines too close to hold it. Only
* spreadsheet tables are written this way for now, so the documents already written keep their layout.
*/
var autoLineTables = /* @__PURE__ */ new WeakSet();
/**
* The space paragraphs written after tables. writeBlocks drops one when the next block starts a new page (or
* nothing follows): there is nothing to keep apart, and a table that fills its page would otherwise push the
* empty paragraph onto a page of its own, before the page break.
*/
var tableGaps = /* @__PURE__ */ new WeakSet();
function tableBorders(context) {
	const look = context.theme.table;
	return {
		top: look.outerBorder,
		bottom: look.outerBorder,
		left: look.outerBorder,
		right: look.outerBorder,
		insideHorizontal: look.innerBorder,
		insideVertical: look.innerBorder
	};
}
//#endregion
//#region ../document-kit/src/docx/blocks.ts
/** Every kit block as docx paragraphs and tables. Custom blocks are expanded before this runs. */
var HEADINGS = [
	HeadingLevel.HEADING_1,
	HeadingLevel.HEADING_2,
	HeadingLevel.HEADING_3,
	HeadingLevel.HEADING_4,
	HeadingLevel.HEADING_5,
	HeadingLevel.HEADING_6
];
/** Writes blocks in order. A page break block moves the next block onto a new page. */
function writeBlocks(blocks, context) {
	const out = [];
	let breakNext = false;
	for (const [index, block] of blocks.entries()) {
		if (block.type === "pageBreak") {
			breakNext = true;
			continue;
		}
		const breakBefore = (breakNext || block.pageBreakBefore === true) && context.part === "body" && !context.frame;
		const written = writeBlock(block, context, breakBefore);
		const next = blocks[index + 1];
		const nextStartsPage = !next || next.type === "pageBreak" || next.pageBreakBefore === true;
		const last = written[written.length - 1];
		if (nextStartsPage && last && tableGaps.has(last)) written.pop();
		if (written.length) breakNext = false;
		else if (breakBefore) breakNext = true;
		out.push(...written);
	}
	if (breakNext && !context.frame) out.push(gapParagraph(1, true));
	return out;
}
var tableBlocks = (blocks, context) => writeBlocks(blocks, context).filter((child) => !(child instanceof TableOfContents));
function writeBlock(block, context, breakBefore) {
	switch (block.type) {
		case "heading": return [writeHeading(block, context, breakBefore)];
		case "paragraph": {
			const label = block.disclosure && writeParagraph({
				type: "paragraph",
				content: {
					type: "text",
					bold: true,
					text: block.disclosure
				},
				keepWithNext: true
			}, context, breakBefore);
			const paragraph = writeParagraph(block, context, breakBefore && !label);
			return [...label ? [label] : [], ...paragraph ? [paragraph] : []];
		}
		case "list": return writeList(block, context, breakBefore);
		case "fields": return writeFields(block, context, breakBefore);
		case "table": return writeTable(block, context, tableBlocks, breakBefore);
		case "spreadsheet": return writeSpreadsheet(block, context, breakBefore);
		case "figure": return writeFigure(block, context, breakBefore);
		case "figureGrid": return writeFigureGrid(block, context, breakBefore);
		case "signature": return writeSignature(block, context, breakBefore);
		case "choices": {
			const blocks = choiceBlocks(block, context.theme);
			if (breakBefore && blocks[0]) blocks[0] = {
				...blocks[0],
				pageBreakBefore: true
			};
			return writeBlocks(blocks, context);
		}
		case "pinned": return writePinned(block, context, breakBefore);
		case "frame": return writeFrame(block, context, breakBefore);
		case "floatingImage": return writeFloatingImage(block, context, breakBefore);
		case "toc": return writeToc(block, context, breakBefore);
		case "equation": return [writeEquation(block, context, breakBefore)];
		case "spacer":
			if (block.height <= 0) return breakBefore ? [gapParagraph(1, true)] : [];
			return [gapParagraph(block.height, breakBefore, context.frame)];
		case "pageBreak": return context.frame ? [] : [gapParagraph(1, true)];
		case "custom": throw new Error(`document-kit: custom block "${block.kind}" reached the Word writer unexpanded`);
	}
}
function writeHeading(block, context, breakBefore) {
	const level = Math.min(6, Math.max(1, Math.round(block.level)));
	const children = inlineChildren(block.content, context, compact({ source: block.source }));
	return new Paragraph(compact({
		heading: HEADINGS[level - 1],
		alignment: alignment(block.align),
		pageBreakBefore: breakBefore || void 0,
		frame: context.frame,
		children: bookmarked(block.bookmark, children, context)
	}));
}
var asItem = (item) => isRichText(item) ? { content: item } : item;
function writeList(block, context, breakBefore) {
	const out = [];
	const visit = (items, ordered, level, reference, instance) => {
		for (const raw of items) {
			const item = asItem(raw);
			out.push(new Paragraph(compact({
				numbering: {
					reference,
					level: Math.min(level, 8),
					instance
				},
				pageBreakBefore: breakBefore && out.length === 0 || void 0,
				frame: context.frame,
				children: inlineChildren(item.content, context, compact({ source: block.source }))
			})));
			if (item.items?.length) {
				const childOrdered = item.ordered ?? ordered;
				const sameKind = childOrdered === ordered;
				const childReference = sameKind ? reference : context.lists.reference(childOrdered, 1);
				visit(item.items, childOrdered, level + 1, childReference, sameKind ? instance : context.lists.instance());
			}
		}
	};
	const ordered = block.ordered === true;
	visit(block.items, ordered, 0, context.lists.reference(ordered, block.start ?? 1), context.lists.instance());
	return out;
}
function writeFields(block, context, breakBefore) {
	const out = [];
	const titleFirst = block.title !== void 0;
	if (block.title !== void 0) out.push(new Paragraph(compact({
		keepNext: true,
		pageBreakBefore: breakBefore || void 0,
		frame: context.frame,
		children: inlineChildren(block.title, context, { style: { bold: true } })
	})));
	const size = block.size;
	if (block.layout === "table") {
		const look = context.theme.table;
		const share = Math.min(90, Math.max(10, block.labelWidth ?? 32));
		const table = compact({
			type: "table",
			rows: block.rows.map((row) => ({
				cells: [{
					content: row.label,
					shading: look.labelFill,
					text: { bold: true }
				}, {
					content: row.value === null ? [{
						type: "blank",
						...row.what ? { what: row.what } : {}
					}] : row.value,
					...row.source ? { source: row.source } : {}
				}],
				cantSplit: true
			})),
			columnWidths: [share, 100 - share],
			size
		});
		out.push(...writeTable(table, context, tableBlocks, breakBefore && !titleFirst));
		return out;
	}
	const separator = block.separator ?? ": ";
	const tabAt = block.labelWidth;
	const lines = [];
	block.rows.forEach((row, index) => {
		const last = lines[lines.length - 1];
		if (row.sameLine && index > 0 && last) last.push(row);
		else lines.push([row]);
	});
	const style = compact({ size });
	const rowChildren = (row, unbreakable) => {
		const label = inlineChildren(keep(row.label, unbreakable), context, { style: {
			...style,
			bold: true
		} });
		const gap = tabAt === void 0 || unbreakable ? inlineChildren(keep(separator, unbreakable), context, { style: {
			...style,
			bold: true
		} }) : inlineChildren([separator.trimEnd(), { type: "tab" }], context, { style: {
			...style,
			bold: true
		} });
		const value = row.value === null ? blankChildren(context, style) : inlineChildren(keep(row.value, unbreakable), context, compact({
			style,
			source: row.source
		}));
		return [
			...label,
			...gap,
			...value
		];
	};
	const gapSpaces = " ".repeat(Math.max(1, Math.round((block.sameLineGap ?? 24) / ((size ?? context.theme.body.size) * .25))));
	lines.forEach((line, index) => {
		const children = [];
		line.forEach((row, at) => {
			if (at > 0) children.push(new TextRun({
				text: gapSpaces,
				...size === void 0 ? {} : fontSize(size, context.scaledSizes)
			}));
			children.push(...rowChildren(row, at > 0));
		});
		out.push(new Paragraph(compact({
			keepNext: index < lines.length - 1 || void 0,
			pageBreakBefore: breakBefore && !titleFirst && index === 0 || void 0,
			tabStops: tabAt === void 0 ? void 0 : [{
				type: "left",
				position: twips(tabAt)
			}],
			indent: tabAt === void 0 ? void 0 : {
				left: twips(tabAt),
				hanging: twips(tabAt)
			},
			spacing: block.rowSpacing === void 0 ? void 0 : { after: twips(block.rowSpacing) },
			frame: context.frame,
			children
		})));
	});
	return out;
}
var NO_BREAK_HYPHEN = "‑";
/**
* Text that does not break: its spaces made no-break spaces and its hyphens no-break hyphens (written as
* Word's own `w:noBreakHyphen`), so a row on another row's line moves whole when it does not fit.
*/
function keep(text, unbreakable) {
	if (!unbreakable) return text;
	const fix = (value) => value.replace(/ /g, "\xA0").replace(/-/g, NO_BREAK_HYPHEN);
	return (typeof text === "string" ? [text] : Array.isArray(text) ? text : [text]).map((inline) => typeof inline === "string" ? fix(inline) : inline.type === "text" ? {
		...inline,
		text: fix(inline.text)
	} : inline);
}
/** Room a caption line and its spacing take, points; what a full-page figure leaves for it. */
function captionRoom(context, lines) {
	const caption = context.theme.caption;
	return lines * (caption.size ?? context.theme.body.size) * 1.3 + (caption.before ?? 0) + (caption.after ?? 0);
}
function figureBox(block, context) {
	const printed = block.image?.printWidth !== void 0;
	if (block.fit === "page" || printed) {
		const lines = (block.caption ? 2 : 0) + (block.note !== void 0 ? 2 : 0);
		const height = context.page.contentHeight - captionRoom(context, lines) - 12;
		return {
			width: context.width,
			height,
			upscale: !printed,
			explicitHeight: true
		};
	}
	const fit = block.fit ?? {};
	return {
		width: Math.min(fit.width ?? context.width, context.width),
		height: fit.height ?? context.page.contentHeight * .5,
		upscale: fit.upscale ?? false,
		explicitHeight: fit.height !== void 0
	};
}
var EMU_PER_POINT = 12700;
/**
* A picture anchored out of the flow: an empty paragraph, one twip tall, holding a drawing placed against the page or
* the margins, behind the text (or in front), with no wrapping, so the text takes no notice of it.
*/
function writeFloatingImage(block, context, breakBefore) {
	if (context.frame) throw new Error("document-kit: a floating picture cannot go in a pinned block or a frame");
	if (!block.image) return breakBefore ? [gapParagraph(1, true)] : [];
	const info = resolveImage(block.image);
	const page = context.page;
	const box = block.box === "page" ? {
		x: 0,
		y: 0,
		width: page.width,
		height: page.height
	} : block.box;
	for (const [key, value] of Object.entries(box)) if (!Number.isFinite(value) || (key === "width" || key === "height") && value <= 0) throw new Error(`document-kit: a floating picture's ${key} must be a ${key === "width" || key === "height" ? "positive " : ""}number of points`);
	const margin = block.box !== "page" && block.relativeTo === "margin";
	const run = new ImageRun({
		...imageMedia(block.image, info),
		transformation: {
			width: pixels(box.width),
			height: pixels(box.height)
		},
		...block.alt ? { altText: {
			name: block.alt,
			description: block.alt,
			title: block.alt
		} } : {},
		floating: {
			horizontalPosition: {
				relative: margin ? HorizontalPositionRelativeFrom.MARGIN : HorizontalPositionRelativeFrom.PAGE,
				offset: Math.round(box.x * EMU_PER_POINT)
			},
			verticalPosition: {
				relative: margin ? VerticalPositionRelativeFrom.MARGIN : VerticalPositionRelativeFrom.PAGE,
				offset: Math.round(box.y * EMU_PER_POINT)
			},
			behindDocument: block.behind !== false,
			zIndex: context.nextDrawing(),
			allowOverlap: true,
			lockAnchor: true,
			layoutInCell: false,
			wrap: { type: TextWrappingType.NONE }
		}
	});
	return [new Paragraph(compact({
		spacing: {
			before: 0,
			after: 0,
			line: 1,
			lineRule: LineRuleType.EXACT
		},
		pageBreakBefore: breakBefore || void 0,
		children: [run]
	}))];
}
/** A box marking where a missing picture goes, with its placeholder text. */
function placeholderBox(text, width, height, context) {
	const look = context.theme.table;
	return writeTable({
		type: "table",
		width: Math.min(100, width / context.width * 100),
		align: "center",
		borders: {
			top: look.placeholderBorder,
			bottom: look.placeholderBorder,
			left: look.placeholderBorder,
			right: look.placeholderBorder
		},
		rows: [{
			height,
			cantSplit: true,
			cells: [{
				content: text ?? "",
				align: "center",
				verticalAlign: "center",
				shading: look.placeholderFill,
				text: compact({
					size: look.placeholderText.size,
					color: look.placeholderText.color,
					italic: look.placeholderText.italic,
					bold: look.placeholderText.bold
				})
			}]
		}]
	}, context, tableBlocks, false).filter((child) => child instanceof Table);
}
/** A sheet of a workbook as a table, numbered as the block's caption is; a missing workbook as a placeholder box. */
function writeSpreadsheet(block, context, breakBefore) {
	if (!block.workbook) {
		const out = [];
		if (breakBefore) out.push(gapParagraph(1, true));
		const label = block.placeholder ?? (typeof block.sheet === "string" ? `Spreadsheet: ${block.sheet}` : "Spreadsheet");
		out.push(...placeholderBox(label, context.width, 72, context));
		return out;
	}
	const table = spreadsheetTable(block, { width: context.width });
	autoLineTables.add(table);
	const number = context.captions.get(block);
	const captions = number === void 0 ? context.captions : new Map([...context.captions, [table, number]]);
	return writeTable(table, {
		...context,
		captions
	}, tableBlocks, breakBefore);
}
function writeFigure(block, context, breakBefore) {
	const out = [];
	const box = figureBox(block, context);
	const captionAbove = block.caption && block.captionPosition === "above";
	const align = block.align ?? "center";
	if (block.caption && captionAbove) out.push(captionParagraph(block, block.caption, context, {
		keepNext: true,
		breakBefore,
		align
	}));
	const breakHere = breakBefore && !captionAbove;
	if (block.image) {
		const size = fitImage(croppedPixels(resolveImage(block.image), block.crop), box, box.upscale);
		const alt = block.alt ?? (block.caption ? plainText(block.caption.text) : void 0);
		const look = compact({
			crop: block.crop,
			border: block.border ? {
				width: block.border.width ?? .5,
				color: block.border.color ?? context.theme.body.color
			} : void 0
		});
		out.push(new Paragraph(compact({
			alignment: alignment(align),
			keepNext: block.caption !== void 0 && !captionAbove || void 0,
			pageBreakBefore: breakHere || void 0,
			frame: context.frame,
			spacing: {
				before: 0,
				after: 0,
				line: 240,
				lineRule: LineRuleType.AUTO
			},
			children: [imageRun(block.image, size.width, size.height, alt, look)]
		})));
	} else {
		if (breakHere) out.push(gapParagraph(1, true));
		const height = box.explicitHeight ? box.height : Math.min(box.height, 144);
		out.push(...placeholderBox(block.placeholder, box.width, height, context));
	}
	if (block.caption && !captionAbove) out.push(captionParagraph(block, block.caption, context, { align }));
	if (block.note !== void 0) out.push(styledParagraph("note", block.note, context, compact({
		align,
		source: block.source
	})));
	return out;
}
function writeFigureGrid(block, context, breakBefore) {
	const columns = Math.max(1, Math.round(block.columns));
	const look = context.theme.table;
	const inner = context.width / columns - look.cellPadding.left - look.cellPadding.right;
	const itemHeight = block.itemHeight ?? inner * .75;
	const labelAbove = block.labelPosition === "above";
	const none = { style: "none" };
	const rows = [];
	for (let start = 0; start < block.items.length; start += columns) {
		const items = block.items.slice(start, start + columns);
		rows.push({
			cantSplit: true,
			cells: Array.from({ length: columns }, (_, index) => {
				const item = items[index];
				if (!item) return "";
				const label = item.label === void 0 ? [] : [{
					type: "paragraph",
					style: "note",
					align: "center",
					content: item.label
				}];
				const picture = {
					type: "figure",
					image: item.image,
					fit: {
						width: inner,
						height: itemHeight,
						upscale: block.upscale ?? false
					},
					...item.placeholder !== void 0 ? { placeholder: item.placeholder } : {},
					...item.alt !== void 0 ? { alt: item.alt } : {}
				};
				return {
					blocks: labelAbove ? [...label, picture] : [picture, ...label],
					verticalAlign: "top"
				};
			})
		});
	}
	const grid = {
		type: "table",
		rows,
		borders: {
			top: none,
			bottom: none,
			left: none,
			right: none,
			insideHorizontal: none,
			insideVertical: none
		}
	};
	const out = [];
	out.push(...writeTable(grid, context, tableBlocks, breakBefore));
	if (block.caption) out.push(captionParagraph(block, block.caption, context, { align: "center" }));
	return out;
}
/**
* The signature block as paragraphs: the label, the picture (fitted to its box, sitting on the rule) or room to sign,
* the rule as the top border of the name's paragraph (as long as `ruleWidth`), the name and title, the lines, and the
* label when it goes below. Kept on one page unless `keepTogether` is false.
*/
function writeSignature(block, context, breakBefore) {
	const items = [];
	const align = block.align ?? "left";
	const ruleWidth = Math.min(block.ruleWidth ?? 216, context.width);
	const spare = Math.max(0, context.width - ruleWidth);
	const indent = align === "center" ? {
		left: twips(spare / 2),
		right: twips(spare / 2)
	} : align === "right" ? { left: twips(spare) } : { right: twips(spare) };
	const labelStyle = block.labelStyle ?? { bold: true };
	const nameStyle = block.nameStyle ?? { bold: true };
	const labelBelow = block.labelPosition === "below";
	const label = () => items.push({
		alignment: alignment(align),
		spacing: {
			before: 0,
			after: twips(labelBelow ? 2 : block.labelGap ?? 4)
		},
		children: inlineChildren(block.label, context, { style: labelStyle })
	});
	if (block.label !== void 0 && !labelBelow) label();
	if (block.image) {
		const box = block.imageBox ?? {
			width: 140,
			height: 55
		};
		const size = fitImage(resolveImage(block.image), box, block.imageUpscale ?? true);
		items.push({
			alignment: alignment(align),
			spacing: {
				before: 0,
				after: 0,
				line: 240,
				lineRule: LineRuleType.AUTO
			},
			children: [imageRun(block.image, size.width, size.height, "Signature")]
		});
	} else items.push({
		spacing: {
			before: 0,
			after: 0,
			line: twips(Math.max(1, block.signingSpace ?? 36)),
			lineRule: LineRuleType.EXACT
		},
		children: []
	});
	const rule = border({
		style: "single",
		width: block.ruleThickness ?? .75,
		color: block.ruleColor ?? context.theme.body.color
	});
	const name = block.name === null || block.name === void 0 ? [] : inlineChildren(block.name, context, compact({
		style: nameStyle,
		source: block.source
	}));
	const title = block.title === null || block.title === void 0 ? [] : inlineChildren(block.title, context, compact({
		style: nameStyle,
		source: block.source
	}));
	const sameLine = (block.titleLayout ?? "sameLine") === "sameLine";
	const separator = name.length && title.length ? inlineChildren(block.titleSeparator ?? ", ", context, { style: nameStyle }) : [];
	items.push({
		alignment: alignment(align),
		indent,
		...rule ? { border: { top: {
			...rule,
			space: Math.max(0, Math.round(block.ruleGap ?? 2))
		} } } : {},
		spacing: {
			before: 0,
			after: twips(2)
		},
		children: sameLine ? [
			...name,
			...separator,
			...title
		] : name
	});
	if (!sameLine && title.length) items.push({
		alignment: alignment(align),
		indent,
		spacing: {
			before: 0,
			after: twips(2)
		},
		children: title
	});
	for (const line of block.lines ?? []) {
		const labelText = plainText(line.label).trim();
		const separator = labelText ? /[:]\s*$/.test(plainText(line.label)) ? " " : ": " : "";
		items.push({
			alignment: alignment(align),
			indent,
			spacing: {
				before: 0,
				after: twips(2)
			},
			children: [
				...labelText ? inlineChildren(line.label, context, {}) : [],
				...separator ? inlineChildren(separator, context, {}) : [],
				...line.value === null ? blankChildren(context, {}, ruleWidth * .6) : inlineChildren(line.value, context, compact({ source: line.source }))
			]
		});
	}
	if (block.label !== void 0 && labelBelow) label();
	const keepTogether = block.keepTogether !== false;
	return items.map((item, index) => {
		const first = index === 0;
		const last = index === items.length - 1;
		const spacing = { ...item.spacing ?? {} };
		if (first) spacing.before = twips(block.spaceAbove ?? 12);
		if (last) spacing.after = twips(block.spaceBelow ?? 2);
		return new Paragraph(compact({
			...item,
			spacing,
			keepNext: keepTogether && !last || void 0,
			keepLines: keepTogether || void 0,
			pageBreakBefore: breakBefore && first || void 0,
			frame: context.frame
		}));
	});
}
var FRAMED = /* @__PURE__ */ new Set([
	"heading",
	"paragraph",
	"list",
	"fields",
	"signature",
	"choices",
	"equation",
	"spacer",
	"figure",
	"pageBreak",
	"pinned",
	"frame"
]);
/** Refuses, naming it, a block a Word text frame cannot hold. */
function checkFramed(blocks, holder) {
	const refuse = (what) => {
		throw new Error(`document-kit: ${holder} cannot hold ${what}: Word's frames take paragraphs only`);
	};
	for (const inner of blocks) {
		if (!FRAMED.has(inner.type)) refuse(`a ${inner.type} block`);
		if (inner.type === "fields" && inner.layout === "table") refuse("fields in table layout");
		if (inner.type === "choices" && inner.boxed) refuse("boxed tick boxes");
		if (inner.type === "figure" && (!inner.image || inner.caption)) refuse("a figure without its picture, or with a caption");
		if (inner.type === "pinned" || inner.type === "frame") checkFramed(inner.blocks, holder);
	}
}
/**
* Blocks pinned to the foot of the page: every paragraph they make carries one text frame anchored to the bottom
* margin, centred across the text width, so Word (and the layout) set them as one box at the foot of the page the
* pinned block falls on. Tables cannot sit in such a frame, so a block that would make one is refused.
*/
function writePinned(block, context, breakBefore) {
	if (context.frame) return writeBlocks(block.blocks, context);
	const refuse = (what) => {
		throw new Error(`document-kit: a pinned block cannot hold ${what}: Word's frames take paragraphs only`);
	};
	checkFramed(block.blocks, "a pinned block");
	const frame = {
		type: "alignment",
		width: twips(context.width),
		height: 20,
		rule: HeightRule.AUTO,
		anchor: {
			horizontal: FrameAnchorType.MARGIN,
			vertical: FrameAnchorType.MARGIN
		},
		alignment: {
			x: HorizontalPositionAlign.CENTER,
			y: VerticalPositionAlign.BOTTOM
		},
		wrap: FrameWrap.AROUND
	};
	const out = [];
	if (breakBefore) out.push(gapParagraph(1, true));
	const inner = {
		...context,
		frame
	};
	out.push(...writeBlocks(block.blocks, inner));
	if ((block.spaceBelow ?? 0) > 0) out.push(gapParagraph(block.spaceBelow, false, frame));
	if (out.some((child) => child instanceof Table)) refuse("a table");
	return out;
}
var FRAME_WRAP = {
	around: FrameWrap.AROUND,
	notBeside: FrameWrap.NOT_BESIDE,
	through: FrameWrap.THROUGH,
	none: FrameWrap.NONE
};
/**
* Blocks in a text frame placed on the page: every paragraph they make carries one frame (`w:framePr` with `w:x`,
* `w:y` and `w:w`, anchored to the page or the margins), so Word and the layout set them as one box there. Inside a
* pinned block or another frame, the blocks join that frame.
*/
function writeFrame(block, context, breakBefore) {
	if (context.frame) return writeBlocks(block.blocks, context);
	checkFramed(block.blocks, "a frame");
	for (const key of [
		"x",
		"y",
		"width"
	]) if (!Number.isFinite(block[key])) throw new Error(`document-kit: a frame's ${key} must be a number of points`);
	if (block.width <= 0) throw new Error("document-kit: a frame's width must be more than 0");
	const anchor = block.relativeTo === "margin" ? FrameAnchorType.MARGIN : FrameAnchorType.PAGE;
	const space = block.space === void 0 ? void 0 : twips(Math.max(0, block.space));
	const frame = {
		type: "absolute",
		position: {
			x: twips(block.x),
			y: twips(block.y)
		},
		anchor: {
			horizontal: anchor,
			vertical: anchor
		},
		width: twips(block.width),
		...block.height !== void 0 && block.height > 0 ? {
			height: twips(block.height),
			rule: block.heightRule === "exact" ? HeightRule.EXACT : HeightRule.ATLEAST
		} : {},
		wrap: FRAME_WRAP[block.wrap ?? "around"],
		...space !== void 0 ? { space: {
			horizontal: space,
			vertical: space
		} } : {}
	};
	const out = [];
	if (breakBefore) out.push(gapParagraph(1, true));
	out.push(...writeBlocks(block.blocks, {
		...context,
		frame,
		width: block.width
	}));
	if (out.some((child) => child instanceof Table)) throw new Error("document-kit: a frame cannot hold a table: Word's frames take paragraphs only");
	return out;
}
function writeToc(block, context, breakBefore) {
	const out = [];
	const levels = Math.min(6, Math.max(1, Math.round(block.levels ?? 3)));
	if (block.title !== void 0) out.push(new Paragraph(compact({
		style: TOC_TITLE_STYLE_ID,
		pageBreakBefore: breakBefore || void 0,
		frame: context.frame,
		children: inlineChildren(block.title, context, {})
	})));
	else if (breakBefore) out.push(gapParagraph(1, true));
	out.push(new TableOfContents(plainText(block.title) || "Contents", {
		hyperlink: true,
		headingStyleRange: `1-${levels}`
	}));
	return out;
}
//#endregion
//#region ../document-kit/src/docx/footnotes.ts
/** Keep the cached field result readable even in viewers that do not evaluate Word fields. */
var NoteReferenceField = class extends SimpleField {
	constructor(bookmark, number) {
		super(`NOTEREF ${bookmark} \\h \\f`);
		this.root.push(new TextRun({
			style: "FootnoteReference",
			text: String(number)
		}));
	}
};
/** One registry per exported document, shared by sections and nested table cells in reading order. */
var Footnotes = class {
	catalog;
	definitions = {};
	numbers = /* @__PURE__ */ new Map();
	constructor(catalog) {
		this.catalog = catalog;
	}
	get size() {
		return this.numbers.size;
	}
	reference(id) {
		if (typeof id !== "string" || !/^[a-z][a-z0-9-]{0,32}$/.test(id)) throw new Error(`document-kit: invalid footnote ID "${id}" (use 1–33 lowercase letters, digits or hyphens, starting with a letter)`);
		const bookmark = `dkNote_${id.replace(/-/g, "_")}`;
		const existing = this.numbers.get(id);
		if (existing !== void 0) return new NoteReferenceField(bookmark, existing);
		const paragraphs = this.catalog && Object.hasOwn(this.catalog, id) ? this.catalog[id] : void 0;
		if (!Array.isArray(paragraphs) || !paragraphs.length || !paragraphs.every((p) => typeof p === "string" && p.trim())) throw new Error(`document-kit: footnote "${id}" needs a definition with one or more nonempty paragraphs`);
		const number = this.size + 1;
		this.numbers.set(id, number);
		this.definitions[number] = { children: paragraphs.map((p, index) => new Paragraph({
			style: "FootnoteText",
			text: index === 0 ? " " + p : p,
			spacing: { after: 45 }
		})) };
		return new Bookmark({
			id: bookmark,
			children: [new FootnoteReferenceRun(number)]
		});
	}
};
//#endregion
//#region ../document-kit/src/ream/core/png-encode.ts
var COLOR_TYPE = {
	gray: 0,
	rgb: 2,
	"gray-alpha": 4,
	rgba: 6
};
var CHANNELS = {
	gray: 1,
	rgb: 3,
	"gray-alpha": 2,
	rgba: 4
};
var SIGNATURE = Uint8Array.from([
	137,
	80,
	78,
	71,
	13,
	10,
	26,
	10
]);
/**
* Wrap raw 8-bit samples into a minimal PNG file (RFC 2083): a single `IDAT`
* with filter-none scanlines, no interlacing, colour types 0/2/4/6. Produces a
* format every writer already embeds — `detectImageFormat` recognises this
* output (the HTML data-URI and docx media paths both rely on it).
*
* @param samples Row-major, 8-bit, `CHANNELS[color]` interleaved values per pixel.
*/
function encodePng(width, height, color, samples) {
	const stride = width * CHANNELS[color];
	const raw = new Uint8Array(height * (stride + 1));
	for (let y = 0; y < height; y++) {
		const dst = y * (stride + 1);
		raw[dst] = 0;
		raw.set(samples.subarray(y * stride, y * stride + stride), dst + 1);
	}
	const idat = zlibSync(raw);
	const ihdr = /* @__PURE__ */ new Uint8Array(13);
	writeU32(ihdr, 0, width);
	writeU32(ihdr, 4, height);
	ihdr[8] = 8;
	ihdr[9] = COLOR_TYPE[color];
	ihdr[10] = 0;
	ihdr[11] = 0;
	ihdr[12] = 0;
	return concat([
		SIGNATURE,
		chunk("IHDR", ihdr),
		chunk("IDAT", idat),
		chunk("IEND", /* @__PURE__ */ new Uint8Array(0))
	]);
}
function chunk(type, data) {
	const typeBytes = Uint8Array.from([
		type.charCodeAt(0),
		type.charCodeAt(1),
		type.charCodeAt(2),
		type.charCodeAt(3)
	]);
	const out = new Uint8Array(12 + data.length);
	writeU32(out, 0, data.length);
	out.set(typeBytes, 4);
	out.set(data, 8);
	const crcInput = new Uint8Array(4 + data.length);
	crcInput.set(typeBytes, 0);
	crcInput.set(data, 4);
	writeU32(out, 8 + data.length, crc32(crcInput));
	return out;
}
function writeU32(buf, offset, value) {
	buf[offset] = value >>> 24 & 255;
	buf[offset + 1] = value >>> 16 & 255;
	buf[offset + 2] = value >>> 8 & 255;
	buf[offset + 3] = value & 255;
}
function concat(parts) {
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
var crcTable;
function crc32(bytes) {
	if (!crcTable) {
		crcTable = /* @__PURE__ */ new Uint32Array(256);
		for (let n = 0; n < 256; n++) {
			let c = n;
			for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
			crcTable[n] = c >>> 0;
		}
	}
	let crc = 4294967295;
	for (const b of bytes) crc = crcTable[(crc ^ b) & 255] ^ crc >>> 8;
	return (crc ^ 4294967295) >>> 0;
}
//#endregion
//#region ../document-kit/src/xml.ts
/** Text for the XML parts of Word, Excel and PowerPoint files. */
/**
* Characters XML 1.0 has no way to write, escaped or not: most control characters and unpaired surrogates. One of
* them, pasted with a name from another program, makes Office refuse the whole file, so they are left out.
*/
var NOT_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
/** Text between tags. */
var xmlText = (value) => value.replace(NOT_XML, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** A value inside double quotes; also right between tags. */
var xmlValue = (value) => xmlText(value).replace(/"/g, "&quot;");
//#endregion
//#region ../document-kit/src/docx/embedWorkbook.ts
/** A workbook object in a Word file, independent of the editable tables made from spreadsheet blocks. */
var SHEET = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
var REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
var BOOK = "word/embeddings/Workbook.xlsx";
var ICON = "word/media/workbook-icon.png";
function checkWorkbook(bytes) {
	let hasBook = false;
	const types = "[Content_Types].xml";
	const names = /* @__PURE__ */ new Set();
	const parts = unzipSync(bytes, { filter({ name, originalSize }) {
		const key = name.toLowerCase();
		if (names.has(key) || /(^|\/)\.\.?\/|\\|^\/|%/.test(name) || /(?:^|\/)(?:vba|activex|macrosheets|embeddings|customui)|\.bin$/i.test(name)) throw new Error("document-kit: embedded workbook must be a macro-free .xlsx");
		names.add(key);
		if (name === "xl/workbook.xml") hasBook = true;
		return name === types && originalSize <= 2e6;
	} });
	const manifest = parts[types] && strFromU8(parts[types]);
	if (!hasBook || !manifest || /<!DOCTYPE|macroEnabled|macroSheet|vbaProject|activeX|oleObject/i.test(manifest)) throw new Error("document-kit: embedded workbook must be a macro-free .xlsx");
	if (!(new XMLParser({
		ignoreAttributes: false,
		removeNSPrefix: true,
		isArray: (name) => name === "Override"
	}).parse(manifest).Types?.Override ?? []).some((item) => item["@_PartName"] === "/xl/workbook.xml" && item["@_ContentType"] === SHEET + ".main+xml")) throw new Error("document-kit: missing .xlsx workbook content type");
}
function workbookIcon() {
	const size = 72;
	const pixels = /* @__PURE__ */ new Uint8Array(20736);
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
		if (Math.max(0, 8 - x, x - 63) ** 2 + Math.max(0, 8 - y, y - 63) ** 2 > 64) continue;
		const inTable = x >= 12 && x < 60 && y >= 14 && y < 58;
		const rule = y < 26 || (y - 22) % 11 < 3 || (x - 12) % 15 < 3;
		pixels.set(inTable && rule ? [
			255,
			255,
			255,
			255
		] : [
			7,
			104,
			81,
			255
		], 4 * (y * size + x));
	}
	return encodePng(size, size, "rgba", pixels);
}
function objectParagraph(name) {
	const label = xmlValue(name);
	return `<w:p><w:pPr><w:spacing w:before="120" w:after="120"/></w:pPr><w:r><w:object w:dxaOrig="440" w:dyaOrig="440"><v:shapetype id="_x0000_t75" coordsize="21600,21600" o:spt="75" o:preferrelative="t" path="m0,0l21600,0,21600,21600,0,21600xe" filled="f" stroked="f"><v:path o:extrusionok="f" gradientshapeok="t" o:connecttype="rect"/><o:lock v:ext="edit" aspectratio="t"/></v:shapetype><v:shape id="_x0000_i1025" type="#_x0000_t75" style="width:22pt;height:22pt" o:ole="" alt="${label}"><v:imagedata r:id="rIdBookIcon" o:title="Workbook"/></v:shape><o:OLEObject Type="Embed" ProgID="Excel.Sheet.12" ShapeID="_x0000_i1025" DrawAspect="Icon" ObjectID="_1482910111" r:id="rIdSheet"/></w:object></w:r><w:r><w:rPr><w:position w:val="12"/></w:rPr><w:t xml:space="preserve">  ${label}</w:t></w:r></w:p>`;
}
/** Called after the generated package's relationship IDs have been normalized. */
function embedWorkbook(workbook, text, files, names) {
	const name = workbook.name ?? "Workbook.xlsx";
	if (!/^[^\\/\u0000-\u001f]{1,250}\.xlsx$/i.test(name)) throw new Error("document-kit: expected an .xlsx file name");
	checkWorkbook(workbook.bytes);
	const document = text.get("word/document.xml");
	const rels = text.get("word/_rels/document.xml.rels");
	const types = text.get("[Content_Types].xml");
	const finalSection = document.lastIndexOf("<w:sectPr>");
	if (finalSection < 0 || files[BOOK] || files[ICON]) throw new Error("document-kit: cannot insert workbook in this document");
	text.set("word/document.xml", document.slice(0, finalSection) + objectParagraph(name) + document.slice(finalSection));
	text.set("word/_rels/document.xml.rels", rels.replace("</Relationships>", `<Relationship Id="rIdSheet" Type="${REL}/package" Target="embeddings/Workbook.xlsx"/><Relationship Id="rIdBookIcon" Type="${REL}/image" Target="media/workbook-icon.png"/></Relationships>`));
	text.set("[Content_Types].xml", types.replace("</Types>", `<Override PartName="/${BOOK}" ContentType="${SHEET}"/><Override PartName="/${ICON}" ContentType="image/png"/></Types>`));
	files[BOOK] = workbook.bytes;
	files[ICON] = workbookIcon();
	names.push(BOOK, ICON);
}
//#endregion
//#region ../document-kit/src/docx/package.ts
/**
* Pins what the docx library leaves to chance, so the same document gives the same file:
*
* - hyperlink relationship ids (random nanoid strings) become `rIdL1`, `rIdL2`… in the order the part lists them;
* - drawing ids (`wp:docPr id`), bookmark ids and the contents' `_Toc` bookmark names, which come from counters that
*   run on across every document made in the same page, are numbered from 1 in each file;
* - the created and modified times in `docProps/core.xml` are the document's own when it gives them;
* - the zip entries carry one fixed time instead of the moment of writing;
* - an embedded font's obfuscation key (`w:fontKey`, a random GUID) is made from the font's own bytes, and the font file
*   re-obfuscated with it;
* - the custom properties (`docProps/custom.xml`), when given, are written with their types.
*
* Runs on the package's bytes with fflate and XML helpers, so it works in a browser.
*/
var XML = /\.(xml|rels)$/;
/** A fixed zip entry time, built from local fields so every time zone writes the same DOS date: 1 January 1980. */
var ZIP_TIME = () => new Date(1980, 0, 1, 0, 0, 0);
function normalizePackage(bytes, options = {}) {
	const files = unzipSync(bytes);
	const names = Object.keys(files);
	const text = /* @__PURE__ */ new Map();
	for (const name of names) if (XML.test(name)) text.set(name, strFromU8(files[name]));
	for (const relsName of names.filter((name) => name.endsWith(".rels"))) {
		const rels = text.get(relsName);
		if (rels === void 0) continue;
		const owner = relsName.replace(/_rels\/([^/]+)\.rels$/, "$1");
		const random = [...rels.matchAll(/\bId="([^"]+)"/g)].map((m) => m[1]).filter((id) => !/^rId\d+$/.test(id));
		if (!random.length) continue;
		const renamed = new Map(random.map((id, index) => [id, `rIdL${index + 1}`]));
		const swap = (source) => source.replace(/="([^"]*)"/g, (whole, id) => {
			const next = renamed.get(id);
			return next ? `="${next}"` : whole;
		});
		text.set(relsName, swap(rels));
		const part = text.get(owner);
		if (part !== void 0) text.set(owner, swap(part));
	}
	const parts = [...text.keys()].filter((name) => name.startsWith("word/") && name.endsWith(".xml"));
	parts.sort((a, b) => a === "word/document.xml" ? -1 : b === "word/document.xml" ? 1 : a < b ? -1 : a > b ? 1 : 0);
	let drawing = 0;
	for (const name of parts) {
		const source = text.get(name);
		if (!source.includes("docPr")) continue;
		text.set(name, source.replace(/(<wp:docPr\b[^>]*?\bid=")(\d+)(")/g, (_, open, __, close) => {
			drawing += 1;
			return `${open}${drawing}${close}`;
		}));
	}
	for (const name of parts) {
		let source = text.get(name);
		if (source.includes("_Toc")) {
			const tocNames = /* @__PURE__ */ new Map();
			source = source.replace(/_Toc(\d+)/g, (whole) => {
				if (!tocNames.has(whole)) tocNames.set(whole, `_Toc${tocNames.size + 1}`);
				return tocNames.get(whole);
			});
		}
		if (source.includes("w:bookmark")) {
			const ids = /* @__PURE__ */ new Map();
			source = source.replace(/(<w:bookmark(?:Start|End)\b[^>]*?\bw:id=")(\d+)(")/g, (_, open, id, close) => {
				if (!ids.has(id)) ids.set(id, ids.size + 1);
				return `${open}${ids.get(id)}${close}`;
			});
		}
		text.set(name, source);
	}
	const core = text.get("docProps/core.xml");
	if (core !== void 0 && options.created) {
		const created = isoTime(options.created);
		const modified = isoTime(options.modified ?? options.created);
		text.set("docProps/core.xml", core.replace(/(<dcterms:created\b[^>]*>)[^<]*(<\/dcterms:created>)/, `$1${created}$2`).replace(/(<dcterms:modified\b[^>]*>)[^<]*(<\/dcterms:modified>)/, `$1${modified}$2`));
	}
	const fontTable = text.get("word/fontTable.xml");
	const fontRels = text.get("word/_rels/fontTable.xml.rels");
	if (fontTable !== void 0 && fontRels !== void 0 && fontTable.includes("w:fontKey")) {
		const targets = /* @__PURE__ */ new Map();
		for (const m of fontRels.matchAll(/<Relationship\b[^>]*>/g)) {
			const id = /\bId="([^"]+)"/.exec(m[0])?.[1];
			const target = /\bTarget="([^"]+)"/.exec(m[0])?.[1];
			if (id && target) targets.set(id, target.startsWith("/") ? target.slice(1) : `word/${target}`);
		}
		let table = fontTable;
		for (const m of fontTable.matchAll(/<w:embed(?:Regular|Bold|Italic|BoldItalic)\b[^>]*\/>/g)) {
			const element = m[0];
			const id = /\br:id="([^"]+)"/.exec(element)?.[1];
			const key = /\bw:fontKey="\{?([0-9A-Fa-f-]{36})\}?"/.exec(element)?.[1];
			const file = id ? targets.get(id) : void 0;
			if (!key || !file || !files[file]) continue;
			const plain = obfuscateFont(files[file], key);
			const next = fontKeyOf(plain, file);
			files[file] = obfuscateFont(plain, next);
			table = table.replace(element, element.replace(/(\bw:fontKey=")[^"]*(")/, `$1{${next}}$2`));
		}
		text.set("word/fontTable.xml", table);
	}
	if (options.customProperties) {
		text.set("docProps/custom.xml", customXml(options.customProperties));
		if (!names.includes("docProps/custom.xml")) names.push("docProps/custom.xml");
		const rels = text.get("_rels/.rels");
		if (rels !== void 0 && !rels.includes("docProps/custom.xml")) text.set("_rels/.rels", rels.replace("</Relationships>", "<Relationship Id=\"rIdCustom\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties\" Target=\"docProps/custom.xml\"/></Relationships>"));
		const types = text.get("[Content_Types].xml");
		if (types !== void 0 && !types.includes("/docProps/custom.xml")) text.set("[Content_Types].xml", types.replace("</Types>", "<Override PartName=\"/docProps/custom.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.custom-properties+xml\"/></Types>"));
	}
	if (options.embeddedWorkbook) embedWorkbook(options.embeddedWorkbook, text, files, names);
	const order = ["[Content_Types].xml", ...names.filter((name) => name !== "[Content_Types].xml")];
	const zippable = {};
	const mtime = ZIP_TIME();
	for (const name of order) {
		if (!(name in files) && !text.has(name)) continue;
		zippable[name] = [text.has(name) ? strToU8(text.get(name)) : files[name], { mtime }];
	}
	return zipSync(zippable, { level: 6 });
}
/** An ISO time as W3CDTF in UTC, seconds precision; throws on a time that does not parse. */
function isoTime(value) {
	const time = Date.parse(value);
	if (Number.isNaN(time)) throw new Error(`document-kit: "${value}" is not an ISO 8601 time`);
	return new Date(time).toISOString().replace(/\.\d{3}Z$/, "Z");
}
/**
* ECMA-376 Part 1 §17.8.1 font obfuscation: the first 32 bytes of the file XORed with the key's 16 bytes, the key read
* from its GUID's hex digits in reverse. The same operation hides and reveals.
*/
function obfuscateFont(bytes, key) {
	const hex = key.replace(/[{}-]/g, "");
	if (!/^[0-9A-Fa-f]{32}$/.test(hex)) throw new Error(`document-kit: "${key}" is not a font key GUID`);
	const digits = Array.from({ length: 16 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16)).reverse();
	const out = new Uint8Array(bytes);
	for (let i = 0; i < 32 && i < out.length; i += 1) out[i] = out[i] ^ digits[i % 16];
	return out;
}
/** A GUID made from a font's bytes and its part name: four FNV-1a hashes with different seeds. */
function fontKeyOf(bytes, part) {
	const words = [];
	for (const seed of [
		2166136261,
		16777619,
		2654435769,
		2246822507
	]) {
		let h = seed >>> 0;
		for (let i = 0; i < part.length; i += 1) h = Math.imul(h ^ part.charCodeAt(i), 16777619) >>> 0;
		for (let i = 0; i < bytes.length; i += 1) h = Math.imul(h ^ bytes[i], 16777619) >>> 0;
		words.push(h.toString(16).padStart(8, "0").toUpperCase());
	}
	const all = words.join("");
	return `${all.slice(0, 8)}-${all.slice(8, 12)}-${all.slice(12, 16)}-${all.slice(16, 20)}-${all.slice(20, 32)}`;
}
/** `docProps/custom.xml` for the properties, each value in its own type. Throws on a name or value it cannot write. */
function customXml(properties) {
	return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n<Properties xmlns=\"http://schemas.openxmlformats.org/officeDocument/2006/custom-properties\" xmlns:vt=\"http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes\">" + Object.entries(properties).map(([name, value], index) => {
		if (!name.trim() || name.length > 255) throw new Error(`document-kit: a custom property's name must be 1 to 255 characters (${JSON.stringify(name)})`);
		let typed;
		if (typeof value === "string") typed = `<vt:lpwstr>${xmlValue(value)}</vt:lpwstr>`;
		else if (typeof value === "boolean") typed = `<vt:bool>${value ? "true" : "false"}</vt:bool>`;
		else if (typeof value === "number") {
			if (!Number.isFinite(value)) throw new Error(`document-kit: the custom property "${name}" is not a finite number`);
			typed = Number.isInteger(value) && Math.abs(value) <= 2147483647 ? `<vt:i4>${value}</vt:i4>` : `<vt:r8>${value}</vt:r8>`;
		} else if (value instanceof Date) {
			if (Number.isNaN(value.getTime())) throw new Error(`document-kit: the custom property "${name}" is not a valid time`);
			typed = `<vt:filetime>${value.toISOString().replace(/\.\d{3}Z$/, "Z")}</vt:filetime>`;
		} else throw new Error(`document-kit: the custom property "${name}" must be text, a number, a yes/no or a Date`);
		return `<property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="${index + 2}" name="${xmlValue(name)}">${typed}</property>`;
	}).join("") + "</Properties>";
}
//#endregion
//#region ../document-kit/src/docx/styles.ts
/** The theme as Word styles, and the numbering definitions the document's lists use. */
/**
* Whether any of a document's styles sets a size Word holds only with a character scale: then every size the document
* writes says its scale, so none takes a style's ({@link fontSize}).
*/
function scalesSizes(table) {
	const scaled = (size) => size !== void 0 && !halfPointSize(size);
	return [...table.paragraph.values()].some((style) => scaled(style.text.size)) || [...table.character.values()].some((style) => scaled(style.text.size));
}
function runOf(text, reset = false) {
	return compact({
		font: text.font,
		...text.size === void 0 ? {} : fontSize(text.size, reset),
		color: text.color ? hex(text.color) : void 0,
		bold: text.bold,
		italics: text.italic,
		allCaps: text.allCaps,
		smallCaps: text.smallCaps,
		characterSpacing: text.characterSpacing === void 0 ? void 0 : twips(text.characterSpacing) || Number.EPSILON,
		kern: text.kern === void 0 ? void 0 : kernHalfPoints(text.kern)
	});
}
/**
* A style's paragraph options. `inherited` is the line height of the style it is based on, so a multiple written over
* a height in points says its rule.
*/
function paragraphOf(text, keepNext = false, inherited) {
	const spacing = compact({
		before: text.before === void 0 ? void 0 : twips(text.before),
		after: text.after === void 0 ? void 0 : twips(text.after),
		...lineSpacing(text.line, inherited)
	});
	return compact({
		alignment: alignment(text.align),
		spacing: Object.keys(spacing).length ? spacing : void 0,
		keepNext: keepNext || void 0,
		keepLines: keepNext || void 0
	});
}
var style = (id, name, text, extra = {}) => ({
	id,
	name,
	basedOn: "Normal",
	next: extra.next ?? "Normal",
	quickFormat: true,
	run: runOf(text, extra.reset),
	paragraph: paragraphOf(text, extra.keepNext, extra.normalLine)
});
/** The paragraph and character styles a document defines, as the docx library's style options. */
function definedStyles(table, reset = false) {
	return {
		paragraphStyles: [...table.paragraph.values()].filter((style) => style.defined && style.definition).map((style) => {
			const own = style.definition;
			const text = own.text ?? {};
			const borders = own.borders ? compact({
				top: border(own.borders.top),
				bottom: border(own.borders.bottom),
				left: border(own.borders.left),
				right: border(own.borders.right)
			}) : void 0;
			const indent = own.indent ? compact({
				left: own.indent.left === void 0 ? void 0 : twips(own.indent.left),
				right: own.indent.right === void 0 ? void 0 : twips(own.indent.right),
				firstLine: own.indent.firstLine === void 0 ? void 0 : twips(own.indent.firstLine),
				hanging: own.indent.hanging === void 0 ? void 0 : twips(own.indent.hanging)
			}) : void 0;
			return compact({
				id: style.id,
				name: style.name,
				basedOn: style.basedOn,
				next: style.next ?? style.id,
				quickFormat: true,
				run: runOf(text, reset),
				paragraph: {
					...paragraphOf(text, text.keepWithNext ?? false, style.basedOn ? table.paragraph.get(style.basedOn)?.text.line : void 0),
					...own.keepLinesTogether !== void 0 ? { keepLines: own.keepLinesTogether } : {},
					...text.keepWithNext === false ? { keepNext: false } : {},
					...indent ? { indent } : {},
					...borders && Object.keys(borders).length ? { border: borders } : {},
					...own.shading ? { shading: {
						fill: hex(own.shading),
						color: "auto",
						type: "clear"
					} } : {}
				}
			});
		}),
		characterStyles: [...table.character.values()].map((style) => compact({
			id: style.id,
			name: style.name,
			basedOn: style.basedOn,
			quickFormat: true,
			run: runOptions(style.definition.text, reset)
		}))
	};
}
function stylesFor(theme, named) {
	const reset = named ? scalesSizes(named) : false;
	const defined = named ? definedStyles(named, reset) : {
		paragraphStyles: [],
		characterStyles: []
	};
	const normalLine = theme.body.line ?? 1.15;
	const heading = (level) => {
		const text = theme.headings[level - 1] ?? {};
		return {
			run: runOf({
				...text,
				color: text.color ?? theme.body.color
			}, reset),
			paragraph: {
				...paragraphOf(text, text.keepWithNext ?? true, normalLine),
				outlineLevel: level - 1
			}
		};
	};
	const table = theme.table;
	return {
		default: {
			document: {
				run: runOf(theme.body, reset),
				paragraph: paragraphOf({
					after: theme.body.after ?? 6,
					line: theme.body.line ?? 1.15,
					...compact({ before: theme.body.before })
				})
			},
			title: {
				run: runOf({
					...theme.title,
					color: theme.title.color ?? theme.body.color
				}, reset),
				paragraph: paragraphOf(theme.title, false, normalLine)
			},
			footnoteText: { run: runOf({
				...theme.note,
				font: theme.note.font ?? theme.body.font,
				color: theme.note.color ?? theme.body.color
			}, reset) },
			heading1: heading(1),
			heading2: heading(2),
			heading3: heading(3),
			heading4: heading(4),
			heading5: heading(5),
			heading6: heading(6)
		},
		paragraphStyles: [
			style("Subtitle", "Subtitle", theme.subtitle, {
				normalLine,
				reset
			}),
			style("Caption", "caption", theme.caption, {
				normalLine,
				reset
			}),
			style("KitNote", "Note", theme.note, {
				normalLine,
				reset
			}),
			style("KitSmall", "Small", theme.small, {
				normalLine,
				reset
			}),
			style("Header", "header", {
				after: 0,
				line: 1,
				...theme.header
			}, {
				normalLine,
				reset
			}),
			style("Footer", "footer", {
				after: 0,
				line: 1,
				...theme.footer
			}, {
				normalLine,
				reset
			}),
			style(TABLE_STYLE_ID, "Table text", {
				size: table.size,
				before: 0,
				after: 0,
				line: table.line ?? 1
			}, {
				normalLine,
				reset
			}),
			style(TOC_TITLE_STYLE_ID, "Contents title", theme.headings[0] ?? {}, {
				keepNext: true,
				normalLine,
				reset
			}),
			...defined.paragraphStyles
		],
		...defined.characterStyles.length ? { characterStyles: defined.characterStyles } : {}
	};
}
var BULLETS = [
	"•",
	"◦",
	"▪"
];
var ORDERED = [
	LevelFormat.DECIMAL,
	LevelFormat.LOWER_LETTER,
	LevelFormat.LOWER_ROMAN
];
function levels(ordered, start) {
	return Array.from({ length: 9 }, (_, level) => {
		const indent = {
			left: twips(18 * (level + 1)),
			hanging: twips(14)
		};
		if (!ordered) return {
			level,
			format: LevelFormat.BULLET,
			text: BULLETS[level % BULLETS.length] ?? "•",
			alignment: AlignmentType.LEFT,
			style: { paragraph: { indent } }
		};
		return {
			level,
			format: ORDERED[level % ORDERED.length] ?? LevelFormat.DECIMAL,
			text: `%${level + 1}.`,
			alignment: AlignmentType.LEFT,
			start: level === 0 ? start : 1,
			style: { paragraph: { indent } }
		};
	});
}
/** Collects the list references a document uses while it is written, then gives the numbering they need. */
function createListRegistry() {
	const references = /* @__PURE__ */ new Map();
	let instances = 0;
	return {
		instance: () => instances += 1,
		reference(ordered, start) {
			const at = Math.max(0, Math.floor(start));
			const key = ordered ? at === 1 ? "kit-ordered" : `kit-ordered-${at}` : "kit-bullet";
			if (!references.has(key)) references.set(key, {
				ordered,
				start: at
			});
			return key;
		},
		numbering: () => ({ config: [...references].map(([reference, { ordered, start }]) => ({
			reference,
			levels: levels(ordered, start)
		})) })
	};
}
//#endregion
//#region ../document-kit/src/docx/write.ts
/** The Word writer: the block model to a .docx file's bytes, in a browser or in Node. */
var SECTION_ALIGN = {
	top: VerticalAlignSection.TOP,
	center: VerticalAlignSection.CENTER,
	bottom: VerticalAlignSection.BOTTOM
};
/**
* Writes the document as a Word file. Custom blocks are expanded through `options.registry` first; tables and figures
* are numbered in reading order. Resolves to the file's bytes.
*/
async function writeDocx(document, options = {}) {
	const docx = buildDocx(document, options);
	const bytes = await Packer.pack(docx, "uint8array");
	const created = document.metadata?.created;
	const modified = document.metadata?.modified;
	const custom = document.metadata?.custom;
	return normalizePackage(bytes, {
		...options.embeddedWorkbook ? { embeddedWorkbook: options.embeddedWorkbook } : {},
		...created ? { created } : {},
		...modified ? { modified } : {},
		...custom && Object.keys(custom).length ? { customProperties: custom } : {}
	});
}
/** The document as the docx library's object, before it is packed. */
function buildDocx(source, options) {
	if (!source.sections.length) throw new Error("document-kit: a document needs at least one section");
	const document = applyTextRules(expandDocument(source, options.registry)).document;
	const theme = resolveTheme(document.theme);
	const styles = styleTable(theme, document.styles);
	const scaledSizes = scalesSizes(styles);
	const captions = numberCaptions(document);
	const lists = createListRegistry();
	const bookmarks = /* @__PURE__ */ new Set();
	const footnotes = new Footnotes(document.footnotes);
	let drawings = 0;
	const nextDrawing = () => drawings += 1;
	const sections = document.sections.map((section) => {
		const page = pageBox(section.page, theme);
		return writeSection(section, {
			theme,
			page,
			width: page.contentWidth,
			part: "body",
			captions,
			footnotes,
			bookmarks,
			sourceStyles: options.sourceStyles ?? {},
			nullCells: options.nullCells ?? "empty",
			lists,
			styles,
			scaledSizes,
			nextDrawing
		});
	});
	const metadata = document.metadata ?? {};
	return new Document({
		sections,
		styles: stylesFor(theme, styles),
		...theme.page.background ? { background: { color: hex(theme.page.background) } } : {},
		...options.embedFonts?.length ? embeddedFonts(options.embedFonts) : {},
		numbering: lists.numbering(),
		...footnotes.size && {
			footnotes: footnotes.definitions,
			features: { updateFields: true }
		},
		...metadata.title ? { title: metadata.title } : {},
		...metadata.subject ? { subject: metadata.subject } : {},
		...metadata.description ? { description: metadata.description } : {},
		...metadata.keywords?.length ? { keywords: metadata.keywords.join(", ") } : {},
		creator: metadata.author ?? options.creator ?? "document-kit",
		lastModifiedBy: metadata.author ?? options.creator ?? "document-kit"
	});
}
/** The faces that may be embedded, as the docx library's font table: one entry a family, its faces by slot. */
function embeddedFonts(fonts) {
	const report = fontEmbeddingReport(fonts, "docx");
	const { families } = groupFonts(fonts.filter((_, index) => report[index].embedded));
	const bytes = (font) => font ? font.bytes instanceof Uint8Array ? font.bytes : new Uint8Array(font.bytes) : void 0;
	const list = [...families.values()].flatMap(({ family, faces }) => {
		const regular = bytes(faces.regular ?? faces.bold);
		if (!regular) return [];
		const bold = bytes(faces.bold);
		const italic = bytes(faces.italic);
		const boldItalic = bytes(faces.boldItalic);
		return [{
			name: family,
			data: regular,
			...bold && faces.regular ? { bold } : {},
			...italic ? { italic } : {},
			...boldItalic ? { boldItalic } : {}
		}];
	});
	return list.length ? { fonts: list } : {};
}
function lineNumbering(lines) {
	const { every = 1, restart } = lines === true ? {} : lines;
	if (!Number.isInteger(every) || every < 1) throw new Error("document-kit: lineNumbers.every must be a whole number from 1");
	return {
		countBy: every,
		restart: restart === "page" ? LineNumberRestartFormat.NEW_PAGE : restart === "section" ? LineNumberRestartFormat.NEW_SECTION : LineNumberRestartFormat.CONTINUOUS
	};
}
function writeSection(section, context) {
	const { page } = context;
	const part = (blocks, kind) => {
		const written = writeBlocks(blocks, {
			...context,
			part: kind
		}).filter((child) => !(child instanceof TableOfContents));
		return written.length ? written : [new Paragraph({
			style: kind === "header" ? "Header" : "Footer",
			children: []
		})];
	};
	const headers = {};
	const footers = {};
	if (section.header) headers.default = new Header({ children: part(section.header, "header") });
	if (section.footer) footers.default = new Footer({ children: part(section.footer, "footer") });
	if (section.firstPage) {
		headers.first = new Header({ children: part(section.firstPage.header ?? [], "header") });
		footers.first = new Footer({ children: part(section.firstPage.footer ?? [], "footer") });
	}
	const children = writeBlocks(section.body, context);
	if (!children.length || !(children[children.length - 1] instanceof Paragraph)) children.push(new Paragraph({
		spacing: {
			before: 0,
			after: 0
		},
		children: []
	}));
	const numbers = section.pageNumbers;
	return {
		properties: {
			page: {
				size: {
					width: twips(Math.min(page.width, page.height)),
					height: twips(Math.max(page.width, page.height)),
					orientation: page.orientation === "landscape" ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT
				},
				margin: {
					top: twips(page.margins.top),
					right: twips(page.margins.right),
					bottom: twips(page.margins.bottom),
					left: twips(page.margins.left),
					header: twips(page.margins.header),
					footer: twips(page.margins.footer)
				},
				...numbers ? { pageNumbers: {
					...numbers.start !== void 0 ? { start: numbers.start } : {},
					...numbers.format ? { formatType: numbers.format } : {}
				} } : {}
			},
			...section.lineNumbers ? { lineNumbers: lineNumbering(section.lineNumbers) } : {},
			...section.firstPage ? { titlePage: true } : {},
			...section.page?.verticalAlign ? { verticalAlign: SECTION_ALIGN[section.page.verticalAlign] } : {}
		},
		...Object.keys(headers).length ? { headers } : {},
		...Object.keys(footers).length ? { footers } : {},
		children
	};
}
//#endregion
export { WrongPasswordError, pdfFormDocument, pdfFormIssues, readPdfForm, writeDocx };
