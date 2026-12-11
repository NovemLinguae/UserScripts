const { loadScript } = require( './helpers/loadScript.js' );

const wikitext = `==Companies==
*[[Acme]] - http://a.example http://b.example
*[[Foo Inc]] - http://x.example
*[[Bar Corp]] {{endorse}}
*[[Baz LLC]]`;

const expected = `==Companies==
*[[Acme]] - http://a.example http://b.example
*[[Bar Corp]] {{endorse}}`;

describe( 'RequestedArticleSifter', () => {
	test( 'CleanUp deletes companies with fewer than 2 sources, unless they are safelisted', async () => {
		const { CleanUp } = await loadScript( 'RequestedArticleSifter', {
			config: { wgPageName: 'Main_Page', wgAction: 'view' },
			expose: [ 'CleanUp' ]
		} );
		const cleanUp = new CleanUp();
		expect( cleanUp.deleteTooFewReferences( wikitext ) ).toBe( expected );
		expect( cleanUp.getLog() ).toMatch( /^WP:RA Cleanup Tool - Debug Log\nDeleted Entries: 2\nSafelisted: 1\nTotal Companies Before: 4\nTotal Companies After: 2/ );
		expect( cleanUp.getEditSummary() ).toMatch( /^Delete 2 companies with insufficient sources/ );
	} );

	test( 'CleanUp gives no edit summary when nothing was deleted', async () => {
		const { CleanUp } = await loadScript( 'RequestedArticleSifter', {
			config: { wgPageName: 'Main_Page', wgAction: 'view' },
			expose: [ 'CleanUp' ]
		} );
		const cleanUp = new CleanUp();
		expect( cleanUp.deleteTooFewReferences( expected ) ).toBe( expected );
		expect( cleanUp.getEditSummary() ).toBe( '' );
	} );

	test( 'when editing a company list, the button cleans up the wikitext and fills in the edit summary', async () => {
		await loadScript( 'RequestedArticleSifter', {
			html: '<div id="bodyContent"><textarea id="wpTextbox1"></textarea><div class="editOptions"><input id="wpSummary"></div></div>',
			config: { wgPageName: 'Wikipedia:Requested_articles/Business_and_economics/Companies/A', wgAction: 'edit' }
		} );
		$( '#wpTextbox1' ).val( wikitext );
		expect( $( '.wp-ra-button' ) ).toHaveLength( 2 );
		$( '.wp-ra-button' ).first().trigger( 'click' );
		expect( $( '#wpTextbox1' ).val() ).toBe( expected );
		expect( $( '#wpSummary' ).val() ).toMatch( /^Delete 2 companies/ );
		expect( $( '#wp-ra-log' ).css( 'display' ) ).not.toBe( 'none' );
	} );
} );
