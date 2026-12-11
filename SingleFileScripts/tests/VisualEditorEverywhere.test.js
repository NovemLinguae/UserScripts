const { loadScript } = require( './helpers/loadScript.js' );

const html = `
	<ul><li id="ca-view"><a>Read</a></li><li id="ca-edit"><a href="/w/index.php?title=Foo&action=edit">Edit</a></li></ul>
	<div id="mw-content-text">
		<h2>Section 1</h2>
		<span class="mw-editsection"><span class="mw-editsection-bracket">[</span><a href="/w/index.php?title=Foo&action=edit&section=1">edit</a><span class="mw-editsection-bracket">]</span></span>
	</div>
`;

async function load( config = {} ) {
	const result = await loadScript( 'VisualEditorEverywhere', {
		html,
		config: { wgPageContentModel: 'wikitext', wgPageName: 'Foo', skin: 'vector-2022', ...config }
	} );
	result.mw.hook( 'wikipage.content' ).fire( $( '#mw-content-text' ) );
	return result;
}

describe( 'VisualEditorEverywhere', () => {
	test( 'adds a VEdit tab before the Edit tab', async () => {
		await load();
		const $tab = $( '#ca-visualeditoreverywhere-edit' );
		expect( $tab.next().attr( 'id' ) ).toBe( 'ca-edit' );
		expect( $tab.find( 'a' ).attr( 'href' ) ).toBe( '/w/index.php?title=Foo&veaction=edit' );
		expect( $tab.text().trim() ).toBe( 'VEdit' );
	} );

	test( 'adds one vedit link to each section, before the source edit link, even when content is reloaded', async () => {
		const { mw } = await load();
		mw.hook( 'wikipage.content' ).fire( $( '#mw-content-text' ) );
		const $links = $( '.mw-editsection .visualeditoreverywhere-editsection' );
		expect( $links ).toHaveLength( 1 );
		expect( $links.attr( 'href' ) ).toBe( 'https://en.wikipedia.org/w/index.php?title=Foo&section=1&veaction=edit' );
		expect( $links.next().hasClass( 'mw-editsection-divider' ) ).toBe( true );
		expect( $links.next().next().text() ).toBe( 'edit' );
	} );

	test( 'does nothing on pages that are not wikitext, such as .js pages', async () => {
		await load( { wgPageContentModel: 'javascript' } );
		expect( $( '#ca-visualeditoreverywhere-edit' ) ).toHaveLength( 0 );
		expect( $( '.visualeditoreverywhere-editsection' ) ).toHaveLength( 0 );
	} );
} );
