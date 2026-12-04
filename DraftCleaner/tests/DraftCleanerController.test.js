/* global global */
import { DraftCleanerController } from '../modules/DraftCleanerController.js';

describe( 'DraftCleanerController', () => {
	let controller;
	let config;
	let on;

	beforeEach( () => {
		controller = new DraftCleanerController();
		config = new Map( [
			[ 'wgAction', 'view' ],
			[ 'wgDiffNewId', null ],
			[ 'wgNamespaceNumber', 118 ],
			[ 'wgPageName', 'Draft:Example_page' ]
		] );
		on = jest.fn();
		global.mw = {
			config: { get: ( key ) => config.get( key ) },
			util: { addPortletLink: jest.fn() },
			notify: jest.fn()
		};
		global.$ = jest.fn( () => ( { on } ) );
		global.window = {};
	} );

	afterEach( () => {
		jest.restoreAllMocks();
		delete global.mw;
		delete global.$;
		delete global.window;
	} );

	test.each( [
		[ 'wgAction', 'edit' ],
		[ 'wgDiffNewId', 123 ],
		[ 'wgNamespaceNumber', -1 ]
	] )( 'does not add a link when %s is %s', ( key, value ) => {
		config.set( key, value );
		controller.execute();
		expect( mw.util.addPortletLink ).not.toHaveBeenCalled();
	} );

	test( 'adds the configured link and runs only once when clicked repeatedly', async () => {
		window.draftCleanerPutInMoreMenu = true;
		const run = jest.spyOn( controller, 'runDraftCleaner' ).mockResolvedValue();
		controller.execute();

		expect( mw.util.addPortletLink ).toHaveBeenCalledWith( 'p-cactions', '#', 'Run DraftCleaner', 'DraftCleanerLink' );
		expect( $ ).toHaveBeenCalledWith( '#DraftCleanerLink' );
		const click = on.mock.calls[ 0 ][ 1 ];
		await click();
		await click();
		expect( run ).toHaveBeenCalledTimes( 1 );
		expect( run ).toHaveBeenCalledWith( 'Draft:Example_page', 118 );
	} );

	test.each( [
		[ 'changed', 'Cleaned text', true ],
		[ 'unchanged', 'Original text', false ]
	] )( 'handles %s draft text', async ( description, cleanedText, needsChanges ) => {
		jest.spyOn( controller, 'getWikicode' ).mockResolvedValue( 'Original text' );
		const clean = jest.spyOn( controller, 'cleanDraft' ).mockReturnValue( cleanedText );
		const showChanges = jest.spyOn( controller, 'goToShowChangesScreen' ).mockImplementation( () => {} );

		await controller.runDraftCleaner( 'Draft:Example_page', 118 );

		expect( controller.getWikicode ).toHaveBeenCalledWith( 'Draft:Example_page' );
		expect( clean ).toHaveBeenCalledWith( 'Original text', 118, 'Draft:Example page' );
		if ( needsChanges ) {
			expect( showChanges ).toHaveBeenCalledWith(
				'Draft:Example_page', cleanedText, 'clean up ([[User:Novem Linguae/Scripts/DraftCleaner.js|DraftCleaner]])'
			);
		} else {
			expect( showChanges ).not.toHaveBeenCalled();
			expect( mw.notify ).toHaveBeenCalledWith( 'No changes needed!' );
		}
	} );

	test.each( Object.entries( {
		'adds references and bolds the title': {
			inputWikitext: 'Sample is a writer.',
			namespace: 118,
			title: 'Draft:Sample',
			expectedWikitext: "'''Sample''' is a writer.\n\n== References ==\n{{Reflist}}"
		},
		'preserves footer placement and disables categories': {
			inputWikitext: 'Sample is a writer.<ref>Source</ref>\n\n{{Authority control}}\n[[Category:Example]]',
			namespace: 118,
			title: 'Draft:Sample',
			expectedWikitext: "'''Sample''' is a writer.<ref>Source</ref>\n\n== References ==\n{{Reflist}}\n\n{{Authority control}}\n[[:Category:Example]]"
		}
	} ) )( 'runs the cleanup pipeline (multiple tasks): %s', ( description, { inputWikitext, namespace, title, expectedWikitext } ) => {
		expect( controller.cleanDraft( inputWikitext, namespace, title ) ).toBe( expectedWikitext );
	} );
} );
