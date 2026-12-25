import { ControllerUtils } from './ControllerUtils';
import { GARCloserHTMLGenerator } from './GARCloserHTMLGenerator';
import { GARCloserWikicodeGenerator } from './GARCloserWikicodeGenerator';

export class GARCloserController {
	/**
	 * @param {GARCloserWikicodeGenerator} wg
	 * @param {GARCloserHTMLGenerator} hg
	 * @param {ControllerUtils} cu
	 */
	async execute( wg, hg, cu ) {
		this.wg = wg;
		this.hg = hg;
		this.cu = cu;

		this.scriptLogTitle = 'User:Novem Linguae/Scripts/GANReviewTool/GARLog';
		this.editSummarySuffix = ' ([[User:Novem Linguae/Scripts/GANReviewTool|GANReviewTool]])';

		this.garPageTitle = mw.config.get( 'wgPageName' ); // includes namespace, underscores instead of spaces
		this.garPageTitle = this.garPageTitle.replace( /_/g, ' ' ); // underscores to spaces. prevents some bugs later

		if ( !this.shouldRunOnThisPageQuickChecks() ) {
			return;
		}

		this.parentArticle = await this.confirmGARAndGetArticleName();
		if ( !this.parentArticle ) {
			return;
		}
		this.talkPageTitle = `Talk:${ this.parentArticle }`;

		const hasATOP = await this.hasATOP( this.garPageTitle );
		if ( hasATOP ) {
			return;
		}

		const hasGARLinkTemplate = await this.hasGARLinkTemplate( this.talkPageTitle );
		const isMissingHeading = !this.isCommunityAssessment() && !await this.hasGAReassessmentHeading( this.garPageTitle );
		if ( !hasGARLinkTemplate && isMissingHeading ) {
			// Nothing suggests that this is a GAR. It's probably a GAN review.
			return;
		}

		mw.util.addCSS( hg.getCSS() );

		if ( !hasGARLinkTemplate ) {
			await this.showMissingLinkMessage();
			return;
		}

		if ( isMissingHeading ) {
			$( '#mw-content-text' ).prepend( hg.getMissingHeadingHTML() );
			return;
		}

		// place HTML on page
		$( '#mw-content-text' ).prepend( hg.getHTML() );

		$( '#GARCloser-Keep' ).on( 'click', async () => {
			await this.clickKeep();
		} );

		$( '#GARCloser-Delist' ).on( 'click', async () => {
			await this.clickDelist();
		} );
	}

	/**
	 * Tell the user why the form isn't being shown, and give them the wikicode that will fix it
	 */
	async showMissingLinkMessage() {
		const garOpenedTimestamp = await this.getCreationTimestamp( this.garPageTitle );
		const garLinkWikicode = this.wg.getGARLinkTemplate( this.garPageTitle, garOpenedTimestamp, this.isCommunityAssessment() );
		$( '#mw-content-text' ).prepend( this.hg.getMissingLinkHTML() );
		$( '#GARCloser-GARLinkWikicode' ).text( garLinkWikicode );
		$( '#GARCloser-TalkPageLink' )
			.attr( 'href', mw.util.getUrl( this.talkPageTitle ) )
			.text( this.talkPageTitle );
	}

	async clickKeep() {
		// TODO: {{subst:GAR/result|result=outcome}} ~~~~ ? Ask Femke. May need to check if user already did it. Would do for both keep and delist.

		try {
			this.editSummary = `close GAR [[${ this.garPageTitle }]] as keep` + this.editSummarySuffix;
			this.deactivateBothButtons();
			this.message = $( '#GARCloser-Message' ).val();
			await this.cu.retryOnEditConflict( () => this.processKeepForGARPage() );
			await this.cu.retryOnEditConflict( () => this.processKeepForTalkPage() );
			if ( this.isCommunityAssessment() ) {
				await this.cu.retryOnEditConflict( () => this.makeCommunityAssessmentLogEntry() );
				await this.makeSureCategoryPageHasWikitext();
			}
			// await this.makeScriptLogEntry( 'keep' );
			this.pushStatus( 'Done! Reloading...' );
			location.reload();
		} catch ( err ) {
			this.error = err;
			console.error( err );
			// this.editSummary += ' cc [[User:Novem Linguae]]';
			await this.makeScriptLogEntry( 'keep' );
			this.pushStatus( `An error occurred :( Details: ${ this.error }`, 'GARCloserTool-ErrorNotice' );
		}
	}

