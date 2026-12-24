/* global global */

const { ControllerUtils } = require( '../modules/ControllerUtils.js' );
const { GANReviewController } = require( '../modules/GANReviewController.js' );
const { GARCloserController } = require( '../modules/GARCloserController.js' );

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

describe.each( [
	[ 'GANReviewController', GANReviewController ],
	[ 'GARCloserController', GARCloserController ]
] )( '%s makeEdit( title, editSummary, wikicode )', ( name, Controller ) => {
	let controller, api;
	beforeEach( () => {
		// don't actually wait between retries
		jest.spyOn( global, 'setTimeout' ).mockImplementation( ( callback ) => callback() );
		api = { post: jest.fn(), postWithToken: jest.fn() };
		global.mw = { Api: jest.fn( () => api ) };
		controller = new Controller();
		controller.cu = cu;
	} );

	afterEach( () => {
		jest.restoreAllMocks();
		delete global.mw;
	} );

	test( 'Should return the newest revision ID if the edit was saved but the response got lost', async () => {
		api.postWithToken
			.mockReturnValueOnce( rejectLikeMwApi( 'http', { textStatus: 'error' } ) )
			.mockResolvedValue( { edit: { result: 'Success', nochange: true } } );
		api.post.mockResolvedValue( { query: { pages: [ { revisions: [ { revid: 123 } ] } ] } } );
		await expect( controller.makeEdit( 'Talk:Abc', 'summary', 'text' ) ).resolves.toBe( 123 );
		expect( api.postWithToken ).toHaveBeenCalledTimes( 2 );
	} );

	test( 'Should return undefined for an ordinary null edit', async () => {
		api.postWithToken.mockResolvedValue( { edit: { result: 'Success', nochange: true } } );
		await expect( controller.makeEdit( 'Talk:Abc', 'summary', 'text' ) ).resolves.toBeUndefined();
	} );
} );
