const { WikicodeUtils } = require( '../modules/WikicodeUtils.js' );

/* eslint-disable quotes */

const wu = new WikicodeUtils();

describe( 'regExEscape(string)', () => {
	test( 'Nothing to escape', () => {
		const string = 'Test Test';
		const output = 'Test Test';
		expect( wu.regExEscape( string ) ).toBe( output );
	} );

	test( 'Escape {', () => {
		const string = 'Test{Test';
		const output = 'Test\\{Test';
		expect( wu.regExEscape( string ) ).toBe( output );
	} );
} );

describe( 'firstTemplateInsertCode(wikicode, templateNameRegExNoDelimiters, codeToInsert)', () => {
	test( '{{Article history}}', () => {
		const wikicode =
`{{Article history
|action1=FAC
|action1date=14 January 2004
|action1link=Wikipedia:Featured_article_candidates/Archived_nominations/Index/June_2003_to_January_2004#Bacteria
|action1result=failed
|action1oldid=47350127
}}`;
		const templateNameRegExNoDelimiters = 'Article ?history';
		const codeToInsert =
`|action2 = GAN
|action2date = ~~~~~
|action2link = Talk:Agriculture/GA2
|action2result = listed
|currentstatus = GA
|topic = Natural Sciences`;
		const output =
`{{Article history
|action1=FAC
|action1date=14 January 2004
|action1link=Wikipedia:Featured_article_candidates/Archived_nominations/Index/June_2003_to_January_2004#Bacteria
|action1result=failed
|action1oldid=47350127
|action2 = GAN
|action2date = ~~~~~
|action2link = Talk:Agriculture/GA2
|action2result = listed
|currentstatus = GA
|topic = Natural Sciences
}}`;
		expect( wu.firstTemplateInsertCode( wikicode, templateNameRegExNoDelimiters, codeToInsert ) ).toBe( output );
	} );

	test( 'should be case insensitive', () => {
		const wikicode =
`{{ArticleHistory
|topic = Physics and astronomy
}}
`;
		const templateNameRegExNoDelimiters = 'Article ?history';
		const codeToInsert =
`|action12 = GAN
|action12date = ~~~~~
|action12link = Talk:SpaceX Starship/GA1
|action12result = failed
|currentstatus = DGA`;
		const output =
`{{ArticleHistory
|topic = Physics and astronomy
|action12 = GAN
|action12date = ~~~~~
|action12link = Talk:SpaceX Starship/GA1
|action12result = failed
|currentstatus = DGA
}}
`;
		expect( wu.firstTemplateInsertCode( wikicode, templateNameRegExNoDelimiters, codeToInsert ) ).toBe( output );
	} );
} );

describe( 'firstTemplateGetParameterValue(wikicode, template, parameter)', () => {
	test( 'param exists', () => {
		const wikicode =
`{{Article history
|action1=AFD
|action1date=6 June 2007
|action1link=Wikipedia:Articles for deletion/Cow tipping
|action1result=kept

|action2=GAN
|action2date=~~~~~
|action2link=Talk:Cow tipping/GA1
|action2result=listed
|currentstatus=GA
|topic=agriculture
}}`;
		const template = 'Article history';
		const parameter = 'topic';
		const output = 'agriculture';
		expect( wu.firstTemplateGetParameterValue( wikicode, template, parameter ) ).toBe( output );
	} );

	test( 'param does not exist', () => {
		const wikicode =
`{{Article history
|action1=AFD
|action1date=6 June 2007
|action1link=Wikipedia:Articles for deletion/Cow tipping
|action1result=kept
}}`;
		const template = 'Article history';
		const parameter = 'topic';
		const output = null;
		expect( wu.firstTemplateGetParameterValue( wikicode, template, parameter ) ).toBe( output );
	} );

	test( 'ignores templates wrapped in <nowiki>', () => {
		const wikicode = '<nowiki>{{Article history|topic=test1}}</nowiki>{{Article history|topic=test2}}';
		const template = 'Article history';
		const parameter = 'topic';
		const output = 'test2';
		expect( wu.firstTemplateGetParameterValue( wikicode, template, parameter ) ).toBe( output );
	} );

	test( 'ignores {{{params}}}', () => {
		const wikicode = '{{{Article history|topic=test1}}}{{Article history|topic=test2}}';
		const template = 'Article history';
		const parameter = 'topic';
		const output = 'test2';
		expect( wu.firstTemplateGetParameterValue( wikicode, template, parameter ) ).toBe( output );
	} );

	test( 'doesn\'t get confused by nested templates', () => {
		const wikicode = '{{Article history|oldtopic={{Article history|topic=test1}}|topic=test2}}';
		const template = 'Article history';
		const parameter = 'topic';
		const output = 'test2';
		expect( wu.firstTemplateGetParameterValue( wikicode, template, parameter ) ).toBe( output );
	} );
} );

