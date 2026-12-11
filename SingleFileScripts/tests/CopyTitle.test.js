const { loadScript } = require( './helpers/loadScript.js' );

describe( 'CopyTitle', () => {
	let write;

	beforeEach( () => {
		// jsdom has no clipboard API
		global.ClipboardItem = class {
			constructor( items ) {
				this.items = items;
			}
		};
		write = jest.fn();
		Object.defineProperty( navigator, 'clipboard', { value: { write }, configurable: true } );
	} );

	test( 'adds a Copy button next to the page title', async () => {
		await loadScript( 'CopyTitle', {
			html: '<h1 id="firstHeading">Foo bar</h1>',
			config: { wgPageName: 'Foo_bar' }
		} );
		expect( $( '#firstHeading #copyTitle' ).text() ).toBe( 'Copy' );
	} );

	test( 'clicking Copy writes the title, with spaces instead of underscores, to the clipboard', async () => {
		await loadScript( 'CopyTitle', {
			html: '<h1 id="firstHeading">Foo bar baz</h1>',
			config: { wgPageName: 'Talk:Foo_bar_baz' }
		} );
		$( '#copyTitle' ).trigger( 'click' );
		expect( write ).toHaveBeenCalledTimes( 1 );
		const blob = write.mock.calls[ 0 ][ 0 ][ 0 ].items[ 'text/plain' ];
		// jsdom's Blob has no .text()
		const text = await new Promise( ( resolve ) => {
			const reader = new FileReader();
			reader.onload = () => resolve( reader.result );
			reader.readAsText( blob );
		} );
		expect( text ).toBe( 'Talk:Foo bar baz' );
	} );
} );
