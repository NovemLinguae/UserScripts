const { GANReviewHTMLGenerator } = require( '../modules/GANReviewHTMLGenerator.js' );
const { GARCloserHTMLGenerator } = require( '../modules/GARCloserHTMLGenerator.js' );

describe.each( [
	[ 'GANReviewHTMLGenerator', GANReviewHTMLGenerator, 'GANReviewTool' ],
	[ 'GARCloserHTMLGenerator', GARCloserHTMLGenerator, 'GARCloserTool' ]
] )( '%s', ( name, HTMLGenerator, id ) => {
	const hg = new HTMLGenerator();

	test( 'getHTML() should return the form\'s HTML', () => {
		expect( hg.getHTML() ).toMatch( `<div id="${ id }">` );
	} );

	test( 'getCSS() should return the form\'s CSS', () => {
		expect( hg.getCSS() ).toMatch( `#${ id } {` );
	} );
} );