describe( 'firstTemplateDeleteParameter(wikicode, template, parameter)', () => {
	test( 'param exists', () => {
		const wikicode =
`{{Article history
|action1=AFD
|action1date=6 June 2007
|action1link=Wikipedia:Articles for deletion/Cow tipping
|action1result=kept

|action2=GAN
|action2date=~~~~~
|action2link=Talk:Cow tipping/GA1
|action2result=listed
|currentstatus=GA
|topic=agriculture
}}`;
		const template = 'Article history';
		const parameter = 'topic';
		const output =
`{{Article history
|action1=AFD
|action1date=6 June 2007
|action1link=Wikipedia:Articles for deletion/Cow tipping
|action1result=kept

|action2=GAN
|action2date=~~~~~
|action2link=Talk:Cow tipping/GA1
|action2result=listed
|currentstatus=GA
}}`;
		expect( wu.firstTemplateDeleteParameter( wikicode, template, parameter ) ).toBe( output );
	} );

	test( 'param does not exist', () => {
		const wikicode =
`{{Article history
|action1=AFD
|action1date=6 June 2007
|action1link=Wikipedia:Articles for deletion/Cow tipping
|action1result=kept
}}`;
		const template = 'Article history';
		const parameter = 'topic';
		const output =
`{{Article history
|action1=AFD
|action1date=6 June 2007
|action1link=Wikipedia:Articles for deletion/Cow tipping
|action1result=kept
}}`;
		expect( wu.firstTemplateDeleteParameter( wikicode, template, parameter ) ).toBe( output );
	} );

	test( 'edge case', () => {
		const wikicode =
`{{Article history
|action1=FAC
|action1date=14 January 2004
|action1link=Wikipedia:Featured_article_candidates/Archived_nominations/Index/June_2003_to_January_2004#Bacteria
|action1result=failed
|action1oldid=47350127
|currentstatus=FFAC
}}`;
		const template = 'Article history';
		const parameter = 'currentstatus';
		const output =
`{{Article history
|action1=FAC
|action1date=14 January 2004
|action1link=Wikipedia:Featured_article_candidates/Archived_nominations/Index/June_2003_to_January_2004#Bacteria
|action1result=failed
|action1oldid=47350127
}}`;
		expect( wu.firstTemplateDeleteParameter( wikicode, template, parameter ) ).toBe( output );
	} );
} );

describe( 'determineNextActionNumber(talkWikicode)', () => {
	test( '1', () => {
		const talkWikicode =
`{{Article history
|action1=FAC
|action1date=14 January 2004
|action1link=Wikipedia:Featured_article_candidates/Archived_nominations/Index/June_2003_to_January_2004#Bacteria
|action1result=failed
|action1oldid=47350127
}}`;
		const output = 2;
		expect( wu.determineNextActionNumber( talkWikicode ) ).toBe( output );
	} );

	test( '2', () => {
		const talkWikicode =
`{{Article history
|action1=FAC
|action1date=14 January 2004
|action1link=Wikipedia:Featured_article_candidates/Archived_nominations/Index/June_2003_to_January_2004#Bacteria
|action1result=failed
|action1oldid=47350127

|action2=GAN
|action2date=August 11 2006
|action2result=listed
|action2oldid=68920418
}}`;
		const output = 3;
		expect( wu.determineNextActionNumber( talkWikicode ) ).toBe( output );
	} );
} );

describe( 'removeTemplate( templateName, wikicode )', () => {
	it( '0 templates', () => {
		const templateName = 'GA';
		const wikicode = `Test`;
		const expected = `Test`;
		expect( wu.removeTemplate( templateName, wikicode ) ).toBe( expected );
	} );

	it( '1 template', () => {
		const templateName = 'GA';
		const wikicode = `Test {{GA}}`;
		const expected = `Test `;
		expect( wu.removeTemplate( templateName, wikicode ) ).toBe( expected );
	} );

	it( '1 template with params', () => {
		const templateName = 'GA';
		const wikicode = `Test {{GA|date=2025-12-20}}`;
		const expected = `Test `;
		expect( wu.removeTemplate( templateName, wikicode ) ).toBe( expected );
	} );

	it( '1 template with params, multi line', () => {
		const templateName = 'GA';
		const wikicode =
`Test {{GA
|date=2025-12-20
}}`;
		const expected = `Test `;
		expect( wu.removeTemplate( templateName, wikicode ) ).toBe( expected );
	} );

	it( '1 template with params + nested template', () => {
		const templateName = 'GA';
		const wikicode = `Test {{GA|date={{formatdate|2025-12-20}}}}`;
		const expected = `Test `;
		expect( wu.removeTemplate( templateName, wikicode ) ).toBe( expected );
	} );
} );

describe( 'getLogErrorWikicode( error )', () => {
	test( 'Should return nothing if there is no error', () => {
		expect( wu.getLogErrorWikicode( undefined ) ).toBe( '' );
		expect( wu.getLogErrorWikicode( false ) ).toBe( '' );
	} );

	test( 'Should not let the error close the <syntaxhighlight> tag', () => {
		expect( wu.getLogErrorWikicode( new Error( 'a</syntaxhighlight>b' ) ) )
			.toBe( '<span style="color: red; font-weight: bold;">ERROR:</span> <syntaxhighlight inline>Error: a< /syntaxhighlight>b</syntaxhighlight>. ' );
	} );
} );

describe( 'getLogDiffWikicode( revisionID, label )', () => {
	test( 'Should link to the diff', () => {
		expect( wu.getLogDiffWikicode( 123, 'Talk' ) ).toBe( '[[Special:Diff/123|[Talk]]]' );
	} );

	test( 'Should return nothing if there is no revision ID', () => {
		expect( wu.getLogDiffWikicode( undefined, 'Talk' ) ).toBe( '' );
	} );
} );
