/* global global */

const { ControllerUtils } = require( '../modules/ControllerUtils.js' );

const NO_DELAY = [ 0, 0, 0 ];

let cu;
beforeEach( () => {
	cu = new ControllerUtils();
} );

/**
 * mw.Api returns jQuery promises, which can reject with more than one argument. Native promises can't.
 */
function rejectLikeMwApi( ...args ) {
	return { then: ( onResolve, onReject ) => onReject( ...args ) };
}

describe( 'retryOnEditConflict( step, maxAttempts )', () => {
	test( 'Should run the step again after an edit conflict', async () => {
		const step = jest.fn().mockRejectedValueOnce( 'editconflict' ).mockResolvedValue( 'done' );
		await expect( cu.retryOnEditConflict( step ) ).resolves.toBe( 'done' );
		expect( step ).toHaveBeenCalledTimes( 2 );
	} );

	test( 'Should give up after maxAttempts', async () => {
		const step = jest.fn().mockRejectedValue( 'editconflict' );
		await expect( cu.retryOnEditConflict( step, 3 ) ).rejects.toBe( 'editconflict' );
		expect( step ).toHaveBeenCalledTimes( 3 );
	} );

	test( 'Should not retry other errors', async () => {
		const step = jest.fn().mockRejectedValue( 'protectedpage' );
		await expect( cu.retryOnEditConflict( step ) ).rejects.toBe( 'protectedpage' );
		expect( step ).toHaveBeenCalledTimes( 1 );
	} );
} );

