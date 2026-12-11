const { loadScript } = require( './helpers/loadScript.js' );

describe( 'OldDiffColors', () => {
	test( 'adds CSS that makes added lines blue again', async () => {
		await loadScript( 'OldDiffColors' );
		const css = $( 'style' ).text();
		expect( css ).toMatch( /\.diff-addedline \{\s*border-color: #A3D3FF;/ );
		expect( css ).toMatch( /\.diff-deletedline \{\s*border-color: #FFE49C;/ );
	} );

	test( 'adds CSS that hides the moved paragraph "black dot"', async () => {
		await loadScript( 'OldDiffColors' );
		expect( $( 'style' ).text() ).toMatch( /a\.mw-diff-movedpara-right \{\s*color: transparent;/ );
	} );
} );
