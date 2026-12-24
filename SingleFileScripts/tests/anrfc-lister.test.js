const { loadScript } = require( './helpers/loadScript.js' );

const closureRequests = `Intro

== Administrative discussions ==
=== [[Admin thing]] ===
{{initiated|10:00, 1 January 2026 (UTC)|done=no}}

== Requests for comment ==
=== [[Old RFC]] ===
{{initiated|10:00, 1 January 2026 (UTC)|done=no}}

=== [[New RFC]] ===
{{initiated|10:00, 1 March 2026 (UTC)|done=no}}

== XfD discussions ==
`;

async function load( html = '' ) {
	return loadScript( 'anrfc-lister', {
		html,
		config: { wgAction: 'view', wgNamespaceNumber: 1, wgPageName: 'Talk:Foo' },
		oojsUi: true,
		expose: [ 'ANRFC' ]
	} );
}

describe( 'anrfc-lister', () => {
	test( 'makeWikitext() puts the listing in the chosen section, in date order', async () => {
		const { ANRFC } = await load();
		const listing = '=== [[Talk:Foo#Bar]] ===\n{{initiated|12:00, 1 February 2026 (UTC)|done=no}}  ~~~~';
		const result = new ANRFC().makeWikitext( closureRequests, listing, '12:00, 1 February 2026 (UTC)', 1 );
		const listingIndex = result.indexOf( listing );
		expect( listingIndex ).toBeGreaterThan( result.indexOf( '[[Old RFC]]' ) );
		expect( result.indexOf( '[[New RFC]]' ) ).toBeGreaterThan( listingIndex );
		expect( result.replace( listing + '\n\n', '' ) ).toBe( closureRequests );
	} );

	test( 'makeWikitext() shows an error if the section is missing from the page', async () => {
		const { ANRFC, mw } = await load();
		const wikitext = closureRequests.replace( '== Requests for comment ==', '== Something else ==' );
		expect( () => new ANRFC().makeWikitext( wikitext, 'listing', '12:00, 1 February 2026 (UTC)', 1 ) ).toThrow( 'Target section not found in wikitext' );
		expect( mw.notify ).toHaveBeenCalledWith( 'Target section not found in wikitext', { type: 'error' } );
	} );

	test.each( [
		'Should we do X?',
		'RFC (second try)',
		'RFC (unclosed parenthesis'
	] )( 'isAlreadyListed() handles punctuation in section titles: %s', async ( sectionTitle ) => {
		const { ANRFC } = await load();
		const anrfc = new ANRFC();
		expect( anrfc.isAlreadyListed( closureRequests, 'Talk:Foo bar', sectionTitle ) ).toBe( false );
		expect( anrfc.isAlreadyListed( closureRequests + `=== [[Talk:Foo_bar#${ sectionTitle }]] ===`, 'Talk:Foo bar', sectionTitle ) ).toBe( true );
	} );

	test( 'the More menu link adds "List on ANRFC" links, which open a form, and the date the discussion started is found', async () => {
		const { ANRFC } = await load( `
			<div id="p-cactions"><ul></ul></div>
			<div class="mw-heading"><h2 id="Bar">Bar</h2><span class="mw-editsection">[edit]</span></div>
			<p>Should we do X? Alice (talk) 03:31, 11 January 2026 (UTC)</p>
		` );
		$( '#ca-anrfc' ).trigger( 'click' );
		const $label = $( 'a.mw-ANRFC' );
		expect( $label.text() ).toBe( 'List on ANRFC' );
		$label.trigger( 'click' );
		expect( $( '#0-anrfcBox h3' ).text() ).toBe( 'List this discussion on Wikipedia:Closure requests' );
		expect( new ANRFC().getRFCDate( '0-anrfcBox' )[ 0 ] ).toBe( '03:31, 11 January 2026 (UTC)' );
	} );
} );