	async clickDelist() {
		try {
			this.editSummary = `close GAR [[${ this.garPageTitle }]] as delist` + this.editSummarySuffix;
			if ( !this.apiMode ) {
				this.deactivateBothButtons();
				this.message = $( '#GARCloser-Message' ).val();
			}
			await this.determineGAListTitle(); // do this before making any edits, so that a bad |topic= doesn't result in a half completed delisting
			await this.cu.retryOnEditConflict( () => this.processDelistForGARPage() );
			await this.cu.retryOnEditConflict( () => this.processDelistForTalkPage() );
			await this.cu.retryOnEditConflict( () => this.processDelistForArticle() );
			await this.cu.retryOnEditConflict( () => this.processDelistForGAList() );
			if ( this.isCommunityAssessment() ) {
				await this.cu.retryOnEditConflict( () => this.makeCommunityAssessmentLogEntry() );
				await this.makeSureCategoryPageHasWikitext();
			}
			// await this.makeScriptLogEntry( 'delist' );
			if ( !this.apiMode ) {
				this.pushStatus( 'Done! Reloading...' );
				location.reload();
			}
		} catch ( err ) {
			this.error = err;
			console.error( err );
			// this.editSummary += ' cc [[User:Novem Linguae]]';
			await this.makeScriptLogEntry( 'delist' );
			this.pushStatus( `An error occurred :( Details: ${ this.error }`, 'GARCloserTool-ErrorNotice' );
		}

		if ( this.apiMode && this.error ) {
			throw new Error( this.error );
		}
	}

	/**
	 * Used by MassGARController. Does the same thing as this.clickDelist(), but with JQuery calls fixed to target MassGARController, no refresh of the page at the end of the task, 10 second edit delay for API etiquette reasons, and re-throwing any caught errors.
	 */
	async delistAPI( reassessmentPageTitle, editSummarySuffix, editThrottleInSeconds, message, wg, cu ) {
		this.apiMode = true;
		this.editThrottleInSeconds = editThrottleInSeconds;
		this.editSummarySuffix = ` - ${ editSummarySuffix }`;
		this.garPageTitle = reassessmentPageTitle;
		this.message = message;
		this.wg = wg;
		this.cu = cu;

		this.parentArticle = this.getIndividualReassessmentParentArticle( this.garPageTitle );
		this.talkPageTitle = `Talk:${ this.parentArticle }`;
		this.scriptLogTitle = 'User:Novem Linguae/Scripts/GANReviewTool/GARLog';

		await this.clickDelist();
	}

	async getRevisionIDOfNewestRevision( pageTitle ) {
		const api = new mw.Api();
		const params = {
			action: 'query',
			format: 'json',
			prop: 'revisions',
			titles: pageTitle,
			formatversion: '2',
			rvlimit: '1',
			rvdir: 'older'
		};
		const result = await this.cu.retryApiRequest( () => api.post( params ) );
		if ( result.query.pages[ 0 ].missing ) {
			throw new Error( 'getRevisionIDOfNewestRevision: Page appears to have zero revisions' );
		}
		const revisionID = result.query.pages[ 0 ].revisions[ 0 ].revid;
		return revisionID;
	}

	/**
	 * @return {Promise<string>} When the page's first revision was saved. Example: "2026-11-11T17:27:00Z"
	 */
	async getCreationTimestamp( pageTitle ) {
		const api = new mw.Api();
		const params = {
			action: 'query',
			format: 'json',
			prop: 'revisions',
			titles: pageTitle,
			formatversion: '2',
			rvprop: 'timestamp',
			rvlimit: '1',
			rvdir: 'newer'
		};
		const result = await this.cu.retryApiRequest( () => api.post( params ) );
		return result.query.pages[ 0 ].revisions[ 0 ].timestamp;
	}

