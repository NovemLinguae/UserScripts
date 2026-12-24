const { retryOnEditConflict } = require( '../modules/retryOnEditConflict.js' );
const { GARCloserController } = require( '../modules/GARCloserController.js' );
const { GARCloserWikicodeGenerator } = require( '../modules/GARCloserWikicodeGenerator.js' );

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

	test( 'Should keep the other person\'s edit to the WP:GA subpage', async () => {
		const controller = new GARCloserController();
		controller.wg = new GARCloserWikicodeGenerator();
		controller.pushStatus = jest.fn();
		controller.parentArticle = 'National Rally';
		controller.gaListTitle = 'Wikipedia:Good articles/Social sciences and society';
		controller.getWikicode = jest.fn()
			.mockResolvedValueOnce( '[[National Rally]]\n[[University of Miami]]\n[[Zebra]]\n' )
			.mockResolvedValueOnce( '[[National Rally]]\n[[Zebra]]\n' );
		controller.makeEdit = jest.fn().mockRejectedValueOnce( 'editconflict' ).mockResolvedValue( 123 );
		await retryOnEditConflict( () => controller.processDelistForGAList() );
		expect( controller.makeEdit.mock.calls[ 1 ][ 2 ] ).toBe( '[[Zebra]]\n' );
		expect( controller.gaListRevisionID ).toBe( 123 );
	} );
} );
