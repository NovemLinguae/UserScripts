const { loadScript } = require( './helpers/loadScript.js' );

const editPageHtml = '<div class="editCheckboxes"><div class="oo-ui-layout"></div></div><input id="wpSummary">';

describe( 'CWWEditSummary', () => {
	test( 'on enwiki, "Provide attribution" fills in a CWW edit summary that links to the page', async () => {
		await loadScript( 'CWWEditSummary', {
			html: editPageHtml,
			config: { wgAction: 'edit', wgPageName: 'Foo_bar', wgDBname: 'enwiki' }
		} );
		$( '#CWWEditSummary-Edit' ).trigger( 'click' );
		expect( $( '#wpSummary' ).val() ).toBe( "Copied content from [[Foo bar]]; see that page's history for attribution ([[w:User:Novem Linguae/Scripts/CWWEditSummary.js|CWWEditSummary]])" );
	} );

	test( 'on other wikis, the link to the page gets a w: interwiki prefix', async () => {
		await loadScript( 'CWWEditSummary', {
			html: editPageHtml,
			config: { wgAction: 'edit', wgPageName: 'Foo_bar', wgDBname: 'testwiki' }
		} );
		$( '#CWWEditSummary-Edit' ).trigger( 'click' );
		expect( $( '#wpSummary' ).val() ).toMatch( /^Copied content from \[\[w:Foo bar\]\];/ );
	} );

	test( 'on Special:Import, adds a link that selects defaults and fills in the log comment', async () => {
		await loadScript( 'CWWEditSummary', {
			html: `
				<div class="level3"><div class="level2"><div class="level1">
					<input id="mw-input-wpintro">
				</div></div></div>
				<select name="interwiki"><option value="">-</option><option value="en">en</option></select>
				<input type="checkbox" name="interwikiTemplates">
				<input name="log-comment">
				<input name="frompage">
			`,
			config: { wgAction: 'view', wgPageName: 'Special:Import', wgDBname: 'testwiki' }
		} );
		$( '#CWWEditSummary-SpecialImport' ).trigger( 'click' );
		expect( $( '#CWWEditSummary-SpecialImport' ) ).toHaveLength( 1 );
		expect( $( '[name="interwiki"]' ).val() ).toBe( 'en' );
		expect( $( '[name="interwikiTemplates"]' ).prop( 'checked' ) ).toBe( true );
		expect( $( '[name="log-comment"]' ).val() ).toMatch( /^Copied content from another wiki;/ );
	} );
} );
