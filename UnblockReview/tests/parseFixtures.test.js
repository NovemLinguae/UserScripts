/** @jest-environment jsdom */ // eslint-disable-line jsdoc/check-tag-names

const { getRecordedParseResponse, recordParseFixtures, requestFor } = require( './parseFixtures.js' );

describe( 'getRecordedParseResponse', () => {
	test.each( [
		[ 'Please reconsider my block.', 'Please reconsider my block.' ],
		[ 'Please read [[Help:Contents|the guide]].', 'Please read the guide.' ],
		[ '{{ping|Example}} Please reconsider.', '@Example: Please reconsider.' ],
		[ 'Please review {{tl|request edit}}.', 'Please review {{request edit}}.' ],
		[ '<small>Please reconsider.</small>{{pb}}\nI will follow the rules.', 'Please reconsider.\nI will follow the rules.' ],
		[
			'<small>Sample form note.</small>{{pb}}\n\'\'\'\'\'Question one?\'\'\'\'\'{{pb}}\nI reverted an edit I believed was vandalism.{{pb}}\n\'\'\'\'\'Question two?\'\'\'\'\'{{pb}}\nI will check sources before reverting again.',
			'Sample form note.\nQuestion one?\nI reverted an edit I believed was vandalism.\nQuestion two?\nI will check sources before reverting again.'
		],
		[
			'\'\'Sample request\'\' with a [[Help:Contents|guide link]].{{pb}}\n* First point\n* Second point {{ping|Example}}',
			'Sample request with a guide link.\nFirst point\nSecond point @Example:'
		],
		[ '{{u|Example}} I used a second account by mistake and have stopped.', 'Example I used a second account by mistake and have stopped.' ]
	] )( 'Replays MediaWiki HTML for %s', async ( text, expected ) => {
		const response = await getRecordedParseResponse( requestFor( text ) );
		const document = new DOMParser().parseFromString( response.parse.text, 'text/html' );
		expect( document.body.textContent.trim() ).toBe( expected );
	} );

	test( 'Rejects missing fixtures and differences in parse context', async () => {
		await expect( getRecordedParseResponse( requestFor( 'A different request.' ) ) ).rejects.toThrow( 'found 0' );
		await expect( getRecordedParseResponse( {
			...requestFor( 'Please reconsider my block.' ),
			title: 'User talk:Another example'
		} ) ).rejects.toThrow( 'found 0' );
		await expect( getRecordedParseResponse( {
			...requestFor( 'Please reconsider my block.' ),
			parser: 'legacy'
		} ) ).rejects.toThrow( 'found 0' );
	} );
} );

describe( 'recordParseFixtures', () => {
	test( 'Records the requests represented in the snapshot file', async () => {
		const fixtures = require( './fixtures/parse-responses.json' );
		const fetch = jest.fn().mockResolvedValue( {
			ok: true,
			json: async () => ( { parse: { text: '<p>Rendered</p>' } } )
		} );
		const timer = jest.spyOn( window, 'setTimeout' ).mockImplementation( ( callback ) => {
			callback();
		} );
		try {
			const recorded = await recordParseFixtures( fetch );
			expect( recorded.map( ( fixture ) => ( { name: fixture.name, request: fixture.request } ) ) )
				.toEqual( fixtures.map( ( fixture ) => ( { name: fixture.name, request: fixture.request } ) ) );
			expect( fetch ).toHaveBeenCalledTimes( fixtures.length );
			expect( timer ).toHaveBeenCalledTimes( fixtures.length - 1 );
		} finally {
			timer.mockRestore();
		}
	} );

	test( 'Reports HTTP and MediaWiki errors rather than recording them', async () => {
		await expect( recordParseFixtures( async () => ( { ok: false, status: 503 } ) ) )
			.rejects.toThrow( 'HTTP 503' );
		await expect( recordParseFixtures( async () => ( {
			ok: true,
			json: async () => ( { error: { code: 'parse-error' } } )
		} ) ) ).rejects.toThrow( 'parse-error' );
	} );
} );
