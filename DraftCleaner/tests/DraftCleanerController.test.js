/* global global */
import { DraftCleanerController } from '../modules/DraftCleanerController.js';
import { DraftCleanerTasks } from '../modules/DraftCleanerTasks.js';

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
			[ 'wgPageName', 'Draft:Example_page' ],
			[ 'wgIsProbablyEditable', true ]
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
		[ 'wgNamespaceNumber', -1 ],
		[ 'wgIsProbablyEditable', false ]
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

	describe( 'syntaxhighlight protection', () => {
		test( 'preserves syntaxhighlight blocks throughout the cleanup pipeline', () => {
			const code = '<syntaxhighlight lang="python">\nwhile b != 0:\n    if a > b:\n        a = a - b\n    else:\n        b = b - a\n\n    return a\n</syntaxhighlight>';
			const secondCode = '<SYNTAXHIGHLIGHT lang="text" data-example="a > b">\n  <strong>Text</strong>  [[Example_page]]\n</SYNTAXHIGHLIGHT>';
			const input = `Sample is a writer.\n\n[[File:Example.svg|thumb|Code:\n${ code }]]\n\n${ secondCode }\n\n== References ==\n{{Reflist}}`;
			const output = controller.cleanDraft( input, 118, 'Draft:Sample' );

			expect( output ).toContain( code );
			expect( output ).toContain( `[[File:Example.svg|thumb|Code:\n${ code }]]` );
			expect( output ).toContain( secondCode );
			expect( output ).toContain( "'''Sample''' is a writer." );
		} );

		test( 'rejects an unclosed syntaxhighlight block instead of changing its contents', () => {
			const code = '<syntaxhighlight lang="python">\n    print("hello")\n\n    print("world")';
			expect( () => controller.cleanDraft( `Text.\n\n${ code }`, 118, 'Draft:Sample' ) )
				.toThrow( 'Unclosed syntaxhighlight tag' );
		} );

		test( 'reports syntaxhighlight protection failures instead of claiming no changes were needed', async () => {
			jest.spyOn( controller, 'getWikicode' ).mockResolvedValue( 'Text.\n<syntaxhighlight>  code' );
			const showChanges = jest.spyOn( controller, 'goToShowChangesScreen' );

			await controller.runDraftCleaner( 'Draft:Example_page', 118 );

			expect( mw.notify ).toHaveBeenCalledWith(
				expect.stringContaining( 'Unclosed syntaxhighlight tag' ), { type: 'error' }
			);
			expect( mw.notify ).not.toHaveBeenCalledWith( 'No changes needed!' );
			expect( showChanges ).not.toHaveBeenCalled();
		} );

		test( 'handles a self-closing syntaxhighlight tag before a code block', () => {
			const code = '<syntaxhighlight>\n    value = 1\n</syntaxhighlight>';
			const output = controller.cleanDraft( `<syntaxhighlight />\nText.\n${ code }`, 118, 'Draft:Sample' );

			expect( output ).toContain( '<syntaxhighlight />' );
			expect( output ).toContain( code );
		} );

		test( 'does not treat syntaxhighlight text inside comments or raw tags as an opening tag', () => {
			const input = 'Text.\n<!-- <syntaxhighlight> -->\n<nowiki><syntaxhighlight></nowiki>\n<source lang="html"><syntaxhighlight></source>';
			expect( () => controller.cleanDraft( input, 118, 'Draft:Sample' ) ).not.toThrow();
		} );

		test( 'preserves existing text that resembles a protection marker', () => {
			const input = 'Text \uE0000\uE001.\n<syntaxhighlight>  code</syntaxhighlight>';
			const output = controller.cleanDraft( input, 118, 'Draft:Sample' );
			expect( output ).toContain( 'Text \uE0000\uE001.' );
			expect( output ).toContain( '<syntaxhighlight>  code</syntaxhighlight>' );
		} );

		test( 'fails rather than losing a protected block during cleanup', () => {
			jest.spyOn( DraftCleanerTasks.prototype, 'trimEveryLine' ).mockReturnValue( 'Text.' );
			expect( () => controller.cleanDraft( 'Text.\n<syntaxhighlight>  code</syntaxhighlight>', 118, 'Draft:Sample' ) )
				.toThrow( 'Unable to preserve syntaxhighlight blocks' );
		} );
	} );
} );
