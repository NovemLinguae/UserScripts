const { retryOnEditConflict } = require( '../modules/ControllerUtils.js' );

describe( 'retryOnEditConflict( step, maxAttempts )', () => {
	test( 'Should run the step again after an edit conflict', async () => {
		const step = jest.fn().mockRejectedValueOnce( 'editconflict' ).mockResolvedValue( 'done' );
		await expect( retryOnEditConflict( step ) ).resolves.toBe( 'done' );
		expect( step ).toHaveBeenCalledTimes( 2 );
	} );

	test( 'Should give up after maxAttempts', async () => {
		const step = jest.fn().mockRejectedValue( 'editconflict' );
		await expect( retryOnEditConflict( step, 3 ) ).rejects.toBe( 'editconflict' );
		expect( step ).toHaveBeenCalledTimes( 3 );
	} );

	test( 'Should not retry other errors', async () => {
		const step = jest.fn().mockRejectedValue( 'protectedpage' );
		await expect( retryOnEditConflict( step ) ).rejects.toBe( 'protectedpage' );
		expect( step ).toHaveBeenCalledTimes( 1 );
	} );
} );
