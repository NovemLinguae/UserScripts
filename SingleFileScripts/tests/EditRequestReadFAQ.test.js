const { loadScript, flush } = require( './helpers/loadScript.js' );

const html = `
	<h2><span class="mw-headline" id="Change_X">Change X</span></h2>
	<div id="editsemiprotected" class="editrequest" data-origlevel="semi">Edit request</div>
	<p>Please change X. Alice</p>
	<h2><span class="mw-headline" id="Other">Other</span></h2>
`;

const wikitext = `== Change X ==
{{edit semi-protected|Foo|answered=no}}
Please change X. ~~~~

== Other ==
{{edit semi-protected|Foo|answered=no}}
Please change Y. ~~~~`;

const viewConfig = { wgAction: 'view', wgCurRevisionId: 100, wgPageName: 'Talk:Foo' };

describe( 'EditRequestReadFAQ', () => {
	test( 'adds a "[Decline - Read FAQ]" link after semi-protected edit requests', async () => {
		await loadScript( 'EditRequestReadFAQ', { html, config: viewConfig } );
		expect( $( '#editsemiprotected' ).next().text() ).toBe( '[Decline - Read FAQ]' );
	} );

	test( 'clicking the link marks the request answered and replies with the FAQ message in that section', async () => {
		const { api } = await loadScript( 'EditRequestReadFAQ', {
			html,
			config: viewConfig,
			apiGet: { parse: { wikitext } }
		} );
		// After saving, the script reloads the page, which jsdom doesn't support and reports with console.error
		const consoleError = jest.spyOn( console, 'error' ).mockImplementation( () => {} );
		$( '.edit-request-read-faq' ).trigger( 'click' );
		await flush();
		consoleError.mockRestore();

		expect( api.postWithToken ).toHaveBeenCalledTimes( 1 );
		const [ token, params ] = api.postWithToken.mock.calls[ 0 ];
		expect( token ).toBe( 'csrf' );
		expect( params.title ).toBe( 'Talk:Foo' );
		const [ changeX, other ] = params.text.split( '== Other ==' );
		expect( changeX ).toContain( '|answered=yes}}' );
		expect( changeX ).toContain( ":{{not done}} Hi, and welcome to Wikipedia. The edit you're requesting has been discussed multiple times" );
		expect( other ).toContain( '|answered=no}}' );
		expect( other ).not.toContain( '{{not done}}' );
	} );

	test( 'does nothing when editing a page', async () => {
		await loadScript( 'EditRequestReadFAQ', { html, config: { ...viewConfig, wgAction: 'edit' } } );
		expect( $( '.edit-request-read-faq' ) ).toHaveLength( 0 );
	} );
} );
