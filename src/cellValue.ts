/**
 * What a cell's text means, judged the same way on every platform: a date, a number, the order of two texts. Pure, so
 * the rules can be tested without a table.
 */

const BLANK = /^[ \t\r\n]+|[ \t\r\n]+$/g;
const DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const NUMBER = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/;

/** Trims spaces, tabs, LF and CR, and nothing else, as the format does. */
export const trimBlank = (s: string): string => s.replace(BLANK, '');

export interface CellDate { year: number; month: number; day: number }

/** The day a `date` cell holds, or null when it holds none: `2026-8-5` is a date, `2026-02-30` and `hello` are not. */
export function parseCellDate(value: string): CellDate | null {
	const m = DATE.exec(trimBlank(value));
	if (!m) return null;
	const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
	if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
	return { year, month, day };
}

/** The proleptic Gregorian calendar, which has a year 0 and is the same in every time zone: no machine's `Date` is asked. */
const isLeapYear = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const daysInMonth = (year: number, month: number): number => (month === 2 ? (isLeapYear(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31);

/** A date as a number that orders like the calendar. */
export const dateKey = (d: CellDate): number => d.year * 10000 + d.month * 100 + d.day;

/** The value of a number as the format defines one (the sorting rule's syntax, which formulas share), or null for any other text. */
export function numberValue(value: string): number | null {
	const text = trimBlank(value);
	return NUMBER.test(text) ? Number(text) : null;
}

export interface SortNumber { negative: boolean; whole: string; fraction: string }

/** A number as sorting sees it: an optional sign, digits, an optional fraction; no exponent, hex or `Infinity`. */
export function parseSortNumber(value: string): SortNumber | null {
	const m = NUMBER.exec(trimBlank(value));
	if (!m) return null;
	const whole = (m[2] ?? '').replace(/^0+/, '');
	const fraction = (m[3] ?? m[4] ?? '').replace(/0+$/, '');
	return { negative: m[1] === '-' && (whole !== '' || fraction !== ''), whole, fraction };
}

/** Two runs of ASCII digits of the same length. */
const compareDigits = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Two single characters by code point; `<` on strings would compare UTF-16 units and put U+10000 before U+E000. */
const compareCodePoint = (a: string, b: string): number => (a.codePointAt(0) ?? -1) - (b.codePointAt(0) ?? -1);

/** Compares two numbers by value, from their digits, so a long number loses no precision. */
export function compareSortNumbers(a: SortNumber, b: SortNumber): number {
	if (a.negative !== b.negative) return a.negative ? -1 : 1;
	const sign = a.negative ? -1 : 1;
	if (a.whole.length !== b.whole.length) return sign * (a.whole.length < b.whole.length ? -1 : 1);
	return sign * (compareDigits(a.whole, b.whole) || compareDigits(a.fraction, b.fraction));
}

type Piece = { digits: true; text: string } | { digits: false; text: string };

function pieces(s: string): Piece[] {
	const out: Piece[] = [];
	for (const m of s.matchAll(/[0-9]+|[^0-9][\uD800-\uDBFF]?[\uDC00-\uDFFF]?/gu)) {
		const text = m[0];
		out.push({ digits: text[0]! >= '0' && text[0]! <= '9', text });
	}
	return out;
}

/** Orders two texts without the host's locale: lower-cased, digit runs by value, everything else by code point. */
export function compareText(a: string, b: string): number {
	const pa = pieces(a.toLowerCase()), pb = pieces(b.toLowerCase());
	for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
		const x = pa[i]!, y = pb[i]!;
		if (x.digits && y.digits) {
			const xs = x.text.replace(/^0+/, ''), ys = y.text.replace(/^0+/, '');
			const c = xs.length !== ys.length ? (xs.length < ys.length ? -1 : 1) : compareDigits(xs, ys);
			if (c !== 0) return c;
		} else if (x.digits !== y.digits) {
			return x.digits ? -1 : 1;
		} else {
			const c = compareCodePoint(x.text, y.text);
			if (c !== 0) return c;
		}
	}
	return pa.length === pb.length ? 0 : pa.length < pb.length ? -1 : 1;
}
