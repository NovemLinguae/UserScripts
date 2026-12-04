import { DraftCleanerUtils } from '../modules/DraftCleanerUtils.js';

const utils = new DraftCleanerUtils();

describe( 'maskSyntaxHighlightBlocks and unmaskSyntaxHighlightBlocks', () => {
	test( 'restores multiple blocks after other text is changed', () => {
		const input = 'before <syntaxhighlight>  $&\n</syntaxhighlight> between <syntaxhighlight /> after';
		const { wikicode, protectedBlocks } = utils.maskSyntaxHighlightBlocks( input );
		expect( wikicode ).not.toContain( '<syntaxhighlight' );
		expect( utils.unmaskSyntaxHighlightBlocks( wikicode.replace( 'before', 'changed' ), protectedBlocks ) )
			.toBe( input.replace( 'before', 'changed' ) );
	} );

	test( 'rejects missing or duplicated markers', () => {
		const { wikicode, protectedBlocks } = utils.maskSyntaxHighlightBlocks( 'Text <syntaxhighlight>code</syntaxhighlight>' );
		expect( () => utils.unmaskSyntaxHighlightBlocks( 'Text', protectedBlocks ) )
			.toThrow( 'Unable to preserve syntaxhighlight blocks' );
		expect( () => utils.unmaskSyntaxHighlightBlocks( wikicode + wikicode, protectedBlocks ) )
			.toThrow( 'Unable to preserve syntaxhighlight blocks' );
	} );
} );

describe( 'findFooterStart(wikicode)', () => {
	test( 'finds the start of the final footer after ordinary text', () => {
		const wikicode = 'Text\n{{Uncategorized}}\nMore text\n\n{{Authority control}}\n[[Category:Examples]]\n';
		expect( utils.findFooterStart( wikicode ) ).toBe( wikicode.indexOf( '{{Authority control}}' ) );
	} );

	test( 'returns -1 when no footer ends the text', () => {
		expect( utils.findFooterStart( '{{Uncategorized}}\nMore text' ) ).toBe( -1 );
	} );
} );

describe( 'splitStringUsingMultiplePatterns(string, patterns)', () => {
	test( 'Blank string', () => {
		const string = '';
		const patterns = [ '<ref', '</ref>', '/>' ];
		const output = [ '' ];
		expect( utils.splitStringUsingMultiplePatterns( string, patterns ) ).toStrictEqual( output ); // toStrictEqual for arrays
	} );

	test( 'Zero <ref>s', () => {
		const string = 'Hello. This is a test sentence. This is a test.';
		const patterns = [ '<ref', '</ref>', '/>' ];
		const output = [ 'Hello. This is a test sentence. This is a test.' ];
		expect( utils.splitStringUsingMultiplePatterns( string, patterns ) ).toStrictEqual( output ); // toStrictEqual for arrays
	} );

	test( 'One <ref>, in middle', () => {
		const string = 'Hello. This is a test sentence. <ref>Test ref</ref>. This is a test.';
		const patterns = [ '<ref', '</ref>', '/>' ];
		const output = [ 'Hello. This is a test sentence. ', '<ref>Test ref', '</ref>. This is a test.' ];
		expect( utils.splitStringUsingMultiplePatterns( string, patterns ) ).toStrictEqual( output ); // toStrictEqual for arrays
	} );

	test( 'One <ref>, at start', () => {
		const string = '<ref>Test ref</ref>. This is a test.';
		const patterns = [ '<ref', '</ref>', '/>' ];
		const output = [ '<ref>Test ref', '</ref>. This is a test.' ];
		expect( utils.splitStringUsingMultiplePatterns( string, patterns ) ).toStrictEqual( output ); // toStrictEqual for arrays
	} );

	test( 'One <ref>, at end', () => {
		const string = 'Hello. This is a test sentence. <ref>Test ref</ref>';
		const patterns = [ '<ref', '</ref>', '/>' ];
		const output = [ 'Hello. This is a test sentence. ', '<ref>Test ref', '</ref>' ];
		expect( utils.splitStringUsingMultiplePatterns( string, patterns ) ).toStrictEqual( output ); // toStrictEqual for arrays
	} );

	test( 'Two <ref>s', () => {
		const string = 'Hello. This is a test sentence. <ref>Test ref</ref>. Test. <ref>Test ref</ref>. This is a test.';
		const patterns = [ '<ref', '</ref>', '/>' ];
		const output = [ 'Hello. This is a test sentence. ', '<ref>Test ref', '</ref>. Test. ', '<ref>Test ref', '</ref>. This is a test.' ];
		expect( utils.splitStringUsingMultiplePatterns( string, patterns ) ).toStrictEqual( output ); // toStrictEqual for arrays
	} );
} );

describe( 'surgicalReplaceOutsideTags(regex, replacement, haystack, openingTags, closingTags)', () => {
	test( 'Basic', () => {
		const regex = /test/;
		const replacement = 'test2';
		const haystack = 'Hello. This is a test sentence. <ref>test ref</ref>. test. <ref>test ref</ref>. This is a test.';
		const openingTags = [ '<ref' ];
		const closingTags = [ '</ref>', '/>' ];
		const output = 'Hello. This is a test2 sentence. <ref>test ref</ref>. test2. <ref>test ref</ref>. This is a test2.';
		expect( utils.surgicalReplaceOutsideTags( regex, replacement, haystack, openingTags, closingTags ) ).toBe( output );
	} );
} );

describe( 'surgicalReplaceInsideTags(regex, replacement, haystack, openingTags, closingTags)', () => {
	test( 'Basic', () => {
		const regex = /test/;
		const replacement = 'test2';
		const haystack = 'Hello. This is a test sentence. <ref>test ref</ref>. test. <ref>test ref</ref>. This is a test.';
		const openingTags = [ '<ref' ];
		const closingTags = [ '</ref>', '/>' ];
		const output = 'Hello. This is a test sentence. <ref>test2 ref</ref>. test. <ref>test2 ref</ref>. This is a test.';
		expect( utils.surgicalReplaceInsideTags( regex, replacement, haystack, openingTags, closingTags ) ).toBe( output );
	} );
} );

// TODO: handle nesting

describe( 'escapeRegEx(string)', () => {
	test( '', () => {
		const string = '{|}';
		const output = '\\{\\|\\}'; // backslash is always escaped in JavaScript. so actual output is 1 backslash each, but we have to do 2 backshashes here
		expect( utils.escapeRegEx( string ) ).toBe( output );
	} );
} );

describe( 'findTemplateParameterRanges(wikicode, parameterNames)', () => {
	test( 'Finds supplied names and numbered variants, treating names literally', () => {
		const wikicode = '{{Example | caption = First | caption2 = {{Nested|x=Second}} | file = Third | a.b = Fourth | axb = Fifth}}';
		const ranges = utils.findTemplateParameterRanges( wikicode, [ 'caption', 'a.b' ] );
		expect( ranges.map( ( [ start, end ] ) => wikicode.slice( start, end ).trim() ) )
			.toEqual( [ 'First', '{{Nested|x=Second}}', 'Fourth' ] );
	} );

	test( 'Returns no ranges for an empty list of names', () => {
		expect( utils.findTemplateParameterRanges( '{{Example | caption = Text}}', [] ) ).toEqual( [] );
	} );
} );

describe( 'replaceAll(haystack, needle, replacement)', () => {
	test( 'Normal', () => {
		const haystack = 'Testing. 123.';
		const needle = '.';
		const replacement = '!';
		const output = 'Testing! 123!';
		expect( utils.replaceAll( haystack, needle, replacement ) ).toBe( output );
	} );
} );
