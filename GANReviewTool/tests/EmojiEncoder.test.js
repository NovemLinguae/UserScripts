const { EmojiEncoder } = require( '../modules/EmojiEncoder.js' );
const { TemplateFinder } = require( '../modules/TemplateFinder.js' );
const { GANReviewWikicodeGenerator } = require( '../modules/GANReviewWikicodeGenerator.js' );
const { GARCloserWikicodeGenerator } = require( '../modules/GARCloserWikicodeGenerator.js' );
const Parser = require( '../modules/Parser.js' ).default;

const SURROGATE = /[\uD800-\uDFFF]/;

describe( 'EmojiEncoder', () => {
	test.each( [
		[ 'no emojis', 'abc é 中文' ],
		[ 'emojis', 'a😂😂😂 [[User talk:A|💬]] 🌕🐶' ],
		[ 'half of a surrogate pair', 'a\uD83Db' ],
		[ 'private use characters', '😂 \uE001' ],
		[ 'private use characters from two ranges', '😂 \uE001 \uE801' ],
		[ 'private use characters from all three ranges', '😂 \uE001 \uE801 \uF001' ]
	] )( 'Should not lose any data when encoding then decoding: %s', ( name, wikicode ) => {
		const encoder = new EmojiEncoder( wikicode );
		expect( encoder.decode( encoder.encode( wikicode ) ) ).toBe( wikicode );
	} );

	test( 'Should remove all surrogates and keep the same length', () => {
		const wikicode = 'a😂 [[User talk:A|💬]]';
		const encoded = new EmojiEncoder( wikicode ).encode( wikicode );
		expect( encoded ).not.toMatch( SURROGATE );
		expect( encoded ).toHaveLength( wikicode.length );
	} );
} );

describe( 'TemplateFinder with emojis', () => {
	test( 'Should never give emojis to the parser', () => {
		const parse = jest.spyOn( Parser, 'parse' );
		const templateFinder = new TemplateFinder( '😂 {{GA|topic=💬}}' );
		expect( parse.mock.calls[ 0 ][ 0 ] ).not.toMatch( SURROGATE );
		expect( templateFinder.getWikitext() ).toBe( '😂 {{GA|topic=💬}}' );
		parse.mockRestore();
	} );

	test( 'Should decode parameter values', () => {
		const wikicode = '{{GA|topic=💬}}';
		expect( new TemplateFinder( wikicode ).firstTemplateGetParameterValue( 'GA', 'topic' ) ).toBe( '💬' );
		expect( new GANReviewWikicodeGenerator().getTemplateParameter( wikicode, 'GA', 'topic' ) ).toBe( '💬' );
		expect( new GARCloserWikicodeGenerator().getParametersFromTemplateWikicode( wikicode ) ).toEqual( { topic: '💬' } );
	} );

	test( 'Should keep emojis in the page and in the closing message', () => {
		const wikicode = '===[[Abc]]===\n😂😂😂 [[User:A|\'\'\'A\'\'\']] [[User talk:A|💬]]';
		const output = '===[[Abc]]===\n{{atopg\n| result = Kept 🎉 ~~~~\n}}\n😂😂😂 [[User:A|\'\'\'A\'\'\']] [[User talk:A|💬]]\n{{abot}}\n';
		expect( new GARCloserWikicodeGenerator().processKeepForGARPage( wikicode, 'Kept 🎉', false ) ).toBe( output );
	} );

	test( 'Should keep emojis when converting {{GA}} to {{Article history}}', () => {
		const output = new GARCloserWikicodeGenerator().convertGATemplateToArticleHistoryIfPresent( 'Talk:Abc', '{{GA|21:00, 12 March 2017 (UTC) 🎉|topic=Music|page=1}}\n😂' );
		expect( output ).toContain( '|action1date = 21:00, 12 March 2017 (UTC) 🎉\n' );
		expect( output ).toContain( '😂' );
	} );
} );
