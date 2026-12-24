const { loadScript } = require( './helpers/loadScript.js' );

const config = { wgAction: 'view', wgCurRevisionId: 100, wgNamespaceNumber: 3, wgPageName: 'User_talk:Bob', wgTitle: 'Bob' };

function revisionsResponse( revisions ) {
	return { query: { pages: [ { revisions } ] } };
}

describe( 'UserTalkErasedSectionsDetector', () => {
	test( 'warns when the user removed content without archiving it, and lists those diffs', async () => {
		// Newest first, the way the API returns them
		await loadScript( 'UserTalkErasedSectionsDetector', {
			html: '<div id="contentSub"></div>',
			config,
			apiGet: revisionsResponse( [
				{ revid: 5, user: 'Bob', size: 100, comment: '' },
				{ revid: 4, user: 'Bob', size: 500, comment: 'Archiving 2 discussions' },
				{ revid: 3, user: 'Alice', size: 900, comment: 'Warning' },
				{ revid: 2, user: 'Bob', size: 400, comment: 'rm' },
				{ revid: 1, user: 'Alice', size: 1000, comment: 'Hi' }
			] )
		} );
		expect( $( '.ErasedSectionsDetector' ).text() ).toContain( 'This user has removed content from this page (probably without archiving it) in 2 of the last 5 revisions.' );
		const diffs = $( '#ErasedSectionsDetector-Diffs a' ).map( ( i, a ) => [ [ $( a ).text().trim(), $( a ).attr( 'href' ) ] ] ).get();
		expect( diffs ).toEqual( [
			[ '[no edit summary]', '/w/index.php?title=User_talk:Bob&diff=prev&oldid=5' ],
			[ 'rm', '/w/index.php?title=User_talk:Bob&diff=prev&oldid=2' ]
		] );
		expect( $( '#ErasedSectionsDetector-Diffs' ).css( 'display' ) ).toBe( 'none' );
		$( '#ErasedSectionsDetector-SeeDiffs' ).trigger( 'click' );
		expect( $( '#ErasedSectionsDetector-Diffs' ).css( 'display' ) ).not.toBe( 'none' );
	} );

	test( 'shows HTML in edit summaries as text', async () => {
		const comment = '<img src="x" onerror="alert( 1 )">';
		await loadScript( 'UserTalkErasedSectionsDetector', {
			html: '<div id="contentSub"></div>',
			config,
			apiGet: revisionsResponse( [
				{ revid: 2, user: 'Bob', size: 100, comment },
				{ revid: 1, user: 'Alice', size: 1000, comment: 'Hi' }
			] )
		} );
		expect( $( '#ErasedSectionsDetector-Diffs a' ).text() ).toBe( comment );
		expect( $( '#ErasedSectionsDetector-Diffs img' ) ).toHaveLength( 0 );
	} );

	test( 'does not warn when 3% or fewer of the revisions removed content', async () => {
		const revisions = [ { revid: 41, user: 'Bob', size: 0, comment: 'blank' } ];
		for ( let i = 40; i >= 1; i-- ) {
			revisions.push( { revid: i, user: 'Alice', size: i * 100, comment: 'message' } );
		}
		await loadScript( 'UserTalkErasedSectionsDetector', {
			html: '<div id="contentSub"></div>',
			config,
			apiGet: revisionsResponse( revisions )
		} );
		expect( $( '.ErasedSectionsDetector' ) ).toHaveLength( 0 );
	} );

	test( 'does not run on user talk subpages', async () => {
		const { api } = await loadScript( 'UserTalkErasedSectionsDetector', {
			html: '<div id="contentSub"></div>',
			config: { ...config, wgPageName: 'User_talk:Bob/Archive_1' }
		} );
		expect( api.get ).not.toHaveBeenCalled();
	} );
} );