describe( 'retryApiRequest( sendRequest, delaysInSeconds )', () => {
	test( 'Should return the response without retrying if the first attempt works', async () => {
		const sendRequest = jest.fn().mockResolvedValue( { ok: true } );
		await expect( cu.retryApiRequest( sendRequest, NO_DELAY ) ).resolves.toEqual( { ok: true } );
		expect( sendRequest ).toHaveBeenCalledTimes( 1 );
	} );

	test.each( [ 'http', 'internal_api_error_DBQueryError', 'internal_api_error_DBConnectionError' ] )( 'Should retry after %s', async ( code ) => {
		const sendRequest = jest.fn()
			.mockReturnValueOnce( rejectLikeMwApi( code, { textStatus: 'error' } ) )
			.mockResolvedValue( { ok: true } );
		await expect( cu.retryApiRequest( sendRequest, NO_DELAY ) ).resolves.toEqual( { ok: true } );
		expect( sendRequest ).toHaveBeenCalledTimes( 2 );
	} );

	test( 'Should give up eventually, with an error message that helps with debugging', async () => {
		const sendRequest = jest.fn( () => rejectLikeMwApi( 'http', { textStatus: 'timeout', xhr: { status: 0 } } ) );
		await expect( cu.retryApiRequest( sendRequest, NO_DELAY ) ).rejects.toThrow( 'http (textStatus: timeout, HTTP status code: 0, attempts: 4)' );
		expect( sendRequest ).toHaveBeenCalledTimes( 4 );
	} );

	test( 'Should not retry an aborted request', async () => {
		const sendRequest = jest.fn( () => rejectLikeMwApi( 'http', { textStatus: 'abort' } ) );
		await expect( cu.retryApiRequest( sendRequest, NO_DELAY ) ).rejects.toThrow( 'http' );
		expect( sendRequest ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'Should not retry other errors, and should reject with the original error code', async () => {
		const sendRequest = jest.fn( () => rejectLikeMwApi( 'protectedpage', {} ) );
		await expect( cu.retryApiRequest( sendRequest, NO_DELAY ) ).rejects.toBe( 'protectedpage' );
		expect( sendRequest ).toHaveBeenCalledTimes( 1 );
	} );
} );

describe( 'appendStatus( $statusArea, text, cssClass )', () => {
	afterEach( () => {
		delete global.$;
	} );

	test( 'Should add the text as text, not as HTML', () => {
		const $span = { addClass: jest.fn().mockReturnThis(), text: jest.fn().mockReturnThis() };
		global.$ = jest.fn( () => $span );
		const $statusArea = { append: jest.fn() };
		const text = 'Error: Unrecognized token: <b>Bold</b>';
		cu.appendStatus( $statusArea, text, 'ErrorNotice' );
		expect( global.$ ).toHaveBeenCalledWith( '<span>' );
		expect( $span.addClass ).toHaveBeenCalledWith( 'ErrorNotice' );
		expect( $span.text ).toHaveBeenCalledWith( text );
		expect( $statusArea.append ).toHaveBeenCalledWith( '<br>', $span );
	} );
} );

describe( 'API methods', () => {
	let api;
	beforeEach( () => {
		// don't actually wait between retries
		jest.spyOn( global, 'setTimeout' ).mockImplementation( ( callback ) => callback() );
		api = { post: jest.fn(), postWithToken: jest.fn() };
		global.mw = { Api: jest.fn( () => api ) };
	} );

	afterEach( () => {
		jest.restoreAllMocks();
		delete global.mw;
	} );

	test( 'makeEdit() should return the newest revision ID if the edit was saved but the response got lost', async () => {
		api.postWithToken
			.mockReturnValueOnce( rejectLikeMwApi( 'http', { textStatus: 'error' } ) )
			.mockResolvedValue( { edit: { result: 'Success', nochange: true } } );
		api.post.mockResolvedValue( { query: { pages: [ { revisions: [ { revid: 123 } ] } ] } } );
		await expect( cu.makeEdit( 'Talk:Abc', 'summary', 'text' ) ).resolves.toBe( 123 );
		expect( api.postWithToken ).toHaveBeenCalledTimes( 2 );
	} );

	test( 'makeEdit() should return undefined for an ordinary null edit', async () => {
		api.postWithToken.mockResolvedValue( { edit: { result: 'Success', nochange: true } } );
		await expect( cu.makeEdit( 'Talk:Abc', 'summary', 'text' ) ).resolves.toBeUndefined();
	} );

	test( 'makeEditAndRequireChange() should return the new revision ID', async () => {
		api.postWithToken.mockResolvedValue( { edit: { result: 'Success', newrevid: 456 } } );
		await expect( cu.makeEditAndRequireChange( 'Talk:Abc', 'summary', 'text' ) ).resolves.toBe( 456 );
	} );

	test( 'makeEditAndRequireChange() should throw an error for a null edit', async () => {
		api.postWithToken.mockResolvedValue( { edit: { result: 'Success', nochange: true } } );
		await expect( cu.makeEditAndRequireChange( 'Talk:Abc', 'summary', 'text' ) ).rejects.toThrow( 'null edit' );
	} );

	test( 'appendToPage() should not retry, because that could append the text twice', async () => {
		api.postWithToken.mockReturnValue( Promise.reject( 'http' ) );
		await expect( cu.appendToPage( 'Talk:Abc', 'summary', 'text' ) ).rejects.toBe( 'http' );
		expect( api.postWithToken ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'getRevisionIDOfNewestRevision() should throw an error if the page does not exist', async () => {
		api.post.mockResolvedValue( { query: { pages: [ { title: 'Abc', missing: true } ] } } );
		await expect( cu.getRevisionIDOfNewestRevision( 'Abc' ) ).rejects.toThrow( 'zero revisions' );
	} );

	test.each( [
		[ 'abc {{atop}} def', true ],
		[ '{{Atopg}}', true ],
		[ 'abc', false ]
	] )( 'hasATOP() should check the page\'s wikicode: %s', async ( wikicode, expected ) => {
		api.post.mockResolvedValue( { parse: { wikitext: { '*': wikicode } } } );
		await expect( cu.hasATOP( 'Talk:Abc/GA1' ) ).resolves.toBe( expected );
		expect( api.post ).toHaveBeenCalledWith( expect.objectContaining( { page: 'Talk:Abc/GA1' } ) );
	} );
} );

describe( 'getCurrentPageTitle() and isViewingPage()', () => {
	function setConfig( config ) {
		config = { wgPageName: 'Talk:Abc_def_ghi/GA1', wgAction: 'view', wgCurRevisionId: 1, ...config };
		global.mw = { config: { get: ( key ) => config[ key ] } };
	}

	afterEach( () => {
		delete global.mw;
	} );

	test( 'getCurrentPageTitle() should replace all underscores with spaces', () => {
		setConfig( {} );
		expect( cu.getCurrentPageTitle() ).toBe( 'Talk:Abc def ghi/GA1' );
	} );

	test.each( [
		[ 'viewing a page', {}, true ],
		[ 'editing', { wgAction: 'edit' }, false ],
		[ 'viewing a diff', { wgDiffNewId: 5 }, false ],
		[ 'viewing a deleted page', { wgCurRevisionId: 0 }, false ]
	] )( 'isViewingPage(): %s', ( description, config, expected ) => {
		setConfig( config );
		expect( cu.isViewingPage() ).toBe( expected );
	} );
} );

describe( 'simplifyQueryRevisionsObject(queryRevisionsObject)', () => {
	test( 'Normal', () => {
		const queryRevisionsObject = {
			batchcomplete: true,
			warnings: {
				main: {
					warnings: 'Subscribe to the mediawiki-api-announce mailing list at <https://lists.wikimedia.org/postorius/lists/mediawiki-api-announce.lists.wikimedia.org/> for notice of API deprecations and breaking changes. Use [[Special:ApiFeatureUsage]] to see usage of deprecated features by your application.'
				},
				revisions: {
					warnings: 'Because "rvslots" was not specified, a legacy format has been used for the output. This format is deprecated, and in the future the new format will always be used.'
				}
			},
			query: {
				normalized: [
					{
						fromencoded: false,
						from: 'Main_page',
						to: 'Main page'
					},
					{
						fromencoded: false,
						from: 'User:Novem_Linguae',
						to: 'User:Novem Linguae'
					}
				],
				pages: [
					{
						pageid: 217225,
						ns: 0,
						title: 'Main page',
						revisions: [
							{
								contentformat: 'text/x-wiki',
								contentmodel: 'wikitext',
								content: '#REDIRECT [[Main Page]]\n\n\n{{Redirect shell |\n  {{R from other capitalisation}}\n}}\n[[Category:Main Page| ]]\n[[Category:Protected pages associated with Main Page articles]]'
							}
						]
					},
					{
						pageid: 67192006,
						ns: 2,
						title: 'User:Novem Linguae',
						revisions: [
							{
								contentformat: 'text/x-wiki',
								contentmodel: 'wikitext',
								content: '__NOTOC__'
							}
						]
					}
				]
			}
		};
		const output = {
			'Main page': '#REDIRECT [[Main Page]]\n\n\n{{Redirect shell |\n  {{R from other capitalisation}}\n}}\n[[Category:Main Page| ]]\n[[Category:Protected pages associated with Main Page articles]]',
			'User:Novem Linguae': '__NOTOC__'
		};
		expect( cu.simplifyQueryRevisionsObject( queryRevisionsObject ) ).toStrictEqual( output );
	} );
} );