	async hasGARLinkTemplate( title ) {
		const wikicode = await this.getWikicode( title );
		return Boolean( wikicode.match( /\{\{GAR\/link/i ) );
	}

	async hasGAReassessmentHeading( title ) {
		const wikicode = await this.getWikicode( title );
		return Boolean( wikicode.match( /== *GA Reassessment *==/i ) );
	}

	async hasGAReviewHeading( title ) {
		const wikicode = await this.getWikicode( title );
		return Boolean( wikicode.match( /== *GA Review *==/i ) );
	}

	async hasATOP( title ) {
		const wikicode = await this.getWikicode( title );
		return Boolean( wikicode.match( /\{\{Atop/i ) );
		// TODO: don't match a small ATOP, must be ATOP of entire talk page
	}

	deactivateBothButtons() {
		$( '#GARCloser-Keep' ).prop( 'disabled', true );
		$( '#GARCloser-Delist' ).prop( 'disabled', true );
	}

	async processKeepForGARPage() {
		this.pushStatus( 'Place {{atop}} on GAR page. Replace {{GAR/current}} if present.' );
		let wikicode = await this.getWikicode( this.garPageTitle );
		wikicode = this.wg.processKeepForGARPage( wikicode, this.message, this.isCommunityAssessment() );
		this.garPageRevisionID = await this.makeEdit( this.garPageTitle, this.editSummary, wikicode );
		if ( this.garPageRevisionID === undefined ) {
			throw new Error( 'Generated wikicode and page wikicode were identical, resulting in a null edit.' );
		}
	}

	async processDelistForGARPage() {
		this.pushStatus( 'Place {{atop}} on GAR page' );
		let wikicode = await this.getWikicode( this.garPageTitle );
		wikicode = this.wg.processDelistForGARPage( wikicode, this.message, this.isCommunityAssessment() );
		this.garPageRevisionID = await this.makeEdit( this.garPageTitle, this.editSummary, wikicode );
		if ( this.garPageRevisionID === undefined ) {
			throw new Error( 'Generated wikicode and page wikicode were identical, resulting in a null edit.' );
		}
	}

	async processKeepForTalkPage() {
		this.pushStatus( 'Remove {{GAR/link}} from talk page, and update {{Article history}}' );
		let wikicode = await this.getWikicode( this.talkPageTitle );
		const oldid = await this.getRevisionIDOfNewestRevision( this.parentArticle );
		wikicode = this.wg.processKeepForTalkPage( wikicode, this.garPageTitle, this.talkPageTitle, oldid );
		this.talkRevisionID = await this.makeEdit( this.talkPageTitle, this.editSummary, wikicode );
		if ( this.talkRevisionID === undefined ) {
			throw new Error( 'Generated wikicode and page wikicode were identical, resulting in a null edit.' );
		}
	}

	isCommunityAssessment() {
		if ( this.garPageTitle.startsWith( 'Wikipedia:Good article reassessment/' ) ) {
			return true;
		}
		return false;
	}

	async makeCommunityAssessmentLogEntry() {
		this.pushStatus( 'Add entry to community assessment log' );

		// figure out newest GAR community assessment log (the "archive")
		this.archiveTitle = await this.getHighestNumberedPage( 'Wikipedia:Good article reassessment/Archive ' );
		// TODO: handle no existing log pages at all

		// count # of entries in newest GAR community assessment log (the "archive")
		let archiveOldWikicode = await this.getWikicode( this.archiveTitle );
		const garTemplateCount = this.countGARTemplates( archiveOldWikicode );

		// do we need to start a new archive page?
		const maximumNumberOfHeadingsAllowedInArchive = 82;
		let isNewArchive = false;
		if ( garTemplateCount >= maximumNumberOfHeadingsAllowedInArchive ) {
			this.archiveTitle = this.incrementArchiveTitle( this.archiveTitle );
			isNewArchive = true;
			archiveOldWikicode = '';
			await this.incrementGARArchiveTemplate( this.archiveTitle );
		}

		// add log entry
		const archiveNewWikicode = this.wg.makeCommunityAssessmentLogEntry(
			this.garPageTitle,
			archiveOldWikicode,
			isNewArchive,
			this.archiveTitle
		);
		this.garLogRevisionID = await this.makeEdit( this.archiveTitle, this.editSummary, archiveNewWikicode );
		if ( this.garLogRevisionID === undefined ) {
			throw new Error( 'Generated wikicode and page wikicode were identical, resulting in a null edit.' );
		}
	}

	async makeSureCategoryPageHasWikitext() {
		// use this.archiveTitle to figure out our current GAR archive #
		const archiveNumber = this.archiveTitle.match( /\d+$/ );

		// read the wikicode for Category:GAR/#
		const categoryTitle = `Category:GAR/${ archiveNumber }`;
		const categoryWikicode = await this.getWikicodeAndDoNotThrowError( categoryTitle );

		// if the category has no wikitext, add some boilerplate wikitext, so the category isn't a red link
		if ( !categoryWikicode ) {
			const newWikicode =
`{{Wikipedia category}}

[[Category:Wikipedia good article reassessment]]
`;
			this.categoryRevisionID = await this.makeEdit( categoryTitle, this.editSummary, newWikicode );
		}
	}

	async incrementGARArchiveTemplate( archiveTitle ) {
		this.pushStatus( 'Update count at Template:GARarchive' );
		const wikicode = await this.getWikicode( 'Template:GARarchive' );
		const newTemplateWikicode = this.wg.setGARArchiveTemplate( archiveTitle, wikicode );
		this.garArchiveTemplateRevisionID = await this.makeEdit( 'Template:GARarchive', this.editSummary, newTemplateWikicode );
		if ( this.garArchiveTemplateRevisionID === undefined ) {
			throw new Error( 'Generated wikicode and page wikicode were identical, resulting in a null edit.' );
		}
	}

	/**
	 * Takes a Wikipedia page name with a number on the end, and returns that page name with the number on the end incremented by one. Example: "Wikipedia:Good article reassessment/Archive 67" -> "Wikipedia:Good article reassessment/Archive 68"
	 */
	incrementArchiveTitle( title ) {
		let number = title.match( /\d{1,}$/ );
		number++;
		const titleWithNoNumber = title.replace( /\d{1,}$/, '' );
		return titleWithNoNumber + number.toString();
	}

	/**
	 * Counts number of times "{{Wikipedia:Good article reassessment/" occurs in wikicode.
	 */
	countGARTemplates( wikicode ) {
		return this.countOccurrencesInString( /\{\{Wikipedia:Good article reassessment\//g, wikicode );
	}

	/**
	 * @copyright Lorenz Lo Sauer, CC BY-SA 4.0, https://stackoverflow.com/a/10671743/3480193
	 * @param {RegExp} needleRegEx Make sure to set the /g parameter.
	 */
	countOccurrencesInString( needleRegEx, haystack ) {
		return ( haystack.match( needleRegEx ) || [] ).length;
	}

	/**
	 * @param {'keep'|'delist'} keepOrDelist
	 */
	async makeScriptLogEntry( keepOrDelist ) {
		this.pushStatus( 'Add entry to GARCloser debug log' );
		const username = mw.config.get( 'wgUserName' );
		const wikicode = this.wg.makeScriptLogEntryToAppend(
			username,
			keepOrDelist,
			this.garPageTitle,
			this.garPageRevisionID,
			this.talkRevisionID,
			this.articleRevisionID,
			this.gaListRevisionID,
			this.garLogRevisionID,
			this.garArchiveTemplateRevisionID,
			this.error,
			this.categoryRevisionID
		);
		await this.appendToPage( this.scriptLogTitle, this.editSummary, wikicode );
	}

	async determineGAListTitle() {
		this.pushStatus( 'Determine which list of good articles the article is in' );
		const wikicode = await this.getWikicode( this.talkPageTitle );
		const topic = this.wg.getTopicFromTalkPageWikicode( wikicode );
		this.gaListTitle = await this.getGAListTitleFromTopic( topic );
		if ( !this.gaListTitle ) {
			throw new Error( 'Unable to determine WP:GA subpage. Is the |topic= on the article\'s talk page correct? No edits were made. Please fix the |topic= in the {{GA}} or {{Article history}} template, then try again.' );
		}
	}

	/**
	 * Uses {{GA/Topic}}, which looks up the topic in Module:Good article topics/data. That way, we don't have to keep our own copy of the list of topics.
	 *
	 * @param {string} topic Example: "Football"
	 * @return {Promise<string|undefined>} Example: "Wikipedia:Good articles/Sports and recreation". Undefined if the topic isn't recognized.
	 */
	async getGAListTitleFromTopic( topic ) {
		const api = new mw.Api();
		const params = {
			action: 'expandtemplates',
			text: `{{GA/Topic|1=${ topic }}}`,
			prop: 'wikitext',
			format: 'json',
			formatversion: '2'
		};
		const result = await this.cu.retryApiRequest( () => api.post( params ) );
		const subpage = result.expandtemplates.wikitext.trim();
		// {{GA/Topic}} returns an empty string if it doesn't recognize the topic. If the template or module is broken, it returns HTML or a wikilink instead of a subpage name.
		if ( !subpage || /[<>[\]{}|]/.test( subpage ) ) {
			return undefined;
		}
		return `Wikipedia:Good articles/${ subpage }`;
	}

	async processDelistForTalkPage() {
		this.pushStatus( 'Remove {{GAR/link}} from talk page, update {{Article history}}, remove |class=GA' );
		let wikicode = await this.getWikicode( this.talkPageTitle );

		const oldid = await this.getRevisionIDOfNewestRevision( this.parentArticle );
		wikicode = this.wg.processDelistForTalkPage( wikicode, this.garPageTitle, this.talkPageTitle, oldid );
		this.talkRevisionID = await this.makeEdit( this.talkPageTitle, this.editSummary, wikicode );
		if ( this.talkRevisionID === undefined ) {
			throw new Error( 'Generated wikicode and page wikicode were identical, resulting in a null edit.' );
		}
	}

	async processDelistForArticle() {
		this.pushStatus( 'Remove {{Good article}} from article' );
		let wikicode = await this.getWikicode( this.parentArticle );
		wikicode = this.wg.processDelistForArticle( wikicode );
		this.articleRevisionID = await this.makeEdit( this.parentArticle, this.editSummary, wikicode );
		// If we can't remove {{Good article}}, don't throw an error like in the other code paths, just continue. There are cases where this is desirable. For example, maybe the GA got merged and redirected, so the {{Good article}} template itself is no longer present.
	}

	async processDelistForGAList() {
		this.pushStatus( 'Remove article from list of good articles' );

		let wikicode = await this.getWikicode( this.gaListTitle );
		wikicode = this.wg.processDelistForGAList( wikicode, this.parentArticle );
		this.gaListRevisionID = await this.makeEdit( this.gaListTitle, this.editSummary, wikicode );
		// Don't throw an error if we can't find the link to delete. Probably means it was already deleted.
	}

	/**
	 * This also checks if GARCloser should run at all. A falsey result means that the supplied title is not a GAR page.
	 */
	async confirmGARAndGetArticleName() {
		// CASE 1: INDIVIDUAL ==================================
		// Example: Talk:Cambodia women's national football team/GA3

		const namespace = mw.config.get( 'wgNamespaceNumber' );
		const isTalkNamespace = ( namespace === 1 );

		const isGASubPage = this.isGASubPage( this.garPageTitle );

		if ( isTalkNamespace && isGASubPage ) {
			// Check this so that we don't accidentally run on GAN subpages, which use the same title formatting. If neither heading is present, it could be either one, so let execute() decide.
			const isGANReview = await this.hasGAReviewHeading( this.garPageTitle ) && !await this.hasGAReassessmentHeading( this.garPageTitle );
			if ( isGANReview ) {
				return;
			}
			return this.getIndividualReassessmentParentArticle( this.garPageTitle );
		}

		// CASE 2: COMMUNITY ===================================
		// Example: Wikipedia:Good article reassessment/Cambodia women's national football team/2

		const couldBeCommunityReassessment = this.garPageTitle.startsWith( 'Wikipedia:Good article reassessment/' );
		if ( couldBeCommunityReassessment ) {
			return this.getCommunityReassessmentParentArticle( this.garPageTitle );
		}
	}

	getIndividualReassessmentParentArticle( title ) {
		return title.match( /Talk:(.*)\/GA/ )[ 1 ];
	}

	getCommunityReassessmentParentArticle( title ) {
		return title.match( /Wikipedia:Good article reassessment\/(.*)\/\d/ )[ 1 ];
	}

	async getWikicode( title ) {
		const api = new mw.Api();
		const params = {
			action: 'parse',
			page: title,
			prop: 'wikitext',
			format: 'json'
		};
		const result = await this.cu.retryApiRequest( () => api.post( params ) );
		const wikicode = result.parse.wikitext[ '*' ];
		return wikicode;
	}

	async getWikicodeAndDoNotThrowError( title ) {
		try {
			return await this.getWikicode( title );
		} catch ( err ) {
			// Catch error and do nothing
		}

		return '';
	}

	async makeEdit( title, editSummary, wikicode ) {
		if ( this.apiMode ) {
			// API etiquette. 10 second delay between edits.
			await this.delay( this.editThrottleInSeconds );
		}

		const api = new mw.Api();
		const params = {
			action: 'edit',
			format: 'json',
			title: title,
			text: wikicode,
			summary: editSummary
		};
		let attempts = 0;
		const result = await this.cu.retryApiRequest( () => {
			attempts++;
			return api.postWithToken( 'csrf', params );
		} );
		if ( result.edit.newrevid === undefined && attempts > 1 ) {
			// Null edit. An earlier attempt was saved, but its response got lost.
			return await this.getRevisionIDOfNewestRevision( title );
		}
		const revisionID = result.edit.newrevid;
		return revisionID;
	}

	/**
	 * Lets you append without getting the Wikicode first. Saves an API query.
	 *
	 * @private
	 */
	async appendToPage( title, editSummary, wikicodeToAppend ) {
		if ( this.apiMode ) {
			// API etiquette. 10 second delay between edits.
			await this.delay( this.editThrottleInSeconds );
		}

		const api = new mw.Api();
		const params = {
			action: 'edit',
			format: 'json',
			title: title,
			appendtext: wikicodeToAppend,
			summary: editSummary
		};
		const result = await api.postWithToken( 'csrf', params );
		const revisionID = result.edit.newrevid;
		return revisionID;
	}

	/**
	 * Example: To get the latest archive of "Wikipedia:Good article reassessment/Archive ", use getHighestNumberedPage("Wikipedia:Good article reassessment/Archive "), which will return "Wikipedia:Good article reassessment/Archive 67"
	 *
	 * @private
	 */
	async getHighestNumberedPage( prefix ) {
		const t = new mw.Title( prefix ); // https://doc.wikimedia.org/mediawiki-core/master/js/#!/api/mw.Title
		const prefixNoNamespace = t.getMainText();
		const namespaceNumber = t.getNamespaceId();
		const api = new mw.Api();
		const params = {
			action: 'query',
			format: 'json',
			list: 'allpages',
			apprefix: prefixNoNamespace,
			apnamespace: namespaceNumber,
			aplimit: '1',
			apdir: 'descending'
		};
		const result = await this.cu.retryApiRequest( () => api.post( params ) );
		const title = result.query.allpages[ 0 ].title;
		return title;
	}

	pushStatus( statusToAdd, cssClass ) {
		if ( this.apiMode ) {
			$( '#MassGARTool-Status' ).show();
			this.cu.appendStatus( $( '#MassGARTool-Status > p' ), `${ this.parentArticle }: ${ statusToAdd }`, cssClass );
		} else {
			$( '#GARCloserTool-Status' ).show();
			this.cu.appendStatus( $( '#GARCloserTool-Status > p' ), statusToAdd, cssClass );
		}
	}

	shouldRunOnThisPageQuickChecks() {
		// don't run when not viewing articles
		const action = mw.config.get( 'wgAction' );
		if ( action !== 'view' ) {
			return false;
		}

		// don't run when viewing diffs
		const isDiff = mw.config.get( 'wgDiffNewId' );
		if ( isDiff ) {
			return false;
		}

		const isDeletedPage = ( !mw.config.get( 'wgCurRevisionId' ) );
		if ( isDeletedPage ) {
			return false;
		}

		// always run in Novem's sandbox
		if ( this.garPageTitle === 'User:Novem_Linguae/sandbox' ) {
			return true;
		}

		return true;
	}

	isGASubPage( title ) {
		return Boolean( title.match( /\/GA\d{1,2}$/ ) );
	}

	async delay( seconds ) {
		const milliseconds = seconds * 1000;
		return new Promise( ( res ) => {
			setTimeout( res, milliseconds );
		} );
	}
}
