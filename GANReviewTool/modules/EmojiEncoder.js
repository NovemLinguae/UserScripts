const SURROGATE_BLOCK_SIZE = 0x800; // U+D800 to U+DFFF

/**
 * Work around a bug in Safari on ARM processors (Apple Silicon Macs, iPhones, iPads). When a regular expression with the `u` flag reads an emoji (or any other character above U+FFFF), Safari can skip a character later on, and not find things that are there. wikiparser-template uses `u` regular expressions everywhere, so pages containing emojis resulted in "Failed to build! Unrecognized token" and "undefined is not an object (evaluating 'p.setAttribute')" errors. See https://bugs.webkit.org/show_bug.cgi?id=311388 and https://bugs.webkit.org/show_bug.cgi?id=308288.
 *
 * The workaround is to replace emojis with private use characters before parsing, and to put them back afterwards. JavaScript stores an emoji as two surrogates, and each surrogate is swapped for one private use character, so string lengths don't change.
 */
export class EmojiEncoder {
	/**
	 * @param {string} wikicode The page that will be encoded. Used to pick a range of private use characters that the page isn't already using.
	 */
	constructor( wikicode ) {
		const ranges = [
			{ offset: SURROGATE_BLOCK_SIZE, regex: /[\uE000-\uE7FF]/g },
			{ offset: SURROGATE_BLOCK_SIZE * 2, regex: /[\uE800-\uEFFF]/g },
			{ offset: SURROGATE_BLOCK_SIZE * 3, regex: /[\uF000-\uF7FF]/g }
		];
		// undefined if the page uses all three ranges, which is very unlikely. In that case, don't encode.
		this.range = ranges.find( ( { regex } ) => wikicode.search( regex ) === -1 );
	}

	encode( string ) {
		return this.range ? this.shift( string, /[\uD800-\uDFFF]/g, this.range.offset ) : string;
	}

	decode( string ) {
		return this.range ? this.shift( string, this.range.regex, -this.range.offset ) : string;
	}

	/**
	 * @param {string} string
	 * @param {RegExp} regex Must not have the `u` flag
	 * @param {number} offset
	 * @return {string}
	 */
	shift( string, regex, offset ) {
		return string.replace( regex, ( character ) => String.fromCharCode( character.charCodeAt( 0 ) + offset ) );
	}
}
