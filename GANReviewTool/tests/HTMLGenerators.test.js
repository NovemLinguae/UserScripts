const { GANReviewHTMLGenerator } = require( '../modules/GANReviewHTMLGenerator.js' );
const { GARCloserHTMLGenerator } = require( '../modules/GARCloserHTMLGenerator.js' );
const { MassGARHTMLGenerator } = require( '../modules/MassGARHTMLGenerator.js' );

describe.each( [
	[ 'GANReviewHTMLGenerator', GANReviewHTMLGenerator, 'GANReviewTool' ],
	[ 'GARCloserHTMLGenerator', GARCloserHTMLGenerator, 'GARCloserTool' ],
	[ 'MassGARHTMLGenerator', MassGARHTMLGenerator, 'MassGARTool' ]
] )( '%s', ( name, HTMLGenerator, id ) => {
	const hg = new HTMLGenerator();

	test( 'getHTML() should return the form\'s HTML', () => {
		expect( hg.getHTML() ).toMatch( `<div id="${ id }">` );
	} );

	test( 'getCSS() should return the form\'s CSS', () => {
		expect( hg.getCSS() ).toMatch( `#${ id } {` );
	} );
} );
