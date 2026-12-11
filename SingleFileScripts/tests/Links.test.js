const { loadScript } = require( './helpers/loadScript.js' );

/** A fake mw for the Links class, which takes mw as a constructor argument. Records each portlet link as [ text, href ]. */
function fakeMw( { pageName, skin = 'vector', existingPages = [] } ) {
	const links = [];
	return {
		links,
		mw: {
			config: { get: ( key ) => ( { wgPageName: pageName, wgDBname: 'enwiki', skin } )[ key ] },
			util: {
				addPortletLink: ( portlet, href, text ) => links.push( [ text, href ] ),
				addPortlet: jest.fn(),
				getUrl: ( title ) => '/wiki/' + title
			},
			Api: function () {
				this.get = async ( params ) => {
					const pages = {};
					params.titles.split( '|' ).forEach( ( title, i ) => {
						pages[ existingPages.includes( title ) ? 100 + i : -1 - i ] = { title };
					} );
					return { query: { pages } };
				};
			}
		}
	};
}

async function getLinksClass() {
	const { Links } = await loadScript( 'Links', {
		html: '<div id="p-navigation"><ul></ul></div><div id="p-tb"><ul></ul></div>',
		expose: [ 'Links' ]
	} );
	return Links;
}

describe( 'Links', () => {
	test( 'on a user talk subpage, adds userspace links for that user', async () => {
		const Links = await getLinksClass();
		const { mw, links } = fakeMw( { pageName: 'User_talk:Some_user/Archive_1' } );
		await new Links( mw ).execute();
		const hrefs = Object.fromEntries( links );
		expect( hrefs[ 'Pending changes' ] ).toBe( '/wiki/Special:PendingChanges' );
		expect( hrefs[ 'common.js' ] ).toBe( '/wiki/User:Some_user/common.js' );
		expect( hrefs.XTools ).toBe( 'https://xtools.wmflabs.org/ec/enwiki/Some%20user' );
		expect( hrefs[ 'Rename log 3' ] ).toBe( '/wiki/Special:Log?type=renameuser&user=&page=Some%20user%7Eenwiki' );
		expect( hrefs.Subpages ).toBe( '/wiki/Special:PrefixIndex/User_talk:Some_user/' );
	} );

	test( 'only links to Twinkle and draftify logs that exist', async () => {
		const Links = await getLinksClass();
		const { mw, links } = fakeMw( {
			pageName: 'User:Example',
			existingPages: [ 'User:Example/PROD log', 'User:Example/Draftify log' ]
		} );
		await new Links( mw ).execute();
		const texts = links.map( ( [ text ] ) => text );
		expect( texts ).toContain( 'PROD log' );
		expect( texts ).toContain( 'Draftify log' );
		expect( texts ).not.toContain( 'CSD log' );
		expect( texts ).not.toContain( 'XfD log' );
	} );

	test( 'outside userspace, only adds the subpages link, and puts the menu under the main menu in Minerva', async () => {
		const Links = await getLinksClass();
		const { mw, links } = fakeMw( { pageName: 'Wikipedia:Sandbox', skin: 'minerva' } );
		await new Links( mw ).execute();
		expect( links ).toEqual( [
			[ 'Pending changes', '/wiki/Special:PendingChanges' ],
			[ 'Subpages', '/wiki/Special:PrefixIndex/Wikipedia:Sandbox/' ]
		] );
		expect( mw.util.addPortlet ).toHaveBeenCalledWith( 'p-links', 'More tools', '#p-navigation' );
	} );
} );
